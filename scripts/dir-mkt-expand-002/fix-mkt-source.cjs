const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
async function main() {
  // قرارداد کانکتور فعلی (mktPotentialToRequest): source = "melketun"
  const r = await db.requestRecord.updateMany({
    where: { tenantId: 'melketun', source: 'melketun-crm' },
    data: { source: 'melketun' },
  });
  console.log('M2 source melketun-crm → melketun:', r.count);
  // گواه ردیف‌های باقی‌مانده با منبع دیگر
  const groups = await db.requestRecord.groupBy({ by: ['source'], where: { tenantId: 'melketun' }, _count: { _all: true } });
  for (const g of groups) console.log(`  source=${g.source}: ${g._count._all}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
