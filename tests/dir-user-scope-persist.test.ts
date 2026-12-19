/**
 * DIR-USER-SCOPE-EXTRACTION · گام اول — پایداری توکن‌های «توکن سامانه‌ها» + کلید ریست مالک
 * ---------------------------------------------------------------------------
 * زمینه (۱۴۰۵/۰۹/۲۶ · حکم مالک): «توکن سامانه‌ها در تنظیمات ملکا پس از ثبت
 * پایدار نمی‌باشند» + «با تعبیه کلید ریست مالک در صورت تمایل نسبت به ثبت
 * مجدد آن اقدام کند».
 *
 * ریشهٔ زندهٔ عدم‌پایداری (شاهد خزانهٔ ۲۰۲۶-۱۲-۱۶ ۰۹:۲۲):
 *   · کلانشهر/رویال‌ملک ورودشان فقط {token, accessToken} می‌دهد (بدون refreshToken)
 *     → storeDeptSession قفل expiresAt=+۵۰دقیقه می‌نوشت؛
 *   · vaultDirectSession با قفلِ ردیف (نه ادعای JWT) زنده را می‌کشت → کشف auth_required؛
 *   · کارت UI با auth_required کل کارت را «منقضی» جا می‌زد → چرخهٔ بی‌پایان اتصال مجدد.
 * شواهد خزانه: توکن دسترسی کلانشهر تا ۲۰۲۶-۱۲-۱۹ زنده بود اما ردیف ساعت ۱۰:۱۱
 * همان روز می‌مرد — این گارد همان را برای همیشه می‌بندد.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const SESSION_VAULT = read("src/lib/integrations/jahat/session-vault.ts");
const OWNER_DISCOVERY = read("src/lib/integrations/jahat/owner-discovery.ts");
const DEPT_CONNECT = read("src/lib/integrations/jahat/dept-token-connect.ts");
const ROUTE = read("src/app/api/settings/system-tokens/route.ts");
const SECTION = read("src/core/tiles/tiles/settings/SystemTokensSection.tsx");

/** DB تست — ایزوله از تولید */
const TEST_DB_URL = "file:/home/z/my-project/db/test.db";

