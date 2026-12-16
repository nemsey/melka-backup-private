/**
 * DIR-DEPT-OWNER-DEEP-001 — حکم شورا ۱۴۰۵/۰۹/۲۴ «کشف فراکامل سامانه‌های KSH/RLM/AZM»
 * ---------------------------------------------------------------------------
 * گاردهای رگرسیون:
 *   اولاً — رجیستری دپارتمان‌ها: پنل‌های واقعی (panel.kalanshahr/royalmelk + app.jahatcrm)
 *   ثانیاً — الگوهای شکار مرورگری: اندپوینت‌های تاییدشدهٔ مالک/درخواست (v1+v2)
 *   ثالثاً — کاندیدهای کشف REST: بر اساس لهجه (v1 آذرملک ← admin/owner/getList ·
 *            v2 ← user/owner/getList + clientEstateRequest/getList)
 *   رابعاً — تجزیهٔ دفاعی رجیستری مالک: سه شکل ردیف (آگهی‌محور · مالک‌محور با
 *            آگهی‌های تودرتو · getEstateList) + قانون ایمنی (id هرگز کد آگهی نمی‌شود)
 *   خامساً — نقشهٔ ورود: v1 آذرملک مسیر REST iam/auth/login دارد
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const DISCOVERY = read("src/lib/integrations/jahat/owner-discovery.ts");
const HEADLESS = read("src/lib/integrations/jahat/headless-jahat.ts");
const DEPARTMENTS = read("src/lib/integrations/jahat/departments.ts");

/* ═══════════════════════ اولاً — رجیستری پنل‌های واقعی ═══════════════════════ */

describe("DIR-DEPT-OWNER-DEEP-001 · اولاً — رجیستری دپارتمان‌ها (پنل مدیریتی)", () => {
  test("۱-۱) سه دپارتمان panelWebsite دارند (کشف زنده — به‌روز شده DIR-TOKEN-EXTRACT-001)", async () => {
    const mod = await import("@/lib/integrations/jahat/departments");
    expect(mod.JAHAT_DEPARTMENTS.kalanshahr.panelWebsite).toBe("https://panel.kalanshahr.com");
    expect(mod.JAHAT_DEPARTMENTS.royalmelk.panelWebsite).toBe("https://panel.royalmelk.com");
    // DIR-TOKEN-EXTRACT-001 (کشف زندهٔ ۱۴۰۵/۰۹/۲۵): پنل مدیریت دادهٔ آذرملک خودِ سایت
    // azarmelk.com است (فرم /auth/login + اندپوینت‌های admin/* روی api.azarmelk.com)؛
    // پلتفرم مادر app.jahatcrm.ir جای حساب‌های سازمان است (خاستگاه پلتفرم — apiBaseOverride)
    expect(mod.JAHAT_DEPARTMENTS.azarmelk.panelWebsite).toBe("https://azarmelk.com");
    // سایت عمومی دست‌نخورده (publicUrl آگهی‌ها)
    expect(mod.JAHAT_DEPARTMENTS.kalanshahr.website).toBe("https://kalanshahr.com");
    expect(mod.JAHAT_DEPARTMENTS.azarmelk.website).toBe("https://azarmelk.com");
  });

  test("۱-۲) هدف مرورگری = پنل واقعی + صفحات دادهٔ پنل", async () => {
    const { jahatHeadlessTarget } = await import("@/lib/integrations/jahat/headless-jahat");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const ksh = jahatHeadlessTarget(JAHAT_DEPARTMENTS.kalanshahr);
    expect(ksh.website).toBe("https://panel.kalanshahr.com");
    expect(ksh.panelPaths).toContain("/dashboard");
    expect(ksh.panelPaths).toContain("/requests");
    const azm = jahatHeadlessTarget(JAHAT_DEPARTMENTS.azarmelk);
    // DIR-TOKEN-EXTRACT-001 — پنل دادهٔ آذرملک خودِ سایت است (پلتفرم مادر نه)
    expect(azm.website).toBe("https://azarmelk.com");
  });
});

/* ═══════════════════ ثانیاً — الگوهای شکار مرورگری ═══════════════════ */

