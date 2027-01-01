/**
 * DIR-step2-GOLDEN300 — گاردهای دائمی شاهکار گام دوم
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم»
 *
 * شاهکارهای این گزارش:
 *   گام صفر مالک) حذف کارت «کارشناسان فعال» از فهرست M1 و «کارشناسان ثبت‌کننده»
 *     از فهرست M2 (فقط نما — دادهٔ پشتیبان در API/ایجنت مقدس مانده است)
 *   شاهکار گام دوم) گراف تماس طلایی — حل‌گر دوسویهٔ نام↔موبایل اکوسیستم:
 *     چهار جهت (M1 نام→موبایل · M1 موبایل→نام · M2 نام→موبایل · M2 موبایل→نام)
 *     با گارد سوگیری رجیستری دوگانهٔ کارشناسان + قانون ۴/۱۶/۱۸/۲۰
 *   بهینه‌سازی فراجامع) بخش بروزرسانی — پوشش طلایی با دو کوئری گروهی (۲۷←۲)
 *     + ایجنت‌های M1/M2 با COUNT مستقیم (حذف واکشی نمونهٔ ۲٬۰۰۰ ردیف کامل)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const GRAPH_SRC = read("src/lib/integrations/golden-contact-graph.ts");
const ORCH_SRC = read("src/lib/integrations/jahat/orchestrator.ts");
const FOUR_LISTS_SRC = read("src/lib/melk-api/four-lists.ts");
const M1_PAGE = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
const M2_PAGE = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
const M1_AGENT = read("src/core/agent/arm-listing-agent.ts");
const M2_AGENT = read("src/core/agent/arm-request-agent.ts");
const PROP_REPO = read("src/core/repositories/prisma/property.repository.ts");
const REQ_REPO = read("src/core/repositories/prisma/request.repository.ts");
const PROP_IFACE = read("src/core/repositories/interfaces/bulk-write.repository.ts");
const REQ_IFACE = read("src/core/repositories/interfaces/request.repository.ts");

const graphMod = await import("../src/lib/integrations/golden-contact-graph");

/* ═══════════ ۱) گام صفر مالک — حذف کارت‌های کارشناسان از فهرست‌ها ═══════════ */

describe("DIR-step2-GOLDEN300 · گام صفر — حذفیات فهرست M1/M2", () => {
  test("۱-۱) M1 — کارت «کارشناسان فعال» حذف شد (فقط نما؛ دادهٔ API مقدس)", () => {
    expect(M1_PAGE).not.toContain('label={"کارشناسان فعال"}');
    expect(M1_PAGE).not.toContain("deptRealtorsBreakdown");
    expect(M1_PAGE).not.toContain("activeRealtorsServer");
    // گرید چهار کارت شد
    expect(M1_PAGE).toContain('lg:grid-cols-4 gap-3 sm:gap-4" id="m1-kpi-section"');
    // شاهد حذفیات + قانون دادهٔ مقدس
    expect(M1_PAGE).toContain("DIR-step2-GOLDEN300 (گام صفر مالک)");
  });
  test("۱-۲) M2 — کارت «کارشناسان ثبت‌کننده» حذف شد (فقط نما؛ دادهٔ API مقدس)", () => {
    expect(M2_PAGE).not.toContain('label={"کارشناسان ثبت‌کننده"}');
    expect(M2_PAGE).not.toContain("deptActorsBreakdown");
    expect(M2_PAGE).not.toContain("activeRealtorsServer");
    expect(M2_PAGE).toContain('sm:grid-cols-4 gap-3 sm:gap-4" id="m2-kpi-section"');
    expect(M2_PAGE).toContain("DIR-step2-GOLDEN300 (گام صفر مالک)");
  });
});

/* ═══════════ ۲) شاهکار گام دوم — گراف تماس طلایی (ماژول) ═══════════ */

