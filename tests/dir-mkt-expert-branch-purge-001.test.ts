/**
 * گارد DIR-MKT-EXPERT-BRANCH-PURGE-001 — سه گام دستور مالک ۱۴۰۵/۱۰/۰۱
 * ---------------------------------------------------------------------------
 * گام اول: کاشی معاملات فقط MTB (سنجاق department=tabriz · حذف ستون/فیلتر دپارتمان)
 * گام دوم: ستون «کارشناس» M1/M2 — نام آژانس/شعبه/حساب سیستمی هرگز نام کارشناس نیست
 *           (شواهد مالک: ME۸۳۲۹ «رضانژاد تبریز» · POT۴۳۸۷ «شعبه رضانژاد»)
 * گام سوم: ستون «شعبه» — تفکیک دپارتمانی؛ شعبهٔ MTB هرگز برای رکورد MKT
 *           (شاهد مالک: POT۴۴۸۹ «باغلارباغی» که در MKT وجود ندارد)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  isVtigerUserId,
  isMktAgencyActor,
  isMktNonPersonActor,
  resolveMktSpecialistName,
  parseMktSpecialistIdFromDetailsJson,
  parseMktAssignedUserFromInputsJson,
  buildMktSpecialistBridgeFromRows,
} from "@/lib/integrations/melketun/mkt-specialist-resolver";
import { mktFilingToProperty, mktPotentialToRequest } from "@/lib/integrations/melketun/mkt-connector";
import { MKT_BRANCHES, isMktBranch, LISTING_BRANCH_FILTERS, TABRIZ_BRANCHES } from "@/lib/branches";

const read = (p: string): string => readFileSync(p, "utf8");

/* ═══════════════ گام اول — کاشی معاملات فقط MTB ═══════════════ */

describe("DIR-MKT-EXPERT-BRANCH-PURGE-001 · گام ۱) کاشی معاملات فقط MTB", () => {
  const M3 = read("src/core/tiles/tiles/transactions-contracts/TransactionsTab.tsx");
  test("۱-الف: واکشی همیشه department=tabriz سنجاق است", () => {
    expect(M3).toContain('params.set("department", "tabriz")');
  });
  test("۱-ب: فیلتر چندانتخابی دپارتمان و ستون دپارتمان حذف شدند", () => {
    expect(M3).not.toContain('id="m3-departments-filter"');
    expect(M3).not.toContain("data-department-cell");
    expect(M3).not.toContain(">دپارتمان</TableHead>");
    expect(M3).not.toContain("departments: []");
  });
  test("۱-پ: روت معاملات همچنان چند-دپارتمانی است (API عمومی — سنجاق فقط در کاشی)", () => {
    const route = read("src/app/api/crm/transactions/route.ts");
    expect(route).toContain("parseDepartmentParams");
    expect(route).toContain("departmentIn");
  });
});

/* ═══════════════ گام دوم — مقادیر غیر-انسانی هرگز نام کارشناس نیست ═══════════════ */

