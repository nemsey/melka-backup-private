// PN-081 فاز ۰ — Baseline: شمارش مقدس رکوردهای دیتابیس
// قانون داده مقدس (۳-۳): اعداد قبل و بعد از عملیات باید یکسان باشند.
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const counts = {};
  const models = [
    "propertyRecord", "requestRecord", "transactionRecord", "contractRecord",
    "expertRecord", "customerRecord", "interactionRecord", "visitRecord",
    "supplyDemandRecord", "lookupLog", "divarAd", "divarConnection",
    "divarScanLog", "divarRejectLog", "divarSetting", "marketPriceStat",
    "session", "auditLog", "syncState", "syncDeadLetter",
  ];
  for (const m of models) {
    try {
      counts[m] = await prisma[m].count();
    } catch (e) {
      counts[m] = "ERR:" + e.message.slice(0, 60);
    }
  }
  // ستون‌های حیاتی — پرشدگی مالک/آدرس در آگهی و متقاضی در درخواست
  const listingsNoOwner = await prisma.propertyRecord.count({ where: { OR: [{ ownerName: null }, { ownerName: "" }] } });
  const listingsNoAddress = await prisma.propertyRecord.count({ where: { address: null } });
  const listingsTotal = counts.propertyRecord;
  const requestsNoCustomer = await prisma.requestRecord.count({ where: { customerName: null } });
  const requestsTotal = counts.requestRecord;
  const summary = {
    at: new Date().toISOString(),
    counts,
    criticalColumns: {
      listings: { total: listingsTotal, missingOwner: listingsNoOwner, missingAddress: listingsNoAddress },
      requests: { total: requestsTotal, missingCustomerName: requestsNoCustomer },
    },
  };
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}
main().catch((e) => { console.error("FATAL", e.message); process.exit(1); });
