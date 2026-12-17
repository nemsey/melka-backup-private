/**
 * DIR-TOKEN-EXTRACT-001 — حکم مالک ۱۴۰۵/۰۹/۲۵
 * «اطلاعات مالک در فهرست آگهی و اطلاعات درخواست در فهرست درخواست تمام دپارتمانها
 *  استخراج و در فهرست‌ها ثبت گردد» + بخش «توکن سامانه‌ها» (نخستین بخش تنظیمات)
 * ---------------------------------------------------------------------------
 * گاردهای رگرسیون:
 *   اولاً — رجیستری احراز: مسیرهای sendOtp/login/refresh هر سه سامانه (v2/v1)
 *   ثانیاً — اتصال‌دهندهٔ توکن: بدنهٔ ارسال OTP · ورود · ذخیرهٔ «هر سه توکن»
 *            (نقص جریان قبلی: refreshToken ذخیره نمی‌شد)
 *   سومیاً — موتور کشف: مسیر مستقیم توکن خزانه (بدون مرورگر) · چرخش با
 *            refreshToken روی خاستگاه پلتفرم · صداقت ۴۰۲ (اشتراک) ·
 *            مرورگر دیگر خزانه را با حدس هیوریستی پاک نمی‌کند
 *   رابعاً — روت «توکن سامانه‌ها»: وضعیت پنج سامانه + عملیات request-otp/verify/discover
 *   پنجمیاً — UI: بخش «توکن سامانه‌ها» نخستین بخش تنظیمات است و پنج کارت دارد
 *            (ARM/PM = کدپرسنلی+کدپیامکی · AZM/KSH/RLM = موبایل+کدپیامکی)
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const DISCOVERY = read("src/lib/integrations/jahat/owner-discovery.ts");
const DEPT_CONNECT = read("src/lib/integrations/jahat/dept-token-connect.ts");
const ROUTE = read("src/app/api/settings/system-tokens/route.ts");
const SETTINGS_PAGE = read("src/core/tiles/tiles/settings/SettingsPage.tsx");
const SECTION = read("src/core/tiles/tiles/settings/SystemTokensSection.tsx");

/* ═══════════════ اولاً — رجیستری مسیرهای احراز (کشف زندهٔ باندل پنل‌ها) ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · اولاً — مسیرهای احراز دپارتمان‌ها", () => {
  test("۱-۱) کلانشهر/رویال‌ملک (v2): sms/sendOTP · user/login · چرخش با refresh_token", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    for (const key of ["kalanshahr", "royalmelk"] as const) {
      const d = JAHAT_DEPARTMENTS[key];
      expect(d.auth?.sendOtp).toBe("/api/v1/sms/sendOTP");
      expect(d.auth?.login).toBe("/api/v1/user/login");
      expect(d.auth?.refresh).toBe("/api/v1/user/requestNewAccessTokenWithRefreshToken");
    }
  });

  test("۱-۲) آذرملک (v1 iam): مسیرهای IAM سایت خودش", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const d = JAHAT_DEPARTMENTS.azarmelk;
    expect(d.auth?.sendOtp).toBe("/api/v1/client/iam/auth/sendOTP");
    expect(d.auth?.login).toBe("/api/v1/client/iam/auth/login");
    expect(d.auth?.refresh).toBe("/api/v1/client/iam/requestNewAccessTokenWithRefreshToken");
    // پنل دادهٔ آذرملک = خودِ سایت (نه پلتفرم مادر)
    expect(d.panelWebsite).toBe("https://azarmelk.com");
  });
});

/* ═══════════════ ثانیاً — اتصال‌دهندهٔ توکن (بدنه‌ها + هر سه توکن در خزانه) ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · ثانیاً — اتصال‌دهندهٔ توکن سامانه‌ها", () => {
  test("۲-۱) بدنهٔ ارسال OTP عین فرم پنل‌ها: {phoneNumber, sendOTP:true}", () => {
    expect(DEPT_CONNECT).toContain("phoneNumber: phone, sendOTP: true");
  });

  test("۲-۲) ورود v2 با {phoneNumber, code} و v1 با {phoneNumber, otp} (+ نام جایگزین در ۴۰۰)", () => {
    expect(DEPT_CONNECT).toContain("otp: code");
    expect(DEPT_CONNECT).toContain("code }");
    // کشف زندهٔ نام فیلد: ۴۰۰ اعتبارسنجی → نام جایگزین
    expect(DEPT_CONNECT).toContain("if (res.status !== 400) break;");
  });

  test("۲-۳) هر سه توکن (token/accessToken/refreshToken) در خزانه ذخیره می‌شوند — نقص جریان قبلی رفع شد", () => {
    expect(DEPT_CONNECT).toContain("data.accessToken ?? data.token");
    expect(DEPT_CONNECT).toContain("const refreshToken = data.refreshToken ?? null");
    // localStorage خزانه: accessToken + token + refreshToken (هر سه)
    expect(DEPT_CONNECT).toMatch(/localStorage:\s*\{\s*accessToken,/);
    expect(DEPT_CONNECT).toContain("...(refreshToken ? { refreshToken } : {})");
  });

  test("۲-۴) افق سشن = انقضای refreshToken (~۳۰ روز) نه ۵۰ دقیقه", () => {
    expect(DEPT_CONNECT).toContain("jwtExpMs(refreshToken)");
  });

  test("۲-۵) وضعیت صادقانه: connected | expired | disconnected + hasRefreshToken", async () => {
    const mod = await import("@/lib/integrations/jahat/dept-token-connect");
    expect(mod.requestDeptOtp).toBeDefined();
    expect(mod.verifyDeptOtp).toBeDefined();
    expect(mod.readDeptTokenStatuses).toBeDefined();
    // شمارهٔ نامعتبر → پیام بومی بدون تماس شبکه
    const bad = await mod.requestDeptOtp("kalanshahr", "12345");
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe("INVALID_PHONE");
    const badVerify = await mod.verifyDeptOtp("royalmelk", "09121234567", "12");
    expect(badVerify.ok).toBe(false);
    expect(badVerify.code).toBe("INVALID_OTP");
  });
});

/* ═══════════════ سومیاً — موتور کشف: زنجیرهٔ توکن خزانه + صداقت ۴۰۲ ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · سومیاً — موتور کشف (Vault Token Chain)", () => {
  test("۳-۱) مسیر صفر: توکن خزانه → نشست مستقیم REST (بدون مرورگر)", () => {
    expect(DISCOVERY).toContain("vaultDirectSession");
    expect(DISCOVERY).toContain('via: "vault-session"');
    // مسیر صفر پیش از تزریق مرورگر می‌آید (نخستین فراخوانیِ واقعی، نه اشارهٔ کامنتی)
    const firstDirect = DISCOVERY.indexOf("const direct = await vaultDirectSession(db, dept);");
    const firstBrowser = DISCOVERY.indexOf("const browse = await jahatHeadlessWithMotherSession(dept, stored);");
    expect(firstDirect).toBeGreaterThan(-1);
    expect(firstBrowser).toBeGreaterThan(-1);
    expect(firstDirect).toBeLessThan(firstBrowser);
  });

  test("۳-۲) چرخش با refreshToken — بدنهٔ {refresh_token} عین باندل پنل‌ها", () => {
    expect(DISCOVERY).toContain("refreshVaultTokens");
    expect(DISCOVERY).toContain("{ refresh_token: refreshToken }");
    expect(DISCOVERY).toContain("requestNewAccessTokenWithRefreshToken");
  });

  test("۳-۳) خاستگاه پلتفرم: سشن app.jahatcrm.ir روی همان پلتفرم تمدید/پروب می‌شود", () => {
    expect(DISCOVERY).toContain("platformOriginBase");
    expect(DISCOVERY).toContain("apiBaseOverride");
    // تمدید: نخست مسیر خود دپارتمان، سپس مسیر v2 پلتفرم
    expect(DISCOVERY).toContain("base: platformBase, route: \"/api/v1/user/requestNewAccessTokenWithRefreshToken\"");
    // پروب: خاستگاه سشن مقدم بر apiBase دپارتمان
    expect(DISCOVERY).toContain("sess.session.apiBaseOverride ?? dept.apiBase");
  });

  test("۳-۴) صداقت ۴۰۲: state اختصاصی subscription_required + پیام بومی سامانه", () => {
    expect(DISCOVERY).toContain('"subscription_required"');
    expect(DISCOVERY).toContain("402");
    // کاندیدهای پلتفرمی: سشن خاستگاه پلتفرمی = لهجهٔ v2
    expect(DISCOVERY).toContain("platformDialect || dept.dialect === \"v2-public\" ? OWNER_ENDPOINT_CANDIDATES_V2");
  });

  test("۳-۵) مرورگر دیگر خزانه را با حدس هیوریستی پاک نمی‌کند (شاهد: حذف سشن معتبر کلانشهر)", () => {
    // clearMotherSession دیگر در مسیر مرورگرِ سشن‌تزریق صدا زده نمی‌شود
    const browserBlock = DISCOVERY.slice(
      DISCOVERY.indexOf("jahatHeadlessWithMotherSession(dept, stored)"),
      DISCOVERY.indexOf("const cred = readDeptCredentials(dept.key);"),
    );
    expect(browserBlock).not.toContain("clearMotherSession");
  });

  test("۳-۶) پیام اقدام‌پذیر برای توکن ردشده: اتصال مجدد از «توکن سامانه‌ها»", () => {
    expect(DISCOVERY).toContain("از بخش «توکن سامانه‌ها» در تنظیمات با «موبایل + کد پیامکی» دوباره متصل کنید");
  });

  test("۳-۷) کاندیدهای درخواست آذرملک: مسیر شاهد‌دار v1 + clientEstateRequest v2 (پلتفرم)", () => {
    expect(DISCOVERY).toContain('"/api/v1/admin/estate/getRequestList"');
    expect(DISCOVERY).toContain('"/api/v1/clientEstateRequest/getList"');
  });
});

/* ═══════════════ رابعاً — روت «توکن سامانه‌ها» ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · رابعاً — روت /api/settings/system-tokens", () => {
  test("۴-۱) GET: وضعیت پنج سامانه (jahat + tabriz ARM/PM) بدون تماس شبکه", () => {
    expect(ROUTE).toContain("readDeptTokenStatuses()");
    expect(ROUTE).toContain("guard.armTokens");
    expect(ROUTE).toContain("getPmConnection()");
    expect(ROUTE).toContain("readTabrizMotherStatus()");
    expect(ROUTE).toContain("readDeptDiscoveryState(");
    // P2-03 — خلوص روت: هیچ import مستقیم DB/Prisma در فایل روت
    expect(ROUTE).not.toContain('from "@/lib/db"');
    expect(ROUTE).not.toContain('@prisma/client');
  });

  test("۴-۲) POST: عملیات request-otp | verify | discover — فقط مالک (SEC-6)", () => {
    expect(ROUTE).toContain('requireRole(request, "OWNER"');
    expect(ROUTE).toContain('body.action === "request-otp"');
    expect(ROUTE).toContain('body.action === "verify"');
    expect(ROUTE).toContain('body.action === "discover"');
  });

  test("۴-۳) پس از verify موفق، کشف همان دپارتمان fire-and-forget آغاز می‌شود", () => {
    expect(ROUTE).toContain("runJahatOwnerDiscovery(null, deptKey, { source: \"manual\" })");
  });

  test("۴-۴) سامانه‌های مجاز: kalanshahr | royalmelk | azarmelk (ARM/PM روت خودشان)", () => {
    expect(ROUTE).toContain("kalanshahr | royalmelk | azarmelk");
  });
});

/* ═══════════════ پنجمیاً — UI: نخستین بخش تنظیمات + پنج کارت ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · پنجمیاً — بخش «توکن سامانه‌ها» در تنظیمات", () => {
  test("۵-۱) نخستین بخش تنظیمات است (نکتهٔ ۱ حکم) — پیش از «اتصال به ملک تبریز»", () => {
    const idxTokens = SETTINGS_PAGE.indexOf("<SystemTokensSection />");
    const idxTabriz = SETTINGS_PAGE.indexOf("<MelkTabrizConnectionSection />");
    const idxDepartments = SETTINGS_PAGE.indexOf("<DepartmentsSection />");
    expect(idxTokens).toBeGreaterThan(-1);
    expect(idxTokens).toBeLessThan(idxTabriz);
    expect(idxTabriz).toBeLessThan(idxDepartments);
  });

  test("۵-۲) شش کارت: ARM/PM = «کدپرسنلی + کد پیامکی» · KSH/RLM/AZM = «موبایل + کد پیامکی» · MKT = «یوزر + پسورد»", () => {
    expect(SECTION).toContain("کدپرسنلی + کد پیامکی");
    expect(SECTION).toContain("موبایل + کد پیامکی");
    // ARM/PM از روت‌های موجود خودشان
    expect(SECTION).toContain('"/api/arm/connection"');
    expect(SECTION).toContain('"/api/pm/connection"');
    // KSH/RLM/AZM/MKT از روت تازهٔ system-tokens
    expect(SECTION).toContain('"/api/settings/system-tokens"');
    // DIR-MKT-EXPAND-002 · گام چهارم — عنوان کارت‌ها اختصاری است (نام کامل در hint/تولتیپ)
    expect(SECTION).toContain('fa: "KSH"');
    expect(SECTION).toContain('fa: "RLM"');
    expect(SECTION).toContain('fa: "AZM"');
    // DIR-MKT-EXPAND-002 · گام سوم — کارت ملکتون (MKT — یوزر + پسورد)
    expect(SECTION).toContain("MKT");
    expect(SECTION).toContain("connect-mkt");
    expect(SECTION).toContain("نام کاربری ملکتون");
  });

  test("۵-۳) وضعیت صادقانهٔ هر کارت: متصل | منقضی | متصل نیست + هشدار اشتراک (۴۰۲)", () => {
    expect(SECTION).toContain("متصل");
    expect(SECTION).toContain("منقضی — اتصال مجدد");
    expect(SECTION).toContain("متصل نیست");
    expect(SECTION).toContain("subscription_required");
    expect(SECTION).toContain("اشتراک سامانهٔ آذرملک");
  });

  test("۵-۴) ARM با کد پرسنلی + verify (otp) و PM با (code) — عین قرارداد روت‌ها", () => {
    expect(SECTION).toContain('personnelCode, otp: code');
    expect(SECTION).toContain('personnelCode, code');
  });
});

/* ═══════════════ ششمیاً — سازگاری زنجیرهٔ قدیمی (پیش‌نیازها پابرجا) ═══════════════ */

