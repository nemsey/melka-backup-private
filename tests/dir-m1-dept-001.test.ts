/**
 * تست‌های رگرسیون DIR-TILES-DELETE-001 + DIR-M1-DEPT-001
 * (دستور مالک — «تغییرات در کاشی‌ها» · ۱۴۰۵/۰۹/۲۲)
 * ------------------------------------------------------
 * گام اول: حذف فراکامل کاشی «تطبیق» + تنظیمات مرتبط با آن در تنظیمات
 *   (هشدار فرصت) — حذف نما؛ موتور تطبیق/وزن‌ها/ردّها مقدس ماندگارند.
 * گام دوم:
 *   · اولاً: آمار چهار بینش/KPI کارت M1 به تفکیک دپارتمان‌ها (departmentStats).
 *   · ثانیاً: آدرس/محله آذرملک از زنجیرهٔ موقعیت منبع (categoryTree پنج‌سطحی).
 *   · ثالثاً: حذف بینش توزیع وضعیت ده‌حالته + جدول ۱۰ کارشناسان پرآگهی +
 *     جدول ۱۰ قطب‌های عرضه + جدول پوشش اطلاعات فهرست از کاشی M1 و ایجنتش.
 *
 * اجرا: bun test tests/dir-m1-dept-001.test.ts
 */

import { beforeAll, afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const TILES = "src/core/tiles/tiles";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

/* ═══════════ گام اول — حذف فراکامل کاشی تطبیق ═══════════ */

describe("DIR-TILES-DELETE-001 · گام اول — حذف کاشی تطبیق", () => {
  beforeAll(async () => {
    await import("@/core/tiles/bootstrap");
  });

  test("۱-۱) کاشی «تطبیق» و کاشی «مدیریت مشتری» از رجیستری حذف شدند؛ هوم هفت‌تایی", async () => {
    const { tileRegistry } = await import("@/core/tiles/tile-registry");
    expect(tileRegistry.has("smart-matching")).toBe(false);
    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل بی کم و کاست)
    expect(tileRegistry.has("customer-mgmt")).toBe(false);
    // DIR-CUSTOMERS-TILE-001 (احیا — ۲۰۲۶-۱۲-۲۹): مشتریان چهارم نشست؛ هوم هشت‌تایی شد
    expect(tileRegistry.listRoot("OWNER").map((t) => t.id)).toEqual([
      "file-finder", "arm-listings", "arm-requests", "customers", "transactions-contracts", "experts",
      "changes", "settings",
    ]);
  });

  test("۱-۲) ماژول UI و ایجنت UI کاشی حذف شدند؛ موتور تطبیق مقدس ماند", () => {
    expect(existsSync(join(ROOT, `${TILES}/smart-matching/index.ts`))).toBe(false);
    expect(existsSync(join(ROOT, `${TILES}/smart-matching/SmartMatchingPage.tsx`))).toBe(false);
    expect(existsSync(join(ROOT, "src/core/agent/smart-matching-agent.ts"))).toBe(false);
    // حذف نما — موتور/وزن‌ها/ردّها/اندپوینت‌های داده ماندگارند (قانون دادهٔ مقدس)
    expect(existsSync(join(ROOT, "src/core/matching/matching-engine.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/core/matching/weights-learning.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/api/matching/route.ts"))).toBe(true);
    const agentIdx = read("src/core/agent/index.ts");
    expect(agentIdx).not.toContain('import { smartMatchingAgent } from "./smart-matching-agent"');
    expect(agentIdx).not.toContain("[smartMatchingAgent.tileId, smartMatchingAgent]");
  });

  test("۱-۳) ناوبری/مجوزها: تطبیق از BottomNav و ماتریس نقش و دسترسی پرسنل حذف شد", () => {
    const nav = read("src/components/app/BottomNav.tsx");
    expect(nav).not.toContain('id: "smart-matching"');
    const userModel = read("src/lib/users/user-model.ts");
    expect(userModel).not.toContain('"smart-matching",');
    const personnel = read("src/lib/access/personnel-access.ts");
    expect(personnel).not.toContain('{ id: "smart-matching", title: "تطبیق" }');
  });

  test("۱-۴) تنظیمات: کارت «هشدار فرصت (تطبیق هوشمند)» حذف شد؛ کارهای پس‌زمینه ماند", () => {
    const section = read(`${TILES}/settings/OpportunityJobsSection.tsx`);
    expect(section).toContain("کارهای پس‌زمینه");
    // رندر/فراخوانی حذف شد (کامنت مستندسازی مجاز است — الگوی زنده بررسی می‌شود)
    expect(section).not.toContain("BellRing");
    expect(section).not.toContain('("/api/opportunity-alerts?limit=8")');
    expect(section).not.toContain("interface AlertView");
    const page = read(`${TILES}/settings/SettingsPage.tsx`);
    expect(page).toContain("OpportunityJobsSection");
  });
});

