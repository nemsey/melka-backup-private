/**
 * تست‌های DIR-DIVAR-OTP-502 (گام اول دستور مالک ۱۴۰۵/۰۹/۱۴) —
 * «روش ۲: موبایل کاربر + کد پیامکی دیوار» اتصال برقرار نمی‌کند و 502 می‌دهد
 * ---------------------------------------------------------------------------
 * ریشه‌یابی زنده: روت قدیمی /v8/auth/authenticate از سمت دیوار بازنشسته شده و با
 * 403 «LoginPlatformDenied» رد می‌شود؛ جریان واقعی وب دیوار = SuperTokens «passwordless»:
 *   · گام ۱: POST /v8/authenticate/signinup/code {phoneNumber:"+98…"} + هدرهای
 *     rid:passwordless · st-auth-mode:cookie · Accept:application/json-divar-filled
 *   · گام ۲: POST /v8/authenticate/signinup/code/consume {deviceId, preAuthSessionId,
 *     userInputCode} → توکن از هدر پاسخ «Front-Token»
 *
 * پوشش (تمام تماس شبکه mock شده — هیچ پیامکی واقعی ارسال نمی‌شود):
 *   A) toE164Phone — نرمال‌سازی شماره (۱۱رقم ۰۹ · ۱۰رقم ۹ · +98 · ارقام فارسی)
 *   B) divarSendOtp موفق — URL/بدنه/هدرهای عین باندل وب + کش نشست جفت‌آی‌دی
 *   C) divarSendOtp محدودیت ارسال (GENERAL_ERROR) — پیام فارسی خود دیوار
 *   D) divarSendOtp روت بازنشسته (403 LoginPlatformDenied) — پیام دیوار عبور می‌کند
 *   E) divarVerifyCode موفق — Front-Token + کوکی‌ها + بدنهٔ consume
 *   F) divarVerifyCode کد نادرست (410) — پیام فارسی نگاشت‌شده
 *   G) divarVerifyCode بدون ارسال کد — نشست یافت نشد (سرور ری‌استارت)
 *   H) روت /api/divar/connection — 200 موفق / 400 پیام دیوار / 400 تأیید نادرست
 *   I) api() مرورگر — 502 با پیام JSON روت مقدم بر پیام عمومی دروازه
 *   J) divarOtpSessionInfo — نشست فعال پس از ارسال؛ حذف پس از تأیید
 */

import { describe, expect, test, afterAll, beforeEach } from "bun:test";
import { createHash } from "crypto";

const { db } = await import("@/lib/db");

const createdSessions: string[] = [];
async function makeOwnerSession() {
  const { createSession } = await import("@/lib/auth/session");
  const { token } = await createSession(
    { personnelCode: "930077", displayName: "تست OTP دیوار", role: "OWNER" },
    { ip: "127.0.0.1" },
    null
  );
  createdSessions.push(token);
  return token;
}

afterAll(async () => {
  for (const t of createdSessions) {
    await db.session.deleteMany({ where: { tokenHash: createHash("sha256").update(t).digest("hex") } }).catch(() => undefined);
  }
  await db.divarConnection.deleteMany({ where: { method: "phone" } }).catch(() => undefined);
  await db.$disconnect();
});

/** آخرین درخواست ثبت‌شده mock */
let lastFetchUrl = "";
let lastFetchInit: RequestInit | null = null;
let lastFetchBody: Record<string, unknown> | null = null;

function mockFetchOnce(responder: (url: string, init: RequestInit) => Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : String(input);
    lastFetchUrl = url;
    lastFetchInit = init ?? null;
    lastFetchBody = init?.body ? JSON.parse(String(init.body)) : null;
    return responder(url, init ?? {});
  }) as unknown as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function jsonResponse(payload: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json", ...headers } });
}

/** ماژول تازه‌سازی‌شده — کش نشست OTP بین تست‌ها ایزوله شود */
async function freshClient() {
  const mod = await import("@/lib/divar/client");
  return mod;
}

// ═══════════════════════ A) toE164Phone ═══════════════════════

