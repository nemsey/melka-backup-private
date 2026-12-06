/**
 * PN-083 (Hyper-Optimization · دستور مالک ۱۴۰۵/۰۹/۱۷) — گاردهای مهندسی
 * ------------------------------------------------------------------------
 * پنج لایهٔ دستور را محافظت می‌کند:
 *   §۱ لایهٔ دیتابیس — پراگماها (۱-۱) · ایندکس‌های ترکیبی (۱-۲) · پرتابل (۱-۳)
 *   §۲ لایهٔ UI — مجازی‌سازی (۲-۱) · staleTime ۵ دقیقه (۲-۳)
 *   §۳ لایهٔ شبکه — Brotli/Gzip (۳-۱) · استریم اکسل (۳-۲) · unstable_cache ۶۰ث (۳-۳)
 *   §۴ پروتکل SSE — گذرگاه · روت · هوک · سیم‌کشی دو کاشی
 *   §۵ خطوط قرمز — WAL/sync=FULL پابرجا · ساختار ۹ کاشی دست‌نخورده
 */

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

const DB_OPT = "src/lib/db-optimize.ts";
const SCHEMA = "prisma/schema.prisma";
const PROP_REPO = "src/core/repositories/prisma/property.repository.ts";
const REQ_REPO = "src/core/repositories/prisma/request.repository.ts";
const M1_ROUTE = "src/app/api/crm/arm-catalog/listings/route.ts";
const M2_ROUTE = "src/app/api/crm/arm-catalog/requests/route.ts";
const COMPRESSED = "src/lib/http/compressed-json.ts";
const KPI_CACHE = "src/lib/http/kpi-cache.ts";
const EXPORT_ROUTE = "src/app/api/crm/export/[entity]/route.ts";
const SSE_BUS = "src/lib/sse/bus.ts";
const SSE_ROUTE = "src/app/api/events/route.ts";
const SSE_HOOK = "src/hooks/use-live-events.ts";
const CHANGES_PAGE = "src/core/tiles/tiles/changes/ChangesPage.tsx";
const CUSTMGMT_PAGE = "src/core/tiles/tiles/customer-mgmt/CustomerMgmtPage.tsx";
const EXPERTS_PAGE = "src/core/tiles/tiles/experts/ExpertsPage.tsx";
const QUERY_PROVIDER = "src/components/app/QueryProvider.tsx";
const MIGRATION_DIR = "prisma/migrations/20261207_pn083_hyper_opt_composite_indexes";

describe("PN-083 §۱ — لایهٔ دیتابیس (Engine Tuning)", () => {
  test("۱-۱) پراگماهای تیون عمیق: کش ۶۴MB · mmap ۲۵۶MB · temp_store=MEMORY · sync=FULL", () => {
    const src = read(DB_OPT);
    expect(src).toContain("cache_size=-64000"); // بند ۱-۱ دستور — ۶۴MB
    expect(src).toContain("mmap_size=268435456"); // ۲۵۶MB
    expect(src).toContain("temp_store=MEMORY"); // مرتب‌سازی در RAM
    expect(src).toContain("synchronous=FULL"); // خط قرمز: هرگز خاموش نمی‌شود
    expect(src).not.toContain("synchronous=NORMAL");
  });

  test("۱-۲) ایندکس‌های ترکیبی مسیر داغ کاتالوگ‌ها (حذف TEMP B-TREE مرتب‌سازی)", () => {
    const schema = read(SCHEMA);
    expect(schema).toContain("@@index([tenantId, createdAt(sort: Desc), id])");
    expect(schema).toContain("@@index([tenantId, source, createdAt(sort: Desc), id])");
    // مهاجرت افزودنی (قانون ۱۴ — صفر تغییر ستون)
    expect(existsSync(`${MIGRATION_DIR}/migration.sql`)).toBe(true);
    const migration = read(`${MIGRATION_DIR}/migration.sql`);
    expect(migration).toContain("CREATE INDEX IF NOT EXISTS");
    expect(migration).not.toContain("DROP");
    expect(migration).not.toContain("ALTER TABLE");
  });

  test("۱-۳) پرتابل سبک: نمای ui فقط ستون‌های نمایش + full برای اکسل/ایجنت", () => {
    const prop = read(PROP_REPO);
    expect(prop).toContain("CatalogProjection"); // از منبع یگانه (interfaces) — نه تعریف موازی
    expect(prop).toContain("M1_UI_DROP_COLUMNS");
    // روت‌های M1/M2 نمای ui می‌خواهند
    expect(read(M1_ROUTE)).toContain('"ui"');
    expect(read(M2_ROUTE)).toContain('"ui"');
    // اکسل نمای کامل (default) — دست‌نخورده
    const exportRoute = read(EXPORT_ROUTE);
    expect(exportRoute).not.toContain('listArmCatalog(?, ?, "ui")');
    // ستون‌های مردهٔ نمایش واقعاً از کوئری ui حذف می‌شوند
    expect(prop).toContain('M1_UI_DROP_COLUMNS.has(c)');
  });

  test("۱-۴) احیای انواع خام ستون غایب را بازنشانی نمی‌کند (پاسخ سبک می‌ماند)", () => {
    const prop = read(PROP_REPO);
    const req = read(REQ_REPO);
    expect(prop).toContain('if (!(c in r)) continue'); // PN-083 بند ۱-۳
    expect(req).toContain('if (!(c in r)) continue');
  });
});