describe("DIR-MKT-EXPERT-BRANCH-PURGE-001 · گام ۲) تشخیص مقادیر غیر-انسانی", () => {
  test("۲-الف: نام آژانس‌های MKT شناسایی می‌شوند (شاهد ME۸۳۲۹)", () => {
    expect(isMktAgencyActor("رضانژاد تبریز")).toBe(true);
    expect(isMktAgencyActor("آسمان تبریز")).toBe(true);
    expect(isMktAgencyActor("17 شهریور تبریز")).toBe(true);
    expect(isMktAgencyActor("آرزو نجفی")).toBe(false); // نام واقعی کارشناس
  });
  test("۲-ب: حساب شعبه‌ای و سیستمی CRM شناسایی می‌شوند (شاهد POT۴۳۸۷)", () => {
    expect(isMktAgencyActor("شعبه رضانژاد")).toBe(true); // حساب شعبه‌ای
    expect(isMktNonPersonActor("کنترل کیفیت داده")).toBe(true); // حساب سیستمی ×۱۱۰۶
    expect(isMktNonPersonActor("مدیر CRM")).toBe(true); // حساب سیستمی ×۳۳۸
    expect(isMktNonPersonActor("هماهنگ‌سازی MKT")).toBe(true); // جانشین قدیمی کانکتور
    expect(isMktNonPersonActor("سینا رضایی")).toBe(false); // کارشناس واقعی
  });
  test("۲-پ: حل نام با fallback — مقدار آلوده + شناسهٔ زیرین حل‌شده = نام واقعی", () => {
    const bridge = buildMktSpecialistBridgeFromRows([
      { actorCode: "19x658", actorName: "جواد فتحی" },
    ]);
    // نام آژانس در ستون + شناسهٔ حل‌شده در detailsJson → نام واقعی
    expect(resolveMktSpecialistName(bridge, "رضانژاد تبریز", "19x658")).toBe("جواد فتحی");
    // مقدار آلوده + شناسهٔ حل‌نشده → null صادقانه
    expect(resolveMktSpecialistName(bridge, "شعبه رضانژاد", "19x617")).toBeNull();
    // مقدار آلوده بدون fallback → null
    expect(resolveMktSpecialistName(bridge, "آسمان تبریز")).toBeNull();
    // نام واقعی دست‌نخورده
    expect(resolveMktSpecialistName(bridge, "آرزو نجفی", "19x658")).toBe("آرزو نجفی");
  });
  test("۲-ت: پل فقط نام‌های انسانی می‌سازد (آژانس/سیستمی رد می‌شود)", () => {
    const bridge = buildMktSpecialistBridgeFromRows([
      { actorCode: "19x1", actorName: "سینا کاظمی" }, // سالم
      { actorCode: "19x2", actorName: "آسمان تبریز" }, // نام آژانس — رد
      { actorCode: "19x3", actorName: "شعبه رضانژاد" }, // حساب شعبه — رد
      { actorCode: "19x4", actorName: "کنترل کیفیت داده" }, // سیستمی — رد
    ]);
    expect(bridge.size).toBe(1);
    expect(bridge.get("19x1")).toBe("سینا کاظمی");
  });
  test("۲-ث: پارسر شناسهٔ زیرین — detailsJson (M1) و inputsJson (M2)", () => {
    const details = JSON.stringify([
      { label: "آژانس", value: "رضانژاد تبریز" },
      { label: "کارشناس مسئول", value: "19x617" },
    ]);
    expect(parseMktSpecialistIdFromDetailsJson(details)).toBe("19x617");
    expect(parseMktSpecialistIdFromDetailsJson("[]")).toBeNull();
    expect(parseMktSpecialistIdFromDetailsJson(null)).toBeNull();
    const inputs = JSON.stringify({ assignedUser: "19x617", agency: "رضانژاد تبریز" });
    expect(parseMktAssignedUserFromInputsJson(inputs)).toBe("19x617");
    expect(parseMktAssignedUserFromInputsJson(null)).toBeNull();
  });
  test("۲-ج: کانکتور — نام آژانس/سیستمی هرگز در ownerName/actorName نمی‌نشیند", () => {
    const bridge = buildMktSpecialistBridgeFromRows([{ actorCode: "19x658", actorName: "جواد فتحی" }]);
    const p = mktFilingToProperty(
      { id: "71x9", code: "ME8329", assignedUser: "19x617", agency: "رضانژاد تبریز", createdTime: "۱۵ آذر ۱۴۰۵ ۲۱:۳۹" },
      "run-2", null, bridge,
    );
    expect(p.ownerName).toBeNull(); // نه «رضانژاد تبریز» — شاهد مالک ME۸۳۲۹
    expect(JSON.stringify(p.detailsJson)).toContain("19x617"); // زنجیرهٔ شواهد
    const r = mktPotentialToRequest(
      { id: "41x1", code: "POT4387", customerType: "خرید", assignedUser: "19x617", agency: "رضانژاد تبریز", createdTime: "۲۳ مهر ۱۴۰۵ ۰۰:۲۰" },
      "run-2", bridge,
    );
    expect(r.actorName).toBeNull(); // نه «شعبه رضانژاد» — شاهد مالک POT۴۳۸۷
    expect(r.actorCode).toBe("19x617"); // شناسهٔ خام محفوظ — بذر پل
  });
});

/* ═══════════════ گام سوم — شعبهٔ دپارتمانی، صفر نشت MTB→MKT ═══════════════ */

