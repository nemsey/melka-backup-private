// سنجش دادهٔ زنده برای گام ۱ — آیا قاعدهٔ شش‌ماهه تطبیق را خالی می‌کند؟
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const sixMonthsAgo = new Date(Date.now() - 182.5 * 24 * 3600 * 1000);
const [total, fresh, tenants, areaTop] = await Promise.all([
  db.propertyRecord.count(),
  db.propertyRecord.count({ where: { createdAt: { gte: sixMonthsAgo } } }),
  db.propertyRecord.groupBy({ by: ["tenantId"], _count: true }),
  db.propertyRecord.findMany({
    where: { price: { not: null } },
    select: { propertyCode: true, areaName: true, price: true, tenantId: true, createdAt: true },
    take: 3,
    orderBy: { createdAt: "desc" },
  }),
]);
console.log(JSON.stringify({ total, fresh, tenants, sample: areaTop }, null, 1));
await db.$disconnect();
