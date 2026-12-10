// DIR-M1-DEPT — کاوش کامل آمار تفکیکی دپارتمان‌ها برای KPIهای چهارگانه
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

async function main() {
  const tenants: Array<[string, string]> = [
    ["melk-tabriz", "ملک تبریز"],
    ["kalanshahr", "کلانشهر"],
    ["royalmelk", "رویال ملک"],
    ["azarmelk", "آذرملک"],
  ];
  // مرز «امروز» = نیمه‌شب تقویمی تهران (عین DIR-TODAY-DROP-001 / tehranDayStartMs)
  const now = new Date();
  const todayStart = new Date(now.getTime() - ((now.getTime() + 3.5 * 3600_000) % 86400_000));
  console.log("todayStartUTC:", todayStart.toISOString());
  for (const [t, fa] of tenants) {
    const total = await db.propertyRecord.count({ where: { tenantId: t } });
    const complete = await db.propertyRecord.count({
      where: { tenantId: t, rawOwnerName: { not: null }, ownerMobile: { not: null }, address: { not: null } },
    });
    const ownerOnly = await db.propertyRecord.count({
      where: { tenantId: t, rawOwnerName: { not: null }, ownerMobile: { not: null } },
    });
    const addrOnly = await db.propertyRecord.count({ where: { tenantId: t, address: { not: null } } });
    const today = await db.propertyRecord.count({ where: { tenantId: t, createdAt: { gte: todayStart } } });
    const activeRealtors = await db.propertyRecord.groupBy({
      by: ["ownerName"],
      where: { tenantId: t, ownerName: { not: null } },
    });
    const batchIdNull = await db.propertyRecord.count({ where: { tenantId: t, extractionBatchId: null } });
    console.log(
      `${fa} (${t}): total=${total} ownerComplete=${ownerOnly} addrComplete=${addrOnly} ownerAddrComplete=${complete} today=${today} realtors=${activeRealtors.length} batchIdNull=${batchIdNull}`,
    );
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