/* ═══════════ گام دوم-اولا — آمار به تفکیک دپارتمان در چهار KPI ═══════════ */

describe("DIR-M1-DEPT-001 · گام دوم-اولا — آمار تفکیکی دپارتمان‌ها", () => {
  test("۲-۱) مخزن: متد departmentCatalogStats با semantic صادقانهٔ میدانی", () => {
    const repo = read("src/core/repositories/prisma/property.repository.ts");
    expect(repo).toContain("async departmentCatalogStats(dayStart: Date)");
    // شمارش واقعی میدانی: نام مالک + موبایل + آدرس (هر سه پر)
    expect(repo).toContain("rawOwnerName: { not: null }, ownerMobile: { not: null }");
    expect(repo).toContain("address: { not: null }");
    const iface = read("src/core/repositories/interfaces/bulk-write.repository.ts");
    expect(iface).toContain("export interface DepartmentCatalogStat");
  });

  test("۲-۲) روت API فهرست آگهی: departmentStats در پاسخ (همیشه هر چهار دپارتمان)", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(route).toContain("repo.departmentCatalogStats(new Date(tehranDayStartMs()))");
    expect(route).toContain("departmentStats,");
  });

  test("۲-۳) صفحه M1: چهار KPI کارت با breakdown دپارتمانی (GOLDEN300 A.3/A.5 — کارت پنجم حذف شد)", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).toContain("deptTotalBreakdown");
    expect(page).toContain("deptOwnerInfoBreakdown");
    expect(page).toContain("deptTodayBreakdown");
    // DIR-step2-GOLDEN300 (گام صفر مالک): کارت «کارشناسان فعال» + deptRealtorsBreakdown حذف شد؛
    // breakdown آدرس نیز در directives بعدی حذف شده بود — این گارد اکنون وضعیت صادقانه را قفل می‌کند.
    expect(page).not.toContain("deptRealtorsBreakdown");
    expect(page).toContain('label={"کل آگهی ها"}'); // DIR-SETTINGS-INSIGHTS-001 (ثانیاً) — برچسب تازهٔ دستور مالک
    expect(page).toContain('label={"اطلاعات مالک"}'); // DIR-MASTER-TOUCH (ثانیاً) — کارت احیاشده
    expect(page).toContain('label={"آدرس تکمیل‌شده"}');
    expect(page).toContain('lg:grid-cols-4'); // DIR-step2-GOLDEN300 A.3: گرید چهارتایی پس از حذف کارت پنجم
    // شاخص مالک+آدرس صادقانهٔ میدانی (قانون ۱۶): rawOwnerName+ownerMobile+address
    expect(page).toContain("s.ownerAddressComplete");
    // KpiCard: prop جدید breakdown
    expect(read("src/components/app/shared/kpi-card.tsx")).toContain("breakdown?: KpiBreakdownItem[]");
  });

  test("۲-۴) رفتار مخزن: شمارش تفکیکی روی دادهٔ واقعی (seed پنج رکوردی)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const db = new PrismaClient();
    const ids: string[] = [];
    const mk = (n: number, tenantId: string, o: { owner?: boolean; addr?: boolean; today?: boolean }) => {
      const id = `dir-m1-dept-test-${n}`;
      ids.push(id);
      return {
        id,
        propertyCode: `DIR-M1-DEPT-${n}`,
        tenantId,
        rawOwnerName: o.owner ? "مالک تست" : null,
        ownerMobile: o.owner ? "09140000000" : null,
        address: o.addr ? "آدرس تست" : null,
        ownerName: `کارشناس تست ${n}`,
        createdAt: o.today ? new Date() : new Date(Date.now() - 90 * 86400_000),
      };
    };
    await db.propertyRecord.createMany({
      data: [
        mk(1, "melk-tabriz", { owner: true, addr: true, today: true }),
        mk(2, "melk-tabriz", { owner: false, addr: true, today: false }),
        mk(3, "kalanshahr", { owner: false, addr: true, today: false }),
        mk(4, "royalmelk", { owner: false, addr: true, today: false }),
        mk(5, "azarmelk", { owner: false, addr: false, today: false }),
      ],
    });
    try {
      const { getPropertyRecordRepository } = await import("@/core/repositories");
      const repo = getPropertyRecordRepository();
      const dayStart = new Date(Date.now() - 3600_000);
      const stats = await repo.departmentCatalogStats(dayStart);
      const tab = stats.find((s) => s.tenantId === "melk-tabriz");
      const ksh = stats.find((s) => s.tenantId === "kalanshahr");
      expect(tab).toBeDefined();
      expect(ksh).toBeDefined();
      // شمارش واقعی میدانی — هرچه در seed گذاشتیم (نه برچسب دستهٔ استخراج)
      expect(ksh!.total).toBeGreaterThanOrEqual(1);
      expect(ksh!.addressComplete).toBeGreaterThanOrEqual(1);
      expect(ksh!.ownerComplete).toBe(0);
      expect(ksh!.todayCount).toBe(0);
    } finally {
      await db.propertyRecord.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    }
  });
});

