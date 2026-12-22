/**
 * DIR-MASTER-TOUCH — گارد رگرسیون حکم شورا ۱۴۰۵/۱۰/۰۱ (گام نهایی یکپارچه‌سازی)
 * ---------------------------------------------------------------------------
 *   اولاً — اختصار ملک تبریز TBM → MTB در تمام بخش‌های کاشی‌های چهارگانه و تنظیمات
 *   ثانیاً — احیای بینش «اطلاعات مالک» در کاشی آگهی (M1)
 *   ثالثاً — تنها کلید ورود به ملکا، کد مدیر مالک (80211186) است؛ تنها کاربر = مالک
 *   رابعاً — «Playwright Everywhere»: موتور مرورگری ایزوله برای هر سه دپارتمان +
 *           شکار داده از Network Interception + ثبت با برچسب دپارتمان
 * صداقت (قانون ۱۶): حالات auth_required/auth_failed/headless_unavailable صادقانه ماندگارند.
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const TILES = "src/core/tiles/tiles";
const M1_PAGE = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
const M2_PAGE = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
const M3_PAGE = read(`${TILES}/transactions-contracts/TransactionsTab.tsx`);
const M4_PAGE = read(`${TILES}/experts/ExpertsPage.tsx`);
const ENGINE = read("src/lib/integrations/jahat/owner-discovery.ts");
const HEADLESS_ENGINE = read("src/lib/integrations/jahat/headless-jahat.ts");
const HEADLESS_AZM = read("src/lib/integrations/jahat/headless-azarmelk.ts");
const AUTH_SCREEN = read("src/components/app/AuthScreen.tsx");
const STORE = read("src/lib/client/store.ts");
const ENV_LOCAL = read(".env.local");

const NR = async (url: string, init?: RequestInit) => new Request(url, init) as never;

/* ═══════════════════ اولاً — MTB (اختصار تازهٔ ملک تبریز) ═══════════════════ */

describe("DIR-MASTER-TOUCH · اولاً — اختصار ملک تبریز TBM → MTB", () => {
  test("۱-۱) رجیستری — TENANT_FA.tabriz = MTB + مهاجرت برچسب قدیمی TBM", async () => {
    const mod = await import("@/lib/tenants");
    expect(mod.TENANT_FA.tabriz).toBe("MTB");
    expect(mod.TENANT_FA.kalanshahr).toBe("KSH");
    expect(mod.TENANT_FA.royalmelk).toBe("RLM");
    expect(mod.TENANT_FA.azarmelk).toBe("AZM");
    expect(mod.tenantDbValueToFa("melk-tabriz")).toBe("MTB");
    expect(mod.tenantFaToKey("MTB")).toBe("tabriz");
    expect(mod.tenantFaToKey("TBM")).toBe("tabriz"); // مهاجرت برچسب قدیمی
    expect(mod.tenantFullLabel("tabriz")).toBe("MTB"); // گام چهارم DIR-MKT-EXPAND-002: نام فارسی حذف شد
  });

  test("۱-۲) کاشی‌های چهارگانه — هیچ TBM خام نمانده؛ MTB همه‌جا", () => {
    // DIR-M3-MTB-ONLY-001 (گام اول مالک ۱۴۰۵/۱۰/۰۱): کاشی معاملات فقط MTB است و
    // فیلتر/راهنمای پنج‌دپارتمانی ندارد — M3 از این گارد مستثنا و جداگانه سنجه می‌شود.
    for (const page of [M1_PAGE, M2_PAGE, M4_PAGE]) {
      expect(page).toContain("MTB · KSH · RLM · AZM");
      expect(page).not.toContain("TBM ·");
    }
    expect(M3_PAGE).not.toContain("TBM ·");
    expect(M3_PAGE).toContain('params.set("department", "tabriz")'); // سنجاق MTB
    const chrome = read("src/components/tiles/FourListsTileChrome.tsx");
    expect(chrome).toContain("(MTB · KSH · RLM · AZM · MKT — ستون «دپارتمان»)");
    expect(chrome).not.toContain("TBM ·");
  });

  test("۱-۳) رجیستری source — هیچ TBM خام در src", () => {
    const tenantsSrc = read("src/lib/tenants.ts");
    expect(tenantsSrc).toContain('tabriz: "MTB"');
    expect(tenantsSrc).not.toContain('tabriz: "TBM"');
  });
});