describe("DIR-DEPT-OWNER-DEEP-001 · ثانیاً — الگوهای شکار (v1+v2 تاییدشده)", () => {
  test("۲-۱) الگوهای مالک — رجیستری مالک هر دو لهجه", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const { jahatHeadlessTarget } = await import("@/lib/integrations/jahat/headless-jahat");
    const t = jahatHeadlessTarget(JAHAT_DEPARTMENTS.azarmelk);
    const urls = [
      "https://api.kalanshahr.com/api/v1/user/owner/getList?page=1",
      "https://api.azarmelk.com/api/v1/admin/owner/getList?page=1",
      "https://api.azarmelk.com/api/v1/admin/owner/getEstateList?ownerId=1",
      "https://api.azarmelk.com/api/v1/crm/customer/getCustomerAndOwnerList?page=1",
    ];
    for (const u of urls) {
      const path = new URL(u).pathname;
      expect(t.ownerPatterns.some((re) => re.test(path))).toBe(true);
    }
  });

  test("۲-۲) الگوهای درخواست — clientEstateRequest پنل v2 + getRequestList آذرملک", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const { jahatHeadlessTarget } = await import("@/lib/integrations/jahat/headless-jahat");
    const t = jahatHeadlessTarget(JAHAT_DEPARTMENTS.kalanshahr);
    const urls = [
      "https://api.kalanshahr.com/api/v1/clientEstateRequest/getList?page=1",
      "https://api.kalanshahr.com/api/v1/clientEstateRequest/admin/getList?page=1",
      "https://api.kalanshahr.com/api/v1/clientEstateRequest/customerSummary?id=1",
      "https://api.kalanshahr.com/api/v1/public/account/requests?page=1",
      "https://api.azarmelk.com/api/v1/admin/estate/getRequestList?page=1",
      "https://api.azarmelk.com/api/v1/crm/customer/getEstateRequestList?page=1",
    ];
    for (const u of urls) {
      const path = new URL(u).pathname;
      expect(t.requestPatterns.some((re) => re.test(path))).toBe(true);
    }
  });
});

/* ═══════════════════ ثالثاً — کاندیدهای کشف REST ═══════════════════ */

describe("DIR-DEPT-OWNER-DEEP-001 · ثالثاً — کاندیدهای کشف REST", () => {
  test("۳-۱) کاندیدهای مالک v2 — user/owner/getList صدر (تایید زندهٔ ۴۰۱)", () => {
    expect(DISCOVERY).toContain('"/api/v1/user/owner/getList"');
    // ترتیب: نخستین کاندید باید مسیر تاییدشده باشد
    const m = DISCOVERY.match(/OWNER_ENDPOINT_CANDIDATES_V2 = \[([\s\S]*?)\]/);
    expect(m?.[1].indexOf('"/api/v1/user/owner/getList"')).toBeGreaterThanOrEqual(0);
  });

  test("۳-۲) کاندیدهای مالک v1 آذرملک — پیوند آگهی‌ها (زنده) + رجیستری کاربر + CRM", () => {
    expect(DISCOVERY).toContain("OWNER_ENDPOINT_CANDIDATES_V1");
    // DIR-USER-SCOPE-EXTRACTION فاز ۵ (شاهد زندهٔ جاروب ۱۴۲ اندپوینت): پیوند
    // مالک→آگهی بدون userId = همهٔ آگهی‌ها با estateCode + owners[] (۲۰۰ زنده)؛
    // رجیستری سطح کاربر ۲۰۰ زنده؛ admin/owner/getList قدیمی ۴۰۳ (کاندید بعدی).
    expect(DISCOVERY).toContain('"/api/v1/admin/owner/getEstateListById"');
    expect(DISCOVERY).toContain('"/api/v1/client/dashboard/owner/getList"');
    expect(DISCOVERY).toContain('"/api/v1/admin/owner/getList"');
    expect(DISCOVERY).toContain('"/api/v1/crm/customer/getCustomerAndOwnerList"');
  });

  test("۳-۳) کاندیدهای درخواست v2 — clientEstateRequest پنل مدیریت صدر (مسیر رسمی)", () => {
    const m = DISCOVERY.match(/REQUEST_ENDPOINT_CANDIDATES_V2 = \[([\s\S]*?)\]/);
    expect(m?.[1].indexOf('"/api/v1/clientEstateRequest/getList"')).toBeGreaterThanOrEqual(0);
    expect(m?.[1].indexOf('"/api/v1/clientEstateRequest/admin/getList"')).toBeGreaterThanOrEqual(0);
    expect(DISCOVERY).toContain('"/api/v1/public/account/requests"');
  });

  test("۳-۴) کاندیدهای درخواست v1 آذرملک — getRequestList شاهد‌دار + crm", () => {
    expect(DISCOVERY).toContain("REQUEST_ENDPOINT_CANDIDATES_V1");
    expect(DISCOVERY).toContain('"/api/v1/admin/estate/getRequestList"');
    expect(DISCOVERY).toContain('"/api/v1/crm/customer/getEstateRequestList"');
  });

  test("۳-۵) انتخاب کاندید بر اساس لهجه در هستهٔ کشف (به‌روز شده DIR-TOKEN-EXTRACT-001)", () => {
    // سشن پلتفرمی (خاستگاه مادر) = لهجهٔ v2 پلتفرم؛ در غیر این صورت لهجهٔ خود دپارتمان
    expect(DISCOVERY).toContain(
      'platformDialect || dept.dialect === "v2-public" ? OWNER_ENDPOINT_CANDIDATES_V2 : OWNER_ENDPOINT_CANDIDATES_V1',
    );
    expect(DISCOVERY).toContain(
      'platformDialect || dept.dialect === "v2-public" ? REQUEST_ENDPOINT_CANDIDATES_V2 : REQUEST_ENDPOINT_CANDIDATES_V1',
    );
  });

  test("۳-۶) پیمایش صفحه‌ای رجیستری مالک (سقف ۲۰ صفحه × ۵۰)", () => {
    expect(DISCOVERY).toContain("for (let page = 2; page <= 20; page++)");
  });
});

