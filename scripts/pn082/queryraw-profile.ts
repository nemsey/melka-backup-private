// PN-082 — آزمون prisma.$queryRaw در برابر findMany برای مسیر سریع کاتالوگ
import { PrismaClient } from "@prisma/client";

const client = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

async function main() {
  const cols = "id,propertyCode,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote";
  const sql = `SELECT ${cols} FROM PropertyRecord WHERE tenantId = ? ORDER BY createdAt DESC, id ASC LIMIT ?`;

  // گرم‌کردن JIT/کش ستون
  await client.$queryRawUnsafe(`SELECT COUNT(*) FROM PropertyRecord`);

  const t0 = Date.now();
  const raw = (await client.$queryRawUnsafe(sql, "melk-tabriz", 40000)) as unknown[];
  console.log(`$queryRawUnsafe (listings 34 cols): ${Date.now() - t0} ms — ${raw.length} rows`);

  const t1 = Date.now();
  const s = JSON.stringify({ ok: true, rows: raw, total: raw.length });
  console.log(`JSON.stringify raw rows: ${Date.now() - t1} ms → ${(s.length / 1e6).toFixed(1)} MB`);

  // requests — شش ستون سنگین JSON هم
  const t2 = Date.now();
  const rraw = (await client.$queryRawUnsafe(
    `SELECT id,customerName,customerMobile,areaNamesJson,lineNamesJson,title,actorName,status,tradeTypeName,propertyTypeName,buildingTypeName,priceFrom,priceTo,createdAt,updatedAt,armRegisteredAt,source,urgent,luxury,changeable,occasion,deposit,confirmSms,notifyMe,userPaymentMethodName,userSeriousityName,sanadNames,constructTypeNames,sideNames,changeWithNames,armBranchTitle,platform,spaceFrom,spaceTo,roomsFrom,roomsTo,floorFrom,floorTo,buildYearFrom,buildYearTo,customerDescription,realtorDescription,ownerNote,stateName,cityName,countryName FROM RequestRecord LIMIT 40000`
  )) as unknown[];
  console.log(`$queryRawUnsafe (requests 47 cols): ${Date.now() - t2} ms — ${rraw.length} rows`);

  const t3 = Date.now();
  let n = 0;
  for (const r of rraw as Record<string, unknown>[]) {
    const a = r.areaNamesJson as string | null;
    if (a) { try { n += JSON.parse(a).length; } catch {} }
  }
  console.log(`JSON.parse areaNames only: ${Date.now() - t3} ms — ${n} entries`);

  const t4 = Date.now();
  const s2 = JSON.stringify({ ok: true, rows: rraw });
  console.log(`JSON.stringify raw requests: ${Date.now() - t4} ms → ${(s2.length / 1e6).toFixed(1)} MB`);

  // تکرار برای گرمی
  const t5 = Date.now();
  await client.$queryRawUnsafe(`${sql}`, "melk-tabriz", 40000);
  console.log(`$queryRaw 2nd run: ${Date.now() - t5} ms`);

  await client.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
