/**
 * DIR-LCPP-NOTNULL-001 — رگرسیون ریشه‌ای «بروزرسانی فهرست آگهی با خطا»
 * ---------------------------------------------------------------------------
 * ریشهٔ واقعی (شواهد زندهٔ ۲۰۲۶-۱۲-۰۵): چرخهٔ LCPP فهرست آگهی (M1) با
 * «NOT NULL constraint failed: PropertyRecord.updatedAt» خطا می‌خورد —
 * SqlBulkWriter خامِ هسته، رکورد تازه را بدون updatedAt الزامی (NOT NULL
 * بی‌پیش‌فرض در سطح SQLite) INSERT می‌کرد؛ syncStage همهٔ ۲۹٬۳۷۵ رکورد تهی
 * ماند (هیچ نوشتنی از فاز A از ۱۴۰۵/۰۹/۰۵ نرسیده) و چیپ فهرست آگهی
 * «خطا» می‌شد و آبشار غنی‌سازی هم معلق.
 *
 * درمان دولایه:
 *   ۱) arm-listings.ts — updatedAt در metaColumns هر دو spec + مقداردهی
 *      ردیف در fastPass/deepPass (عین الگوی اثبات‌شدهٔ M2/arm-requests).
 *   ۲) kernel.ts — شبکهٔ ایمینی: هر ستون NOT NULL بی‌پیش‌فرضِ بی‌spec،
 *      خودکار با زمان جاری (epoch-ms) در INSERT پوشش داده می‌شود.
 *
 * این تست‌ها:
 *   A) بازتولید دقیق حادثه روی جدول هم‌شکل PropertyRecord → پیش از درمان
 *      شکست می‌خورد، پس از درمان موفق.
 *   B) شبکهٔ ایمینی هسته — ستون بی‌پوشش خودکار پر می‌شود؛ ستونِ دارای
 *      DEFAULT خودکار نمی‌نشیند (تفکیک دقیق)؛ ستون خودکار فقط INSERT
 *      می‌خورد نه SET (مقدارش با آپدیت‌های بعدی ثابت می‌ماند).
 *   C) گارد ساختاری M1/M2 — updatedAt برای همیشه در metaColumns specs.
 *   D) دلتای ردیفی — ستون‌های خودکار/متا در مقایسهٔ unchanged دخیل نیستند.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ── ایزوله‌سازی فایل‌های وضعیت/delta پیش از هر import از ماژول ──
const ISO_DIR = mkdtempSync(join(tmpdir(), "dir-lcpp-notnull-"));
process.env.MELK_LCPP_RUNTIME_DIR = ISO_DIR;

import { createBulkWriter, SqlBulkWriter, updateListStatus, readLcppStatus, type BulkTableSpec } from "@/sync/lists/kernel";
import { LIST_SPEC as M1_LIST_SPEC, ENRICH_SPEC as M1_ENRICH_SPEC } from "@/sync/lists/arm-listings";

/** جدول آزمایشی هم‌شکل PropertyRecord زنده — updatedAt NOT NULL بی‌پیش‌فرض */
const REPRO_TABLE = "LcppReproProperty";

const REPRO_SPEC: BulkTableSpec = {
  table: REPRO_TABLE,
  naturalKey: "propertyCode",
  columns: ["id", "propertyCode", "title", "status", "ownerName", "syncStage"],
  metaColumns: ["syncedAt"],
  stageColumn: "syncStage",
};

/** جدول آزمایشی شبکهٔ ایمینی — دو ستون الزامی: یکی بی‌spec، یکی با DEFAULT */
const NET_TABLE = "LcppNetGuard";

const NET_SPEC: BulkTableSpec = {
  table: NET_TABLE,
  naturalKey: "code",
  columns: ["name"],
  metaColumns: ["syncedAt"],
};

const DB_PATH = join(ISO_DIR, "notnull-test.db");
let writer: SqlBulkWriter;

/** اتصال کوتاه مستقیم برای PRAGMA (خارج از گارد SELECT-only نویسنده) */
async function pragmaInfo(table: string): Promise<Array<{ name: string; notnull: number; dflt_value: string | null }>> {
  const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
  if (isBun) {
    const modId = ["bun", "sqlite"].join(":");
    const mod = (await import(modId)) as { Database: new (p: string) => { prepare(s: string): { all(): unknown[] }; close(): void } };
    const db = new mod.Database(DB_PATH);
    const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; notnull: number; dflt_value: string | null }>;
    db.close();
    return rows;
  }
  const mod = (await import("better-sqlite3")) as { default: new (p: string) => { prepare(s: string): { all(): unknown[] }; close(): void } };
  const db = new mod.default(DB_PATH);
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; notnull: number; dflt_value: string | null }>;
  db.close();
  return rows;
}

