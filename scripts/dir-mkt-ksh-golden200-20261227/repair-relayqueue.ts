/**
 * DIR-MKT-KSH-GOLDEN200-20261227 — ترمیم جراحی RelayQueue (خرابی ب‌تری)
 * ---------------------------------------------------------------------------
 * زمینه: integrity_check گفت Tree 138 (RelayQueue) ۹۵ خطای ب‌تری دارد
 * (rowid out of order + 2nd reference to page) → prisma.relayQueue.findMany()
 * در /api/mobile-relay/poll مدام «database disk image is malformed» می‌اندازد.
 *
 * درمان: بازسازی اتمیکِ همان جدول در یک تراکنش:
 *   RelayQueue_new (همان اسکما+ایندکس‌ها) ← کپی همهٔ ردیف‌های خوانا
 *   DROP RelayQueue · RENAME RelayQueue_new → RelayQueue
 * DDL در SQLite تراکنشی است → سرور زنده یا قدیم را می‌بیند یا جدید را؛ هرگز حالت میانی نه.
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const t0 = Date.now();
  const before = await db.relayQueue.count();
  console.log(`[repair-relayqueue] rows before: ${before}`);

  const DDL = `
    CREATE TABLE "RelayQueue_new" (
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
    CREATE INDEX "RelayQueue_new_claimedBy_dispatchedAt_idx" ON "RelayQueue_new"("claimedBy", "dispatchedAt");
  `;

  await db.$transaction([
    db.$executeRawUnsafe(DDL),
    db.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "RelayQueue_new" ("id","method","url","headersJson","body","status","fingerprint","enqueuedAt","dispatchedAt","completedAt","claimedBy","responseStatus","responseContentType","responseBody","error","source","priority","responseSetCookie") SELECT "id","method","url","headersJson","body","status","fingerprint","enqueuedAt","dispatchedAt","completedAt","claimedBy","responseStatus","responseContentType","responseBody","error","source","priority","responseSetCookie" FROM "RelayQueue"`,
    ),
    db.$executeRawUnsafe(`DROP TABLE "RelayQueue"`),
    db.$executeRawUnsafe(`ALTER TABLE "RelayQueue_new" RENAME TO "RelayQueue"`),
  ], { timeout: 120_000 });

  const after = await db.relayQueue.count();
  console.log(`[repair-relayqueue] rows after: ${after} (loss: ${before - after}) in ${Date.now() - t0}ms`);

  // راستی‌آزمایی: جست‌وجوی ایندکسی — همان کوئری‌ای که خطا می‌داد
  const probe = await db.relayQueue.findMany({
    where: { status: "pending" },
    orderBy: [{ priority: "asc" }, { enqueuedAt: "asc" }],
    take: 5,
    select: { id: true, url: true, status: true },
  });
  console.log(`[repair-relayqueue] indexed probe OK — pending rows fetched: ${probe.length}`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error("[repair-relayqueue] FAILED:", e);
  process.exit(1);
});
