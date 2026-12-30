/**
 * DIR-M3-M2-AZM-2026-12-26 — گارد رگرسیون حذفیات + ترمیم‌های پنج‌گانه مالک
 * ---------------------------------------------------------------------------
 * گام ۱: حذفیات M3 (جدول پوشش + کارشناسان برتر UI + سه بینش ایجنت)
 * گام ۲: تکمیل ثبت‌کنندهٔ کدملک/کددرخواست M3 (نام + موبایل + پشتیبان صورت‌وضعیت)
 * گام ۴: ترمیم ستون کارشناس AZM (سوگیری متقاضی → ممنوع در نگاشت)
 * گام ۵-ت: حذفیات M2 (سه بینش)
 * گام ۵-ث: تغییر نام «حساب مالک» + پیش‌فرض موبایل مالک + پیش‌فرض MKT
 * گام ۵-پ: یکسان‌سازی منبع آمار ACTIVITY با فهرست M4
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const AGENT_M2 = readFileSync("src/core/agent/arm-request-agent.ts", "utf8");
const AGENT_M3 = readFileSync("src/core/agent/transactions-contracts-agent.ts", "utf8");
const TAB_M3 = readFileSync("src/core/tiles/tiles/transactions-contracts/TransactionsTab.tsx", "utf8");
const TILE_M3 = readFileSync("src/core/tiles/tiles/transactions-contracts/index.ts", "utf8");
const TILE_M2 = readFileSync("src/core/tiles/tiles/arm-request/index.ts", "utf8");
const SECTION = readFileSync("src/core/tiles/tiles/settings/SystemTokensSection.tsx", "utf8");
const TXENRICH = readFileSync("src/lib/melk-api/tx-enrichment.ts", "utf8");
const DISCOVERY = readFileSync("src/lib/integrations/jahat/owner-discovery.ts", "utf8");
const MKT = readFileSync("src/lib/integrations/melketun/mkt-connector.ts", "utf8");
const ANALYZERS = readFileSync("src/core/agent/analyzers.ts", "utf8");
const AGENT_M4 = readFileSync("src/core/agent/expert-agent.ts", "utf8");

describe("DIR-M3-M2-AZM-2026-12-26 · گام اول — حذفیات فراکامل M3", () => {
  test("۱-الف) ایجنت M3: بینش کارشناسان برتر حذف شد (کد + دامنه — نشانگر مستندات فقط نام می‌برد)", () => {
    expect(AGENT_M3).not.toContain('key: "tc-top-experts"');
    expect(AGENT_M3).not.toContain('domain: "TOP_EXPERTS"');
    expect(AGENT_M3).not.toContain('"TOP_EXPERTS",');
    expect(AGENT_M3).not.toContain("topExpertsByTxType(");
  });
  test("۱-ب) ایجنت M3: بینش قراردادهای بدون هولوگرام حذف شد", () => {
    expect(AGENT_M3).not.toContain('key: "tc-document"');
    expect(AGENT_M3).not.toContain('domain: "DOCUMENT"');
    expect(AGENT_M3).not.toContain('"DOCUMENT",');
  });
  test("۱-پ) ایجنت M3: بینش پوشش اطلاعات فهرست معاملات حذف شد", () => {
    expect(AGENT_M3).not.toContain('key: "tc-info-coverage"');
    expect(AGENT_M3).not.toContain('domain: "INFO_COVERAGE"');
    expect(AGENT_M3).not.toContain('"INFO_COVERAGE",');
    expect(AGENT_M3).not.toContain("computeTxInfoCoverage");
  });
  test("۱-ت) تب معاملات M3: کارت کارشناسان برتر و جدول پوشش حذف شدند", () => {
    expect(TAB_M3).not.toContain("<TileCoverageTable");
    expect(TAB_M3).not.toContain("topExpertsByTxType(");
    expect(TAB_M3).not.toContain("topExperts.sale");
    expect(TAB_M3).not.toContain('tileKey="m3"');
  });
  test("۱-ث) قرارداد کاشی M3: insightDomains با ایجنت هم‌سو شد", () => {
    expect(TILE_M3).not.toContain('"DOCUMENT"');
    expect(TILE_M3).not.toContain('"TOP_EXPERTS"');
    expect(TILE_M3).not.toContain('"INFO_COVERAGE"');
    expect(TILE_M3).toContain('"SHARE_AGGREGATE"');
  });
});

describe("DIR-M3-M2-AZM-2026-12-26 · گام دوم — تکمیل ثبت‌کنندهٔ M3 (نام+موبایل)", () => {
  test("۲-الف) غنی‌سازی: فیلدهای موبایل + منبع ثبت‌کننده افزوده شدند", () => {
    expect(TXENRICH).toContain("propertyRegistrarMobile");
    expect(TXENRICH).toContain("requestRegistrarMobile");
    expect(TXENRICH).toContain("propertyRegistrarSource");
    expect(TXENRICH).toContain("requestRegistrarSource");
    expect(TXENRICH).toContain("registrarMobileLookup");
  });
  test("۲-ب) پشتیبان صادقانه: مشاور اصلی خود معامله (DIR-ELAHE-ATTR-001 — جایگزین tx-creator)", () => {
    // DIR-ELAHE-ATTR-001 (۲۰۲۶-۱۲-۳۰): fallback قدیم (خالق معامله — ۹۴٫۷٪ به نام
    // «الهه عبدالهی») سوگیری ثبت‌کننده بود؛ نردبان جدید: catalog > tx-realtor > null.
    expect(TXENRICH).toContain("parseTxCreatorFullName"); // صادر مانده (سازگاری عقبه)
    expect(TXENRICH).toContain("creator?.identifier?.fullName"); // پارسر خالص باقی است
    expect(TXENRICH).toContain("txPrimaryRealtorName"); // پشتیبان جدید: مشاور معامله
    expect(TXENRICH).toContain('"tx-realtor"'); // منبع جدید — صادقانه برچسب‌خورده
    expect(TXENRICH).not.toContain('"tx-creator"'); // کانال سوگیری حذف شد
  });
  test("۲-پ) روت معاملات: شاخص موبایل M4 تبریز پاس می‌شود", () => {
    const route = readFileSync("src/app/api/crm/transactions/route.ts", "utf8");
    expect(route).toContain("registrarMobileLookup");
    expect(route).toContain("buildExpertMobileIndex");
  });
  test("۲-ت) UI: موبایل زیر نام ثبت‌کننده در کدملک/کددرخواست", () => {
    expect(TAB_M3).toContain("propertyRegistrarMobile");
    expect(TAB_M3).toContain("requestRegistrarMobile");
    expect(TAB_M3).toContain("موبایل ثبت‌نشده");
  });
});

describe("DIR-M3-M2-AZM-2026-12-26 · گام چهارم — ترمیم ستون کارشناس AZM", () => {
  test("۴-الف) نگاشت درخواست کشف: بلوک user (متقاضی) هرگز به کارشناس نمی‌رود", () => {
    expect(DISCOVERY).toContain("req.adviser ?? req.realtor ?? req.relatedRealtor ?? req.agent");
    expect(DISCOVERY).not.toContain("req.relatedRealtor ?? req.user ?? req.agent");
    expect(DISCOVERY).toContain("DIR-AZM-REGISTRAR-CLEANUP-2026-12-26");
  });
});

describe("DIR-M3-M2-AZM-2026-12-26 · گام پنجم-ت — حذفیات M2", () => {
  test("۵ت-الف) بینش کارشناسان پردرخواست MTB حذف شد", () => {
    expect(AGENT_M2).not.toContain('key: "ar-top-experts"');
    expect(AGENT_M2).not.toContain('domain: "TOP_EXPERTS"');
    expect(AGENT_M2).not.toContain('"TOP_EXPERTS"');
    expect(AGENT_M2).not.toContain("byActor");
  });
  test("۵ت-ب) بینش ترکیب وضعیت درخواست‌ها حذف شد", () => {
    expect(AGENT_M2).not.toContain('key: "ar-status"');
    expect(AGENT_M2).not.toContain('domain: "COMPOSITION"');
    expect(AGENT_M2).not.toContain('"COMPOSITION"');
    expect(AGENT_M2).not.toContain("byStatus");
  });
  test("۵ت-پ) بینش پوشش اطلاعات فهرست درخواست MTB حذف شد (سرویس پوشش مستقل ماند)", () => {
    expect(AGENT_M2).not.toContain('key: "ar-list-coverage"');
    expect(AGENT_M2).not.toContain("buildCoverageInsight");
    // سرویس پوشش (/api/coverage) همچنان هر چهار کاشی را سرو می‌دهد — حذف فقط بینش بود
    const coverage = readFileSync("src/lib/services/coverage.ts", "utf8");
    expect(coverage).toContain('"M2 درخواست MTB"');
    expect(coverage).toContain('"M3 معاملات MTB"');
  });
  test("۵ت-ت) قرارداد کاشی M2: فقط VOLUME + FRESHNESS", () => {
    expect(TILE_M2).toContain('insightDomains: ["VOLUME", "FRESHNESS"]');
  });
});

describe("DIR-M3-M2-AZM-2026-12-26 · گام پنجم-ث — حساب مالک + پیش‌فرض‌ها", () => {
  test("۵ث-الف) عنوان بخش در UI: «حساب مالک» — عنوان قدیمی رندر نمی‌شود", () => {
    expect(SECTION).toContain("<h2 className=\"text-sm font-bold\">حساب مالک</h2>");
    expect(SECTION).not.toContain("<h2 className=\"text-sm font-bold\">توکن سامانه‌ها</h2>");
    // پیام‌های راهنما نیز نام تازه را می‌گویند
    for (const f of [
      "src/lib/integrations/jahat/owner-discovery.ts",
      "src/lib/integrations/melketun/mkt-connector.ts",
      "src/lib/integrations/ashyaneh/ashyaneh-connector.ts",
      "src/lib/integrations/jahat/session-renewal.ts",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src).not.toContain("از بخش «توکن سامانه‌ها»");
      expect(src).toContain("«حساب مالک»");
    }
  });
  test("۵ث-ب) پیش‌فرض موبایل مالک در کارت‌های جهات (۰۹۱۴۸۴۱۲۵۸۳)", () => {
    expect(SECTION).toContain('useState("09148412583")');
  });
  test("۵ث-پ) پیش‌فرض یوزر/پسورد MKT (Sarmasti)", () => {
    expect(SECTION).toContain('useState("Sarmasti")');
    expect(SECTION).toContain('useState("sar@3381")');
  });
  test("۵ث-ت) MKT: سشن پایدار خزانه + طبقه‌بندی صادقانهٔ شبکه", () => {
    expect(MKT).toContain("readMktCrmSession");
    expect(MKT).toContain("storeMktCrmSession");
    expect(MKT).toContain("mktSessionAlive");
    expect(MKT).toContain("MktCookieJar.fromRecord");
    expect(MKT).toContain('e.includes("در دسترس نیست") || e.includes("HTTP 0")');
  });
});

describe("DIR-M3-M2-AZM-2026-12-26 · گام پنجم-پ — یکسان‌سازی آمار ایجنت M4", () => {
  test("۵پ-الف) ACTIVITY از همان رجیستری فهرست M4 می‌شمارد (ExpertProfile)", () => {
    expect(AGENT_M4).toContain("expertBaseStats(profiles.map");
    expect(ANALYZERS).toContain("expertBaseStats(experts: Array<{ active: boolean }>)");
  });
});
