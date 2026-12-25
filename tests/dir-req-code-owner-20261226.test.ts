/**
 * DIR-REQ-CODE-OWNER-2026-12-26 — گارد رگرسیون گام اول مالک
 * ---------------------------------------------------------------------------
 * ستون «کارشناس» M2 دپارتمان‌های RLM/KSH/AZM:
 *   · ریشه: نگاشت mapDiscoveredRequestRow بلوک‌های creator/advisor ردیف تودرتوی v2
 *     را نمی‌خواند → ستون کارشناس M2 رویال‌ملک در ۸۵/۸۵ ردیف تهی ماند.
 *   · ترمیم: زنجیرهٔ advisor → creator → زنجیرهٔ میراثی؛ با گاردهای خودثبتی،
 *     هم‌نامی متقاضی و عنوان‌های متقاضی (آلودگی AZM هرگز تکرار نمی‌شود).
 * ستون «کد درخواست» M2: تولتیپ صادقانهٔ هر دپارتمان (نه هاردکد «سامانهٔ AZM»).
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const ARM_REQUESTS_PAGE = readFileSync("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx", "utf8");
const DISCOVERY = readFileSync("src/lib/integrations/jahat/owner-discovery.ts", "utf8");

describe("DIR-REQ-CODE-OWNER-2026-12-26 · گام اول — کارشناس ثبت‌کنندهٔ M2 از creator/advisor", () => {
  test("۱-الف) نگاشت ساختاری: زنجیرهٔ advisor → creator → میراثی با گاردها حاضر است", () => {
    expect(DISCOVERY).toContain("req.advisor");
    expect(DISCOVERY).toContain("req.creator");
    expect(DISCOVERY).toContain("isNotSelfRegistered");
    expect(DISCOVERY).toContain("APPELLATION_ONLY_RE");
    expect(DISCOVERY).toContain("actorCode: `${dept.codePrefix}${expertUserCode}`");
  });

  test("۱-ب) رفتاری — ردیف تودرتوی v2 با creator: نام+کد کارشناس ثبت‌کننده", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("royalmelk")!;
    // عین ردیف زندهٔ clientEstateRequest/pending رویال‌ملک — creator = کارشناس ثبت‌کننده
    const row = {
      estateRequest: {
        id: "e1621417-08f8-4215-9342-15c505f9b976",
        title: "خرید آپارتمان مسکونی در باغمیشه",
        minTotalPrice: "20000000000",
        maxTotalPrice: "23000000000",
        updatedAt: "2026-12-20T02:00:00.000Z",
        createdAt: "2026-12-14T13:43:09.436Z",
        categories: [{ name: "باغمیشه", isRegion: true }],
        user: { id: "c45bc858-fc42-4120-8401-6ff3045976eb", userCode: 695, firstName: "اقای", lastName: "خدابخش", phoneNumber: "09143959830" },
        creator: { id: "f3202b06-30b6-44b7-b561-d5bb9fbdfff9", userCode: 438, firstName: "رضا", lastName: "پولادی", phoneNumber: "09904703515" },
        advisor: null,
      },
      otherActiveAdvisors: [],
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped).not.toBeNull();
    expect(mapped!.customerName).toBe("اقای خدابخش");
    expect(mapped!.customerMobile).toBe("09143959830");
    // کارشناس ثبت‌کننده عین منبع (creator) + کد کارشناس
    expect(mapped!.actorName).toBe("رضا پولادی");
    expect(mapped!.actorCode).toBe("RML-438");
    expect(mapped!.requestCode).toContain("RML-");
  });

  test("۱-پ) رفتاری — advisor تخصیص‌یافته بر creator مقدم است", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("kalanshahr")!;
    const row = {
      estateRequest: {
        id: "de1bf853-1b23-402c-a492-01f5e78708ec",
        title: "خرید آپارتمان مسکونی در سید لر",
        user: { id: "u-1", firstName: "اقای", lastName: "دره باغی" },
        creator: { id: "c-1", userCode: 12, firstName: "امیر", lastName: "نگهبان" },
        advisor: { id: "a-1", userCode: 7, firstName: "فهیمه", lastName: "حاتمی" },
      },
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped!.actorName).toBe("فهیمه حاتمی");
    expect(mapped!.actorCode).toBe("KSH-7");
  });

  test("۱-ت) رفتاری — گارد خودثبتی: creator هم‌شناسهٔ متقاضی = کارشناس نیست", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("royalmelk")!;
    const row = {
      estateRequest: {
        id: "r-self-1",
        user: { id: "same-1", firstName: "سلام", lastName: "دوستی" },
        creator: { id: "same-1", firstName: "سلام", lastName: "دوستی" },
      },
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped).not.toBeNull();
    expect(mapped!.actorName).toBeNull();
  });

  test("۱-ث) رفتاری — عنوان‌های متقاضی هرگز کارشناس نیستند (درس آلودگی AZM)", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("azarmelk")!;
    for (const apellation of ["آقای", "اقای", "خانم", "دکتر", "مهندس"]) {
      const row = {
        id: "azm-x",
        title: "خرید آپارتمان",
        user: { id: "u-2", firstName: "یعقوب", lastName: "مجتهدزاده", phoneNumber: "09141106712" },
        creator: { id: "c-2", firstName: apellation, lastName: "" },
      };
      const mapped = mapDiscoveredRequestRow(dept, row as never);
      expect(mapped).not.toBeNull();
      expect(mapped!.actorName).toBeNull();
    }
  });

  test("۱-ج) رفتاری — ردیف تخت v1 (آذرملک): بدون فیلد مشاور = تهی صادقانه (بدون بازگشت آلودگی)", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("azarmelk")!;
    // عین ردیف زندهٔ admin/estate/getClientRequestList آذرملک — فقط user (متقاضی)
    const row = {
      id: "50679bf5-9c03-49d8-b9e2-1aeff14b1ab9",
      title: "خرید آپارتمان مسکونی در ولیعصر شمالی",
      minTotalPrice: "4000000000",
      user: { id: "u-3", firstName: "یعقوب", lastName: "مجتهدزاده", phoneNumber: "09141106712" },
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped).not.toBeNull();
    expect(mapped!.actorName).toBeNull();
    expect(mapped!.customerName).toBe("یعقوب مجتهدزاده");
    expect(mapped!.customerMobile).toBe("09141106712");
  });

  test("۱-چ) رفتاری — زنجیرهٔ میراثی adviser/realtor همچنان کار می‌کند", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("azarmelk")!;
    const row = {
      id: "azm-adv",
      title: "خرید زمین",
      user: { id: "u-4", firstName: "مهدی", lastName: "رستمی" },
      adviser: { id: "adv-1", firstName: "رسول", lastName: "تقی‌زاده" },
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped!.actorName).toBe("رسول تقی‌زاده");
  });
});

describe("DIR-REQ-CODE-OWNER-2026-12-26 · گام اول — ستون کد درخواست M2 (نمایش صادقانه)", () => {
  test("۱-ح) تولتیپ کد UUID: برچسب دپارتمان خود ردیف — نه هاردکد «سامانهٔ AZM»", () => {
    expect(ARM_REQUESTS_PAGE).toContain("${r.department ?? \"دپارتمان\"}");
    expect(ARM_REQUESTS_PAGE).not.toContain("سامانهٔ AZM برای درخواست‌ها کد عددی ندارد");
  });

  test("۱-خ) نمایش فشردهٔ کد UUID برای هر پیشوند دپارتمانی پابرجاست", async () => {
    const { compactRequestCode, isUuidRequestCode } = await import("@/lib/format");
    expect(isUuidRequestCode("RML-a22ddbeb-3bbe-4cf9-b396-04ea608a7ae4")).toBe(true);
    expect(compactRequestCode("RML-a22ddbeb-3bbe-4cf9-b396-04ea608a7ae4")).toBe("RML-a22ddbeb");
    expect(isUuidRequestCode("KSH-de1bf853-1b23-402c-a492-01f5e78708ec")).toBe(true);
    expect(compactRequestCode("KSH-de1bf853-1b23-402c-a492-01f5e78708ec")).toBe("KSH-de1bf853");
    expect(compactRequestCode("AZM-50679bf5-9c03-49d8-b9e2-1aeff14b1ab9")).toBe("AZM-50679bf5");
    // کد عددی ARM بی‌تغییر
    expect(isUuidRequestCode("10024")).toBe(false);
    expect(compactRequestCode("10024")).toBe("10024");
  });
});

describe("DIR-REQ-CODE-OWNER-2026-12-26 · گام دوم — ستون مالک M1 دپارتمان‌های v2 (RLM/KSH)", () => {
  test("۲-الف) موتور کشف مالک: اندپوینت رجیستری مالک v2 در صدر کاندیدهاست (آمادهٔ سشن مدیر)", () => {
    expect(DISCOVERY).toContain('"/api/v1/user/owner/getList"');
    // زنجیرهٔ وصلهٔ مالک M1: rawOwnerName + ownerMobile عین رجیستری
    expect(DISCOVERY).toContain("rawOwnerName: o.ownerName");
    expect(DISCOVERY).toContain("ownerMobile: o.ownerMobile");
  });

  test("۲-ب) رفتاری — تجزیهٔ رجیستری مالک v2 (سه شکل محتمل): نام+موبایل+کد آگهی", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    // شکل ۱: آگهی‌محور با بلوک owner
    const shape1 = [{ estateCode: "494", owner: { firstName: "رضا", lastName: "پولادی", phoneNumber: "09141112233" } }];
    // شکل ۲: مالک‌محور با آگهی‌های تودرتو
    const shape2 = [{ fullName: "فریبا دیندار", phoneNumber: "09051948971", estates: [{ estateCode: "490" }, { estateCode: "488" }] }];
    // شکل ۳: آرایهٔ مالکان (الگوی v1 آذرملک — همان مسیر معتبر امروز)
    const shape3 = [{ estateCode: "7201", owners: [{ firstName: "", lastName: "بیگی", phoneNumber: "09141143336" }] }];
    const out = [
      ...parseOwnerRegistryRows(shape1 as never),
      ...parseOwnerRegistryRows(shape2 as never),
      ...parseOwnerRegistryRows(shape3 as never),
    ];
    expect(out.length).toBeGreaterThanOrEqual(4);
    expect(out).toContainEqual(expect.objectContaining({ estateCode: "494", ownerName: "رضا پولادی", ownerMobile: "09141112233" }));
    expect(out).toContainEqual(expect.objectContaining({ estateCode: "7201", ownerMobile: "09141143336" }));
    const nested = out.filter((o) => o.estateCode === "490" || o.estateCode === "488");
    expect(nested.length).toBe(2);
    expect(nested[0].ownerName).toBe("فریبا دیندار");
  });

  test("۲-پ) گارد قانون دادهٔ مقدس: کلید id منبع هرگز کد آگهی جا نمی‌زند", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    // ردیف مالک‌محور با id عددی هم‌اندازهٔ کد آگهی — نباید به‌عنوان پیوند آگهی خوانده شود
    const out = parseOwnerRegistryRows([{ id: 494, fullName: "تست مالک", phoneNumber: "09141110000" }] as never);
    expect(out.length).toBe(0); // بدون estateCode/آگهی‌های تودرتو = صفر وصلهٔ غلط
  });
});