describe("DIR-MKT-EXPERT-BRANCH-PURGE-001 · گام ۳) رجیستری و تفکیک شعبهٔ MKT", () => {
  test("۳-الف: رجیستری شعب MKT — دو شعبهٔ واقعی از دادهٔ M4 ملکتون", () => {
    expect(MKT_BRANCHES).toContain("آسمان تبریز");
    expect(MKT_BRANCHES).toContain("رضانژاد تبریز");
    expect(isMktBranch("رضانژاد تبریز")).toBe(true);
    expect(isMktBranch("باغلارباغی")).toBe(false); // شعبهٔ MTB — در MKT وجود ندارد
  });
  test("۳-ب: فیلتر چیپی شعبهٔ M1/M2 شعب هر دو دپارتمان را می‌پوشاند", () => {
    expect(LISTING_BRANCH_FILTERS).toEqual([...TABRIZ_BRANCHES, ...MKT_BRANCHES]);
    for (const page of [
      "src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx",
      "src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx",
    ]) {
      const src = read(page);
      expect(src).toContain("LISTING_BRANCH_FILTERS");
      expect(src).not.toContain("TABRIZ_BRANCHES.map");
    }
  });
  test("۳-پ: نقشهٔ شعبهٔ PM — سقف tenant تبریز (رفع نشت در منبع)", () => {
    const store = read("src/lib/branch-store.ts");
    expect(store).toContain("readMktBranchMap");
    // readPmBranchMap فقط tenant تبریز می‌خواند
    const pmIdx = store.indexOf("export async function readPmBranchMap");
    const pmBody = store.slice(pmIdx, store.indexOf("}", store.indexOf("return out", pmIdx)));
    expect(pmBody).toContain('tenantId: TENANT_DB_VALUES.tabriz');
  });
  test("۳-ت: روت‌های M1/M2 — تفکیک دپارتمانی شعبه + موبایل و رد مقادیر غیر-انسانی", () => {
    for (const route of [
      "src/app/api/crm/arm-catalog/listings/route.ts",
      "src/app/api/crm/arm-catalog/requests/route.ts",
    ]) {
      const src = read(route);
      expect(src).toContain("readMktBranchMap");
      expect(src).toContain("branchOfRow");
      expect(src).toContain("isMktBranch");
      expect(src).toContain("mobileIndexOf");
      // شعبهٔ MKT = رجیستری خودش یا آژانس خود رکورد — نه زنجیرهٔ تبریز
      expect(src).toContain('tenantKey === "melketun"');
    }
  });
  test("۳-ث: armBranchTitle به نمای ui برگشت (fallback شعبهٔ MKT از آژانس رکورد)", () => {
    expect(read("src/core/repositories/prisma/property.repository.ts")).not.toContain('"armBranchTitle", "stateName"');
    expect(read("src/core/repositories/prisma/request.repository.ts")).not.toContain('"armBranchTitle", "stateName"');
  });
  test("۳-ج: اسکریپت اصلاح + شاهد زنجیرهٔ شواهد موجودند", () => {
    const script = read("scripts/dir-mkt-expert-branch-purge-001.ts");
    expect(script).toContain("isMktNonPersonActor");
    expect(script).toContain("parseMktSpecialistIdFromDetailsJson");
    expect(script).toContain("parseMktAssignedUserFromInputsJson");
    expect(script).toContain("realtorNameNorm");
    expect(script).toContain("actorNameNorm");
    // شاهد اجرا (قانون ۱۶ — شواهد، نه ادعا)
    const witness = JSON.parse(read("download/DIR-MKT-EXPERT-BRANCH-PURGE-001/repair-witness.json"));
    expect(witness.bridgeSize).toBeGreaterThan(0);
    expect(witness.m1.resolved + witness.m1.nulledHonest).toBeGreaterThan(3000); // ۳۵۴۰ ردیف آلوده M1
    expect(witness.m2.resolved + witness.m2.nulledHonest).toBeGreaterThan(1400); // ۱۵۱۹ ردیف آلوده M2
  });
});

/* ═══════════════ راستی‌آزمایی زندهٔ دادهٔ ترمیم‌شده (قانون ۱۶) ═══════════════ */

describe("DIR-MKT-EXPERT-BRANCH-PURGE-001 · شاهد دادهٔ ترمیم‌شده (DB)", () => {
  test("۴-الف: سه رکورد شاهد مالک پس از اصلاح", async () => {
    const { Database } = await import("bun:sqlite");
    const db = new Database("db/custom.db", { readonly: true });
    const me8329 = db.query("SELECT ownerName FROM PropertyRecord WHERE propertyCode='MKT-ME8329'").get() as { ownerName: string | null };
    expect(me8329.ownerName).toBeNull(); // نه «رضانژاد تبریز»
    const pot4387 = db.query("SELECT actorName FROM RequestRecord WHERE requestCode='MKT-POT4387'").get() as { actorName: string | null };
    expect(pot4387.actorName).toBeNull(); // نه «شعبه رضانژاد»
    const pot4489 = db.query("SELECT actorName FROM RequestRecord WHERE requestCode='MKT-POT4489'").get() as { actorName: string | null };
    expect(pot4489.actorName).toBe("جواد فتحی"); // نام واقعی — دست‌نخورده
    // صفر مقدار غیر-انسانی باقی‌مانده در هر دو فهرست
    const badM1 = db.query(
      "SELECT COUNT(*) n FROM PropertyRecord WHERE tenantId='melketun' AND (ownerName IN ('آسمان تبریز','رضانژاد تبریز','17 شهریور تبریز','کنترل کیفیت داده','مدیر CRM','هماهنگ‌سازی MKT') OR ownerName LIKE 'شعبه%')",
    ).get() as { n: number };
    expect(badM1.n).toBe(0);
    const badM2 = db.query(
      "SELECT COUNT(*) n FROM RequestRecord WHERE tenantId='melketun' AND (actorName IN ('آسمان تبریز','رضانژاد تبریز','17 شهریور تبریز','کنترل کیفیت داده','مدیر CRM','هماهنگ‌سازی MKT') OR actorName LIKE 'شعبه%')",
    ).get() as { n: number };
    expect(badM2.n).toBe(0);
    db.close();
  });
});
