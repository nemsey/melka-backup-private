/**
 * DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — گارد رگرسیون حکم شورا ۱۴۰۵/۱۰/۰۳
 * ---------------------------------------------------------------------------
 *   اولاً — موبایل کارشناسان دپارتمان‌ها (کلانشهر · آذرملک · رویال ملک) زیر نام
 *           آنان در فهرست آگهی (M1) و فهرست درخواست (M2) از دیتابیس ملکا
 *   ثانیاً — «ارکستراتور سشن حاکمیتی» (Mother Session Injection):
 *     ۱. خزانه سشن مادر (Session Vault): Cookies + LocalStorage مالک —
 *        AES-256-GCM (همان خزانهٔ ملکا) — نه رمز عبور
 *     ۲. تزریق سشن به Context مرورگر (بدون تایپ رمز) + شکار Network Interception
 *     ۳. بوت‌استرپ خودکار سشن پس از نخستین ورود + پاک‌سازی سشن ردشده
 *     ۴. صفر فرم در UI (کارت وضعیت فقط شفافیت)
 * صداقت (قانون ۱۶): سشن ردشده = session_expired صادقانه؛ غیبت مرورگر =
 * headless_unavailable صادقانه؛ هیچ سشن/عدد جعلی ساخته نمی‌شود.
 */

import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const LISTINGS_ROUTE = read("src/app/api/crm/arm-catalog/listings/route.ts");
const REQUESTS_ROUTE = read("src/app/api/crm/arm-catalog/requests/route.ts");
const VAULT = read("src/lib/integrations/jahat/session-vault.ts");
const ENGINE = read("src/lib/integrations/jahat/owner-discovery.ts");
const HEADLESS_ENGINE = read("src/lib/integrations/jahat/headless-jahat.ts");
const SETTINGS_DEPT = read("src/core/tiles/tiles/settings/DepartmentsSection.tsx");
const SCHEMA = read("prisma/schema.prisma");

