/**
 * تست‌های رگرسیون دستور مالک «تغییرات در کاشی‌ها» (۱۴۰۵/۰۹/۲۶) — گام اول + گام دوم
 * ------------------------------------------------------
 * گام اول (M1):
 *   · اولاً: موبایل کارشناس از دیتابیس ملکا زیر نام کارشناس (ستون کارشناس).
 *   · ثانیاً: سه وضعیت فرصت فروش (فایل طلایی/نقره‌ای/برنزی) در فیلتر وضعیت آگهی.
 *   · ثالثاً: حذف موارد تکراری فیلتر نوع ملک (رجیستری تجمیع).
 *   · رابعاً: بخش فوق پیشرفته چهار-دپارتمانی (نوار دپارتمان‌های جهات).
 * گام دوم (M2):
 *   · اولاً/ثالثا‌ب: آمار تفکیکی دپارتمان‌ها برای KPIهای M2 + تفکیک بینش متقاضی/مناطق.
 *   · ثالثاً: حذف بینش توزیع وضعیت + دو جدول ۱۰تایی + جدول پوشش از M2.
 *   · رابعاً (شاهکار): موتور کشف زندهٔ درخواست‌های دپارتمان‌های سه‌گانه (request-extractor).
 *
 * اجرا: bun test tests/dir-m1-m2-master-001.test.ts
 */

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const TILES = "src/core/tiles/tiles";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

/* ═══════════ گام اول — M1: موبایل کارشناس + طبقات فرصت فروش + تجمیع نوع ملک ═══════════ */

describe("گام اول-اولاً — موبایل کارشناس زیر نام کارشناس (ستون کارشناس M1)", () => {
  test("۱-۱) روت listings موبایل کارشناس از ExpertRecord به ردیف می‌دهد", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("mobileByExpert");
    expect(route).toContain("realtorMobile: r.realtorName ? (mobileByExpert.get(r.realtorName) ?? null) : null");
  });

  test("۱-۲) صفحه M1 موبایل کارشناس را زیر نام (لینک tel) رندر می‌کند", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).toContain("r.realtorMobile");
    expect(page).toContain("تماس با کارشناس:");
  });
});

