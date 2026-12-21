/**
 * PN-087 · دپارتمان‌های املاک (کلانشهر/رویال‌ملک/آذرملک) — گاردهای رگرسیون (قانون ۷)
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۱ — شش گام:
 *   گام ۲: قابلیت استخراج (M1/M4 عمومی · M2/M3 نیازمند اعتبارنامه)
 *   گام ۳: ستون «دپارتمان» + فیلتر در چهار فهرست (ادغام در M1-M4 — بدون کاشی جدا)
 *   گام ۴: موتور سینک جهات (قانون ۱۹/۲۰)
 *   گام ۵/ب: بدون رله ترموکس (API عمومی اینترنت)
 *   گام ۶: سه چراغ اتصال + بخش تنظیمات
 * شاهد سینک واقعی: download/PN-087/sync-run-report.json (۲۲۱۴+۶۰۹+۱۹۵ رکورد).
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const TENANTS = read("src/lib/tenants.ts");
const DEPTS = read("src/lib/integrations/jahat/departments.ts");
const CLIENT = read("src/lib/integrations/jahat/client.ts");
const MAPPERS = read("src/lib/integrations/jahat/mappers.ts");
const SYNC = read("src/lib/integrations/jahat/sync.ts");
const JOBS = read("src/core/runtime/jobs.ts");
const INDICATORS = read("src/lib/indicators.ts");
const CONN_UI = read("src/components/app/ConnectionIndicators.tsx");
const CHROME = read("src/components/tiles/FourListsTileChrome.tsx");
const SETTINGS_PAGE = read("src/core/tiles/tiles/settings/SettingsPage.tsx");
const SETTINGS_DEPT = read("src/core/tiles/tiles/settings/DepartmentsSection.tsx");
const M1_PAGE = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
const M2_PAGE = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
const M3_PAGE = read("src/core/tiles/tiles/transactions-contracts/TransactionsTab.tsx");
const M4_PAGE = read("src/core/tiles/tiles/experts/ExpertsPage.tsx");
const M1_ROUTE = read("src/app/api/crm/arm-catalog/listings/route.ts");
const M2_ROUTE = read("src/app/api/crm/arm-catalog/requests/route.ts");
const M3_ROUTE = read("src/app/api/crm/transactions/route.ts");
const M4_ROUTE = read("src/app/api/experts/route.ts");
const PROP_REPO = read("src/core/repositories/prisma/property.repository.ts");
const REQ_REPO = read("src/core/repositories/prisma/request.repository.ts");
const TX_REPO = read("src/core/repositories/prisma/transaction.repository.ts");

describe("PN-087 · رجیستری چهار دپارتمان (tenants.ts)", () => {
  test("۱-الف) چهار کلید دپارتمان + مقادیر DB عین دستور مالک", () => {
    expect(TENANTS).toContain('tabriz: "melk-tabriz"');
    expect(TENANTS).toContain('kalanshahr: "kalanshahr"');
    expect(TENANTS).toContain('royalmelk: "royalmelk"');
    expect(TENANTS).toContain('azarmelk: "azarmelk"');
    // نام کامل فارسی در TENANT_FA_FULL (بافت تنظیمات/وضعیت)
    expect(TENANTS).toContain('tabriz: "ملک تبریز"');
    expect(TENANTS).toContain('kalanshahr: "کلانشهر"');
    expect(TENANTS).toContain('royalmelk: "رویال ملک"');
    expect(TENANTS).toContain('azarmelk: "آذر ملک"');
    // DIR-SYNERGY-MASTER (اولاً) — حروف اختصاری بینش/فهرست/فیلتر
    expect(TENANTS).toContain('tabriz: "MTB"');
    expect(TENANTS).toContain('kalanshahr: "KSH"');
    expect(TENANTS).toContain('royalmelk: "RLM"');
    expect(TENANTS).toContain('azarmelk: "AZM"');
  });

  test("۱-ب) helperهای فیلتر دپارتمان (parse → DB values → برچسب)", async () => {
    const mod = await import("@/lib/tenants");
    expect(mod.parseDepartmentParams(["tabriz", "kalanshahr", "invalid"])).toEqual(["tabriz", "kalanshahr"]);
    expect(mod.departmentDbValues(["tabriz", "azarmelk"])).toEqual(["melk-tabriz", "azarmelk"]);
    // DIR-SYNERGY-MASTER (اولاً) — ستون «دپارتمان» فهرست‌های چهارگانه = اختصار
    expect(mod.tenantDbValueToFa("melk-tabriz")).toBe("MTB");
    expect(mod.tenantDbValueToFa("azarmelk")).toBe("AZM");
    expect(mod.tenantDbValueToFa(null)).toBeNull();
    // هر دو گونهٔ برچسب (اختصار + نام کامل) → کلید tenant
    expect(mod.tenantFaToKey("کلانشهر")).toBe("kalanshahr");
    expect(mod.tenantFaToKey("KSH")).toBe("kalanshahr");
    expect(mod.tenantFaToKey("MTB")).toBe("tabriz");
    expect(mod.tenantFaToKey("RLM")).toBe("royalmelk");
    expect(mod.tenantFaToKey("AZM")).toBe("azarmelk");
    // tenantDbValue قدیمی (PN-059) عین ماند — سازگاری مسیرهای اکسل/ایمپورت
    expect(mod.tenantDbValue("anything")).toBe("melk-tabriz");
  });

  test("۱-پ) چیپ رنگ هر دپارتمان (تمایز چشمی ستون «دپارتمان»)", () => {
    expect(TENANTS).toContain("TENANT_CHIP_CLASS");
    for (const k of ["tabriz", "kalanshahr", "royalmelk", "azarmelk"]) {
      expect(TENANTS).toContain(`${k}: "bg-`);
    }
  });
});

describe("PN-087 · رجیستری دپارتمان‌های جهات (گام ۱/۲ — کشف)", () => {
  test("۲-الف) سه دپارتمان با API عمومی + پیشوند کد + لهجه", () => {
    expect(DEPTS).toContain('apiBase: "https://api.kalanshahr.com"');
    expect(DEPTS).toContain('apiBase: "https://api.royalmelk.com"');
    expect(DEPTS).toContain('apiBase: "https://api.azarmelk.com"');
    expect(DEPTS).toContain('dialect: "v2-public"');
    expect(DEPTS).toContain('dialect: "v1-client"');
    expect(DEPTS).toContain('codePrefix: "KSH-"');
    expect(DEPTS).toContain('codePrefix: "RML-"');
    expect(DEPTS).toContain('codePrefix: "AZM-"');
  });

  test("۲-ب) اندپوینت‌های استخراج (گام چهارم — نقشهٔ API)", () => {
    expect(CLIENT).toContain("/api/v1/public/estate/search");
    expect(CLIENT).toContain("/api/v1/public/advisor");
    expect(CLIENT).toContain("/api/v1/client/estate/getList");
    expect(CLIENT).toContain("/api/v1/client/estate/get");
    expect(CLIENT).toContain("export async function probeJahatDepartment");
  });

  test("۲-پ) گام ۵/ب — بدون رله ترموکس: API عمومی اینترنت مستقیم", () => {
    expect(CLIENT).not.toContain("proxyFetch");
    expect(CLIENT).not.toContain("shouldRouteViaRelay");
    expect(CLIENT).toContain("await fetch(url");
  });
});

describe("PN-087 · مپرها (قانون ۱۹/۴ — برنده در تصادم + داده مقدس)", () => {
  test("۳-الف) v2: updatedAt مبدا → armUpdatedAt (دروازهٔ قانون ۱۹ فعال)", async () => {
    const { mapEstateV2ToProperty } = await import("@/lib/integrations/jahat/mappers");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const dept = JAHAT_DEPARTMENTS.kalanshahr;
    const row = mapEstateV2ToProperty(dept, {
      id: "6469f4ae-b2eb-47fc-b209-7e0e8e8d3b0f",
      estateCode: 1805,
      title: "فروش آپارتمان ۱۲۱ متری",
      metrage: 121,
      totalPrice: "16900000000",
      updatedAt: "2026-12-09T18:33:33.531Z",
      category: { name: "شیخ کمال", level: 4, isRegion: true, parents: [
        { name: "فروش", level: 0 },
        { name: "مسکونی", level: 1 },
        { name: "آپارتمان", level: 2 },
        { name: "هفت تیر", level: 3, isRegion: true },
      ] },
      advisers: [{ id: "381d0fbf", userCode: 37, firstName: "علیرضا", lastName: "آقائی", phoneNumber: "09144367127" }],
    } as never);
    expect(row.propertyCode).toBe("KSH-1805");
    expect(row.tenantId).toBe("kalanshahr");
    expect(row.armUpdatedAt?.toISOString()).toBe("2026-12-09T18:33:33.531Z");
    expect(row.ownerName).toBe("علیرضا آقائی");
    expect(row.tradeTypeName).toBe("فروش");
    expect(row.propertyTypeName).toBe("آپارتمان");
    expect(row.areaName).toBe("هفت تیر");
    expect(row.lineName).toBe("شیخ کمال");
    expect(row.price).toBe(16900000000);
    expect(row.publicUrl).toContain("kalanshahr.com/listings/");
    expect(row.ownerMobile).toBeNull();
    expect(row.rawOwnerName ?? null).toBeNull();
  });

  test("۳-ب) v1 (آذرملک): بدون updatedAt در فهرست → دروازهٔ ۱۹ خاموش + پیشوند AZM", async () => {
    const { mapEstateV1ToProperty } = await import("@/lib/integrations/jahat/mappers");
    const { JAHAT_DEPARTMENTS } = await import("@/lib/integrations/jahat/departments");
    const row = mapEstateV1ToProperty(JAHAT_DEPARTMENTS.azarmelk, {
      id: "444fff6b", estateCode: 7115, title: "فروش آپارتمان", metrage: 137,
      totalPrice: 31510000000, categoryTree: [
        { name: "فروش" }, { name: "مسکونی" }, { name: "آپارتمان" }, { name: "فردوس" },
      ],
    } as never);
    expect(row.propertyCode).toBe("AZM-7115");
    expect(row.tenantId).toBe("azarmelk");
    expect(row.armUpdatedAt).toBeNull();
    expect(row.tradeTypeName).toBe("فروش");
    expect(row.propertyTypeName).toBe("آپارتمان");
    expect(row.areaName).toBe("فردوس");
  });

  test("۳-پ) toNum/parseFloor — ارقام فارسی/طبقهٔ متن «۱ و ۲»", async () => {
    const { toNum, parseFloor } = await import("@/lib/integrations/jahat/mappers");
    expect(toNum("۱۶٬۹۰۰٬۰۰۰٬۰۰۰")).toBe(16900000000);
    expect(toNum(121)).toBe(121);
    expect(toNum("")).toBeNull();
    expect(parseFloor("1 و 2")).toBe(1);
    expect(parseFloor("۱۲")).toBe(12);
    expect(parseFloor(null)).toBeNull();
  });
});

describe("PN-087 · موتور سینک (گام ۳/۴ — قانون ۱۹/۲۰ + قفل/وضعیت)", () => {
  test("۴-الف) سینک از runBulkUpsert رسمی می‌گذرد (قانون ۱۹ در سطح ردیف)", () => {
    expect(SYNC).toContain("upsertBulk");
    expect(SYNC).toContain("authority");
    // دروازهٔ قانون ۱۹ در منبع یگانه: property.repository (خوانده از syncJahatDepartment → upsertBulk)
    expect(PROP_REPO).toContain("authority:");
    expect(PROP_REPO).toContain("rowTimestamp");
    expect(SYNC).toContain("update:dept:");
    expect(SYNC).toContain("dept-");
    expect(SYNC).toContain("withLock");
    expect(SYNC).toContain("JobStateService");
  });

  test("۴-ب) عمق آذرملک دسته‌ای-موازی + مهر lastSyncedAt (قانون ۱۹ در وصلهٔ عمق)", () => {
    expect(SYNC).toContain("Promise.allSettled");
    expect(SYNC).toContain("data.lastSyncedAt = updatedAt");
    expect(SYNC).toContain('clean.syncStage = "ALL_DONE"');
  });

  test("۴-پ) کارشناسان دپارتمان — upsert غیرتهی (قانون ۴: null هرگز پر را بازنویسی نمی‌کند)", () => {
    expect(SYNC).toContain("mergeNonNullUpdate");
    expect(SYNC).toContain("collectExpertsV2");
    expect(SYNC).toContain("collectExpertsV1");
    expect(SYNC).toContain("expertProfile");
  });

  test("۴-ت) worker: چرخهٔ خودکار دپارتمان‌ها (پیش‌فرض ۶ ساعت + خاموشی env)", () => {
    expect(JOBS).toContain("departmentsCycle");
    expect(JOBS).toContain('"departments-cycle"');
    expect(JOBS).toContain("MELK_DEPARTMENTS_SYNC_INTERVAL_MINUTES");
    expect(JOBS).toContain('MELK_DEPARTMENTS_SYNC !== "disabled"');
    expect(JOBS).toContain("syncAllJahatDepartments");
  });

  test("۴-ث) روت API سینک/وضعیت دپارتمان‌ها + آینهٔ v1 (قانون بقا ۵)", () => {
    expect(read("src/app/api/crm/departments/sync/route.ts")).toContain("syncJahatDepartment");
    expect(read("src/app/api/crm/departments/sync/route.ts")).toContain("readJahatDepartmentsStatus");
    expect(read("src/app/api/v1/crm/departments/sync/route.ts")).toContain('export * from "../../../../crm/departments/sync/route";');
    expect(read("src/app/api/v1/crm/departments/status/route.ts")).toContain('export * from "../../../../crm/departments/status/route";');
  });
});

describe("PN-087 · ستون «دپارتمان» + فیلتر در چهار فهرست (گام ۳ — ادغام M1-M4)", () => {
  test("۵-الف) M1: سرستون دپارتمان + چیپ فیلتر + سلول data-department-cell", () => {
    expect(M1_PAGE).toContain(">دپارتمان</TableHead>");
    expect(M1_PAGE).toContain('id="arm-listing-departments-filter"');
    expect(M1_PAGE).toContain("data-department-cell");
    expect(M1_PAGE).toContain('params.append("department", d)');
  });

  test("۵-ب) M2: سرستون دپارتمان + چیپ فیلتر + سلول", () => {
    expect(M2_PAGE).toContain(">دپارتمان</TableHead>");
    expect(M2_PAGE).toContain('id="arm-request-departments-filter"');
    expect(M2_PAGE).toContain("data-department-cell");
    expect(M2_PAGE).toContain('params.append("department", d)');
  });

  test("۵-پ) M3: کاشی معاملات فقط MTB — سنجاق department=tabriz و حذف ستون/فیلتر دپارتمان (DIR-M3-MTB-ONLY-001)", () => {
    // گام اولِ دستور مالک ۱۴۰۵/۱۰/۰۱: «کاشی معاملات فقط مختص به MTB باشد» —
    // فیلتر و ستون «دپارتمان» از کاشی حذف شد؛ واکشی همیشه department=tabriz دارد.
    expect(M3_PAGE).toContain('params.set("department", "tabriz")');
    expect(M3_PAGE).not.toContain('id="m3-departments-filter"');
    expect(M3_PAGE).not.toContain("data-department-cell");
    expect(M3_PAGE).not.toContain("params.append(\"department\", d)");
  });

  test("۵-ت) M4: سرستون دپارتمان + چیپ فیلتر + سلول", () => {
    expect(M4_PAGE).toContain(">دپارتمان</TableHead>");
    expect(M4_PAGE).toContain('id="experts-departments-filter"');
    expect(M4_PAGE).toContain("data-department-cell");
    expect(M4_PAGE).toContain('params.append("department", d)');
  });

  test("۵-ث) روت‌های چهار فهرست: پارامتر department + فیلتر departmentIn", () => {
    for (const [name, route] of [["M1", M1_ROUTE], ["M2", M2_ROUTE], ["M3", M3_ROUTE], ["M4", M4_ROUTE]] as const) {
      expect(route).toContain("parseDepartmentParams");
      expect(route).toContain("departmentDbValues");
      void name;
    }
    expect(M1_ROUTE).toContain("departmentIn");
    expect(M2_ROUTE).toContain("departmentIn");
    expect(M3_ROUTE).toContain("departmentIn");
    expect(M4_ROUTE).toContain("departmentIn");
  });

  test("۵-ج) ریپازیتوری‌ها: WHERE tenantId IN (…) — غیبت = فهرست ادغامی", () => {
    expect(PROP_REPO).toContain("filter.departmentIn");
    expect(REQ_REPO).toContain("filter.departmentIn");
    expect(TX_REPO).toContain("filter.departmentIn");
    expect(PROP_REPO).toContain("tenantId IN");
    expect(REQ_REPO).toContain("SYNC_SOURCES");
    expect(PROP_REPO).toContain("tenantDbValueToFa(r.tenantId)");
    expect(REQ_REPO).toContain("tenantDbValueToFa(r.tenantId)");
    expect(M3_ROUTE).toContain("tenantDbValueToFa");
    expect(read("src/lib/experts/profile-store.ts")).toContain("tenantDbValueToFa(p.tenantId ?? null)");
  });

  test("۵-چ) غیبت department = بدون شرط tenant (فهرست ادغامی — نه فقط تبریز)", () => {
    expect(PROP_REPO).toContain("tenantCondRaw");
    expect(PROP_REPO).toContain("string | string[] | null");
    expect(REQ_REPO).toContain("tenantCondRaw");
  });
});

describe("PN-087 · وضعیت اتصال (گام ۶ — سه چراغ جدید)", () => {
  test("۶-الف) کلیدهای نشانگر سه دپارتمان", () => {
    expect(INDICATORS).toContain('| "kalanshahrApi"');
    expect(INDICATORS).toContain('| "royalmelkApi"');
    expect(INDICATORS).toContain('| "azarmelkApi"');
    expect(INDICATORS).toContain("probeJahatCached");
    expect(INDICATORS).toContain("probeJahatDepartment");
  });

  test("۶-ب) برچسب/ترتیب UI نوار نشانگرها", () => {
    for (const k of ["kalanshahrApi", "royalmelkApi", "azarmelkApi"]) {
      expect(CONN_UI).toContain(`${k}: "`);
    }
    expect(CONN_UI).toContain('"kalanshahrApi", "royalmelkApi", "azarmelkApi"');
  });

  test("۶-پ) بخش تنظیمات دپارتمان‌ها + ثبت در SettingsPage", () => {
    expect(SETTINGS_PAGE).toContain("DepartmentsSection");
    // DIR-SYNERGY-MASTER (فاز دوم/۲) — کارت «وضعیت همگام‌سازی دپارتمان‌ها» (فقط وضعیت — بدون فرم)
    expect(SETTINGS_DEPT).toContain("وضعیت همگام‌سازی دپارتمان‌ها");
    expect(SETTINGS_DEPT).toContain("/api/crm/departments/status");
    expect(SETTINGS_DEPT).toContain("اعتبارنامه");
    expect(SETTINGS_DEPT).toContain("d.short"); // اختصار KSH/RLM/AZM (اولاً)
    expect(SETTINGS_DEPT).toContain("d.rows.requests");
    expect(SETTINGS_DEPT).not.toContain("<Input"); // صفر فرم احراز (Frictionless)
    expect(SETTINGS_DEPT).not.toContain("runSync"); // صفر دکمهٔ سینک دستی در تنظیمات
  });

  test("۶-ت) سربرگ کاشی‌های M1-M4: ادغام چهار دپارتمان (بدون کاشی جدا)", () => {
    expect(CHROME).toContain("پنج دپارتمان");
    expect(CHROME).toContain("ستون «دپارتمان»");
    const bootstrap = read("src/core/tiles/bootstrap.ts");
    expect(bootstrap).not.toContain("kalanshahr");
    expect(bootstrap).not.toContain("azarmelk");
  });
});

describe("PN-087 · شاهد سینک واقعی (Law 16 — Evidence over Claims)", () => {
  test("۷-الف) گزارش سینک زنده موجود و سالم است", () => {
    const report = JSON.parse(read("download/PN-087/sync-run-report.json"));
    expect(report.ok).toBe(true);
    expect(report.after.kalanshahr).toBe(609);
    expect(report.after.royalmelk).toBe(195);
    expect(report.after.azarmelk).toBe(2214);
    expect(report.after.experts.kalanshahr).toBe(29);
    expect(report.after.experts.royalmelk).toBe(6);
    expect(report.after.experts.azarmelk).toBe(34);
    expect(report.before.tabrizListings).toBe(report.after.tabrizListings);
    expect(report.before.tabrizRequests).toBe(report.after.tabrizRequests);
    for (const s of report.stages) {
      expect(s.ran).toBe(true);
      expect(s.error).toBeNull();
      expect(s.listings.errors).toBe(0);
    }
  });
});