/** ساخت JWT آزمایشی با ادعای exp دلخواه (بدون امضا — فقط برای تصمیم عمر) */
function makeJwt(expMs: number, extra: Record<string, unknown> = {}): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ exp: Math.floor(expMs / 1000), ...extra })}.${"sig"}`;
}

/* ═══════════════ ۱) افق واقعی سشن = ادعای خود توکن‌ها (نه قفل ردیف) ═══════════════ */

describe("گام اول · ۱) افق مؤثر سشن خزانه — پایداری توکن", () => {
  test("۱-۱) رفتاری — توکنِ بدون refreshToken با JWT سه‌روزه، افق سه‌روزه دارد (نه ۵۰ دقیقه)", async () => {
    const { vaultEffectiveHorizonMs } = await import("@/lib/integrations/jahat/session-vault");
    const threeDays = Date.now() + 3 * 24 * 60 * 60 * 1000;
    const horizon = vaultEffectiveHorizonMs({
      token: makeJwt(threeDays),
      localStorage: {},
      cookies: [{ name: "accessToken", value: makeJwt(threeDays) }],
      expiresAt: Date.now() + 50 * 60 * 1000, // قفل قدیمی ۵۰دقیقه‌ای
    });
    expect(Math.abs(horizon - threeDays)).toBeLessThan(2_000); // افق = ادعای JWT
  });

  test("۱-۲) رفتاری — بیشینهٔ افق: refreshToken بلندتر از access ملاک زنجیره است", async () => {
    const { vaultEffectiveHorizonMs } = await import("@/lib/integrations/jahat/session-vault");
    const accessExp = Date.now() + 15 * 60 * 1000; // access کوتاه
    const refreshExp = Date.now() + 30 * 24 * 60 * 60 * 1000; // زنجیرهٔ ~۳۰ روز
    const horizon = vaultEffectiveHorizonMs({
      token: makeJwt(accessExp),
      localStorage: { refreshToken: makeJwt(refreshExp) },
      cookies: [],
      expiresAt: accessExp,
    });
    expect(Math.abs(horizon - refreshExp)).toBeLessThan(2_000);
  });

  test("۱-۳) رفتاری — توکن غیرJWT (v1 خام): افق ثبت ردیف معیار می‌ماند", async () => {
    const { vaultEffectiveHorizonMs } = await import("@/lib/integrations/jahat/session-vault");
    const row = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const horizon = vaultEffectiveHorizonMs({ token: "raw-v1-opaque-token", localStorage: {}, cookies: [], expiresAt: row });
    expect(horizon).toBe(row);
  });

  test("۱-۴) منبع — storeDeptSession افق را از بیشینهٔ (access, refresh) می‌سازد؛ قفل ۵۰دقیقه‌ای حذف شد", () => {
    expect(DEPT_CONNECT).toContain("const liveClaims = [accessExp, refreshExp]");
    expect(DEPT_CONNECT).toContain("Math.max(...liveClaims)");
    expect(DEPT_CONNECT).not.toContain("Date.now() + 50 * 60 * 1000");
  });
});

/* ═══════════════ ۲) دروازهٔ حیات + خودترمیمی ردیف خزانه ═══════════════ */

describe("گام اول · ۲) دروازهٔ حیات سشن خزانه (vaultDirectSession)", () => {
  test("۲-۱) منبع — دروازهٔ JWT پیش از قفل ردیف؛ قفل کهنه دیگر سشن زنده را نمی‌کشد", () => {
    expect(OWNER_DISCOVERY).toContain("const accessAlive = accessExp !== null && accessExp > Date.now() + 30_000;");
    expect(OWNER_DISCOVERY).toContain("if (!accessAlive && effectiveHorizon <= Date.now() + 30_000 && stored.expiresAt <= Date.now()) return null;");
    // نشست بازگردانده تا انقضای خودِ توکن زنده است (نه کمینه با قفل کهنه)
    expect(OWNER_DISCOVERY).not.toContain("Math.min(accessExp, stored.expiresAt)");
  });

  test("۲-۲) منبع — خودترمیمی: قفل قدیمی ردیف به افق واقعی توکن تازه می‌شود", () => {
    expect(OWNER_DISCOVERY).toContain("if (effectiveHorizon > stored.expiresAt + 60_000)");
    expect(OWNER_DISCOVERY).toMatch(/departmentSession\s*\n?\s*\.update\(\{ where: \{ department: dept\.key \}, data: \{ expiresAt: new Date\(effectiveHorizon\) \} \}\)/);
  });

  test("۲-۳) منبع — دروازهٔ مسیر مرورگری نیز از افق واقعی توکن می‌آید", () => {
    expect(OWNER_DISCOVERY).toContain("stored.expiresAt > Date.now() || vaultEffectiveHorizonMs(stored) > Date.now()");
  });

  test("۲-۴) رفتاری — ردیف مسموم‌شده (قفل گذشته، JWT زنده) همچنان «متصل» دیده می‌شود", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { storeMotherSession } = await import("@/lib/integrations/jahat/session-vault");
    const { readDeptTokenStatuses } = await import("@/lib/integrations/jahat/dept-token-connect");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const prev = await db.departmentSession.findUnique({ where: { department: "kalanshahr" } });
    const real = await import("@/lib/db");
    try {
      // شبیه‌سازی حادثهٔ زندهٔ ۲۰۲۶-۱۲-۱۶: توکن تا سه روز زنده اما قفل ردیف ۵۰دقیقه‌ای
      const threeDays = Date.now() + 3 * 24 * 60 * 60 * 1000;
      const jwt = makeJwt(threeDays);
      await storeMotherSession(db, "kalanshahr", {
        cookies: [{ name: "accessToken", value: jwt, domain: "panel.kalanshahr.com", path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" }],
        localStorage: { accessToken: jwt, token: jwt },
        token: jwt,
        obtainedAt: Date.now(),
        expiresAt: Date.now() + 50 * 60 * 1000,
        via: "rest-login",
      });
      // قفل ردیف را «گذشته» می‌کنیم (عین ساعت ۱۰:۱۲ همان روز، پیش از ترمیم)
      await db.departmentSession.update({
        where: { department: "kalanshahr" },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      // توکن‌سنج کارت مالک باید «متصل» بگوید و افق واقعی توکن را بنماید
      const statuses = await readDeptTokenStatuses();
      const ksh = statuses.find((s) => s.key === "kalanshahr");
      expect(ksh?.state).toBe("connected");
      expect(ksh?.horizonIso).toBeTruthy();
      if (ksh?.horizonIso) {
        expect(new Date(ksh.horizonIso).getTime()).toBeGreaterThan(Date.now() + 2 * 24 * 60 * 60 * 1000);
      }
    } finally {
      // بازیابی وضعیت پیشین — قانون دادهٔ مقدس (تست چیزی از DB تست نمی‌پاکد؛ بازگردانی عین قبلی)
      if (prev) {
        await db.departmentSession.update({ where: { department: "kalanshahr" }, data: { payloadEnc: prev.payloadEnc, via: prev.via, obtainedAt: prev.obtainedAt, expiresAt: prev.expiresAt } });
      } else {
        await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
      }
      void real;
      await db.$disconnect();
    }
  });
});

/* ═══════════════ ۳) صداقت کارت — تفکیک نقش‌محدود (403) از رد توکن (401) ═══════════════ */

describe("گام اول · ۳) صداقت کارت — نقش‌محدود ≠ منقضی", () => {
  test("۳-۱) منبع — 403 = role_limited (توکن معتبر؛ سشن پاک/چرخیده نمی‌شود)؛ 401/400 = auth_required", () => {
    expect(OWNER_DISCOVERY).toContain('"role_limited"');
    expect(OWNER_DISCOVERY).toMatch(/err\.status === 403[\s\S]{0,200}role_limited/);
    // تفکیک: چرخش نشست فقط برای 401/400 (نه 403)
    expect(OWNER_DISCOVERY).toMatch(/err\.status === 401 \|\| err\.status === 400\)\) \{\s*\n\s*clearJahatSession/);
    expect(OWNER_DISCOVERY).toContain("حساب مشاور/مدیر همان سامانه لازم است");
  });

  test("۳-۲) منبع — probe کاندید بعدی را با نقش‌محدود می‌آزماید؛ همه رد شدند = صداقت کامل", () => {
    expect(OWNER_DISCOVERY).toContain("let lastRoleLimited: DiscoveryApiError | null = null;");
    expect(OWNER_DISCOVERY).toContain("if (lastRoleLimited) throw lastRoleLimited;");
  });

  test("۳-۳) منبع — DiscoveryStageStats حالت role_limited دارد", () => {
    expect(OWNER_DISCOVERY).toMatch(/state: "ok" \| "auth_required"[^\n]*\| "role_limited"[^\n]*;/); // +network (DIR-MKT-EXPAND-002)
  });

  test("۳-۴) UI — نقش‌محدود کارت را «منقضی» جا نمی‌زند؛ فقط ردِ توکن جا می‌زند", () => {
    // فلیپ فقط با auth_required/auth_failed (توکن مرده) — نه role_limited
    expect(SECTION).toContain('const tokenRejected = d?.state === "auth_required" || d?.state === "auth_failed";');
    expect(SECTION).toContain("if (tokenRejected && discoveryAfterConnect) return \"expired\";");
    expect(SECTION).toContain('role_limited: "سطح حساب (کاربر عادی) برای رجیستری مالک/درخواست کافی نیست — حساب مشاور لازم است"');
  });
});

/* ═══════════════ ۴) کلید ریست مالک ═══════════════ */

describe("گام اول · ۴) کلید ریست مالک (ثبت مجدد اختیاری)", () => {
  test("۴-۱) منبع — روت: action=reset → سرویس (خلوص روت P2-03) + پاک‌سازی سشن خزانه + حسابرسی", () => {
    expect(ROUTE).toContain('body.action === "reset"');
    expect(ROUTE).toContain("resetDeptConnection(deptKey)");
    expect(ROUTE).toContain('"DEPT_TOKEN_RESET"');
    expect(ROUTE).toContain("request-otp | verify | discover | reset");
    // منطق پاک‌سازی در سرویس — نه در روت (P2-03: خلوص روت)
    expect(ROUTE).not.toContain('from "@/lib/db"');
    expect(DEPT_CONNECT).toContain("clearMotherSession(db, deptKey)");
    expect(DEPT_CONNECT).toContain("clearJahatSession(deptKey)");
  });

  test("۴-۲) UI — دکمهٔ ریست روی کارت هر سامانهٔ جهات (تست‌آید + aria-label فارسی)", () => {
    expect(SECTION).toContain('data-testid={`system-token-reset-${system.key}`}');
    expect(SECTION).toContain("ریست اتصال ${system.fa}");
    expect(SECTION).toContain('{ action: "reset", system: system.key }');
    // تأیید پیش از ریست — عمل مخرب با قصد صریح مالک
    expect(SECTION).toContain("window.confirm");
  });

  test("۴-۳) رفتاری — reset فقط با فرمان مالک پاک می‌کند: جریان API مأموریت ندارد حدس بزند", () => {
    // پاک‌سازی خودکار (حدس سیستمی) در مسیرهای کشف/تمدید وجود ندارد — قانون عدم‌پاک‌سازی مخرب
    expect(OWNER_DISCOVERY).toContain("پاک‌سازی فقط با ردِّ صریح REST");
    // چرخهٔ تمدید: نه فراخوانی clearMotherSession دارد و نه از آن import می‌کند
    // (نام فقط در کامنتِ سندِ حذف آمده است — فراخوانی/ایمپورت ممنوع)
    const RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
    expect(RENEWAL).not.toMatch(/clearMotherSession\s*\(/);
    expect(RENEWAL).not.toMatch(/import\s*\{[^}]*clearMotherSession[^}]*\}\s*from/);
  });
});

/* ═══════════════ ۵) سازگاری زنجیرهٔ DIR-TOKEN-EXTRACT-001 ═══════════════ */

describe("گام اول · ۵) سازگاری زنجیرهٔ قبلی (DIR-TOKEN-EXTRACT-001)", () => {
  test("۵-۱) هر سه توکن همچنان در خزانه ذخیره می‌شوند + افق از JWT تازه می‌آید", () => {
    expect(DEPT_CONNECT).toContain("data.accessToken ?? data.token");
    expect(DEPT_CONNECT).toContain("const refreshToken = data.refreshToken ?? null");
    expect(DEPT_CONNECT).toContain("...(refreshToken ? { refreshToken } : {})");
  });

  test("۵-۲) پیام بومیِ مسیر بدون refreshToken: افق واقعی توکن را می‌گوید (نه «سشن کوتاه‌مدت»)", () => {
    expect(DEPT_CONNECT).toContain("توکن تا ${stored.horizonFa} پایدار است");
    expect(DEPT_CONNECT).not.toContain("سشن کوتاه‌مدت؛ در صورت انقضا دوباره متصل شوید");
  });
});