describe("DIR-DIVAR-OTP-502 · A) toE164Phone — نرمال‌سازی عین تابع N باندل دیوار", () => {
  test("۱۱ رقم با ۰۹ → +98", async () => {
    const { toE164Phone } = await freshClient();
    expect(toE164Phone("09141234567")).toBe("+989141234567");
  });
  test("۱۰ رقم با ۹ → +98", async () => {
    const { toE164Phone } = await freshClient();
    expect(toE164Phone("9141234567")).toBe("+989141234567");
  });
  test("ارقام فارسی → +98", async () => {
    const { toE164Phone } = await freshClient();
    expect(toE164Phone("۰۹۱۴۱۲۳۴۵۶۷")).toBe("+989141234567");
  });
  test("+98 موجود → دست‌نخورده", async () => {
    const { toE164Phone } = await freshClient();
    expect(toE164Phone("+989141234567")).toBe("+989141234567");
  });
});

// ═══════════════════════ B) divarSendOtp موفق ═══════════════════════

describe("DIR-DIVAR-OTP-502 · B) divarSendOtp موفق — جریان SuperTokens عین باندل وب دیوار", () => {
  test("نشانی/بدنه/هدرهای رسمی + کش نشست جفت‌آی‌دی", async () => {
    const restore = mockFetchOnce(() =>
      jsonResponse({ deviceId: "dev-123", preAuthSessionId: "pre-456", flowType: "USER_INPUT_CODE", status: "OK" })
    );
    try {
      const { divarSendOtp, divarOtpSessionInfo } = await freshClient();
      const r = await divarSendOtp("09141234567");
      expect(r.sent).toBe(true);
      // نشانی جریان جدید — نه روت بازنشستهٔ /v8/auth/authenticate
      expect(lastFetchUrl).toBe("https://api.divar.ir/v8/authenticate/signinup/code");
      // بدنه: شماره E.164
      expect(lastFetchBody).toEqual({ phoneNumber: "+989141234567" });
      // هدرهای عین باندل وب
      const h = (lastFetchInit?.headers ?? {}) as Record<string, string>;
      expect(h["rid"]).toBe("passwordless");
      expect(h["st-auth-mode"]).toBe("cookie");
      expect(h["Accept"]).toBe("application/json-divar-filled");
      expect(h["Origin"]).toBe("https://divar.ir");
      // نشست جفت‌آی‌دی برای گام تأیید زنده است
      expect(divarOtpSessionInfo("09141234567").active).toBe(true);
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ C) محدودیت ارسال ═══════════════════════

describe("DIR-DIVAR-OTP-502 · C) divarSendOtp — پیام فارسی خود دیوار عبور می‌کند (محدودیت ۱۰ثانیه‌ای)", () => {
  test("GENERAL_ERROR زندهٔ دیوار → DivarApiError با پیام خودش، ۴xx", async () => {
    const divarMsg = "کد تایید قبلا برای شما ارسال شده است. ۱۰ ثانیه دیگر دوباره تلاش کنید.";
    const restore = mockFetchOnce(() => jsonResponse({ message: divarMsg, status: "GENERAL_ERROR" }, 400));
    try {
      const { divarSendOtp, DivarApiError } = await freshClient();
      let msg = "";
      let st = 0;
      try {
        await divarSendOtp("09141234567");
      } catch (err) {
        const e = err as InstanceType<typeof DivarApiError>;
        msg = e.message;
        st = e.status;
      }
      expect(msg).toBe(divarMsg);
      expect(st).toBe(400);
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ D) روت بازنشسته ═══════════════════════

describe("DIR-DIVAR-OTP-502 · D) روت بازنشستهٔ قدیمی دیگر صدا زده نمی‌شود", () => {
  test("403 LoginPlatformDenied از هر مسیری → پیام دیوار خام عبور می‌کند (نه 502 بی‌پیام)", async () => {
    const restore = mockFetchOnce(() =>
      jsonResponse({ code: 7, message: "LoginPlatformDenied", details: [] }, 403)
    );
    try {
      const { divarSendOtp } = await freshClient();
      let msg = "";
      await divarSendOtp("09141234567").catch((err: Error) => {
        msg = err.message;
      });
      expect(msg).toContain("LoginPlatformDenied");
      expect(lastFetchUrl).not.toContain("/v8/auth/authenticate");
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ E) divarVerifyCode موفق ═══════════════════════

describe("DIR-DIVAR-OTP-502 · E) divarVerifyCode موفق — consume با جفت‌آی‌دی و Front-Token", () => {
  test("توکن از هدر Front-Token + کوکی‌های ارسال‌کد پاس می‌روند", async () => {
    let call = 0;
    const restore = mockFetchOnce(() => {
      call += 1;
      if (call === 1) {
        return jsonResponse({ deviceId: "dev-777", preAuthSessionId: "pre-888", status: "OK" }, 200, {
          "set-cookie": "st-santi=abc; Path=/; Secure",
        });
      }
      return jsonResponse({ status: "OK", createdNewUser: false }, 200, { "front-token": "JWT-TOKEN-123" });
    });
    try {
      const { divarSendOtp, divarVerifyCode, divarOtpSessionInfo } = await freshClient();
      await divarSendOtp("09141234567");
      const r = await divarVerifyCode("09141234567", "5192");
      expect(r.token).toBe("JWT-TOKEN-123");
      // نشانی گام دوم
      expect(lastFetchUrl).toBe("https://api.divar.ir/v8/authenticate/signinup/code/consume");
      // بدنه: جفت‌آی‌دیِ نشست + کد
      expect(lastFetchBody).toEqual({ deviceId: "dev-777", preAuthSessionId: "pre-888", userInputCode: "5192" });
      // کوکی set-cookie گام اول عین مرورگر به consume پاس شد
      const h = (lastFetchInit?.headers ?? {}) as Record<string, string>;
      expect(String(h["Cookie"] ?? h["cookie"] ?? "")).toContain("st-santi=abc");
      // نشست مصرف شد
      expect(divarOtpSessionInfo("09141234567").active).toBe(false);
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ F) کد نادرست ═══════════════════════

describe("DIR-DIVAR-OTP-502 · F) divarVerifyCode — خطای کد با پیام فارسی نگاشت‌شده", () => {
  test("410 RESTART_FLOW_ERROR → پیام فارسی راهنما", async () => {
    let call = 0;
    const restore = mockFetchOnce(() => {
      call += 1;
      if (call === 1) {
        return jsonResponse({ deviceId: "dev-9", preAuthSessionId: "pre-9", status: "OK" });
      }
      return jsonResponse({ message: "این نشست نامعتبر است.", status: "RESTART_FLOW_ERROR" }, 410);
    });
    try {
      const { divarSendOtp, divarVerifyCode } = await freshClient();
      await divarSendOtp("09141234567");
      let msg = "";
      await divarVerifyCode("09141234567", "000000").catch((err: Error) => {
        msg = err.message;
      });
      expect(msg).toContain("نشست");
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ G) بدون ارسال کد ═══════════════════════

describe("DIR-DIVAR-OTP-502 · G) divarVerifyCode بدون ارسال کد — نشست یافت نشد", () => {
  test("پیام راهنمای شروع دوبارهٔ جریان", async () => {
    const { divarVerifyCode } = await freshClient();
    let msg = "";
    await divarVerifyCode("09120000000", "1234").catch((err: Error) => {
      msg = err.message;
    });
    expect(msg).toContain("دریافت کد پیامکی");
  });
});

// ═══════════════════════ H) روت /api/divar/connection ═══════════════════════

describe("DIR-DIVAR-OTP-502 · H) روت /api/divar/connection — جریان کامل با پیام واقعی", () => {
  beforeEach(async () => {
    await db.divarConnection.deleteMany({ where: { method: "phone" } }).catch(() => undefined);
  });

  test("H-۱ start-phone موفق → 200 + پیام ارسال کد", async () => {
    const { NextRequest } = await import("next/server");
    const token = await makeOwnerSession();
    const route = await import("@/app/api/divar/connection/route");
    const restore = mockFetchOnce(() =>
      jsonResponse({ deviceId: "dev-h", preAuthSessionId: "pre-h", status: "OK" })
    );
    try {
      const req = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "start-phone", phone: "09141234567" }),
      });
      const res = await route.POST(req);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; message: string };
      expect(body.ok).toBe(true);
      expect(body.message).toContain("ارسال شد");
    } finally {
      restore();
    }
  });

  test("H-۲ start-phone با خطای ۴xx دیوار → 400 + پیام خود دیوار (نه 502 عمومی)", async () => {
    const { NextRequest } = await import("next/server");
    const token = await makeOwnerSession();
    const route = await import("@/app/api/divar/connection/route");
    const divarMsg = "کد تایید قبلا برای شما ارسال شده است. ۱۰ ثانیه دیگر دوباره تلاش کنید.";
    const restore = mockFetchOnce(() => jsonResponse({ message: divarMsg, status: "GENERAL_ERROR" }, 400));
    try {
      const req = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "start-phone", phone: "09141234567" }),
      });
      const res = await route.POST(req);
      expect(res.status).toBe(400);
      const body = (await res.json()) as { ok: boolean; message: string };
      expect(body.ok).toBe(false);
      expect(body.message).toBe(divarMsg);
      // وضعیت error + پیام واقعی در پنل مالک
      const row = await db.divarConnection.findUnique({ where: { method: "phone" } });
      expect(row?.status).toBe("error");
      expect(row?.lastError).toBe(divarMsg);
    } finally {
      restore();
    }
  });

  test("H-۳ verify-phone با کد نادرست → 400 (نه 200 با ok:false) + پیام فارسی", async () => {
    const { NextRequest } = await import("next/server");
    const token = await makeOwnerSession();
    const route = await import("@/app/api/divar/connection/route");
    let call = 0;
    const restore = mockFetchOnce(() => {
      call += 1;
      if (call === 1) return jsonResponse({ deviceId: "d", preAuthSessionId: "p", status: "OK" });
      return jsonResponse({ message: "این نشست نامعتبر است.", status: "RESTART_FLOW_ERROR" }, 410);
    });
    try {
      // گام ارسال
      const req1 = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "start-phone", phone: "09141234567" }),
      });
      const res1 = await route.POST(req1);
      expect(res1.status).toBe(200);
      // گام تأیید نادرست
      const req2 = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "verify-phone", phone: "09141234567", code: "000000" }),
      });
      const res2 = await route.POST(req2);
      expect(res2.status).toBe(400);
      const body2 = (await res2.json()) as { ok: boolean; message: string };
      expect(body2.ok).toBe(false);
      expect(body2.message).toContain("نشست");
    } finally {
      restore();
    }
  });

  test("H-۴ verify-phone موفق → 200 + وضعیت connected + توکن رمزنگاری‌شده", async () => {
    const { NextRequest } = await import("next/server");
    const token = await makeOwnerSession();
    const route = await import("@/app/api/divar/connection/route");
    let call = 0;
    const restore = mockFetchOnce(() => {
      call += 1;
      if (call === 1) return jsonResponse({ deviceId: "d2", preAuthSessionId: "p2", status: "OK" });
      return jsonResponse({ status: "OK" }, 200, { "front-token": "FRONT-TOKEN-XYZ" });
    });
    try {
      const req1 = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "start-phone", phone: "09141234567" }),
      });
      await route.POST(req1);
      const req2 = new NextRequest("http://localhost/api/divar/connection", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "verify-phone", phone: "09141234567", code: "4321" }),
      });
      const res2 = await route.POST(req2);
      expect(res2.status).toBe(200);
      const body2 = (await res2.json()) as { ok: boolean };
      expect(body2.ok).toBe(true);
      const row = await db.divarConnection.findUnique({ where: { method: "phone" } });
      expect(row?.status).toBe("connected");
      expect(row?.tokenEnc).toBeTruthy(); // رمزنگاری‌شده — نه توکن خام
      expect(row?.tokenEnc).not.toContain("FRONT-TOKEN-XYZ");
    } finally {
      restore();
    }
  });
});

