import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const rows = await db.relayQueue.findMany({
    where: { url: { contains: "melketun" } },
    orderBy: { enqueuedAt: "desc" },
    take: 8,
    select: { url: true, status: true, responseStatus: true, enqueuedAt: true, completedAt: true, error: true, source: true },
  });
  for (const r of rows) {
    console.log(`${r.enqueuedAt.toISOString()} | ${r.status} | http=${r.responseStatus ?? "—"} | ${r.url.slice(0, 70)} | ${r.error ?? ""} | ${r.source}`);
  }
  const done = await db.relayQueue.count({ where: { url: { contains: "melketun" }, status: "done" } });
  const fail = await db.relayQueue.count({ where: { url: { contains: "melketun" }, status: "failed" } });
  console.log(`melketun: done=${done} failed=${fail}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