/* ═══════════════════ اولاً — موبایل کارشناسان دپارتمان‌ها ═══════════════════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · اولاً — موبایل کارشناس زیر نام در فهرست‌ها", () => {
  test("۱-۱) شاخص مشترک — تطبیق دقیق + نرمال‌شده + اولویت رجیستری نخست", async () => {
    const { buildExpertMobileIndex, expertMobileFor, normalizeExpertName } = await import("@/lib/experts/expert-mobile-index");
    // رجیستری PM (تبریزی) + رجیستری M4 (کارشناسان دپارتمان‌ها)
    const index = buildExpertMobileIndex(
      [
        { fullName: "کارشناس تبریزی", mobile: "09141112233" },
        { fullName: "کارشناس همساز", mobile: "09129998877" }, // رجیستری نخست — اولویت
      ],
      [
        { fullName: "کارشناس همساز", mobile: "09150000000" }, // رجیستری دوم — رد (اولویت نخست)
        { fullName: "علیرضا  آقائی", mobile: "09144367127" }, // فاصلهٔ دوگانه — واقعی رجیستری KSH
        { fullName: null, mobile: "09120000000" }, // نام تهی — رد صادقانه
        { fullName: "بدون موبایل", mobile: null },
      ],
    );
    expect(expertMobileFor(index, "کارشناس تبریزی")).toBe("09141112233");
    expect(expertMobileFor(index, "کارشناس همساز")).toBe("09129998877"); // اولویت رجیستری نخست
    // تطبیق نرمال‌شده: نام ردیف با فاصلهٔ دوگانه/نیم‌فاصله/ي-ک عربی
    expect(expertMobileFor(index, "علیرضا آقائی")).toBe("09144367127");
    expect(expertMobileFor(index, "علیرضا‌ آقائی")).toBe("09144367127");
    expect(expertMobileFor(index, null)).toBeNull();
    expect(expertMobileFor(index, "نام‌ثبت‌نشده")).toBeNull();
    // نرمال‌سازی: فاصله‌ها + ي/ك + نیم‌فاصله
    expect(normalizeExpertName("علیرضا  آقائی")).toBe("علیرضا آقائی");
    expect(normalizeExpertName("سيد علي كريمي")).toBe("سید علی کریمی");
  });

  test("۱-۲) روت فهرست آگهی (M1) — دو رجیستری ExpertRecord + ExpertProfile تغذیه می‌شوند", () => {
    expect(LISTINGS_ROUTE).toContain("buildExpertMobileIndex");
    expect(LISTINGS_ROUTE).toContain("listExpertProfiles({})");
    // DIR-MKT-EXPERT-RESOLVE-001 — موبایل روی نام حل‌شدهٔ کارشناس (شناسهٔ خام MKT → نام)
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شاخص تفکیک‌شده بر پایهٔ tenant (هم‌نامی ≠ هم‌شخص)
    expect(LISTINGS_ROUTE).toContain("expertMobileFor(mobileIndexOf(tenantKey), expertName)");
    expect(LISTINGS_ROUTE).not.toContain("mobileByExpert.get(r.realtorName)");
  });

  test("۱-۳) روت فهرست درخواست (M2) — همان شاخص مشترک (منبع یگانهٔ منطق)", () => {
    expect(REQUESTS_ROUTE).toContain("buildExpertMobileIndex");
    // DIR-MKT-EXPERT-RESOLVE-001 — همان شاخص، روی نام حل‌شدهٔ کارشناس MKT
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شاخص تفکیک‌شده بر پایهٔ tenant (هم‌نامی ≠ هم‌شخص)
    expect(REQUESTS_ROUTE).toContain("expertMobileFor(mobileIndexOf(tenantKey), expertName)");
    expect(REQUESTS_ROUTE).not.toContain("mobileByExpert.get(r.actorName)");
  });

  test("۱-۴) UI فهرست‌ها — موبایل زیر نام با لینک tel پابرجاست", () => {
    const m1 = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    expect(m1).toContain("r.realtorMobile");
    expect(m1).toContain("تماس با کارشناس");
    expect(m2).toContain("r.actorMobile");
    expect(m2).toContain("تماس با کارشناس");
  });
});

/* ═══════════════════ ثانیاً/۱ — خزانه سشن مادر (Session Vault) ═══════════════════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · ثانیاً/۱ — خزانه سشن مادر AES-256-GCM", () => {
  test("۲-۱) معماری خزانه — AES-256-GCM عین خزانهٔ ملکا + هرگز متن ساده", () => {
    expect(VAULT).toContain("encryptSecret");
    expect(VAULT).toContain("decryptSecret");
    expect(VAULT).toContain("AES-256-GCM");
    expect(VAULT).toContain("cookies");
    expect(VAULT).toContain("localStorage");
    expect(SCHEMA).toContain("model DepartmentSession");
    expect(SCHEMA).toContain('department  String   @unique');
    expect(SCHEMA).toContain("payloadEnc");
  });

  test("۲-۲) رفتاری — ذخیره/خواندن/پاک‌سازی سشن مادر + رمزنگاری در حد فاصله", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient();
    const { storeMotherSession, readMotherSession, clearMotherSession, readMotherSessionStatus } =
      await import("@/lib/integrations/jahat/session-vault");

    await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
    const material = {
      cookies: [
        { name: "jahat_session", value: "owner-cookie-1", domain: ".kalanshahr.com", path: "/", expires: -1, httpOnly: true, secure: true },
      ],
      localStorage: { accessToken: "ksh-mother-jwt-1" },
      token: "ksh-mother-jwt-1",
      obtainedAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000,
      via: "headless-login" as const,
    };
    const stored = await storeMotherSession(db, "kalanshahr", material);
    expect(stored).toBe(true);

    // در حد فاصله: بار خزانه رمز است — متن ساده (JWT/کوکی) نباید ظاهر شود
    const row = await db.departmentSession.findUnique({ where: { department: "kalanshahr" } });
    expect(row).not.toBeNull();
    expect(row!.payloadEnc).not.toContain("ksh-mother-jwt-1");
    expect(row!.payloadEnc).not.toContain("owner-cookie-1");
    expect(row!.via).toBe("headless-login");

    // خواندن: رمزگشایی کامل و دقیق
    const readBack = await readMotherSession(db, "kalanshahr");
    expect(readBack).not.toBeNull();
    expect(readBack!.token).toBe("ksh-mother-jwt-1");
    expect(readBack!.cookies[0].name).toBe("jahat_session");
    expect(readBack!.cookies[0].value).toBe("owner-cookie-1");
    expect(readBack!.localStorage.accessToken).toBe("ksh-mother-jwt-1");
    expect(readBack!.via).toBe("headless-login");

    // بار مخدوش = null صادقانه (GCM integrity)
    await db.departmentSession.update({ where: { department: "kalanshahr" }, data: { payloadEnc: row!.payloadEnc.slice(0, -4) + "AAAA" } });
    expect(await readMotherSession(db, "kalanshahr")).toBeNull();

    // وضعیت خزانه (بدون رمزگشایی بار)
    await clearMotherSession(db, "kalanshahr");
    const status = await readMotherSessionStatus(db, ["kalanshahr", "royalmelk"]);
    expect(status.find((s) => s.key === "kalanshahr")?.present).toBe(false);
    expect(status.find((s) => s.key === "royalmelk")?.present).toBe(false);

    // پاک‌سازی تست (قانون ۲۰)
    await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
    await db.$disconnect?.();
  });
});

/* ═══════ ثانیاً/۲ — تزریق سشن مادر به Context مرورگر (بدون تایپ رمز) ═══════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · ثانیاً/۲ — Mother Session Injection", () => {
  test("۳-۱) موتور تزریق — Context Injection + Network Interception در کد", () => {
    expect(HEADLESS_ENGINE).toContain("jahatHeadlessWithMotherSession");
    expect(HEADLESS_ENGINE).toContain("addCookies");
    expect(HEADLESS_ENGINE).toContain("addInitScript");
    expect(HEADLESS_ENGINE).toContain("harvestResponse");
    expect(HEADLESS_ENGINE).toContain('"response"');
    expect(HEADLESS_ENGINE).toContain("/api/v1/user/owner/getList");
    expect(HEADLESS_ENGINE).toContain('"session_expired"');
    expect(HEADLESS_ENGINE).toContain('"headless_unavailable"');
    // بوت‌استرپ سشن کامل برمی‌گرداند (کوکی + localStorage + توکن)
    expect(HEADLESS_ENGINE).toContain("via: \"headless-login\"");
  });

  test("۳-۲) رفتاری — Chromium سرکش → headless_unavailable صادقانه", async () => {
    const { jahatHeadlessWithMotherSessionWith } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const res = await jahatHeadlessWithMotherSessionWith(
      JAHAT_DEPARTMENTS.kalanshahr,
      { cookies: [], localStorage: {}, token: "t-1", obtainedAt: Date.now(), expiresAt: Date.now() + 60_000, via: "owner-bootstrap" },
      { launch: async () => { throw new Error("browser binary missing"); } } as never,
    );
    expect(res.ok).toBe(false);
    expect((res as { state: string }).state).toBe("headless_unavailable");
    expect((res as { detail: string }).detail).toContain("browser binary missing");
  });

  test("۳-۳) رفتاری — Chromium مهربان: تزریق کوکی + localStorage → شکار مالک/متقاضی از شبکه", async () => {
    const { jahatHeadlessWithMotherSessionWith } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const dept = JAHAT_DEPARTMENTS.kalanshahr;

    const networkResponses: Array<{ url: string; payload: unknown }> = [
      { url: "https://api.kalanshahr.com/api/v1/user/owner/getList", payload: { data: [{ estateCode: 1805, ownerName: "مالک سشن‌تزریق", ownerMobile: "09141112233" }] } },
      { url: "https://api.kalanshahr.com/api/v1/account/request/list", payload: { data: [{ requestCode: 901, customerName: "متقاضی سشن‌تزریق", customerMobile: "09122223344" }] } },
    ];
    const handlers: Array<(res: { url: () => string; json: () => Promise<unknown> }) => void> = [];
    let emitted = false;
    const emit = () => {
      for (const h of handlers) for (const r of networkResponses) h({ url: () => r.url, json: () => Promise.resolve(r.payload) });
    };
    const addCookiesCalls: unknown[][] = [];
    const initScripts: unknown[] = [];
    const page = {
      on: (ev: string, fn: (res: { url: () => string; json: () => Promise<unknown> }) => void) => { if (ev === "response") handlers.push(fn); },
      goto: async () => { if (!emitted) { emitted = true; emit(); } return undefined; },
      waitForLoadState: async () => undefined,
      evaluate: async (fn: unknown, arg?: unknown) => {
        // localStorage عکس — شبیه پنل واقعی (توکن تزریق‌شده بازخوانی می‌شود)
        const entries = arg as [string, string][] | undefined;
        if (Array.isArray(entries)) return "ksh-mother-jwt-1";
        return JSON.stringify({ accessToken: "ksh-mother-jwt-1" });
      },
      url: () => "https://kalanshahr.com/user-panel/requests",
    };
    const context = {
      newPage: async () => page,
      cookies: async () => [{ name: "jahat_session", value: "owner-cookie-1", domain: ".kalanshahr.com", path: "/", expires: -1, httpOnly: true, secure: true }],
      addCookies: async (c: unknown[]) => { addCookiesCalls.push(c); },
      addInitScript: async (script: unknown, arg?: unknown) => { initScripts.push([script, arg]); },
    };
    const chromium = { launch: async () => ({ newContext: async () => context, close: async () => undefined }) };

    const material = {
      cookies: [{ name: "jahat_session", value: "owner-cookie-1", domain: ".kalanshahr.com", path: "/", expires: -1, httpOnly: true, secure: true }],
      localStorage: { accessToken: "ksh-mother-jwt-1" },
      token: "ksh-mother-jwt-1",
      obtainedAt: Date.now(),
      expiresAt: Date.now() + 60 * 60 * 1000,
      via: "owner-bootstrap" as const,
    };
    const res = await jahatHeadlessWithMotherSessionWith(dept, material, chromium as never);
    await new Promise((r) => setTimeout(r, 20)); // فلش میکروتسک‌های شکار

    expect(res.ok).toBe(true);
    // تزریق: کوکی‌های مالک مستقیم به Context رفتند
    expect(addCookiesCalls).toHaveLength(1);
    expect((addCookiesCalls[0] as Array<{ name: string }>)[0].name).toBe("jahat_session");
    // تزریق: localStorage سشن پیش از اسکریپت‌های پنل ثبت شد
    expect(initScripts.length).toBeGreaterThanOrEqual(1);
    // شکار شبکه: ردیف مالک (M1) + ردیف متقاضی (M2)
    const ok = res as { captured: { ownerRows: unknown[]; requestRows: unknown[] }; refreshed: { token: string; cookies: Array<{ name: string }> } };
    expect(ok.captured.ownerRows).toHaveLength(1);
    expect(ok.captured.requestRows).toHaveLength(1);
    expect((ok.captured.ownerRows[0] as Record<string, unknown>).ownerName).toBe("مالک سشن‌تزریق");
    // سشن تازه (چرخش) برای خزانه برگشت
    expect(ok.refreshed.token).toBe("ksh-mother-jwt-1");
    expect(ok.refreshed.cookies[0].name).toBe("jahat_session");
  });

  test("۳-۴) رفتاری — سشن ردشده (۴۰۱ پاسخ داده/هدایت به ورود) = session_expired صادقانه", async () => {
    const { jahatHeadlessWithMotherSessionWith } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const dept = JAHAT_DEPARTMENTS.azarmelk;

    const handlers: Array<(res: { url: () => string; json: () => Promise<unknown>; status: () => number }) => void> = [];
    const page = {
      on: (ev: string, fn: (res: never) => void) => { if (ev === "response") handlers.push(fn as never); },
      goto: async () => {
        // سشن تزریق‌شده رد شد: ۴۰۱ روی اندپوینت دادهٔ داخلی
        for (const h of handlers) {
          h({ url: () => "https://api.azarmelk.com/api/v1/user/owner/getList", json: () => Promise.resolve({}), status: () => 401 } as never);
        }
        return undefined;
      },
      waitForLoadState: async () => undefined,
      evaluate: async () => null, // توکن هم در پنل بازنگشت (نشست پذیرفته نشد)
      url: () => "https://azarmelk.com/login", // هدایت به صفحهٔ ورود
    };
    const context = { newPage: async () => page, cookies: async () => [], addCookies: async () => undefined, addInitScript: async () => undefined };
    const chromium = { launch: async () => ({ newContext: async () => context, close: async () => undefined }) };

    const res = await jahatHeadlessWithMotherSessionWith(
      dept,
      { cookies: [{ name: "s", value: "v", domain: ".azarmelk.com", path: "/", expires: -1, httpOnly: false, secure: false }], localStorage: {}, token: "old", obtainedAt: Date.now(), expiresAt: Date.now() + 60_000, via: "owner-bootstrap" },
      chromium as never,
    );
    expect(res.ok).toBe(false);
    expect((res as { state: string }).state).toBe("session_expired");
    expect((res as { detail: string }).detail).toContain("AZM"); // گام چهارم DIR-MKT-EXPAND-002: پیام با اختصار
  });
});

/* ═══════ ثانیاً/۳ — ارکستراتور در دروازهٔ کشف (owner-discovery) ═══════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · ثانیاً/۳ — ارکستراتور سشن حاکمیتی", () => {
  test("۴-۱) چرخهٔ سشن — مسیر نخست: خزانه سشن مادر → تزریق مرورگر", () => {
    expect(ENGINE).toContain("readMotherSession(db, dept.key)");
    expect(ENGINE).toContain("jahatHeadlessWithMotherSession");
    expect(ENGINE).toContain('"vault-session"');
    expect(ENGINE).toContain('via: "vault-session"');
    // سشن تازه (چرخش) به خزانه بازمی‌گردد
    expect(ENGINE).toContain("storeMotherSession(db, dept.key, browse.refreshed)");
  });

  test("۴-۲) بوت‌استرپ خودکار — ورود موفق مرورگی سشن کامل را در خزانه ذخیره می‌کند", () => {
    expect(ENGINE).toContain("storeMotherSession(db, dept.key, headless.session)");
  });

  test("۴-۳) سشن ردشده = ادامه به مسیرهای بعدی — خزانه دیگر با حدس مرورگری پاک نمی‌شود (به‌روز DIR-TOKEN-EXTRACT-001)", () => {
    // مسیر مرورگر سشن‌تزریق دیگر خزانه را با حدس هیوریستی پاک نمی‌کند (شاهد
    // زنده: سشن معتبرِ تا ۳۰ روزهٔ کلانشهر با یک قضاوت اشتباه مرورگر پاک شده
    // بود). وضعیت منقضی/ردشده صادقانه در UI «توکن سامانه‌ها» دیده می‌شود و
    // پاک‌سازی فقط با ردِّ صریح REST/انقضای واقعی رخ می‌دهد.
    expect(ENGINE).toContain("headless_unavailable / session_expired / session_invalid → ادامه به مسیرهای بعدی");
    const browserBlock = ENGINE.slice(
      ENGINE.indexOf("jahatHeadlessWithMotherSession(dept, stored)"),
      ENGINE.indexOf("const cred = readDeptCredentials(dept.key);"),
    );
    expect(browserBlock).not.toContain("clearMotherSession");
  });

  test("۴-۴) جریان تحمل‌پذیر — دادهٔ شکارشده از تزریق سشن، حتی با REST ردشده ثبت می‌شود", () => {
    expect(ENGINE).toContain("ownerAuthErr");
    expect(ENGINE).toContain("requestAuthErr");
    expect(ENGINE).toContain('"browser-capture"');
    // صداقت: بدون شکار و بدون اعتبارنامه = همان خطای احراز صادقانه
    expect(ENGINE).toContain('"auth_required"');
    expect(ENGINE).toContain("MASTER_ACCESS_CODE");
  });

  test("۴-۵) نمای وضعیت — خزانه سشن مادر در پاسخ وضعیت (شفافیت بدون فرم)", () => {
    expect(ENGINE).toContain("hasMotherSession");
    expect(ENGINE).toContain("readMotherSessionStatus(db, [...JAHAT_DEPARTMENT_KEYS, \"tabriz\"])");
    expect(ENGINE).toContain('key: "tabriz"'); // DIR-ECOSYSTEM-FINAL: گرهٔ MTB در همان نمای وضعیت
  });
});

/* ═══════ ثانیاً/۴ — صفر فرم در UI (Frictionless حکم) ═══════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · ثانیاً/۴ — UI بدون فرم + شفافیت خزانه", () => {
  test("۵-۱) کارت تنظیمات — صفر فرم احراز + خط وضعیت خزانه سشن مادر", () => {
    expect(SETTINGS_DEPT).toContain("خزانه سشن مادر: فعال");
    expect(SETTINGS_DEPT).toContain("در انتظار نخستین بوت‌استرپ");
    expect(SETTINGS_DEPT).toContain("hasMotherSession");
    expect(SETTINGS_DEPT).not.toContain("<Input");
    expect(SETTINGS_DEPT).not.toContain('type="password"');
    expect(SETTINGS_DEPT).not.toContain('type="tel"');
  });

  test("۵-۲) اسناد خزانه — .env.example معماری سشن مادر را مستند می‌کند", () => {
    const envExample = read(".env.example");
    expect(envExample).toContain("خزانه سشن مادر");
    expect(envExample).toContain("AES-256");
    expect(envExample).toContain("MELK_TOKEN_KEY");
    expect(envExample).toContain("تزریق");
  });
});

/* ═══════ ثانیاً/۵ — اجرای کامل: تزریق واقعی سشن → ثبت M1/M2 در دیتابیس ═══════ */

