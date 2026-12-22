import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const rows = await db.requestRecord.findMany({
    where: { tenantId: "melketun", AND: [{ customerName: null }, { rawCustomerName: null }], title: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { requestCode: true, title: true },
  });
  for (const r of rows) console.log(`${r.requestCode} | ${r.title}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