describe("DIR-TOKEN-EXTRACT-001 · ششمیاً — سازگاری زنجیرهٔ قبلی", () => {
  test("۶-۱) تجزیه‌گر رجیستری مالک و نگاشت درخواست دست‌نخورده‌اند", () => {
    expect(DISCOVERY).toContain("parseOwnerRegistryRows");
    expect(DISCOVERY).toContain("mapDiscoveredRequestRow");
    expect(DISCOVERY).toContain("upsertArmBulk");
  });

  test("۶-۲) مسیرهای قبلی (env-token · REST با موبایل/رمز · بوت‌استرپ مرورگر) پابرجایند", () => {
    expect(DISCOVERY).toContain('via: "env-token"');
    expect(DISCOVERY).toContain("LOGIN_ROUTES.v2");
    expect(DISCOVERY).toContain("jahatHeadlessLogin(dept, cred.phone, cred.password)");
  });
});

/* ═══════ هفتمیاً — چرخهٔ تمدید: قانون عدم‌پاک‌سازی مخرب + تمدید REST-اول ═══════ */

describe("DIR-TOKEN-EXTRACT-001 · هفتمیاً — چرخهٔ تمدید سشن (session-renewal)", () => {
  test("۷-۱) تمدید REST-اول: زنجیرهٔ رسمی refreshToken پیش از مرورگر", () => {
    const RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
    const idxRest = RENEWAL.indexOf("refreshVaultSessionTokens");
    const idxBrowser = RENEWAL.indexOf("jahatHeadlessWithMotherSession(target, stored)");
    expect(idxRest).toBeGreaterThan(-1);
    expect(idxBrowser).toBeGreaterThan(idxRest);
  });

  test("۷-۲) قانون عدم‌پاک‌سازی مخرب: چرخهٔ تمدید دیگر خزانه را با حدس مرورگر پاک نمی‌کند (شاهد: دو سشن معتبر پاک و بازیابی شدند)", () => {
    const RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
    expect(RENEWAL).not.toContain("clearMotherSession(db, key)");
    expect(RENEWAL).toContain("عدم‌پاک‌سازی مخرب");
  });

  test("۷-۳) تمدید عمومی: refreshVaultSessionTokens از موتور کشف صادر می‌شود (تک‌منبع حقیقت)", () => {
    const RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
    expect(RENEWAL).toContain('import("./owner-discovery")');
    expect(DISCOVERY).toContain("export async function refreshVaultSessionTokens");
  });

  test("۷-۴) بازیابی شواهد حادثه: سشن‌های پاک‌شده از پشتیبان چرخشی بازگشتند (خزانهٔ زندهٔ چهار گره)", () => {
    const RESTORE = read("scripts/restore-destroyed-sessions.ts");
    expect(RESTORE).toContain("azarmelk");
    expect(RESTORE).toContain("kalanshahr");
    expect(RESTORE).toContain("rolling");
  });
});
