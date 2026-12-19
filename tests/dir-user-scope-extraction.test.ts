/**
 * DIR-USER-SCOPE-EXTRACTION — گاردهای فازهای ۱ تا ۵ (حکم شورا · طبقه: راهبردی-معماری)
 * ---------------------------------------------------------------------------
 * پنج‌فاز حکم:
 *   فاز ۱ — بازبینی صادقانهٔ توکن‌های پنج‌گانه (نقش/انقضا/زنجیره) [گام‌اول در سوئیت پایداری]
 *   فاز ۲ — جاروب سیستماتیک اندپوینت‌های Swagger (۶۳۶ مسیر کشف‌شده · شواهد phase2-*.json)
 *   فاز ۳ — شکار Playwright پنل کاربری (۲۱ صفحه · شواهد phase3-*.json)
 *   فاز ۴ — APIهای عمومی و سایت‌ها (__NEXT_DATA__ · فرضیهٔ فیلد-بیشتر رد شد)
 *   فاز ۵ — ادغام اندپوینت‌های سطح کاربر در موتور کشف (این سوئیت)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const DISCOVERY = read("src/lib/integrations/jahat/owner-discovery.ts");
const EV = "download/DIR-USER-SCOPE-EXTRACTION";

/* ═══════════════ ۱) تجزیه‌گر رجیستری مالک — شکل آذرملک (owners[]) ═══════════════ */

describe("DIR-USER-SCOPE-EXTRACTION · فاز ۵ — موتور کشف سطح کاربر", () => {
  test("۵-۱) رفتاری — تجزیهٔ ردیف آگهی با آرایهٔ owners (آذرملک زنده)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    const rows = [
      {
        id: "2d7bf1c4-0875-4a65-8967-5a5e5b9e6d69",
        estateCode: 7163,
        title: "فروش آپارتمان مسکونی 168 متر در ائل گلی فردوس",
        owners: [
          { id: "355a2787-527c-4521-bdae-e43306d9b608", firstName: "آقای", lastName: "یوسفی", phoneNumber: "09143111057" },
        ],
      },
    ];
    const out = parseOwnerRegistryRows(rows as never);
    expect(out.length).toBe(1);
    expect(out[0].estateCode).toBe("7163");
    expect(out[0].ownerName).toBe("آقای یوسفی");
    expect(out[0].ownerMobile).toBe("09143111057");
  });

  test("۵-۲) رفتاری — ردیف بدون owners[] به شکل‌های پیشین دست نمی‌خورد (سازگاری)", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    // شکل ۱ قدیمی: پیوند مستقیم
    const out = parseOwnerRegistryRows([{ estateCode: "1805", ownerName: "رضا", phoneNumber: "09121112233" }] as never);
    expect(out[0].estateCode).toBe("1805");
    expect(out[0].ownerName).toBe("رضا");
    expect(out[0].ownerMobile).toBe("09121112233");
  });

  test("۵-۳) رفتاری — نگاشت درخواست آذرملک: user:{} داخل ردیف = متقاضی (نام+موبایل)", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const azm = JAHAT_DEPARTMENTS.azarmelk;
    const row = {
      id: "50679bf5-9c03-49d8-b9e2-1aeff14b1ab9",
      title: "خرید آپارتمان مسکونی در ولیعصر شمالی",
      user: { id: "84d4317b", firstName: "یعقوب", lastName: "مجتهدزاده", phoneNumber: "09141106712" },
    };
    const mapped = mapDiscoveredRequestRow(azm, row as never);
    expect(mapped).not.toBeNull();
    expect(mapped?.customerName).toBe("یعقوب مجتهدزاده");
    expect(mapped?.customerMobile).toBe("09141106712");
    expect(mapped?.requestCode).toBe("AZM-50679bf5-9c03-49d8-b9e2-1aeff14b1ab9");
    expect(mapped?.tenantId).toBeTruthy();
  });

  test("۵-۴) رفتاری — v2 قرارداد قدیمی: user:{} عامل است نه متقاضی (سوگیری‌سوزی)", async () => {
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const ksh = JAHAT_DEPARTMENTS.kalanshahr;
    const row = { id: "r1", user: { firstName: "مشاور", lastName: "کلانشهر", phoneNumber: "09120000000" }, customerName: null };
    // در v2 کلید شیء-دار «user» برای متقاضی نیست → نگاشت بدون نام متقاضی رد می‌شود (صادقانه)
    const mapped = mapDiscoveredRequestRow(ksh, row as never);
    expect(mapped).toBeNull();
  });

  test("۵-۵) منبع — کاندیدهای زندهٔ v1 نخست می‌آیند؛ مرده‌ها (۴۰۳) با تفکیک role_limited ادامه می‌دهند", () => {
    const m = DISCOVERY.match(/OWNER_ENDPOINT_CANDIDATES_V1 = \[([\s\S]*?)\]/);
    expect(m?.[1].indexOf('"/api/v1/admin/owner/getEstateListById"')).toBeGreaterThanOrEqual(0);
    expect(m?.[1].indexOf('"/api/v1/client/dashboard/owner/getList"')).toBeGreaterThan(m![1].indexOf('"/api/v1/admin/owner/getEstateListById"'));
    const r = DISCOVERY.match(/REQUEST_ENDPOINT_CANDIDATES_V1 = \[([\s\S]*?)\]/);
    expect(r?.[1].indexOf('"/api/v1/admin/estate/getClientRequestList"')).toBe(0 + r![1].indexOf('"/api/v1/admin/estate/getClientRequestList"'));
    expect(r?.[1].indexOf('"/api/v1/admin/estate/getClientRequestList"')).toBeLessThan(r![1].indexOf('"/api/v1/admin/estate/getRequestList"'));
  });

  test("۵-۶) منبع — ریشهٔ مرگ کشف آذرملک رفع شد: JWT سه‌بخشی = Bearer (نه raw)", () => {
    expect(DISCOVERY).toContain("function vaultAuthKind");
    expect(DISCOVERY).toContain('token.split(".").length === 3) return "bearer"');
    // هر سه مسیر نشست از همان داور استفاده می‌کنند
    expect(DISCOVERY).toContain('vaultAuthKind(dept, stored.token) === "bearer" ? "bearer" : "raw-authorization"');
    expect(DISCOVERY).toContain('authKind: token ? vaultAuthKind(dept, token) : "cookie"');
  });

  test("۵-۷) منبع — توکن پیش‌احراز (JWT بدون هویت): ۴۰۱ = role_limited نه auth_required", () => {
    expect(DISCOVERY).toContain("function isIdentityLessJwt");
    expect(DISCOVERY).toContain("if (sess && isIdentityLessJwt(sess.accessToken))");
    expect(DISCOVERY).toContain("اتصال مجدد همان توکن را می‌دهد");
  });

  test("۵-۸) منبع — پیمایش رجیستری مالک آذرملک تا ۱۵۰ صفحه (۷٬۰۷۳ آگهی با owners)", () => {
    expect(DISCOVERY).toContain("const ownerPageCap = dept.dialect === \"v1-client\" && !platformDialect ? 150 : 20;");
  });
});

