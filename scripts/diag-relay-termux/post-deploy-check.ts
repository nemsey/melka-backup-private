import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const now = Date.now();
  const batches = await db.auditLog.findMany({ where: { action: "RELAY_RESULTS_BATCH", createdAt: { gt: new Date(now - 5 * 60000) } }, orderBy: { createdAt: "desc" }, take: 6 });
  for (const b of batches) console.log(b.createdAt?.toISOString(), "|", (b.detail ?? "").slice(0, 80));
  const hb = await db.auditLog.findMany({ where: { action: "RELAY_HEALTH", createdAt: { gt: new Date(now - 3 * 60000) } }, orderBy: { createdAt: "desc" }, take: 2 });
  for (const h of hb) console.log(h.createdAt?.toISOString(), "RELAY_HEALTH |", (h.detail ?? "").slice(0, 110));
}
main().finally(() => db.$disconnect());