/* ═══════════ گام دوم-ثانیا — آدرس/محله آذرملک از زنجیرهٔ موقعیت منبع ═══════════ */

describe("DIR-M1-DEPT-001 · گام دوم-ثانیا — استخراج آدرس به هر طریق ممکن", () => {
  test("۳-۱) v1LocationAddress: approximateAddress خام وگرنه «منطقه، محله»", async () => {
    const { v1LocationAddress } = await import("@/lib/integrations/jahat/mappers");
    expect(v1LocationAddress("چهارراه طالقانی ، آزادی", "منطقه", "محله")).toBe("چهارراه طالقانی ، آزادی");
    expect(v1LocationAddress(null, "ائل گلی", "زعفرانیه")).toBe("ائل گلی، زعفرانیه");
    expect(v1LocationAddress("   ", "ائل گلی", "زعفرانیه")).toBe("ائل گلی، زعفرانیه");
    expect(v1LocationAddress(null, "نصر", null)).toBe("نصر");
    expect(v1LocationAddress(null, null, null)).toBeNull();
  });

  test("۳-۲) deriveCategoryV1: المان پنجم (محله) دیگر دور ریخته نمی‌شود", async () => {
    const { deriveCategoryV1 } = await import("@/lib/integrations/jahat/mappers");
    const cat = deriveCategoryV1(
      [{ name: "فروش" }, { name: "تجاری" }, { name: "مغازه" }, { name: "ائل گلی " }, { name: "زعفرانیه" }],
      "زعفرانیه",
    );
    expect(cat.areaName).toBe("ائل گلی");
    expect(cat.lineName).toBe("زعفرانیه"); // پیش از DIR-M1-DEPT-001: همیشه null بود!
    expect(cat.tradeTypeName).toBe("فروش");
    expect(cat.propertyTypeName).toBe("مغازه");
  });

  test("۳-۳) مپر v1: address از زنجیرهٔ موقعیت؛ وصلهٔ عمق: منطقه/محله/آدرس", () => {
    const mappers = read("src/lib/integrations/jahat/mappers.ts");
    expect(mappers).toContain("const address = v1LocationAddress(e.approximateAddress, cat.areaName, cat.lineName)");
    expect(mappers).toContain("d.allParents?.[0]?.name");
    expect(mappers).toContain("patch.address = detailAddress");
    const client = read("src/lib/integrations/jahat/client.ts");
    expect(client).toContain("allParents?:");
  });

  test("۳-۴) مالک دپارتمان‌ها: API عمومی فاقد مالک — صفر جعل (قانون ۴/۱۶)", () => {
    // مپرها موبایل کارشناس را هرگز به‌جای مالک نمی‌نشانند — عین سند PN-087
    const mappers = read("src/lib/integrations/jahat/mappers.ts");
    expect(mappers).toContain("ownerMobile: null");
    expect(mappers).toContain("rawOwnerName");
  });
});