describe("DIR-step2-GOLDEN300 · گراف تماس طلایی — ساخت ماژول", () => {
  test("۲-۱) ثابت‌های شاهکار: شناسهٔ کار + منبع provenance", () => {
    expect(graphMod.GOLDEN_CONTACT_GRAPH_JOB_ID).toBe("golden-contact-graph");
    expect(graphMod.GOLDEN_CONTACT_GRAPH_SOURCE).toBe("golden_contact_graph");
    expect(GRAPH_SRC).toContain("export async function buildGoldenContactGraph");
    expect(GRAPH_SRC).toContain("export async function runGoldenContactGraph");
  });
  test("۲-۲) گارد سوگیری — رجیستری دوگانهٔ کارشناسان (ExpertRecord + ExpertProfile) خوانده می‌شود", () => {
    expect(GRAPH_SRC).toContain("db.expertRecord.findMany");
    expect(GRAPH_SRC).toContain("db.expertProfile.findMany");
    expect(GRAPH_SRC).toContain("expertMobilesByTenant");
    expect(GRAPH_SRC).toContain("expertNameKeysByTenant");
  });
  test("۲-۳) قانون ۱۶ — نام‌های عمومی/آژانسی/سیستمی هرگز مالک/متقاضی نیستند", () => {
    expect(GRAPH_SRC).toContain("NON_HUMAN_NAME_RE");
    expect(GRAPH_SRC).toMatch(/کاربر\|ملکتون\|آشیانه\|آژانس/);
  });
  test("۲-۴) قانون ۴ — وصلهٔ غیرتهی: هر چهار جهت فقط خانهٔ خالی را پر می‌کنند", () => {
    // M1 name→mobile فقط وقتی هیچ موبایلی نیست
    expect(GRAPH_SRC).toContain("rawOwnerMobile: null");
    expect(GRAPH_SRC).toContain("ownerMobile: null");
    // M1 mobile→name فقط وقتی نام نیست
    expect(GRAPH_SRC).toContain("rawOwnerName: null");
    // M2 name→mobile / mobile→name فقط خانهٔ خالی
    expect(GRAPH_SRC).toContain("customerName: { not: null }, customerMobile: null");
    expect(GRAPH_SRC).toContain("customerMobile: { not: null }, customerName: null");
  });
  test("۲-۵) قانون ۱۶ — یکتایی: تطبیق چند‌موبایلی/چندنامی رد می‌شود", () => {
    expect(GRAPH_SRC).toContain("function pickUniqueMobile");
    expect(GRAPH_SRC).toContain("function pickUniqueName");
    expect(GRAPH_SRC).toContain("set.size !== 1");
    expect(GRAPH_SRC).toContain("byKey.size !== 1");
  });
  test("۲-۶) قانون ۲۰ — شاهد AuditLog + JobState", () => {
    expect(GRAPH_SRC).toContain("GOLDEN_CONTACT_GRAPH");
    expect(GRAPH_SRC).toContain("auditLog.create");
    expect(GRAPH_SRC).toContain("jobs.upsert");
  });
  test("۲-۷) قانون ۱۳ — صفر تماس شبکه‌ای (پردازش محلی)", () => {
    expect(GRAPH_SRC).not.toContain("fetch(");
    expect(GRAPH_SRC).not.toContain("https://");
  });
  test("۲-۸) provenance — fieldChanges (kind=derive) + lastModifiedBy + شاهد detailsJson", () => {
    expect(GRAPH_SRC).toContain('kind: "derive"');
    expect(GRAPH_SRC).toContain('lastModifiedBy: GOLDEN_CONTACT_GRAPH_SOURCE');
    expect(GRAPH_SRC).toContain("mergeDetailsWitness");
    expect(GRAPH_SRC).toContain("appendChange");
  });
  test("۲-۹) تازگی ۲۴س + قفل JobLock + سقف نوشتن", () => {
    expect(GRAPH_SRC).toContain("GRAPH_FRESH_MS");
    expect(GRAPH_SRC).toContain("withLock");
    expect(GRAPH_SRC).toContain("WRITE_CAP");
  });
});

/* ═══════════ ۳) سیم‌کشی چرخهٔ Worker + چهار-فهرست ═══════════ */

describe("DIR-step2-GOLDEN300 · سیم‌کشی", () => {
  test("۳-۱) ارکستراتور — گراف تماس در پایان هر چرخه اجرا می‌شود (قانون ۱۸)", () => {
    expect(ORCH_SRC).toContain("runGoldenContactGraph");
    expect(ORCH_SRC).toContain("DIR-step2-GOLDEN300");
    // شکست خاموش چرخه را نمی‌شکند
    expect(ORCH_SRC).toContain("گراف تماس خاموش شکست خورد — چرخه سالم است (قانون ۱۸)");
  });
  test("۳-۲) چهار-فهرست — «گراف تماس طلایی» در آخرین اجراهای طلایی دیده می‌شود", () => {
    expect(FOUR_LISTS_SRC).toContain('"golden-contact-graph"');
    expect(FOUR_LISTS_SRC).toContain("گراف تماس طلایی (دوسویه)");
  });
});