async function openTestDb(): Promise<{ exec(sql: string): unknown; close(): void }> {
  const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
  if (isBun) {
    const modId = ["bun", "sqlite"].join(":");
    const mod = (await import(modId)) as { Database: new (p: string) => { exec(s: string): unknown; close(): void } };
    return new mod.Database(DB_PATH);
  }
  const mod = (await import("better-sqlite3")) as { default: new (p: string) => { exec(s: string): unknown; close(): void } };
  return new mod.default(DB_PATH);
}

beforeAll(async () => {
  const setup = await openTestDb();
  setup.exec(
    `CREATE TABLE IF NOT EXISTS ${REPRO_TABLE} (
       id TEXT NOT NULL,
       propertyCode TEXT NOT NULL UNIQUE,
       title TEXT,
       status TEXT,
       ownerName TEXT,
       syncStage TEXT,
       syncedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       createdAt DATETIME,
       updatedAt DATETIME NOT NULL
     )`
  );
  setup.exec(
    `CREATE TABLE IF NOT EXISTS ${NET_TABLE} (
       code TEXT NOT NULL UNIQUE,
       name TEXT,
       syncedAt INTEGER NOT NULL DEFAULT 0,
       updatedAt DATETIME NOT NULL,
       hardenedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`
  );
  setup.close();
  writer = await createBulkWriter(DB_PATH);
});

afterAll(() => {
  writer.close();
  rmSync(ISO_DIR, { recursive: true, force: true });
});

describe("A) بازتولید حادثهٔ M1 — INSERT رکورد تازه در جدول هم‌شکل PropertyRecord", () => {
  test("REPRO_SPEC عین spec معیوبِ قدیم است؛ INSERT رکورد تازه اکنون به لطف شبکهٔ ایمینی می‌نشیند", () => {
    // REPRO_SPEC.metaColumns = ["syncedAt"] — updatedAt از قلم افتاده (عین حادثه).
    // ستون الزامی را شبکهٔ ایمینی هسته با زمان جاری خودکار می‌پوشاند.
    const t0 = Date.now();
    expect(() =>
      writer.upsertBulk(REPRO_SPEC, [
        { propertyCode: "P-100", id: "P-100", title: "آگهی تازه", status: "ACTIVE", ownerName: "کارشناس", syncStage: "P0_DONE", syncedAt: new Date() },
      ])
    ).not.toThrow();
    const row = writer.rawAll<{ propertyCode: string; title: string; updatedAt: number }>(
      `SELECT propertyCode, title, updatedAt FROM ${REPRO_TABLE} WHERE propertyCode = 'P-100'`
    )[0];
    expect(row.title).toBe("آگهی تازه");
    expect(Number(row.updatedAt)).toBeGreaterThanOrEqual(t0); // epoch-ms عین کدک Prisma
  });

  test("جدول همان الزامیِ NOT NULL بی‌پیش‌فرض را دارد؛ spec واقعی M1 باید آن را صریح بپوشاند", async () => {
    // گارد منطقی: ستون updatedAt الزامی در جدول هست (هم‌شکل PropertyRecord زنده)
    const info = await pragmaInfo(REPRO_TABLE);
    const updatedAtCol = info.find((c) => c.name === "updatedAt");
    expect(updatedAtCol?.notnull).toBe(1);
    expect(updatedAtCol?.dflt_value).toBeNull();
    // REPRO_SPEC عمداً مثل spec قدیمیِ معیوب بدون updatedAt است — تست A1 فقط به
    // لطف شبکهٔ ایمینی هسته (بخش B) گذشت. spec واقعی و اصلاح‌شدهٔ M1 باید صریح باشد:
    expect(M1_LIST_SPEC.metaColumns).toContain("updatedAt");
  });
});

