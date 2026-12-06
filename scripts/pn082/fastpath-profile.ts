// PN-082 — پروفایل مسیر سریع مخزن درخواست‌ها (کد زنده، نه بازسازی)
import { PrismaClient } from "@prisma/client";
import { PrismaRequestRepository } from "@/core/repositories/prisma/request.repository";
import { PrismaPropertyRecordRepository } from "@/core/repositories/prisma/property.repository";

const client = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

async function main() {
  const reqRepo = new PrismaRequestRepository({ client });
  const t0 = Date.now();
  const { rows, total } = await reqRepo.listArmCatalog({}, 40000);
  console.log(`listArmCatalog (requests, fast path): ${Date.now() - t0} ms — ${rows.length} rows, total=${total}`);
  const t1 = Date.now();
  const s = JSON.stringify({ rows, total });
  console.log(`JSON.stringify: ${Date.now() - t1} ms → ${(s.length / 1e6).toFixed(1)} MB`);

  const propRepo = new PrismaPropertyRecordRepository({ client });
  const t2 = Date.now();
  const { rows: prows, total: ptotal } = await propRepo.listArmCatalog({ tenantId: "melk-tabriz" }, 40000);
  console.log(`listArmCatalog (listings, fast path): ${Date.now() - t2} ms — ${prows.length} rows, total=${ptotal}`);
  const t3 = Date.now();
  const s2 = JSON.stringify({ rows: prows, total: ptotal });
  console.log(`JSON.stringify: ${Date.now() - t3} ms → ${(s2.length / 1e6).toFixed(1)} MB`);

  // گرم — اجرای دوم
  const t4 = Date.now();
  await reqRepo.listArmCatalog({}, 40000);
  console.log(`requests 2nd run: ${Date.now() - t4} ms`);
  const t5 = Date.now();
  await propRepo.listArmCatalog({ tenantId: "melk-tabriz" }, 40000);
  console.log(`listings 2nd run: ${Date.now() - t5} ms`);
  await client.$disconnect();
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