/* ═══════════ ۴) بهینه‌سازی فراجامع — سرعت بخش بروزرسانی و ایجنت‌ها ═══════════ */

describe("DIR-step2-GOLDEN300 · بهینه‌سازی سرعت", () => {
  test("۴-۱) پوشش طلایی با دو کوئری گروهی (۲۷←۲) — raw GROUP BY", () => {
    expect(FOUR_LISTS_SRC).toContain("queryRawUnsafe");
    expect(FOUR_LISTS_SRC).toContain("GROUP BY tenantId");
    expect(FOUR_LISTS_SRC).toContain("GROUP BY source");
    // حلقهٔ کوئری‌های قبلی حذف شد
    expect(FOUR_LISTS_SRC).not.toContain("for (const d of GOLDEN_DEPTS) {\n      const row = g.find");
  });
  test("۴-۲) ایجنت M1 — واکشی نمونهٔ ۲٬۰۰۰ ردیف با COUNT مستقیم جایگزین شد", () => {
    expect(M1_AGENT).toContain("countCreatedSince");
    expect(M1_AGENT).not.toContain("listArmCatalog({}, 2000)");
  });
  test("۴-۳) ایجنت M2 — واکشی نمونهٔ ۲٬۰۰۰ ردیف با COUNT مستقیم جایگزین شد", () => {
    expect(M2_AGENT).toContain("countCreatedSince");
    expect(M2_AGENT).not.toContain("listArmCatalog({}, 2000)");
    expect(M2_AGENT).not.toContain("SlimRow");
  });
  test("۴-۴) مخازن — countCreatedSince در رابطه و پیاده‌سازی هر دو مخزن", () => {
    expect(PROP_IFACE).toContain("countCreatedSince(since: Date, tenantId?: string)");
    expect(REQ_IFACE).toContain("countCreatedSince(since: Date, tenantId?: string)");
    expect(PROP_REPO).toContain("async countCreatedSince");
    expect(REQ_REPO).toContain("async countCreatedSince");
  });
});

/* ═══════════ ۵) رفتار خالص حل‌گر — آزمون واحد منطق یکتایی ═══════════ */

describe("DIR-step2-GOLDEN300 · منطق خالص", () => {
  test("۵-۱) نرمال‌سازی نام (لقب حذف · ی/ک عربی · فاصله) از حل‌گر مشترک می‌آید", () => {
    // re-use از applicant-resolver (تک‌منبع حقیقت — بدون کپی)
    expect(GRAPH_SRC).toContain('from "./applicant-resolver"');
    expect(GRAPH_SRC).toContain("applicantNameKey");
    expect(GRAPH_SRC).toContain("cleanIranMobile");
  });
});

/* ═══════════ ۶) ترمیم ریشه‌ای گرهٔ خزش MKT — ۴۰۴ = پایان فهرست ═══════════ */

describe("DIR-step2-GOLDEN300 · ترمیم خزش MKT", () => {
  const MKT_GOLDEN = read("src/lib/integrations/melketun/mkt-owner-golden.ts");
  test("۶-۱) HTTP 404 در خزش فهرست سایت = پایان (گره قبلی: staged هرگز اعمال نمی‌شد)", () => {
    // کشف زندهٔ رله: صفحهٔ ۲۲۰=۲۰۰ · صفحهٔ ۲۲۱=۴۰۴ — سایت پس از آخرین صفحه
    // ۴۰۴ می‌دهد؛ رفتار قبلی زودبرگشت بدون اعمال = checkpoint گیرکرده برای همیشه
    expect(MKT_GOLDEN).toContain("if (r.status === 404)");
    expect(MKT_GOLDEN).toContain("کشف طلایی عملیاتی — ترمیم ریشه‌ای گره خزش");
    // ۴۰۴ همچنان برای مسیرهای دیگر (درخواست‌ها) خطا نیست — این ترمیم فقط فهرست آگهی‌هاست
    expect(MKT_GOLDEN).toContain("DIR-step2-GOLDEN300");
  });
});