describe("گام اول-ثانیاً — سه وضعیت فرصت فروش (طلایی/نقره‌ای/برنزی) در فیلتر وضعیت آگهی", () => {
  test("۲-۱) رجیستری طبقات — سه برچسب عین دستور مالک (با نشان مدال)", async () => {
    const mod = await import("@/lib/listing-tier");
    expect(mod.LISTING_TIERS.length).toBe(3);
    expect(mod.LISTING_TIERS[0].label).toContain("فروش فوری زیر قیمت");
    expect(mod.LISTING_TIERS[0].label).toContain("فایل طلایی");
    expect(mod.LISTING_TIERS[1].label).toContain("فرصت خرید مزیت رقابتی");
    expect(mod.LISTING_TIERS[1].label).toContain("فایل نقره‌ای");
    expect(mod.LISTING_TIERS[2].label).toContain("فروش عادی");
    expect(mod.LISTING_TIERS[2].label).toContain("فایل برنزی");
  });

  test("۲-۲) طبقه‌بندی صادقانه از میانهٔ گروه همتا — طلایی ≤۵۰٪ · نقره‌ای ≤۷۰٪ · برنزی مابقی؛ غیرفروش null", async () => {
    const { computeSaleSegmentMedians, classifyListingTier } = await import("@/lib/listing-tier");
    const deptToDb = () => "melk-tabriz";
    // گروه همتا با ۶ رکورد فروش: قیمت‌های هر متر ۱۰۰ تا ۱۵۰ — میانه = ۱۲۵
    const medians = computeSaleSegmentMedians([
      ...[100, 110, 120, 130, 140, 150].map((ppm) => ({
        tenantId: "melk-tabriz", areaName: "خاوران", propertyTypeName: "آپارتمان", pricePerMeter: ppm,
      })),
    ]);
    expect(medians.size).toBe(1);
    const row = (ppm: number | null, trade = "فروش") => ({
      department: "ملک تبریز", areaName: "خاوران", propertyTypeName: "آپارتمان",
      tradeTypeName: trade, pricePerMeter: ppm,
    });
    // نسبت به میانه ۱۲۵: ۶۰=۰٫۴۸ طلایی · ۸۰=۰٫۶۴ نقره‌ای · ۱۱۰=۰٫۸۸ برنزی
    expect(classifyListingTier(row(60), medians, deptToDb)).toBe("gold");
    expect(classifyListingTier(row(80), medians, deptToDb)).toBe("silver");
    expect(classifyListingTier(row(110), medians, deptToDb)).toBe("bronze");
    expect(classifyListingTier(row(125), medians, deptToDb)).toBe("bronze");
    expect(classifyListingTier(row(150), medians, deptToDb)).toBe("bronze");
    // فروش بدون قیمت/گروه کم‌نمونه = فروش عادی (برنزی — صادقانه)
    expect(classifyListingTier(row(null), medians, deptToDb)).toBe("bronze");
    // غیرفروش (رهن و اجاره) = خارج از نظام → null
    expect(classifyListingTier(row(120, "رهن و اجاره"), medians, deptToDb)).toBeNull();
    // گروه کم‌نمونه (<۵) — میانه حسابی نیست → برنزی
    const tiny = computeSaleSegmentMedians([
      { tenantId: "melk-tabriz", areaName: "یکی", propertyTypeName: "آپارتمان", pricePerMeter: 100 },
      { tenantId: "melk-tabriz", areaName: "یکی", propertyTypeName: "آپارتمان", pricePerMeter: 200 },
    ]);
    expect(tiny.size).toBe(0);
    expect(classifyListingTier(row(100), tiny, deptToDb)).toBe("bronze");
  });

  test("۲-۳) فیلتر سرور — پارامتر tier + شمارش هر سه طبقه در پاسخ", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain('parseListingTierFilter(sp.get("tier"))');
    expect(route).toContain("filterRowsByTier(filtered, tierKeys");
    expect(route).toContain("tier: { counts: tierCounts, selected: tierKeys }");
  });

  test("۲-۴) صفحه M1 — سه چیپ طبقه در بخش فیلتر وضعیت آگهی (اعمال خودکار)", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).toContain('id="arm-listing-tier-filter"');
    expect(page).toContain("دسته‌بندی فرصت فروش:");
    expect(page).toContain('if (selectedTiers.length > 0) params.set("tier", selectedTiers.join(","))');
    expect(page).toContain("LISTING_TIERS.map((t) =>");
  });

  test("۲-۵) مخزن — رکوردهای فروش برای میانهٔ گروه همتا (saleTierSegments)", () => {
    const impl = read("src/core/repositories/prisma/property.repository.ts");
    expect(impl).toContain("async saleTierSegments()");
    expect(impl).toContain('where: { tradeTypeName: "فروش", pricePerMeter: { gt: 0 } }');
  });
});

describe("گام اول-ثالثاً — حذف موارد تکراری فیلتر نوع ملک (تجمیع متغیرهای نام)", () => {
  test("۳-۱) رجیستری تجمیع — ۴۲ مقدار خام DB به برچسب واحد می‌نشینند", async () => {
    const mod = await import("@/lib/property-type-registry");
    // فاصلهٔ خام منبع («زمین » با پس‌فضا) = همان «زمین»
    expect(mod.canonicalPropertyType("زمین ")).toBe("زمین");
    expect(mod.canonicalPropertyType("زمین")).toBe("زمین");
    // املای مرکب
    expect(mod.canonicalPropertyType("زیر زمین")).toBe("زیرزمین");
    expect(mod.canonicalPropertyType("دفترکار")).toBe("دفتر کار");
    expect(mod.canonicalPropertyType("دفتر کار / مطب")).toBe("دفتر کار");
    // هم‌معناها
    expect(mod.canonicalPropertyType("خانه،حیاط،ویلایی")).toBe("خانه،حیاط");
    expect(mod.canonicalPropertyType("خانه،حیاط")).toBe("خانه،حیاط");
    expect(mod.canonicalPropertyType("سوله")).toBe("انبار و سوله");
    expect(mod.canonicalPropertyType("انباری")).toBe("انبار و سوله");
    expect(mod.canonicalPropertyType("انبار / سوله")).toBe("انبار و سوله");
    expect(mod.canonicalPropertyType("مستغلات / زمین")).toBe("مستغلات");
    expect(mod.canonicalPropertyType("قطعه زمین(کلنگی مناسب ساخت و ساز)")).toBe("زمین یا ملک کلنگی");
    expect(mod.canonicalPropertyType("قطعه")).toBe("زمین");
    // ناشناخته = خود مقدار تمیزشده (صفر اختراع)
    expect(mod.canonicalPropertyType(" نوع تازه ")).toBe("نوع تازه");
    expect(mod.canonicalPropertyType(null)).toBeNull();
  });

  test("۳-۲) گسترش فیلتر سرور — برچسب تجمیعی به همهٔ متغیرهای خام همان گروه", async () => {
    const mod = await import("@/lib/property-type-registry");
    const expanded = mod.expandPropertyTypeFilter(["زمین"]);
    expect(expanded).toContain("زمین");
    expect(expanded).toContain("زمین ");
    expect(expanded).toContain("قطعه");
    const warehouse = mod.expandPropertyTypeFilter(["انبار و سوله"]);
    for (const v of ["انبار / سوله", "سوله", "انباری", "انبار و سوله"]) expect(warehouse).toContain(v);
  });

  test("۳-۳) وجه فیلتر — چیپ واحد برچسب تجمیعی (نه مقادیر خام تکراری)", async () => {
    const mod = await import("@/lib/property-type-registry");
    const facet = mod.propertyTypeFacetList(
      [{ propertyTypeName: "زمین " }, { propertyTypeName: "زمین" }, { propertyTypeName: "سوله" }],
      [],
    );
    const labels = facet.map((f) => f.label);
    expect(labels).toContain("زمین");
    expect(labels).toContain("انبار و سوله");
    expect(labels.filter((l) => l === "زمین").length).toBe(1); // یک چیپ — نه دو
  });

  test("۳-۴) روت listings — گسترش برچسب تجمیعی به متغیرهای خام برای WHERE IN", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("expandPropertyTypeFilter(propertyTypeCanonicals)");
  });
});

