import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";

const db = new PrismaClient();

async function main() {
  // شواهد این دستور در AuditLog (۱۲ ساعت اخیر)
  const since = new Date(Date.now() - 12 * 3600_000);
  const rows = await db.auditLog.findMany({
    where: { createdAt: { gte: since }, action: { in: ["MKT_RELAY_GATE", "MKT_TITLE_EXTRACT", "MKT_TITLE_EXTRACT_DRYRUN", "MKT_TITLE_EXTRACT_SUMMARY", "MTB_WATCH_OK", "MTB_SYNC_STALE"] } },
    orderBy: { createdAt: "asc" },
    select: { action: true, actor: true, detail: true, createdAt: true },
  });
  const snapshot = rows.map((r) => ({ at: r.createdAt.toISOString(), action: r.action, actor: r.actor, detail: JSON.parse(r.detail) }));
  writeFileSync("/home/z/my-project/download/DIR-MKT-EXTRACT-GO-003/auditlog-snapshot.json", JSON.stringify(snapshot, null, 2));
  console.log(`شواهد: ${snapshot.length} ردیف`);
  for (const s of snapshot) console.log(`  ${s.at} | ${s.action}`);
}

main().catch((e) => { console.error("FAIL:", e); process.exit(1); }).finally(() => db.$disconnect());
