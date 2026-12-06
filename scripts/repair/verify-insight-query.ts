/**
 * verify-insight-query — DIR-CUST-LIST-002 · بازتولید دقیق فراخوانی شکست‌خورده
 * ---------------------------------------------------------------------------
 * خطای مالک: «prisma.requestRecord.findMany() invocation: Inconsistent column
 * data: Conversion failed: Couldn't convert data to UTF-8» در مسیر بینش ایجنت
 * کاشی درخواست. این اسکریپت همان زنجیرهٔ واقعی را اجرا می‌کند:
 *   getRequestRepository().listArmCatalog({}, 2000)   ← عین فراخوانی ایجنت
 *   + countArmEnrichment() + listRequests (فهرست محلی) + آرشیو «newest 2000»
 * اجرا: bun scripts/repair/verify-insight-query.ts
 */

import { getRequestRepository } from "@/core/repositories";
import { listRequests } from "@/lib/request/store";

async function main() {
  const repo = getRequestRepository();
  const out: Record<string, unknown> = {};

  // ۱) عین فراخوانی ایجنت کاشی درخواست (روزی که خطا می‌داد)
  const t0 = Date.now();
  const [enrich, sample] = await Promise.all([repo.countArmEnrichment(), repo.listArmCatalog({}, 2000)]);
  out.listArmCatalog = {
    ok: true,
    ms: Date.now() - t0,
    rows: sample.rows.length,
    enrichment: enrich,
  };

  // ۲) فهرست درخواست محلی (خوانش کامل RequestRecord بدون arm)
  const t1 = Date.now();
  const local = await listRequests();
  out.listRequests = { ok: true, ms: Date.now() - t1, rows: local.rows.length, stats: local.stats };

  // ۳) پرس‌وجوی خام Prisma عین متن خطا
  const { db } = await import("@/lib/db");
  const rows = await db.requestRecord.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 2000,
    select: { id: true, requestCode: true, title: true, status: true, actorName: true, customerName: true, customerMobile: true },
  });
  out.rawPrismaFindMany = { ok: true, rows: rows.length };

  // ۴) جداول تازه‌ترمیم‌شده — خوانش سلامت
  const [sessions, memory, alerts, queue] = await Promise.all([
    db.session.count(),
    db.agentMemory.count(),
    db.opportunityAlert.count(),
    db.relayQueue.count(),
  ]);
  out.tables = { Session: sessions, AgentMemory: memory, OpportunityAlert: alerts, RelayQueue: queue };

  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err) }));
  process.exit(1);
});
