import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const rows = await db.requestRecord.findMany({
    where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }], title: { not: null } },
    select: { title: true },
    orderBy: { id: "asc" },
  });
  const withHonorific = rows.filter((r) => /(آقای|آقا|خانم)/.test(r.title ?? ""));
  const withContact = rows.filter((r) => /تماس با/.test(r.title ?? ""));
  const withDivar = rows.filter((r) => /دیوار/.test(r.title ?? ""));
  console.log(`کل: ${rows.length} | دارای لقب: ${withHonorific.length} | تماس با: ${withContact.length} | واژهٔ دیوار: ${withDivar.length}`);
  for (const r of withHonorific) console.log(`  · ${r.title?.slice(0, 80)}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
