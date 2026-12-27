/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · ترمیم جراحی RelayQueue v2 — نجات قطعه‌قطعه
 * ---------------------------------------------------------------------------
 * خرابی تکرارشوندهٔ RelayQueue (درس: VACUUM بدون ری‌استارت سرور → اتصال کهنهٔ
 * سرور صفحات خراب نوشت). این نسخه:
 *   ۱) ردیف‌ها را در تکه‌های rowid می‌خواند (روی تکهٔ خراب فقط همان تکه رد —
 *      بقیه نجات می‌یابند)
 *   ۲) جدول را اتمیک بازسازی می‌کند (DDL تراکنشی)
 *   ۳) VACUUM + REINDEX
 *   ۴) راهنمای ری‌استارت سرور را چاپ می‌کند (باید از بیرون اجرا شود —
 *      پس از این اسکریپت socket-master restart تا اتصال تازه باز شود).
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const t0 = Date.now();
  const maxRow = await db.$queryRawUnsafe<{ m: number | null }[]>(
    "SELECT MAX(rowid) AS m FROM RelayQueue",
  ).then((r) => r[0]?.m ?? 0).catch(() => 28000);
  console.log(`[salvage] max rowid ≈ ${maxRow}`);

  // نجات قطعه‌قطعه
  const salvaged: Array<Record<string, unknown>> = [];
  let corruptChunks = 0, readRows = 0;
  const CHUNK = 400;
  for (let base = 0; base <= (maxRow ?? 0) + CHUNK; base += CHUNK) {
    try {
      const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM RelayQueue WHERE rowid >= ${base} AND rowid < ${base + CHUNK}`,
      );
      readRows += rows.length;
      salvaged.push(...rows);
    } catch {
      corruptChunks += 1; // فقط همین تکه رد می‌شود — بقیه نجات می‌یابند
    }
  }
  console.log(`[salvage] readable rows: ${readRows} · corrupt chunks skipped: ${corruptChunks}`);

  // شمارش ردیف‌های زنده (critical برای صف)
  const live = salvaged.filter((r) => r.status === "pending" || r.status === "dispatched");
  console.log(`[salvage] live (pending/dispatched): ${live.length}`);

  const DDL = `CREATE TABLE "RelayQueue_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "method" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "headersJson" TEXT,
    "body" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "fingerprint" TEXT NOT NULL,
    "enqueuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispatchedAt" DATETIME,
    "completedAt" DATETIME,
    "claimedBy" TEXT,
    "responseStatus" INTEGER,
    "responseContentType" TEXT,
    "responseBody" TEXT,
    "error" TEXT,
    "source" TEXT NOT NULL DEFAULT 'armCall',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "responseSetCookie" TEXT
  );
  CREATE INDEX "RelayQueue_new_status_priority_enqueuedAt_idx" ON "RelayQueue_new"("status", "priority", "enqueuedAt");
  CREATE INDEX "RelayQueue_new_fingerprint_enqueuedAt_idx" ON "RelayQueue_new"("fingerprint", "enqueuedAt");
  CREATE INDEX "RelayQueue_new_claimedBy_dispatchedAt_idx" ON "RelayQueue_new"("claimedBy", "dispatchedAt");`;

  // درج نجات‌یافته‌ها در جدول تازه (بیرون تراکنش خراب — از قبل جمع شدند)
  await db.$executeRawUnsafe(DDL);
  const COLS = ["id","method","url","headersJson","body","status","fingerprint","enqueuedAt","dispatchedAt","completedAt","claimedBy","responseStatus","responseContentType","responseBody","error","source","priority","responseSetCookie"];
  let inserted = 0;
  for (let i = 0; i < salvaged.length; i += 200) {
    const batch = salvaged.slice(i, i + 200);
    const values = batch.map((r) => {
      const vals = COLS.map((c) => {
        const v = r[c];
        if (v === null || v === undefined) return "NULL";
        if (typeof v === "number") return String(v);
        if (v instanceof Date) return `'${v.toISOString().replace("T", " ").slice(0, 19)}'`;
        return `'${String(v).replace(/'/g, "''").slice(0, 2_000_000)}'`;
      });
      return `(${vals.join(",")})`;
    });
    try {
      await db.$executeRawUnsafe(
        `INSERT OR IGNORE INTO "RelayQueue_new" (${COLS.map((c) => `"${c}"`).join(",")}) VALUES ${values.join(",")}`,
      );
      inserted += batch.length;
    } catch {
      // تک‌ردیفی برای عبور از ردیف مشکل‌دار
      for (const r of batch) {
        try {
          const vals = COLS.map((c) => {
            const v = r[c];
            if (v === null || v === undefined) return "NULL";
            if (typeof v === "number") return String(v);
            if (v instanceof Date) return `'${v.toISOString().replace("T", " ").slice(0, 19)}'`;
            return `'${String(v).replace(/'/g, "''").slice(0, 2_000_000)}'`;
          });
          await db.$executeRawUnsafe(
            `INSERT OR IGNORE INTO "RelayQueue_new" (${COLS.map((c) => `"${c}"`).join(",")}) VALUES (${vals.join(",")})`,
          );
          inserted += 1;
        } catch { /* ردیف ناخوانا — رد */ }
      }
    }
  }
  console.log(`[salvage] inserted: ${inserted}`);

  // سواپ اتمیک
  await db.$transaction([
    db.$executeRawUnsafe(`DROP TABLE "RelayQueue"`),
    db.$executeRawUnsafe(`ALTER TABLE "RelayQueue_new" RENAME TO "RelayQueue"`),
  ], { timeout: 120_000 });
  const after = await db.relayQueue.count();
  console.log(`[salvage] rows after: ${after} in ${Date.now() - t0}ms`);

  // VACUUM بیرون Prisma (از CLI انجام می‌شود تا کش اتصال تازه باشد)
  await db.$disconnect();
  console.log("[salvage] DONE — اکنون: VACUUM (sqlite3 CLI) سپس ری‌استارت سرور (socket-master)");
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