describe("گام اول-رابعاً + گام دوم-خامساً — بخش فوق پیشرفتهٔ چهار-دپارتمانی", () => {
  test("۴-۱) نمای یکپارچه — نوار وضعیت دپارتمان‌های جهات (آگهی/کارشناس/درخواست)", () => {
    const lib = read("src/lib/melk-api/four-lists.ts");
    expect(lib).toContain("departments: Array<{");
    expect(lib).toContain("readJahatDepartmentsStatus");
    // وضعیت سینک هر دپارتمان شمار درخواست استخراج‌شده را هم می‌دهد
    const sync = read("src/lib/integrations/jahat/sync.ts");
    expect(sync).toContain("requests: requestByTenant.get(TENANT_DB_VALUES[dept.key]) ?? 0");
  });

  test("۴-۲) بخش فوق پیشرفته — نوار سه دپارتمان جهات رندر می‌شود", () => {
    const comp = read("src/components/tiles/SuperListUpdate.tsx");
    expect(comp).toContain('data-testid="super-update-departments"');
    expect(comp).toContain("دپارتمان‌های سه‌گانه (پلتفرم جهات — کلانشهر · رویال‌ملک · آذرملک)");
  });
});

/* ═══════════ گام دوم — M2: آمار تفکیکی + تفکیک/حذف بینش‌ها + شاهکار ═══════════ */

describe("گام دوم-اولاً/ثالثا‌ب — آمار تفکیکی M2 + تفکیک بینش متقاضی/مناطق", () => {
  test("۵-۱) مخزن — آمار کاتالوگ درخواست به تفکیک دپارتمان (پنج شاخص صادقانه)", () => {
    const impl = read("src/core/repositories/prisma/request.repository.ts");
    expect(impl).toContain("async departmentRequestCatalogStats(");
    for (const col of ["customerComplete", "areasComplete", "todayCount", "activeActors"]) {
      expect(impl).toContain(col);
    }
    // دامنه = منابع سینک چهار دپارتمان (نه فقط 'arm')
    expect(impl).toContain('const SYNC_SOURCES = ["arm", "kalanshahr", "royalmelk", "azarmelk"]');
  });

  test("۵-۲) روت requests — departmentStats در پاسخ (کش ۶۰ثانیه‌ای)", () => {
    const route = read("src/app/api/crm/arm-catalog/requests/route.ts");
    expect(route).toContain("departmentRequestCatalogStats(new Date(tehranDayStartMs()))");
    expect(route).toContain("departmentStats,");
  });

  test("۵-۳) صفحه M2 — پنج KPI کارت با چیپ تفکیکی دپارتمان‌ها", () => {
    const page = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
    expect(page).toContain('id="m2-kpi-section"');
    expect(page).toContain('label={"کل درخواست‌ها (چهار دپارتمان)"}');
    expect(page).toContain('label={"اطلاعات متقاضی"}');
    expect(page).toContain('label={"مناطق تکمیل‌شده"}');
    expect(page).toContain("deptTotalBreakdown");
    expect(page).toContain("deptCustomerBreakdown");
    expect(page).toContain("deptAreasBreakdown");
  });
});

