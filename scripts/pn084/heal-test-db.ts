#!/usr/bin/env bun
/** PN-084 — دکتر test.db: حذف ردیف‌های تکراری SyncJobState (نگه‌داشتن تازه‌ترین) + REINDEX کامل
 *  ریشه: WAL معلقِ جلسهٔ قبلی + ایندکس autoindex_SyncJobState_1 ناقص (تکراری jobId پنهان) */
import { Database } from "bun:sqlite";

const db = new Database("/home/z/my-project/db/test.db");

console.log("پیش از درمان:", JSON.stringify(db.query("PRAGMA quick_check").all().slice(0, 2)));

// ۱) چک‌پوینت WAL
db.run("PRAGMA wal_checkpoint(TRUNCATE)");

// ۲) حذف تکراری‌های SyncJobState — نگه‌داشتن آخرین rowid هر jobId
const dup = db.query("SELECT COUNT(*) AS c FROM SyncJobState").get() as { c: number };
db.run("BEGIN IMMEDIATE");
try {
  db.run(`
    DELETE FROM SyncJobState
    WHERE rowid NOT IN (
      SELECT MAX(rowid) FROM SyncJobState GROUP BY jobId
    )
  `);
  db.run("COMMIT");
} catch (e) {
  db.run("ROLLBACK");
  console.error("dedupe fail:", (e as Error).message);
  process.exit(1);
}
const after = db.query("SELECT COUNT(*) AS c FROM SyncJobState").get() as { c: number };
console.log(`SyncJobState: ${dup.c} → ${after.c} ردیف (تکراری‌ها حذف شدند)`);

// ۳) بازسازی همهٔ ایندکس‌ها
db.run("REINDEX");

// ۴) راستی‌آزمایی
const q = db.query("PRAGMA quick_check").all() as Array<{ quick_check: string }>;
console.log("پس از درمان:", JSON.stringify(q.slice(0, 3)));
db.close();
if (!q.every((r) => r.quick_check === "ok")) {
  console.error("QUICK_CHECK هنوز خراب است!");
  process.exit(1);
}
console.log("HEALED ✔");
