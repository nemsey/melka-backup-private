/**
 * DIR-M1-DEPT-001 (ثانیاً · بک‌فیل زنده) — پرکردن آدرس/محله آگهی‌های آذرملک موجود
 * ---------------------------------------------------------------------------
 * دستور مالک: «اطلاعات ستون مالک و آدرس فهرست آگهی برای تمام دپارتمان‌ها …
 * به هر طریق ممکن». مپر v1 اکنون زنجیرهٔ موقعیت [منطقه، محله] را از categoryTree
 * می‌گیرد (المان پنجم پیش‌تر دور ریخته می‌شد)؛ این اسکریپت همان منطق را روی
 * رکوردهای موجود DB اعمال می‌کند تا صبر برای سینک بعدی لازم نباشد.
 *
 * روش: واکشی getList آذرملک (برش‌های ۵۰۰تایی — عین سینک) → محاسبهٔ
 * address/lineName/areaName با خود مپر پروژه (منبع یگانه) → آپدیت با
 * merge non-null (قانون ۱۹/۴ — مقدار پرِ موجود هرگز پاک نمی‌شود؛ مقدار تازهٔ
 * غیرتهی عین منبع بازنویسی معتبر است).
 *
 * اجرا: bun run scripts/dir-m1-dept/backfill-azarmelk-address.ts
 */
import { PrismaClient } from "@prisma/client";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { deriveCategoryV1, v1LocationAddress } from "@/lib/integrations/jahat/mappers";

const db = new PrismaClient({ datasources: { db: { url: "file:/home/z/my-project/db/custom.db" } } });

const API = "https://api.azarmelk.com/api/v1/client/estate/getList";

interface V1ListRow {
  id: string;
  estateCode: number | string;
  approximateAddress?: string | null;
  category?: { name?: string | null } | null;
  categoryTree?: Array<{ name?: string | null }> | null;
}

async function fetchPage(page: number): Promise<V1ListRow[]> {
  const res = await fetch(`${API}?page=${page}&limit=500`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} صفحهٔ ${page}`);
  const env = (await res.json()) as { data?: V1ListRow[] };
  return Array.isArray(env.data) ? env.data : [];
}

async function main() {
  const before = await db.propertyRecord.aggregate({
    where: { tenantId: "azarmelk" },
    _count: { _all: true },
  });
  const beforeAddr = await db.propertyRecord.count({
    where: { tenantId: "azarmelk", address: { not: null } },
  });
  const beforeLine = await db.propertyRecord.count({
    where: { tenantId: "azarmelk", lineName: { not: null } },
  });
  console.log(`پیش از بک‌فیل: total=${before._count._all} address=${beforeAddr} lineName=${beforeLine}`);

  let updated = 0;
  let unchanged = 0;
  let missing = 0;
  for (let page = 1; page <= 12; page++) {
    const rows = await fetchPage(page);
    if (rows.length === 0) break;
    for (const e of rows) {
      if (!e || !e.id) continue;
      const cat = deriveCategoryV1(e.categoryTree, e.category?.name);
      const address = v1LocationAddress(e.approximateAddress, cat.areaName, cat.lineName);
      const patch = mergeNonNullUpdate({
        ...(cat.areaName ? { areaName: cat.areaName } : {}),
        ...(cat.lineName ? { lineName: cat.lineName } : {}),
        ...(address ? { address } : {}),
      });
      if (Object.keys(patch).length === 0) {
        unchanged += 1;
        continue;
      }
      const rec = await db.propertyRecord.findUnique({ where: { id: e.id }, select: { id: true } });
      if (!rec) {
        missing += 1;
        continue;
      }
      await db.propertyRecord.update({ where: { id: e.id }, data: patch as never });
      updated += 1;
    }
    console.log(`برش ${page} تمام شد (${rows.length} رکورد) — ${updated} آپدیت تاکنون`);
    await new Promise((r) => setTimeout(r, 300));
  }

  const afterAddr = await db.propertyRecord.count({
    where: { tenantId: "azarmelk", address: { not: null } },
  });
  const afterLine = await db.propertyRecord.count({
    where: { tenantId: "azarmelk", lineName: { not: null } },
  });
  console.log(
    `پس از بک‌فیل: address=${afterAddr} lineName=${afterLine} — updated=${updated} unchanged=${unchanged} missingAtDb=${missing}`,
  );
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