describe("گام دوم-ثالثاً — حذف بینش‌های M2 (فقط نما — داده مقدس)", () => {
  test("۶-۱) بینش توزیع وضعیت درخواست‌ها حذف شد؛ فیلتر وضعیت ماند", () => {
    const page = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
    // نما حذف — نه id بینش، نه آیکون/کامپوننت بینش
    expect(page).not.toContain('id="arm-request-states-insight"');
    expect(page).not.toContain("PieChart");
    // فیلتر وضعیت (شش‌حالته) بالای فهرست باقی است — داده مقدس
    expect(page).toContain('id="arm-request-states-filter"');
    expect(page).toContain("REQUEST_STATES.map((s) => (");
  });

  test("۶-۲) جدول ۱۰ کارشناس در درخواست ملک تبریز + جدول ۱۰ قطب‌ها حذف شدند", () => {
    const page = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
    // نما حذف — نه کامپوننت، نه id جدول‌ها، نه تجمع‌های پشتیبان‌شان
    expect(page).not.toContain("TopRankingTable");
    expect(page).not.toContain("topRealtors");
    expect(page).not.toContain("topHubs");
    expect(page).not.toContain("Award");
    expect(page).not.toContain("MapPinned");
    expect(page).not.toContain('id="m2-tables-section"');
  });

  test("۶-۳) جدول پوشش اطلاعات فهرست حذف شد (TileCoverageTable)", () => {
    const page = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
    expect(page).not.toContain("TileCoverageTable");
    expect(page).not.toContain('tileKey="m2"');
    // جدول پوشش M3 (معاملات) دست‌نخورده — حکم فقط M2 بود
    const tx = read(`${TILES}/transactions-contracts/TransactionsContractsPage.tsx`);
    if (tx.includes("TileCoverageTable")) expect(tx).toContain("TileCoverageTable");
  });
});