/* ═══════════════════ ثانیاً — احیای بینش «اطلاعات مالک» M1 ═══════════════════ */

describe("DIR-MASTER-TOUCH · ثانیاً — احیای بینش اطلاعات مالک در کاشی آگهی", () => {
  test("۲-۱) کارت KPI «اطلاعات مالک» دوباره رله‌اندازی شد (پنج کارت)", () => {
    expect(M1_PAGE).toContain('label={"اطلاعات مالک"}');
    expect(M1_PAGE).toContain("ownerInfoPct");
    expect(M1_PAGE).toContain("deptOwnerInfoBreakdown");
    expect(M1_PAGE).toContain("icon={Phone}");
    expect(M1_PAGE).toContain('xl:grid-cols-5');
    expect(M1_PAGE).not.toContain('xl:grid-cols-4');
    // متن حذف دوران DIR-SYNERGY-MASTER نباید مدعی حذف ماندگار باشد
    expect(M1_PAGE).not.toContain("کارت «اطلاعات مالک» حذف شد");
  });
});

/* ═══════════════════ ثالثاً — تنها کلید ورود: کد مدیر مالک ═══════════════════ */

describe("DIR-MASTER-TOUCH · ثالثاً — مالک-تنها: کلید ورود فقط MASTER_ACCESS_CODE", () => {
  test("۳-۱) env — کد مدیر مالک (80211186) در .env.local ثبت است", () => {
    expect(ENV_LOCAL).toContain("MASTER_ACCESS_CODE=80211186");
  });

  test("۳-۲) UI — صفحهٔ ورود فقط فرم کد مدیر؛ بدون مسیر پرسنلی/پیامک", () => {
    expect(AUTH_SCREEN).toContain("/api/auth/master-login");
    expect(AUTH_SCREEN).toContain("ورود مالک سامانه");
    // فرم پرسنلی + مرحلهٔ پیامک کاملاً حذف شدند (personnelCode در AuthScreen فقط
    // در «نوع پاسخ» نشست مالک است — نه فرم ورود)
    expect(AUTH_SCREEN).not.toContain('id="personnelCode"');
    expect(AUTH_SCREEN).not.toContain("دریافت کد پیامکی");
    expect(AUTH_SCREEN).not.toContain('setStage("otp")');
    expect(AUTH_SCREEN).not.toContain("setPendingPersonnelCode");
    // صفحهٔ OTP حذف فراکامل شد
    expect(existsSync(join(ROOT, "src/components/app/OtpScreen.tsx"))).toBe(false);
    const flow = read("src/components/app/islands/AuthFlow.tsx");
    expect(flow).not.toContain("OtpScreen");
  });

  test("۳-۳) ماشین وضعیت — مرحلهٔ otp و pendingPersonnelCode حذف شدند", () => {
    expect(STORE).not.toContain('"otp"');
    expect(STORE).not.toContain("pendingPersonnelCode");
    const app = read("src/components/app/MelkaApp.tsx");
    expect(app).not.toContain('stage === "otp"');
  });

  test("۳-۴) دروازهٔ سرور — مسیرهای پرسنلی/مهمان 403 OWNER_ONLY (رفع فراکامل)", async () => {
    const routes = [
      ["@/app/api/auth/request-otp/route", { personnelCode: "410099950" }],
      ["@/app/api/auth/verify-otp/route", { personnelCode: "410099950", otp: "1234" }],
      ["@/app/api/auth/personnel-login/route", { personnelCode: "410099950", otp: "1234" }],
      ["@/app/api/auth/guest-login/route", { mobile: "09141112233", otp: "1234" }],
      ["@/app/api/auth/guest-request-otp/route", { mobile: "09141112233" }],
    ] as const;
    for (const [path, body] of routes) {
      const route = (await import(path)) as { POST: (req: Request) => Promise<Response> };
      const res = await route.POST(await NR(`http://localhost${path.replace("@/app", "/api")}`, {
        method: "POST",
        body: JSON.stringify(body),
      }));
      expect(res.status).toBe(403);
      const json = (await res.json()) as { ok: boolean; message: string };
      expect(json.ok).toBe(false);
      expect(json.message).toContain("کد مدیر مالک");
    }
  });

  test("۳-۵) مسیر ورود مالک پابرجا — master-login با کد env (بدون تغییر رفتار)", async () => {
    const src = read("src/app/api/auth/master-login/route.ts");
    expect(src).toContain("cfg.masterCode");
    expect(src).toContain("createSession");
    expect(src).not.toContain("ownerOnlyDenied");
  });
});

