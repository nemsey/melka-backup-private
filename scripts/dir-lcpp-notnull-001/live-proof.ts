#!/usr/bin/env bun
/**
 * DIR-LCPP-NOTNULL-001 · اثبات زندهٔ رفع روی شِمای واقعی DB تولیدی
 * ------------------------------------------------------------------
 * DDL جدول PropertyRecord عیناً از db/custom.db (sqlite_master) برده می‌شود
 * به یک DB آزمایشی؛ سپس همان LIST_SPEC واقعیِ اصلاح‌شدهٔ arm-listings با
 * یک رکورد تازه (کلیدی که وجود ندارد) از همان نویسندهٔ هسته نوشته می‌شود.
 * پیش از درمان همین INSERT با «NOT NULL constraint failed» می‌شکست.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";

const ISO_DIR = mkdtempSync(join(tmpdir(), "lcpp-live-proof-"));
process.env.MELK_LCPP_RUNTIME_DIR = ISO_DIR;

const LIVE_DB = "/home/z/my-project/db/custom.db";
const PROOF_DB = join(ISO_DIR, "proof.db");

const src = new Database(LIVE_DB, { readonly: true });
const ddl = src
  .query("SELECT sql FROM sqlite_master WHERE type='table' AND name='PropertyRecord'")
  .get() as { sql: string | null };
if (!ddl?.sql) {
  console.error("DDL یافت نشد");
  process.exit(2);
}
const indexes = src
  .query("SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name='PropertyRecord' AND sql IS NOT NULL")
  .all() as Array<{ sql: string }>;
src.close();

const dst = new Database(PROOF_DB);
dst.run(ddl.sql as string);
for (const ix of indexes) dst.run(ix.sql);
// یک رکورد موجود تا مسیر ON CONFLICT هم آزموده شود
dst.run(
  `INSERT INTO PropertyRecord (id, propertyCode, title, syncedAt, updatedAt) VALUES ('EXIST-1','EXIST-1','موجود',strftime('%s','now')*1000,strftime('%s','now')*1000)`
);

const { createBulkWriter } = await import("/home/z/my-project/src/sync/lists/kernel.ts");
const { LIST_SPEC } = await import("/home/z/my-project/src/sync/lists/arm-listings.ts");

const writer = await createBulkWriter(PROOF_DB);
const t0 = Date.now();
const NEW_CODE = "PROOF-" + t0;
const rows = [
  // رکورد تازه — عین ردیف fastPass (شامل updatedAt تازه از mapped)
  { propertyCode: NEW_CODE, id: NEW_CODE, title: "آگهی تازه اثبات", status: "ACTIVE", ownerName: "کارشناس آزمون", syncStage: "P0_DONE", updatedAt: new Date(), syncedAt: new Date() },
  // رکورد موجود — مسیر ON CONFLICT DO UPDATE (قانون ۰۴)
  { propertyCode: "EXIST-1", id: "EXIST-1", title: "عنوان تازه", status: "ACTIVE", ownerName: null, syncStage: "P0_DONE", updatedAt: new Date(), syncedAt: new Date() },
];
const res = writer.upsertBulk(LIST_SPEC, rows as unknown as Array<Record<string, unknown>>);
console.log("upsertBulk:", JSON.stringify(res));
const out = dst.query("SELECT propertyCode, title, updatedAt, typeof(updatedAt) AS t FROM PropertyRecord ORDER BY propertyCode").all();
console.log("rows:", JSON.stringify(out));
const okNew = out.some((r) => r.propertyCode === NEW_CODE && r.title === "آگهی تازه اثبات" && r.t === "integer");
const okExist = out.some((r) => r.propertyCode === "EXIST-1" && r.title === "عنوان تازه");
writer.close();
dst.close();
rmSync(ISO_DIR, { recursive: true, force: true });
console.log(okNew && okExist ? "PROOF OK — INSERT رکورد تازه روی شمای زنده موفق (رفع تأیید شد)" : "PROOF FAILED");
process.exit(okNew && okExist ? 0 : 1);