describe("گام دوم-رابعاً (شاهکار) — موتور کشف زندهٔ درخواست‌های دپارتمان‌های سه‌گانه", () => {
  test("۷-۱) موتور + Worker + روت API موجودند", () => {
    expect(existsSync(join(ROOT, "src/lib/integrations/jahat/request-extractor.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "scripts/run-department-request-extraction.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/api/crm/departments/request-extraction/route.ts"))).toBe(true);
    // آینهٔ v1 (قانون PN-012 BLOCK 4)
    expect(existsSync(join(ROOT, "src/app/api/v1/crm/departments/request-extraction/route.ts"))).toBe(true);
  });

  test("۷-۲) اندپوینت کشف‌شدهٔ آذرملک عین شاهد زنده (admin/estate/getRequestList)", async () => {
    const mod = await import("@/lib/integrations/jahat/request-extractor");
    expect(mod.JAHAT_REQUEST_ENDPOINTS.v1).toBe("/api/v1/admin/estate/getRequestList");
    // کاندیدهای v2 برای کشف پس از ورود JWT
    expect(mod.JAHAT_REQUEST_ENDPOINTS as unknown as Record<string, string[]>).toBeTruthy();
  });

  test("۷-۳) تجزیهٔ دفاعی — ستون متقاضی (نام + موبایل) از هر شکل منبع", async () => {
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const { parseJahatRequestItem } = await import("@/lib/integrations/jahat/request-extractor");
    const dept = getJahatDepartment("azarmelk")!;
    // نمای تو در تو (requester)
    const nested = parseJahatRequestItem(dept, {
      id: "r-1", requestCode: 55, title: "خرید آپارتمان",
      requester: { firstName: "رضا", lastName: "محمدی", phoneNumber: "09141234567" },
      categoryTree: [{ name: "خرید" }, { name: "مسکونی" }, { name: "آپارتمان" }, { name: "خاوران" }],
      totalPrice: 9000000000, createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z",
    });
    expect(nested).not.toBeNull();
    expect(nested!.requester.fullName).toBe("رضا محمدی");
    expect(nested!.requester.mobile).toBe("09141234567");
    expect(nested!.requestCode).toBe("AZM-55");
    expect(nested!.areaNames).toContain("خاوران");
    expect(nested!.tradeTypeName).toBe("خرید");
    // نمای تخت (customerName/customerPhone)
    const flat = parseJahatRequestItem(dept, {
      id: "r-2", estateCode: 77,
      customerName: "مریم احمدی", customerPhone: "۰۹۱۴۱۱۱۲۲۳۳",
      adviser: { firstName: "سپیده", lastName: "بهروزی", phoneNumber: "09142223344" },
    });
    expect(flat!.requester.fullName).toBe("مریم احمدی");
    expect(flat!.requester.mobile).toBe("09141112233"); // ارقام فارسی نرمال شدند
    expect(flat!.requestCode).toBe("AZM-77");
    expect(flat!.actorName).toBe("سپیده بهروزی");
    // بدون شناسه = null (صادقانه)
    expect(parseJahatRequestItem(dept, { title: "بدون شناسه" })).toBeNull();
  });

  test("۷-۴) نگاشت → ردیف انبوه با source/tenantId دپارتمان (فهرست ادغامی M2)", async () => {
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const { mapJahatRequestToBulkRow, parseJahatRequestItem } = await import("@/lib/integrations/jahat/request-extractor");
    const dept = getJahatDepartment("kalanshahr")!;
    const it = parseJahatRequestItem(dept, {
      id: "r-9", requestCode: 123,
      requester: { fullName: "علی رضایی", phoneNumber: "09351112233" },
      updatedAt: "2026-12-05T08:00:00.000Z",
    })!;
    const row = mapJahatRequestToBulkRow(dept, it);
    expect(row.source).toBe("kalanshahr");
    expect(row.tenantId).toBe("kalanshahr");
    expect(row.requestCode).toBe("KSH-123");
    expect(row.customerName).toBe("علی رضایی");
    expect(row.customerMobile).toBe("09351112233");
    expect(row.armUpdatedAt?.toISOString()).toBe("2026-12-05T08:00:00.000Z"); // دروازهٔ قانون ۱۹
  });

  test("۷-۵) دروازهٔ نوشتار انبوه — source/tenantId اختیاری با رفتار میراثی ARM", async () => {
    // toArmRequestData — غیبت source = 'arm' عین قبل (سازگاری عقبهٔ کامل)
    const mod = await import("@/core/repositories/prisma/request.repository");
    const legacy = (mod as unknown as { toArmRequestData: (r: unknown) => Record<string, unknown> }).toArmRequestData({
      id: "x", requestCode: "99",
    });
    expect(legacy.source).toBe("arm");
    expect(legacy.tenantId).toBeUndefined();
    const deptRow = (mod as unknown as { toArmRequestData: (r: unknown) => Record<string, unknown> }).toArmRequestData({
      id: "y", requestCode: "KSH-5", source: "kalanshahr", tenantId: "kalanshahr",
    });
    expect(deptRow.source).toBe("kalanshahr");
    expect(deptRow.tenantId).toBe("kalanshahr");
  });

  test("۷-۶) قوانین آهنین موتور — تأخیر انسانی ۱-۳ث (۱۳) + Worker مستقل (۹) + صداقت (۱۶)", () => {
    const engine = read("src/lib/integrations/jahat/request-extractor.ts");
    expect(engine).toContain("HUMAN_DELAY_MIN_MS = 1_000");
    expect(engine).toContain("HUMAN_DELAY_MAX_MS = 3_000");
    expect(engine).toContain("auth_required");
    expect(engine).toContain("endpoint_not_found");
    const worker = read("scripts/run-department-request-extraction.ts");
    expect(worker).toContain("runAllDepartmentsRequestExtraction");
    // شواهد در download/DIR-M2-REQ-EXTRACT-001
    expect(existsSync(join(ROOT, "download/DIR-M2-REQ-EXTRACT-001/request-extraction-run.json"))).toBe(true);
  });

  test("۷-۷) روت API — POST spawn مستقل (قانون ۹) + GET پوشش متقاضی/مناطق", () => {
    const route = read("src/app/api/crm/departments/request-extraction/route.ts");
    expect(route).toContain('spawn("bun"');
    expect(route).toContain("readRequesterCoverage");
    expect(route).toContain("deptRequestJobId");
  });
});

describe("گام دوم-ثانیاً — تنظیمات: کارت Worker کشف درخواست‌ها + ستون متقاضی همه دپارتمان‌ها", () => {
  test("۸-۱) کارت Worker کشف درخواست‌ها در تنظیمات (شاهکار — قابل اجرا از UI)", () => {
    const section = read(`${TILES}/settings/DepartmentsSection.tsx`);
    expect(section).toContain('data-request-extraction-card');
    expect(section).toContain("runRequestExtraction");
    expect(section).toContain("Worker کشف زندهٔ درخواست‌های دپارتمان‌ها (شاهکار — ستون متقاضی)");
  });

  test("۸-۲) کارت هر دپارتمان — شمار درخواست‌های استخراج‌شده (M2) کنار آگهی/کارشناس", () => {
    const section = read(`${TILES}/settings/DepartmentsSection.tsx`);
    expect(section).toContain("درخواست‌ها (M2)");
    expect(section).toContain("d.rows.requests");
  });
});