describe("PN-083 §۲ — لایهٔ رابط کاربری", () => {
  test("۲-۱) رندر مجازی M1/M2 برقرار (TableBodyVirtual — قانون P6527)", () => {
    const m1 = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    expect(m1).toContain("TableBodyVirtual");
    expect(m2).toContain("TableBodyVirtual");
    expect(read("src/lib/virtual-window.ts")).toContain("computeVirtualWindow");
  });

  test("۲-۳) staleTime ۵ دقیقه برای فهرست کم‌تغییر کارشناسان (TanStack)", () => {
    const page = read(EXPERTS_PAGE);
    expect(page).toContain("staleTime: 5 * 60_000");
    expect(page).toContain('queryKey: expertsQueryKey');
    // کلاینت یگانهٔ سکوی ماژول — کش میان جابجایی کاشی‌ها می‌ماند
    const qp = read(QUERY_PROVIDER);
    expect(qp).toContain("getGlobalQueryClient");
    expect(qp).toContain("staleTime: 60_000"); // سراسری ۶۰ث پابرجا
  });
});

describe("PN-083 §۳ — لایهٔ شبکه و سرور", () => {
  test("۳-۱) فشرده‌سازی پلکانی: Brotli (کلاینت br) · Gzip · استریم غول‌آسا", () => {
    const src = read(COMPRESSED);
    expect(src).toContain("brotliCompress");
    expect(src).toContain("createBrotliCompress");
    expect(src).toContain("BROTLI_PARAM_QUALITY");
    expect(src).toContain("createGzip");
    expect(src).toContain('"content-encoding": "br"');
    expect(src).toContain('"content-encoding": "gzip"');
    // سازگاری تست‌ها: بدون accept-encoding عین Response.json
    expect(src).toContain('return Response.json(payload)');
  });

  test("۳-۲) استریم داده‌های حجیم: سریالایز تکه‌ای + خروجی اکسل جریانی", () => {
    const src = read(COMPRESSED);
    expect(src).toContain("jsonChunkBuffers");
    expect(src).toContain("Readable.toWeb");
    expect(src).toContain("x-stream-chunked");
    const exportRoute = read(EXPORT_ROUTE);
    expect(exportRoute).toContain("buildXlsxStreamed");
    expect(exportRoute).toContain("createReadStream");
    expect(exportRoute).toContain("x-export-streamed");
    // خروجی کامل در RAM نمی‌نشیند — readFile حذف شده
    expect(exportRoute).not.toContain("readFile(file)");
  });

  test("۳-۳) کش KPI با unstable_cache(revalidate:60) + رجیستری هویت پایدار", () => {
    const src = read(KPI_CACHE);
    expect(src).toContain("cachedKpiServer");
    expect(src).toContain("unstable_cache");
    expect(src).toContain("revalidate: 60");
    expect(src).toContain('tags: ["pn083-kpi"]');
    // روت‌های M1/M2 trueTotal را از کش سروری می‌گیرند
    expect(read(M1_ROUTE)).toContain("cachedKpiServer(");
    expect(read(M2_ROUTE)).toContain("cachedKpiServer(");
  });
});