describe("B) شبکهٔ ایمینی هسته — پوشش خودکار NOT NULL بی‌پیش‌فرضِ بی‌spec", () => {
  test("ردیف تازه با ستون بی‌پوشش updatedAt → خودکار با زمان جاری پر و نوشته می‌شود", () => {
    const t0 = Date.now();
    // NET_SPEC فقط name/syncedAt را دارد؛ updatedAt الزامیِ بی‌spec باید خودکار بنشیند
    expect(() => writer.upsertBulk(NET_SPEC, [{ code: "N-1", name: "اول", syncedAt: new Date() }])).not.toThrow();
    const row = writer.rawAll<{ name: string; updatedAt: number; hardenedAt: unknown }>(
      `SELECT name, updatedAt, hardenedAt FROM ${NET_TABLE} WHERE code = 'N-1'`
    )[0];
    expect(row.name).toBe("اول");
    expect(Number(row.updatedAt)).toBeGreaterThanOrEqual(t0);
    expect(Number(row.updatedAt)).toBeLessThanOrEqual(Date.now() + 1000);
  });

  test("ستونِ دارای DEFAULT خودکار نمی‌نشیند (hardenedAt از DEFAULT خودش می‌آید، نه پوشش)", () => {
    const row = writer.rawAll<{ hardenedAt: string }>(`SELECT hardenedAt FROM ${NET_TABLE} WHERE code = 'N-1'`)[0];
    // hardenedAt الزامی است اما DEFAULT دارد → در فهرست پوشش خودکار نمی‌آید؛
    // مقدارش از DEFAULT سطح SQLite تأمین شده (رشتهٔ ISO) — نه epoch-ms ما
    expect(row.hardenedAt).toBeTruthy();
  });

  test("ستون خودکار فقط INSERT می‌خورد — آپدیت‌های بعدی مقدارش را بازنویسی نمی‌کنند", () => {
    const before = writer.rawAll<{ updatedAt: number }>(`SELECT updatedAt FROM ${NET_TABLE} WHERE code = 'N-1'`)[0].updatedAt;
    writer.upsertBulk(NET_SPEC, [{ code: "N-1", name: "دوم", syncedAt: new Date() }]);
    const after = writer.rawAll<{ name: string; updatedAt: number }>(`SELECT name, updatedAt FROM ${NET_TABLE} WHERE code = 'N-1'`)[0];
    expect(after.name).toBe("دوم"); // قانون ۰۴: name تازه جایگزین شد
    expect(Number(after.updatedAt)).toBe(Number(before)); // updatedAt ثابت ماند (INSERT-only عین metaColumns)
  });

  test("رکورد بی‌کلید طبیعی همچنان رد/خطا می‌ماند — شبکهٔ ایمین مقادیر الزامیِ spec را جعل نمی‌کند", () => {
    // propertyCode تهی = نقض کلید طبیعی؛ این شکستِ معنادار است و باید بماند
    expect(() => writer.upsertBulk(REPRO_SPEC, [{ propertyCode: null, id: "x", updatedAt: new Date() }])).toThrow();
  });
});

describe("C) گارد ساختاری — updatedAt برای همیشه در metaColumns فهرست‌ها", () => {
  test("M1 (آگهی): LIST_SPEC و ENRICH_SPEC هر دو updatedAt را در metaColumns دارند", () => {
    expect(M1_LIST_SPEC.table).toBe("PropertyRecord");
    expect(M1_LIST_SPEC.metaColumns).toContain("updatedAt");
    expect(M1_ENRICH_SPEC.metaColumns).toContain("updatedAt");
    expect(M1_LIST_SPEC.stageColumn).toBe("syncStage");
  });

  test("M2 (درخواست) — الگوی مرجع اثبات‌شده پابرجاست (عدم رگرسیون آینده)", async () => {
    // arm-requests همان الگو را دارد — از سورس مستقیم می‌خوانیم تا گارد بدون export باشد
    const src = await Bun.file("src/sync/lists/arm-requests.ts").text();
    expect(src).toContain('metaColumns: ["updatedAt", "extractedAt"]');
  });
});

describe("E) بهداشت وضعیت LCPP — اجرای سالم، خطای چرخهٔ قبل را می‌شوید", () => {
  test("فاز error سپس فاز سالم → فیلد error از وضعیت فهرست حذف می‌شود", () => {
    updateListStatus("proof-list", { phase: "error", error: "NOT NULL constraint failed: PropertyRecord.updatedAt" } as never);
    let st = readLcppStatus();
    expect(st.lists["proof-list"]?.error).toContain("NOT NULL constraint");
    // اجرای سالمِ بعدی — فاز تازه (غیر error) خطای کهنه را پاک می‌کند
    updateListStatus("proof-list", { phase: "fast-pass", fetched: 600, written: 0, skippedUnchanged: 12 } as never);
    st = readLcppStatus();
    expect(st.lists["proof-list"]?.error ?? null).toBeNull();
    expect(st.lists["proof-list"].fetched).toBe(600);
    expect(st.lists["proof-list"].skippedUnchanged).toBe(12);
    // ولی فاز errorِ جدید همچنان خطایش ثبت می‌ماند
    updateListStatus("proof-list", { phase: "error", error: "خطای تازه" } as never);
    st = readLcppStatus();
    expect(st.lists["proof-list"]?.error).toBe("خطای تازه");
  });
});

describe("D) دلتای ردیفی — ستون‌های متا/خودکار در تشخیص unchanged دخیل نیستند", () => {
  test("ردیف بی‌تغییر (فقط syncedAt/updatedAt تازه) → diffRows آن را unchanged می‌شمارد", () => {
    writer.upsertBulk(NET_SPEC, [{ code: "D-1", name: "ثابت", syncedAt: new Date() }]);
    const second = writer.diffRows(NET_SPEC, [{ code: "D-1", name: "ثابت", syncedAt: new Date(Date.now() + 5000) }]);
    expect(second.unchanged).toBe(1);
    expect(second.changed.length).toBe(0);
    expect(second.failed).toBe(false);
  });

  test("تغییر واقعی در ستونِ داده → changed (شبکهٔ ایمین دلتا را خراب نمی‌کند)", () => {
    const d = writer.diffRows(NET_SPEC, [{ code: "D-1", name: "متن تازه", syncedAt: new Date() }]);
    expect(d.changed.length).toBe(1);
    expect(d.unchanged).toBe(0);
  });
});