// ═══════════════════════ I) api() مرورگر — 502 شفاف ═══════════════════════

describe("DIR-DIVAR-OTP-502 · I) api() — پیام JSON روت مقدم بر پیام عمومی دروازه در 502", () => {
  test("502 با پیام JSON مشخص → همان پیام به کاربر", async () => {
    const { api, ApiClientError } = await import("@/lib/client/api");
    const restore = mockFetchOnce(() => jsonResponse({ ok: false, message: "خطای واقعی بالادستی" }, 502));
    try {
      let msg = "";
      let code = "";
      try {
        await api("/api/whatever");
      } catch (err) {
        const e = err as InstanceType<typeof ApiClientError>;
        msg = e.message;
        code = e.code;
      }
      expect(msg).toBe("خطای واقعی بالادستی");
      expect(code).toBe("UPSTREAM_UNAVAILABLE");
    } finally {
      restore();
    }
  });

  test("502 بدون JSON (صفحهٔ خطای دروازه) → پیام عمومی فارسی پابرجا", async () => {
    const { api } = await import("@/lib/client/api");
    const restore = mockFetchOnce(() => new Response("<html>Bad Gateway</html>", { status: 502 }));
    try {
      let msg = "";
      await api("/api/whatever").catch((err: Error) => {
        msg = err.message;
      });
      expect(msg).toContain("سامانه ملک تبریز موقتاً پاسخ نمی‌دهد");
      expect(msg).toContain("502");
    } finally {
      restore();
    }
  });
});