/* ═══════════════════ رابعاً — تجزیهٔ دفاعی رجیستری مالک ═══════════════════ */

describe("DIR-DEPT-OWNER-DEEP-001 · رابعاً — parseOwnerRegistryRows سه‌شکلی", () => {
  test("۴-۱) شکل آگهی‌محور مستقیم (پیوند قبلی — عین رگرسیون DIR-SYNERGY)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    const rows = [
      { estateCode: 1805, owner: { firstName: "علیرضا", lastName: "آقائی", phoneNumber: "09144367127" } },
      { estateCode: 494, ownerName: "ملک تست", ownerMobile: "+989141112233" },
    ];
    const owners = parseOwnerRegistryRows(rows as never);
    expect(owners[0]).toMatchObject({ estateCode: "1805", ownerName: "علیرضا آقائی", ownerMobile: "09144367127" });
    expect(owners[1]).toMatchObject({ estateCode: "494", ownerName: "ملک تست", ownerMobile: "09141112233" });
  });

  test("۴-۲) شکل مالک‌محور با آگهی‌های تودرتو (رجیستری مالک پنل v2/v1)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    const rows = [
      {
        id: "9f0c7e2a-1111",
        fullName: "مریم صادقی",
        phoneNumber: "09141234567",
        estates: [{ estateCode: 1831 }, { estateCode: 1827 }],
      },
      {
        // شکل v1: آبجکت مالک + آرایهٔ کدها
        firstName: "رضا",
        lastName: "نجفی",
        mobile: "09351112233",
        estateCodes: [7132, 7131],
      },
    ];
    const owners = parseOwnerRegistryRows(rows as never);
    const codes = owners.map((o) => o.estateCode).sort();
    expect(codes).toEqual(["1827", "1831", "7131", "7132"]);
    const byCode = new Map(owners.map((o) => [o.estateCode, o]));
    expect(byCode.get("1831")?.ownerName).toBe("مریم صادقی");
    expect(byCode.get("1831")?.ownerMobile).toBe("09141234567");
    expect(byCode.get("7132")?.ownerMobile).toBe("09351112233");
  });

  test("۴-۳) شکل getEstateList (v1) — {estateCode, owner:{fullName, phoneNumber}}", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    const rows = [{ estateCode: 7132, owner: { fullName: "علی محمدی", phoneNumber: "09143334455" } }];
    const owners = parseOwnerRegistryRows(rows as never);
    expect(owners).toHaveLength(1);
    expect(owners[0]).toMatchObject({ estateCode: "7132", ownerName: "علی محمدی", ownerMobile: "09143334455" });
  });

  test("۴-۴) قانون ایمنی: id منبع هرگز کد آگهی نمی‌شود (قانون داده مقدس)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    // رکورد مالک بدون هیچ پیوند آگهی — id عددی 1831 هم‌عددِ کد آگهی واقعی!
    // نباید جا زده شود (وصلهٔ غلط روی KSH-1831 = جعل داده)
    const rows = [{ id: 1831, fullName: "غلط خطرناک", phoneNumber: "09120000000" }];
    const owners = parseOwnerRegistryRows(rows as never);
    expect(owners).toHaveLength(0);
    // code غیرعددی (کد مالک الفبایی) هم پیوند آگهی نیست
    const rows2 = [{ code: "OWN-42", ownerName: "کد مالک", ownerMobile: "09120000001" }];
    expect(parseOwnerRegistryRows(rows2 as never)).toHaveLength(0);
  });
});

/* ═══════════════════ خامساً — نقشهٔ ورود ═══════════════════ */

describe("DIR-DEPT-OWNER-DEEP-001 · خامساً — نقشهٔ ورود", () => {
  test("۵-۱) مسیر ورود REST آذرملک (iam/auth/login) در نقشه", () => {
    expect(DISCOVERY).toContain('"/api/v1/client/iam/auth/login"');
    expect(DISCOVERY).toContain("LOGIN_ROUTES.v1");
  });

  test("۵-۲) مسیر ورود v2 دست‌نخورده", () => {
    expect(DISCOVERY).toContain('"/api/v1/user/login"');
    expect(DISCOVERY).toContain("LOGIN_ROUTES.v2");
  });
});
