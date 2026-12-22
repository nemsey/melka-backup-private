/**
 * گارد DIR-MKT-EXPAND-002 — چهار گام دستور مالک (۱۴۰۵/۰۹/۲۶)
 * ---------------------------------------------------------------------------
 *  · گام اول — نمایش فشردهٔ «کد درخواست» UUID-پایه (AZM) + کد کامل در تولتیپ
 *  · گام سوم — دپارتمان ملکتون MKT: رجیستری پنج‌گانه + خزانهٔ AES-256 + نگاشت
 *  · گام چهارم — برچسب اختصاری دپارتمان‌ها (TENANT_FA) در رجیستری یگانه
 */
import { describe, expect, test } from "bun:test";
import { compactRequestCode, isUuidRequestCode } from "@/lib/format";
import { TENANT_KEYS, TENANT_FA, TENANT_FA_FULL, TENANT_DB_VALUES, TENANT_CHIP_CLASS, isTenantKey } from "@/lib/tenants";
import {
  mktFilingToProperty,
  mktPotentialToRequest,
  parseMktAreas,
  extractInertiaProps,
  MKT_CRM_BASE,
  MKT_TENANT_ID,
} from "@/lib/integrations/melketun/mkt-connector";

/* ═══════════════ گام اول — کد درخواست خوانا (UUID فشرده) ═══════════════ */

describe("DIR-MKT-EXPAND-002 · گام اول — نمایش کد درخواست دپارتمانی", () => {
  test("۱-الف: کد UUID آذرملک فشرده و عین منبع نمایش می‌یابد (AZM-4ff95080)", () => {
    const full = "AZM-4ff95080-6a6a-4986-b930-4fc677bb6b0e";
    expect(compactRequestCode(full)).toBe("AZM-4ff95080");
  });

  test("۱-ب: کد عددی ARM بی‌تغییر می‌ماند (نمایش ارقام فارسی بر عهدهٔ فراخواننده)", () => {
    expect(compactRequestCode("53406")).toBe("53406");
    expect(compactRequestCode("MKT-POT4396")).toBe("MKT-POT4396"); // کد ملکتون کوتاه است — بی‌تغییر
  });

  test("۱-ج: تشخیص UUID-پایه — پیشوند فقط ۲ تا ۴ حرف بزرگ + هگز واقعی", () => {
    expect(isUuidRequestCode("AZM-4ff95080-6a6a-4986-b930-4fc677bb6b0e")).toBe(true);
    expect(isUuidRequestCode("MKT-POT4396")).toBe(false);
    expect(isUuidRequestCode("53406")).toBe(false);
    expect(isUuidRequestCode("KSH-1873")).toBe(false);
  });

  test("۱-د: مقدار تهی/کوتاه صادقانه", () => {
    expect(compactRequestCode(null)).toBe("");
    expect(compactRequestCode("")).toBe("");
  });
});

/* ═══════════════ گام سوم — دپارتمان ملکتون (MKT) ═══════════════ */

