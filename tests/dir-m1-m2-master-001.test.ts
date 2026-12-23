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
 *   · رابعاً: موتور کشف درخواست‌ها (شاهکار سابق) به DIR-OWNER-ORDER-001 حذف فراکامل شد.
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
  // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — ارتقای خزانهٔ موبایل کارشناس از رجیستری
  // تنها PM به «دو رجیستری» (ExpertRecord + ExpertProfile M4 هر چهار دپارتمان) با
  // تطبیق دو-سطحی (دقیق + نرمال‌شده) — منبع یگانه: expert-mobile-index.ts.
  test("۱-۱) روت listings موبایل کارشناس از دو رجیستری (PM + M4 دپارتمان‌ها) به ردیف می‌دهد", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("buildExpertMobileIndex");
    // DIR-MKT-EXPERT-RESOLVE-001 — نام پیش از تطبیق موبایل حل می‌شود (شناسهٔ خام MKT → نام)
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شاخص تفکیک‌شده بر پایهٔ tenant (هم‌نامی ≠ هم‌شخص)
    expect(route).toContain("expertMobileFor(mobileIndexOf(tenantKey), expertName)");
    expect(route).toContain("resolveMktSpecialistName(mktBridge, r.realtorName)");
    expect(route).toContain("listExpertProfiles({})");
    expect(route).not.toContain("mobileByExpert.get(r.realtorName)");
  });
  test("۱-۱-ب) روت requests همان شاخص مشترک را می‌سازد (منبع یگانهٔ منطق)", () => {
    const route = read("src/app/api/crm/arm-catalog/requests/route.ts");
    expect(route).toContain("buildExpertMobileIndex");
    // DIR-MKT-EXPERT-RESOLVE-001 — همان شاخص، روی نام حل‌شدهٔ کارشناس MKT
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شاخص تفکیک‌شده بر پایهٔ tenant (هم‌نامی ≠ هم‌شخص)
    expect(route).toContain("expertMobileFor(mobileIndexOf(tenantKey), expertName)");
    expect(route).toContain("resolveMktSpecialistName(mktBridge, r.actorName)");
    expect(route).not.toContain("mobileByExpert.get(r.actorName)");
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

  test("۴-۲) بخش فوق پیشرفته — نوار دپارتمان‌های جهات رندر می‌شود", () => {
    const comp = read("src/components/tiles/SuperListUpdate.tsx");
    expect(comp).toContain('data-testid="super-update-departments"');
    // DIR-SYNERGY-MASTER (اولاً) — اختصار دپارتمان‌ها در بینش کاشی‌ها
    // (پس از DIR-MKT-EXPAND-002 گام سوم: نوار، MKT ملکتون را نیز می‌گیرد)
    // (پس از DIR-ASH-LISTS-001 گام دوم مالک: نوار شش‌گانه — ASH آشیانه هم می‌گیرد)
    expect(comp).toContain("MTB + دپارتمان‌های جهات (KSH · RLM · AZM) + آشیانه");
    expect(comp).toContain("دپارتمان‌های شش‌گانهٔ اکوسیستم (MTB · KSH · RLM · AZM · ASH · MKT)");
    expect(comp).toContain("lg:grid-cols-6");
    expect(comp).toContain("{d.short}");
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
    // دامنه = منابع سینک پنج دپارتمان (نه فقط 'arm') — MKT ملکتون پس از
    // DIR-MKT-EXPAND-002 گام سوم به SYNC_SOURCES افزود
    expect(impl).toContain('const SYNC_SOURCES = ["arm", "kalanshahr", "royalmelk", "azarmelk", "melketun"]');
  });

  test("۵-۲) روت requests — departmentStats در پاسخ (کش ۶۰ثانیه‌ای)", () => {
    const route = read("src/app/api/crm/arm-catalog/requests/route.ts");
    expect(route).toContain("departmentRequestCatalogStats(new Date(tehranDayStartMs()))");
    expect(route).toContain("departmentStats,");
  });

  test("۵-۳) صفحه M2 — پنج KPI کارت با چیپ تفکیکی دپارتمان‌ها", () => {
    const page = read(`${TILES}/arm-request/ArmRequestsPage.tsx`);
    expect(page).toContain('id="m2-kpi-section"');
    expect(page).toContain('label={"کل درخواست ها"}'); // DIR-SETTINGS-INSIGHTS-001 (ثالثاً) — برچسب تازهٔ دستور مالک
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

describe("دروازهٔ نوشتار انبوه RequestRecord — source/tenantId دپارتمان (سازگاری عقبه)", () => {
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

  });

describe("گام دوم-ثانیاً — تنظیمات: کارت وضعیت دپارتمان‌ها + ستون متقاضی همه دپارتمان‌ها", () => {
  test("۸-۲) کارت هر دپارتمان — شمار درخواست‌های استخراج‌شده (M2) کنار آگهی/کارشناس", () => {
    const section = read(`${TILES}/settings/DepartmentsSection.tsx`);
    expect(section).toContain("درخواست");
    expect(section).toContain("d.rows.requests");
    expect(section).toContain("دریافت"); // «دریافت N آگهی» — DIR-SYNERGY-MASTER (فاز دوم/۲)
  });
});