/* ═══════════ گام دوم-ثالثا — حذف بینش/جدول‌های چهارگانه ═══════════ */

describe("DIR-M1-DEPT-001 · گام دوم-ثالثا — حذف فراکامل بینش/جدول‌ها", () => {
  test("۴-۱) صفحه M1: بینش توزیع وضعیت ده‌حالته حذف شد (فیلتر وضعیت ماند)", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    expect(page).not.toContain('id="arm-listing-states-insight"');
    expect(page).not.toContain('{"توزیع وضعیت آگهی‌ها (نظام ده‌حالته)"}');
    // فیلتر چندانتخابی وضعیت (گروه فیلتر) دست‌نخورده ماند
    expect(page).toContain('id="arm-listing-states-filter"');
    expect(page).toContain("toggleState");
  });

  test("۴-۲) صفحه M1: جدول‌های برترین‌ها و پوشش حذف شدند (صفر رندر/محاسبه)", () => {
    const page = read(`${TILES}/arm-listing/ArmListingsPage.tsx`);
    // رندر JSX حذف شد (کامنت مستندسازی تاریخی مجاز است — رندر زنده بررسی می‌شود)
    expect(page).not.toMatch(/<TopRankingTable/);
    expect(page).not.toMatch(/<TileCoverageTable/);
    expect(page).not.toContain('id="m1-top-realtors"');
    expect(page).not.toContain('id="m1-top-hubs"');
    expect(page).not.toContain('id="m1-tables-section"');
    // تجمع‌های دادهٔ جدول‌ها هم حذف شدند (topRealtors/topHubs — محاسبه مرده نیست)
    expect(page).not.toContain("const topRealtors");
    expect(page).not.toContain("const topHubs");
  });

  test("۴-۳) ایجنت M1: دامنه‌های حذف‌شده از رجیستری بینش خارج شدند", async () => {
    const { getAgent } = await import("@/core/agent");
    const agent = getAgent("arm-listings");
    expect(agent).not.toBeNull();
    const domains = (agent as unknown as { insightDomains: readonly string[] }).insightDomains;
    expect(domains).not.toContain("TOP_EXPERTS");
    expect(domains).not.toContain("REGION");
    expect(domains).not.toContain("COVERAGE");
    expect(domains).toContain("VOLUME");
    expect(domains).toContain("FRESHNESS");
    expect(domains).toContain("VISIT_ATTENTION");
    const agentSrc = read("src/core/agent/arm-listing-agent.ts");
    expect(agentSrc).not.toContain('domain: "TOP_EXPERTS"');
    expect(agentSrc).not.toContain('domain: "REGION"');
    expect(agentSrc).not.toContain('domain: "COVERAGE"');
    expect(agentSrc).not.toContain("buildCoverageInsight");
    expect(agentSrc).not.toContain("key: \"al-top-experts\"");
    expect(agentSrc).not.toContain("key: \"al-region\"");
    expect(agentSrc).not.toContain("key: \"al-list-coverage\"");
    expect(agentSrc).toContain("departmentCatalogStats");
  });

  test("۴-۴) تعریف کاشی M1: insightDomains با کاشی هم‌سو شد", async () => {
    const { tileRegistry } = await import("@/core/tiles/tile-registry");
    const tile = tileRegistry.get("arm-listings")!;
    expect(tile.agent!.insightDomains).toContain("VOLUME");
    expect(tile.agent!.insightDomains).not.toContain("COVERAGE");
  });
});

afterAll(() => {
  // cleanup درون تست ۲-۴ انجام می‌شود — این‌جا فقط برای bunsen-test lifecycle
});