describe("DIR-MKT-EXPAND-002 · گام سوم — دپارتمان ملکتون MKT", () => {
  test("۳-الف: رجیستری شش‌گانه — melketun عضو کامل (کلید · مقدار DB · اختصار · نام · رنگ چیپ)", () => {
    expect(TENANT_KEYS).toContain("melketun");
    expect(TENANT_FA.melketun).toBe("MKT");
    expect(TENANT_FA_FULL.melketun).toBe("ملکتون");
    expect(TENANT_DB_VALUES.melketun).toBe("melketun");
    expect(TENANT_CHIP_CLASS.melketun).toBeTruthy();
    expect(isTenantKey("melketun")).toBe(true);
    expect(TENANT_KEYS.length).toBe(6); // DIR-ASHYANEH-EXTRACT-001 (۱۴۰۵/۱۰/۰۴): ششمین دپارتمان ASH (آشیانه) افزوده شد
  });

  test("۳-ب: خزانهٔ MKT — کلید DepartmentSession = melketun (معنای vault:department:MKT:credentials) + راز هرگز در env/کد", () => {
    // موتور باید melketun.app را از ثابت خودش بخواند (نه env راز)
    expect(MKT_CRM_BASE).toBe("https://melketun.app");
    expect(MKT_TENANT_ID).toBe("melketun");
    const src = require("fs").readFileSync("src/lib/integrations/melketun/mkt-connector.ts", "utf8");
    expect(src).not.toContain("sar@3381"); // راز مطلق در کد ممنوع (قانون ۱۶/حکم مالک)
  });

  test("۳-ج: نگاشت M1 — آگهی ملکتون با پیشوند کد MKT + مالک فقط از منبع خصوصی", () => {
    const row = {
      id: "71x123",
      code: "ME8418",
      name: "آپارتمان-148متری",
      saleType: "فروش",
      fileType: "آپارتمان",
      area: "آبرسان",
      price: "3,500,000,000",
      size: "۱۴۸",
      assignedUser: "کارشناس نمونه",
      agency: "رضانژاد تبریز",
      createdTime: "۲۵ آذر ۱۴۰۵ ۱۴:۳۰",
    };
    const p = mktFilingToProperty(row, "run-1", null);
    expect(p.propertyCode).toBe("MKT-ME8418");
    expect(p.tenantId).toBe("melketun");
    // بدون غنی‌سازی خصوصی، مالک تهی می‌ماند (درس PN-056: عمومی = فایلر، نه مالک)
    expect(p.rawOwnerName).toBeNull();
    expect(p.ownerMobile).toBeNull();
    expect(p.meterage).toBe(148);
    const enriched = mktFilingToProperty(row, "run-1", { owner_name: "آقای آزمون", owner_phone: "09141112233" });
    expect(enriched.rawOwnerName).toBe("آقای آزمون");
    expect(enriched.ownerMobile).toBe("09141112233");
  });

  test("۳-د: نگاشت M2 — درخواست ملکتون با متقاضی + پیشوند MKT + منبع melketun", () => {
    const row = {
      id: "13x456",
      code: "POT4396",
      potentialName: "خرید آپارتمان آبرسان",
      customerType: "خرید",
      price: "2,000,000,000",
      areas: "آبرسان , دارایی , رضانژاد جنوبی",
      contactName: "یعقوب مجتهدزاده",
      contactMobile: "09141106712",
      createdTime: "۲۶ آذر ۱۴۰۵ ۱۰:۰۰",
    };
    const r = mktPotentialToRequest(row, "run-1");
    expect(r.requestCode).toBe("MKT-POT4396");
    expect(r.source).toBe("melketun");
    expect(r.tenantId).toBe("melketun");
    expect(r.customerName).toBe("یعقوب مجتهدزاده");
    expect(r.customerMobile).toBe("09141106712");
    expect(r.areaNames).toEqual(["آبرسان", "دارایی", "رضانژاد جنوبی"]);
    expect(r.priceFrom).toBe(2000000000);
  });

  test("۳-هـ: تجزیهٔ مناطق چندگانه + استخراج Inertia props", () => {
    expect(parseMktAreas("آبرسان , دارایی ، رضانژاد")).toEqual(["آبرسان", "دارایی", "رضانژاد"]);
    expect(parseMktAreas(null)).toEqual([]);
    const html = '<div id="app" data-page="{&quot;props&quot;:{&quot;potentials&quot;:{&quot;data&quot;:[{&quot;id&quot;:&quot;13x1&quot;}]}}}"></div>';
    const props = extractInertiaProps(html);
    expect(props).not.toBeNull();
    expect((props!.potentials as { data: unknown[] }).data.length).toBe(1);
  });
});

/* ═══════════════ گام چهارم — اختصار همه‌جا (وضعیت اتصال) ═══════════════ */

describe("DIR-MKT-EXPAND-002 · گام چهارم — حروف اختصاری دپارتمان‌ها", () => {
  test("۴-الف: هر پنج دپارتمان اختصار استاندارد دارد (MTB · KSH · RLM · AZM · MKT)", () => {
    expect(TENANT_FA.tabriz).toBe("MTB");
    expect(TENANT_FA.kalanshahr).toBe("KSH");
    expect(TENANT_FA.royalmelk).toBe("RLM");
    expect(TENANT_FA.azarmelk).toBe("AZM");
    expect(TENANT_FA.melketun).toBe("MKT");
  });

  test("۴-ب: کارت‌های «توکن سامانه‌ها» عنوان اختصاری دارند (نام کامل فقط در hint/تولتیپ)", () => {
    const src = require("fs").readFileSync("src/core/tiles/tiles/settings/SystemTokensSection.tsx", "utf8");
    expect(src).toMatch(/fa: "KSH"/);
    expect(src).toMatch(/fa: "RLM"/);
    expect(src).toMatch(/fa: "AZM"/);
    expect(src).not.toMatch(/fa: "کلانشهر \(KSH\)"/);
  });

  test("۴-ج: ردیف‌های «وضعیت همگام‌سازی دپارتمان‌ها» فقط اختصار را نشان می‌دهند (تولتیپ هم بدون نام فارسی — گام چهارم تکمیلی)", () => {
    const src = require("fs").readFileSync("src/core/tiles/tiles/settings/DepartmentsSection.tsx", "utf8");
    expect(src).toContain('title={`${d.short} (${d.dialect})`}');
    expect(src).not.toContain('title={`${d.short} (${d.fa}');
    expect(src).not.toContain('<span className="text-[11px] text-muted-foreground truncate">{d.fa}</span>');
  });
});