describe("DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · ثانیاً/۵ — اجرای کامل ثبت با سشن تزریق‌شده", () => {
  const savedEnv: Record<string, string | undefined> = {};
  let db: import("@prisma/client").PrismaClient;
  let registryRestore: (() => void) | null = null;

  beforeAll(async () => {
    for (const k of ["MELK_DEPT_KSH_TOKEN", "MELK_DEPT_KSH_PHONE", "MELK_DEPT_KSH_PASSWORD"]) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    const { PrismaClient } = await import("@prisma/client");
    db = new PrismaClient();
    await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
    await db.requestRecord.deleteMany({ where: { requestCode: { in: ["KSH-901", "KSH-902"] } } });
    await db.syncJobState.deleteMany({ where: { jobId: "dept-disc-kalanshahr" } });
    await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
    // بذر: آگهی KSH-1805 (بدون اطلاعات مالک)
    await db.propertyRecord.create({
      data: { id: "dir-eco-1805", propertyCode: "KSH-1805", tenantId: "kalanshahr", title: "آگهی سشن مادر", status: null, ownerName: null },
    });
  });

  afterAll(async () => {
    registryRestore?.();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    // پاک‌سازی کامل رکوردهای تست (قانون ۲۰ — DB تست آلوده نمی‌ماند)
    await db.propertyRecord.deleteMany({ where: { propertyCode: "KSH-1805" } });
    await db.requestRecord.deleteMany({ where: { requestCode: { in: ["KSH-901", "KSH-902"] } } });
    await db.syncJobState.deleteMany({ where: { jobId: "dept-disc-kalanshahr" } });
    await db.departmentSession.deleteMany({ where: { department: "kalanshahr" } });
    const { clearJahatSession } = await import("@/lib/integrations/jahat/owner-discovery");
    clearJahatSession("kalanshahr");
    await db.$disconnect?.();
  });

  test("۶-۱) اجرای کامل با مرورگر واقعی + پنل محلی: خزانه → تزریق سشن → شکار شبکه → ثبت", async () => {
    // (پنل دپارتمان محلی same-origin — اندپوینت‌های داده فقط با «کوکی سشن مادر»
    // پاسخ می‌دهند؛ صفحات پنل XHRهای داخلی را شلیک می‌کنند تا Network
    // Interception موتور شکار کند. این آزمون عین حکم است: مرورگر با سشن
    // تزریق‌شده «دقیقاً مانند زمانی که مالک خودش لاگین کرده» وارد می‌شود.
    const panelHtml = `<!doctype html><html lang="fa"><body dir="rtl">پنل کاربر
<script>
fetch('/api/v1/user/owner/getList').then(r=>r.json()).then(d=>{document.body.dataset.o=JSON.stringify(d)}).catch(()=>{});
fetch('/api/v1/account/request/list').then(r=>r.json()).then(d=>{document.body.dataset.q=JSON.stringify(d)}).catch(()=>{});
</script></body></html>`;
    const server = Bun.serve({
      port: 0,
      fetch: (req) => {
        const url = new URL(req.url);
        const cookie = req.headers.get("cookie") ?? "";
        const authed = cookie.includes("jahat_session=owner-session-1");
        if (url.pathname === "/api/v1/user/owner/getList") {
          if (!authed) return new Response(JSON.stringify({ message: "دسترسی نامعتبر است" }), { status: 401 });
          return Response.json({ data: [{ estateCode: 1805, ownerName: "مالک سشن مادر", ownerMobile: "09141112233" }] });
        }
        if (url.pathname === "/api/v1/account/request/list") {
          if (!authed) return new Response(JSON.stringify({ message: "دسترسی نامعتبر است" }), { status: 401 });
          return Response.json({ data: [{ requestCode: 901, customerName: "متقاضی سشن مادر", customerMobile: "09122223344", updatedAt: "2026-12-13T08:00:00.000Z" }] });
        }
        return new Response(panelHtml, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    });
    const base = `http://127.0.0.1:${server.port}`;

    // رجیستری دپارتمان را موقتاً به پنل محلی اشاره می‌دهیم (بازیابی در afterAll)
    const { JAHAT_DEPARTMENTS, getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const original = { ...JAHAT_DEPARTMENTS.kalanshahr };
    (JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = {
      ...original,
      apiBase: base,
      website: base,
      // DIR-DEPT-OWNER-DEEP-001 — هدف مرورگری از panelWebsite ناوبری می‌کند؛
      // در تست هم باید به پنل محلی اشاره کند (وگرنه پنل واقعی از راه دور باز می‌شود).
      panelWebsite: base,
    };
    registryRestore = () => {
      (JAHAT_DEPARTMENTS as unknown as Record<string, unknown>).kalanshahr = original;
      server.stop(true);
    };

    // ۱) خزانه سشن مادر — سشن مرورگر مالک (مجوز یک‌بار در پس‌زمینه)
    const { storeMotherSession } = await import("@/lib/integrations/jahat/session-vault");
    const bootstrapped = await storeMotherSession(db, "kalanshahr", {
      cookies: [{ name: "jahat_session", value: "owner-session-1", domain: "127.0.0.1", path: "/", expires: -1, httpOnly: false, secure: false }],
      localStorage: { accessToken: "ksh-mother-jwt-1" },
      token: "ksh-mother-jwt-1",
      obtainedAt: Date.now(),
      expiresAt: Date.now() + 45 * 60 * 1000,
      via: "headless-login",
    });
    expect(bootstrapped).toBe(true);

    try {
      // ۲) اجرای کشف — مرورگر واقعی، سشن خزانه تزریق می‌شود (بدون تایپ رمز)
      const { runJahatOwnerDiscovery, clearJahatSession } = await import("@/lib/integrations/jahat/owner-discovery");
      clearJahatSession("kalanshahr");
      const stage = await runJahatOwnerDiscovery(db, "kalanshahr", { source: "manual" });

      // مرورگر در دسترس است؟ پنل واقعاً باز شد و داده ثبت شد (سنجش کامل حکم)
      if (stage.state === "headless_unavailable") {
        // محیط بدون باینری Chromium — صداقت قانون ۱۶ (بقیهٔ چرخه متوقف نمی‌شود)
        expect(stage.ran).toBe(true);
      } else {
        expect(stage.state).toBe("ok");
        expect(stage.ownerPatched).toBeGreaterThanOrEqual(1);
        expect(stage.requestWritten).toBeGreaterThanOrEqual(1);
        expect(stage.endpoint).toBeTruthy();
        // ثبت اطلاعات مالک (M1) با برچسب دپارتمان
        const prop = await db.propertyRecord.findUnique({ where: { propertyCode: "KSH-1805" } });
        expect(prop?.rawOwnerName).toBe("مالک سشن مادر");
        expect(prop?.rawOwnerMobile).toBe("09141112233");
        expect(prop?.rawSourceVersion).toBe("jahat-owner-discovery");
        // ثبت اطلاعات متقاضی (M2) با برچسب دپارتمان
        const req = await db.requestRecord.findUnique({ where: { requestCode: "KSH-901" } });
        expect(req?.tenantId).toBe("kalanshahr");
        expect(req?.customerName).toBe("متقاضی سشن مادر");
        expect(req?.customerMobile).toBe("09122223344");
      }
    } finally {
      registryRestore?.();
      registryRestore = null;
    }
    expect(getJahatDepartment("kalanshahr")!.apiBase).toContain("kalanshahr.com");
  }, 20_000); // DIR-DEPT-OWNER-DEEP-001 — سه صفحهٔ پنل + بوت Chromium؛ بودجهٔ واقعی مرورگر

  test("۶-۲) خط لولهٔ ثبت از دادهٔ شکارشده — عین موتور دروازه (M1 وصله + M2 upsert)", async () => {
    // عین همان نگاشت‌هایی که runJahatOwnerDiscovery برای ردیف‌های شکارشده اجرا می‌کند
    const { parseOwnerRegistryRows, mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { mergeNonNullUpdate } = await import("@/core/repositories/prisma/base");
    const { getRequestRepository } = await import("@/core/repositories");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const dept = JAHAT_DEPARTMENTS.kalanshahr;

    // دادهٔ شکارشده از Network Interception پنل (سشن تزریق‌شده)
    const capturedOwners = [{ estateCode: 1805, ownerName: "مالک سشن مادر", ownerMobile: "09141112233" }];
    const capturedRequests = [{ requestCode: 902, customerName: "متقاضی سشن مادر", customerMobile: "09122223344" }];

    // M1 — وصلهٔ غیرتهی با برچسب دپارتمان
    const owners = parseOwnerRegistryRows(capturedOwners);
    expect(owners).toHaveLength(1);
    for (const o of owners) {
      const patch = mergeNonNullUpdate({
        rawOwnerName: o.ownerName,
        rawOwnerMobile: o.ownerMobile,
        ownerMobile: o.ownerMobile,
        rawSourceVersion: "jahat-owner-discovery",
        extractedAt: new Date(),
        extractionBatchId: `disc-${dept.key}-${Date.now()}`,
      });
      await db.propertyRecord.update({ where: { propertyCode: `${dept.codePrefix}${o.estateCode}` }, data: patch as never });
    }
    const prop = await db.propertyRecord.findUnique({ where: { propertyCode: "KSH-1805" } });
    expect(prop?.rawOwnerName).toBe("مالک سشن مادر");
    expect(prop?.rawOwnerMobile).toBe("09141112233");
    expect(prop?.rawSourceVersion).toBe("jahat-owner-discovery");

    // M2 — upsert با برچسب دپارتمان (tenantId + source + پیشوند KSH-)
    const mapped = capturedRequests.map((r) => mapDiscoveredRequestRow(dept, r)).filter((r) => r !== null);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]!.requestCode).toBe("KSH-902");
    const written = await (getRequestRepository()).upsertArmBulk(mapped as never, { sourceRunId: `disc-${dept.key}-${Date.now()}` });
    expect(written.created + written.updated).toBeGreaterThan(0);
    const req = await db.requestRecord.findUnique({ where: { requestCode: "KSH-902" } });
    expect(req?.tenantId).toBe("kalanshahr");
    expect(req?.source).toBe("kalanshahr");
    expect(req?.customerName).toBe("متقاضی سشن مادر");
    expect(req?.customerMobile).toBe("09122223344");
  });

  test("۶-۳) نمای وضعیت — شمارش ثبت‌شده + وضعیت خزانه سشن مادر", async () => {
    const { readJahatDiscoveryStatus } = await import("@/lib/integrations/jahat/owner-discovery");
    const views = await readJahatDiscoveryStatus(db);
    const ksh = views.find((v) => v.key === "kalanshahr");
    expect(ksh).toBeDefined();
    expect(ksh!.ownerComplete).toBeGreaterThanOrEqual(1);
    expect(ksh!.customerComplete).toBeGreaterThanOrEqual(1);
    expect(typeof ksh!.hasMotherSession).toBe("boolean");
  });
});
