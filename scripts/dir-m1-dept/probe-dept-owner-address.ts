// DIR-M1-DEPT-INSIGHTS — کاوش وضعیت مالک/آدرس دپارتمان‌ها (شواهد قبل از اجرا)
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

async function main() {
  const tenants = ["melk-tabriz", "kalanshahr", "royalmelk", "azarmelk"];
  for (const t of tenants) {
    const rows = await db.propertyRecord.aggregate({
      where: { tenantId: t },
      _count: { _all: true },
    });
    const ownerName = await db.propertyRecord.count({ where: { tenantId: t, rawOwnerName: { not: null } } });
    const ownerMobile = await db.propertyRecord.count({ where: { tenantId: t, ownerMobile: { not: null } } });
    const address = await db.propertyRecord.count({ where: { tenantId: t, address: { not: null } } });
    const areaName = await db.propertyRecord.count({ where: { tenantId: t, areaName: { not: null } } });
    const enriched = await db.propertyRecord.count({ where: { tenantId: t, NOT: [{ rawOwnerName: null }, { ownerMobile: null }] } });
    const realtor = await db.propertyRecord.count({ where: { tenantId: t, ownerName: { not: null } } });
    console.log(
      `${t}: total=${rows._count._all} rawOwnerName=${ownerName} ownerMobile=${ownerMobile} address=${address} areaName=${areaName} realtor(ownerName)=${realtor} enrichedAt=${enriched}`,
    );
  }
  // نمونه آدرس‌های دپارتمانی
  for (const t of ["kalanshahr", "royalmelk", "azarmelk"]) {
    const sample = await db.propertyRecord.findMany({
      where: { tenantId: t },
      select: { propertyCode: true, address: true, areaName: true, lineName: true, rawOwnerName: true, ownerMobile: true, ownerName: true },
      take: 4,
    });
    console.log(`\nsample ${t}:`, JSON.stringify(sample, null, 1));
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
