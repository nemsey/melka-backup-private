import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  console.log("=== INFRA_ALERT last 11 (2h) ===");
  const infra = await db.auditLog.findMany({ where: { action: "INFRA_ALERT", createdAt: { gt: new Date(Date.now() - 3 * 3600000) } }, orderBy: { createdAt: "desc" }, take: 11 });
  for (const a of infra) console.log(a.createdAt?.toISOString(), "|", (a.detail ?? "").slice(0, 220));
  console.log("\n=== sync state (MelkSyncState or similar) ===");
  const rows = await db.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE '%ync%' OR name LIKE '%tate%')") as { name: string }[];
  for (const r of rows) console.log(r.name);
  console.log("\n=== lastSync / errors from runtime json ===");
}
main().finally(() => db.$disconnect());