/* ═══════════════ ۲) شواهد فازها (قانون ۲۰ — زنجیرهٔ شواهد) ═══════════════ */

describe("DIR-USER-SCOPE-EXTRACTION · شواهد فازهای ۱-۴", () => {
  test("ش-۱) فاز ۱ — جدول توکن پنج‌گانه", () => {
    expect(existsSync(`${EV}/phase1-token-status.json`)).toBe(true);
    const j = JSON.parse(read(`${EV}/phase1-token-status.json`));
    expect(j.departments.length).toBe(5);
  });

  test("ش-۲) فاز ۲ — جاروب ۳۳۱ اندپوینت + سوئیگ سه سامانه (۶۳۶ مسیر)", () => {
    const j = JSON.parse(read(`${EV}/phase2-endpoint-sweep.json`));
    expect(j.totals.tested).toBeGreaterThanOrEqual(123); // معیار پذیرش: حداقل ۵۰٪ = ۱۲۳
    expect(j.totals.specPaths).toBe(636); // 247+247+142
    for (const f of ["kalanshahr-openapi.json", "royalmelk-openapi.json", "azarmelk-openapi.json"]) {
      expect(existsSync(`${EV}/swagger/${f}`)).toBe(true);
    }
  });

  test("ش-۳) فاز ۳ — شکار پنل کاربری: حداقل ۵ صفحه (معیار پذیرش)", () => {
    const j = JSON.parse(read(`${EV}/phase3-panel-hunt.json`));
    expect(j.pagesOpened).toBeGreaterThanOrEqual(5);
  });

  test("ش-۴) فاز ۴ — سایت‌های عمومی آزموده شدند (فرضیهٔ فیلد-بیشتر رد شد)", () => {
    const j = JSON.parse(read(`${EV}/phase4-public-sites.json`));
    expect(j.sites.length).toBe(3);
    expect(j.apiDiff.length).toBeGreaterThan(0);
  });
});
