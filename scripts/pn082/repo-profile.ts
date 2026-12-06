// PN-082 — پروفایل داخل-فرایندی مخزن: تفکیک فازهای listArmCatalog
// اجرا: bun scripts/pn082/repo-profile.ts
import { PrismaClient } from "@prisma/client";

const client = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

async function main() {
  // ── listings: عین select روت ──
  const t0 = Date.now();
  const records = await client.propertyRecord.findMany({
    where: { tenantId: "melk-tabriz" },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 40000,
    select: {
      id: true, propertyCode: true, title: true, status: true, ownerName: true, rawOwnerName: true,
      ownerMobile: true, price: true, pricePerMeter: true, tradeTypeName: true, propertyTypeName: true,
      meterage: true, rooms: true, floor: true, buildYear: true, address: true, areaName: true, lineName: true,
      extractedAt: true, createdAt: true, updatedAt: true, isRental: true, depositPrice: true, rentPrice: true,
      viewCount: true, imageCount: true, addedToDivar: true, addedToInsta: true, isReposted: true, isTarget: true,
      armBranchTitle: true, stateName: true, cityName: true, publicUrl: true, statusDate: true, ownerNote: true,
    },
  });
  console.log(`prisma findMany (listings): ${Date.now() - t0} ms — ${records.length} rows`);

  const t1 = Date.now();
  const mapped = records.map((r) => ({ ...r }));
  console.log(`row mapping (...spread): ${Date.now() - t1} ms`);

  const t2 = Date.now();
  const s = JSON.stringify({ ok: true, rows: mapped, total: records.length });
  console.log(`JSON.stringify: ${Date.now() - t2} ms → ${(s.length / 1e6).toFixed(1)} MB`);

  // ── requests: هزینهٔ JSON.parse ستون‌های JSON ──
  const t3 = Date.now();
  const rrecords = await client.requestRecord.findMany({
    take: 40000,
    select: { id: true, customerName: true, areaNamesJson: true, lineNamesJson: true, title: true, actorName: true },
  });
  console.log(`prisma findMany (requests, 6 cols): ${Date.now() - t3} ms — ${rrecords.length} rows`);

  const t4 = Date.now();
  let n = 0;
  for (const r of rrecords) {
    if (r.areaNamesJson) { try { n += JSON.parse(r.areaNamesJson).length; } catch {} }
    if (r.lineNamesJson) { try { n += JSON.parse(r.lineNamesJson).length; } catch {} }
  }
  console.log(`JSON.parse of area/line JSON: ${Date.now() - t4} ms — ${n} entries`);

  const t5 = Date.now();
  const s2 = JSON.stringify({ ok: true, rows: rrecords });
  console.log(`JSON.stringify (6-col requests): ${Date.now() - t5} ms → ${(s2.length / 1e6).toFixed(1)} MB`);

  await client.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