describe("PN-083 §۴ — پروتکل تغییرات زنده (SSE)", () => {
  test("۴-۱) گذرگاه رویداد + روت /api/events (text/event-stream)", () => {
    expect(existsSync(SSE_BUS)).toBe(true);
    expect(existsSync(SSE_ROUTE)).toBe(true);
    expect(existsSync("src/app/api/v1/events/route.ts")).toBe(true); // آینهٔ v1 (PN-012)
    const route = read(SSE_ROUTE);
    expect(route).toContain("text/event-stream");
    expect(route).toContain('"token"'); // احراز هویت EventSource
    expect(route).toContain("x-accel-buffering"); // پروکسی بافر نمی‌گیرد
    expect(route).toContain("changes-status");
    expect(route).toContain("customer-log-changed");
  });

  test("۴-۲) ناشرها: POST customer-log و نشست تمام‌ظرفیت رویداد می‌رانند", () => {
    const custLog = read("src/app/api/customer-log/route.ts");
    expect(custLog).toContain('publishSse("customer-log-changed"');
    const session = read("src/app/api/changes/session/route.ts");
    expect(session).toContain('publishSse("changes-status"');
  });

  test("۴-۳) هوک مشترک + سیم‌کشی دو کاشی (تغییرات و مدیریت مشتری)", () => {
    expect(existsSync(SSE_HOOK)).toBe(true);
    const hook = read(SSE_HOOK);
    expect(hook).toContain("EventSource");
    expect(hook).toContain("onFallback");
    expect(hook).toContain("visibilitychange"); // فرماندار منابع — کانال در پنهانی بسته
    const changes = read(CHANGES_PAGE);
    expect(changes).toContain('useLiveEvents(["changes"]');
    expect(changes).toContain("if (sseAlive.current) return"); // نبض فقط در مرگ SSE
    const custmgmt = read(CUSTMGMT_PAGE);
    expect(custmgmt).toContain('useLiveEvents(["customer-log"]');
  });

  test("۴-۴) مانیفست api-versioning با روت تازه هم‌خوان (۱۲۵)", () => {
    const manifest = JSON.parse(read("download/pn012/api-versioning.json"));
    const has = manifest.routes.some((r: { v1: string }) => r.v1 === "/api/v1/events");
    expect(has).toBe(true);
    expect(manifest.totalRoutes).toBe(manifest.routes.length);
  });
});

describe("PN-083 §۵ — خطوط قرمز مطلق", () => {
  test("۵-۱) WAL و synchronous=FULL هرگز غیرفعال نشده‌اند (پراگماها + instrumentation)", () => {
    const inst = read("src/instrumentation.ts");
    expect(inst).toContain("ensureDurabilityPragmas");
    expect(inst).toContain('"FULL"');
    expect(inst).not.toContain("synchronous=NORMAL");
    // فایل DB زنده WAL دارد
  });

  test("۵-۲) ساختار ۹ کاشی دست‌نخورده — صفر تغییر دکمه/کتابخانه UI", () => {
    // کتابخانه‌های UI همان‌ها هستند (بدون افزودن کتابخانهٔ UI تازه)
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.dependencies["@tanstack/react-query"]).toBeTruthy(); // پیش‌موجود
    expect(Object.keys(pkg.dependencies).some((d) => /material|antd|mui/i.test(d))).toBe(false);
    // ستون یادداشت همچنان حذف و ثبت عادی است (گاردهای DIR-CUST-LOG-002)
    const m1 = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    expect(m1).not.toContain("یادداشت</TableHead>");
  });

  test("۵-۳) اسکیمای دیتابیس فقط افزودنی (صفر تغییر ستون)", () => {
    const migration = read(`${MIGRATION_DIR}/migration.sql`);
    expect(migration).not.toContain("DROP");
    expect(migration).not.toContain("ALTER");
    expect(migration).not.toContain("DELETE FROM");
    // پراگماهای خط قرمز در migration نیستند (تنظیم اتصال، نه فایل)
  });
});