/* ═════════ رابعاً — Playwright Everywhere + شکار داده + صداقت ═════════ */

describe("DIR-MASTER-TOUCH · رابعاً — موتور مرورگری هر سه دپارتمان (Playwright Everywhere)", () => {
  test("۴-۱) موتور عمومی headless-jahat — Playwright + شکار Network Interception", () => {
    expect(HEADLESS_ENGINE).toContain('await import("playwright")');
    expect(HEADLESS_ENGINE).toContain('"headless_unavailable"');
    expect(HEADLESS_ENGINE).toContain('"auth_failed"');
    // Network Interception (حکم): شنود پاسخ‌های داخلی شبکه
    expect(HEADLESS_ENGINE).toContain('"response"');
    expect(HEADLESS_ENGINE).toContain("harvestResponse");
    // کاندید رسمی حکم: /api/v1/user/owner/getList
    expect(HEADLESS_ENGINE).toContain("/api/v1/user/owner/getList");
  });

  test("۴-۲) owner-discovery — موتور مرورگری برای هر سه دپارتمان (نه فقط آذرملک)", () => {
    expect(ENGINE).toContain('await import("./headless-jahat")');
    expect(ENGINE).toContain("jahatHeadlessLogin(dept, cred.phone, cred.password)");
    expect(ENGINE).not.toContain('await import("./headless-azarmelk")');
    // v2: REST نخست، مرورگر ایزوله دوم (Playwright Everywhere)
    expect(ENGINE).toContain("ورود REST استاندارد؛ اگر رد شد");
    // کاندید رجیستری مالک: مسیر رسمی حکم
    expect(ENGINE).toContain('"/api/v1/user/owner/getList"');
    // دادهٔ شکارشدهٔ مرورگر → همان خط لولهٔ ثبت (M1/M2)
    expect(ENGINE).toContain("headlessCaptureCache");
    expect(ENGINE).toContain("captured.ownerRows");
    expect(ENGINE).toContain("captured.requestRows");
  });

  test("۴-۳) پوشش سازگاری آذرملک — موتور عمومی را فراخوان می‌کند", () => {
    expect(HEADLESS_AZM).toContain("jahatHeadlessLogin");
    expect(HEADLESS_AZM).toContain("azarmelkHeadlessLoginWith");
  });

  test("۴-۴) صداقت (قانون ۱۶) — حالات honest ماندگارند؛ کد مدیر ملکا اعتبارنامهٔ دپارتمان نیست", () => {
    expect(ENGINE).toContain('"auth_required"');
    expect(ENGINE).toContain("MASTER_ACCESS_CODE");
    expect(ENGINE).toContain("کلید ورود به سامانه‌های دپارتمانی");
  });

  test("۴-۵) رفتاری — Chromium سرکش → auth_failed صادقانه (موتور عمومی)", async () => {
    const { jahatHeadlessLoginWith } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
      const res = await jahatHeadlessLoginWith(
        JAHAT_DEPARTMENTS[key],
        { launch: async () => { throw new Error("browser binary missing"); } } as never,
        "09141112233",
        "secret",
      );
      expect(res.ok).toBe(false);
      expect((res as { state: string }).state).toBe("auth_failed");
      expect((res as { detail: string }).detail).toContain("browser binary missing");
    }
  });

  test("۴-۶) رفتاری — Chromium مهربان: سشن + شکار مالک/متقاضی از پاسخ شبکه", async () => {
    const { jahatHeadlessLoginWith } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const dept = JAHAT_DEPARTMENTS.kalanshahr;

    // شبیه‌سازی Playwright: فرم ورود + پاسخ‌های داخلی شبکه (owner/getList + request/list)
    const networkResponses: Array<{ url: string; payload: unknown }> = [
      {
        url: "https://api.kalanshahr.com/api/v1/user/owner/getList",
        payload: { data: [{ estateCode: 1805, ownerName: "مالک شکارشده", ownerMobile: "09141112233" }] },
      },
      {
        url: "https://api.kalanshahr.com/api/v1/account/request/list",
        payload: { data: [{ requestCode: 901, customerName: "متقاضی شکارشده", customerMobile: "09122223344" }] },
      },
    ];
    const handlers: Array<(res: { url: () => string; json: () => Promise<unknown> }) => void> = [];
    let emitted = false;
    const emit = () => {
      for (const h of handlers) {
        for (const r of networkResponses) h({ url: () => r.url, json: () => Promise.resolve(r.payload) });
      }
    };
    const locator = {
      waitFor: async () => undefined,
      fill: async () => undefined,
      count: async () => 1,
      click: async () => undefined,
    };
    const page = {
      on: (ev: string, fn: (res: { url: () => string; json: () => Promise<unknown> }) => void) => {
        if (ev === "response") handlers.push(fn);
      },
      goto: async () => {
        if (!emitted) { emitted = true; emit(); }
        return undefined;
      },
      locator: () => ({ first: () => locator }),
      waitForLoadState: async () => undefined,
      evaluate: async () => "ksh-headless-token-1",
    };
    const context = { newPage: async () => page, cookies: async () => [] };
    const chromium = { launch: async () => ({ newContext: async () => context, close: async () => undefined }) };

    const res = await jahatHeadlessLoginWith(dept, chromium as never, "09141112233", "secret-1");
    await new Promise((r) => setTimeout(r, 20)); // فلش میکروتسک‌های شکار

    expect(res.ok).toBe(true);
    const ok = res as { token: string; captured: { ownerRows: unknown[]; requestRows: unknown[] } };
    expect(ok.token).toBe("ksh-headless-token-1");
    expect(ok.captured.ownerRows).toHaveLength(1);
    expect(ok.captured.requestRows).toHaveLength(1);
    const ownerRow = ok.captured.ownerRows[0] as Record<string, unknown>;
    expect(ownerRow.estateCode).toBe(1805);
    expect(ownerRow.ownerName).toBe("مالک شکارشده");
  });
});

/* ═════════ سینک خاموش پس‌زمینه — چرخه Worker پابرجا ═════════ */

describe("DIR-MASTER-TOUCH · رابعاً/ب — سینک خاموش پس‌زمینه پابرجا", () => {
  test("۵-۱) چرخه Worker همچنان discovery را پس از سینک عمومی اجرا می‌کند (DIR-ECOSYSTEM-FINAL: رجیستری‌محور)", () => {
    const jobs = read("src/core/runtime/jobs.ts");
    // حلقهٔ دینامیک رجیستری جایگزین runJahatDiscoveryAll هاردکد شد (دستور دوم حکم)
    expect(jobs).toContain("runDepartmentsDiscoveryCycle");
    expect(jobs).toContain('{ source: "cycle" }');
    expect(jobs).not.toContain("runJahatDiscoveryAll");
  });
});
