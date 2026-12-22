import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const rows = await db.relayQueue.findMany({
    where: { url: { contains: "melketun.app" } },
    orderBy: { enqueuedAt: "desc" },
    take: 10,
    select: { url: true, status: true, responseStatus: true, enqueuedAt: true, error: true, source: true },
  });
  console.log(`melketun.app rows total shown: ${rows.length}`);
  for (const r of rows) {
    console.log(`${r.enqueuedAt.toISOString()} | ${r.status} | http=${r.responseStatus ?? "—"} | ${r.url.slice(0, 80)} | ${r.error ?? ""} | ${r.source}`);
  }
  const done = await db.relayQueue.count({ where: { url: { contains: "melketun.app" }, status: "done" } });
  const all = await db.relayQueue.count({ where: { url: { contains: "melketun.app" } } });
  console.log(`melketun.app: done=${done} all=${all}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
