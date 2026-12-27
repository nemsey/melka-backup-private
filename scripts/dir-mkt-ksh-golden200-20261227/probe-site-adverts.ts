/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · شناخت فراژرف — پروب زندهٔ فهرست آگهی سایت MKT
 * ---------------------------------------------------------------------------
 * تأیید: صفحهٔ adverts/Tabriz زنده است؟ چند صفحه؟ ردیف‌ها منطقه دارند؟
 * میدان code سایت ↔ propertyCode=MKT-{code} دیتابیس چقدر هم‌پوشان است؟
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const db = new PrismaClient();
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; 64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };

  const r = await mktFetch("https://melketun.com/adverts/Tabriz?page=1", { headers: UA, redirect: "follow", timeoutMs: 40000 });
  console.log(`adverts/Tabriz?p1 → HTTP ${r.status} · len=${r.text.length}`);
  const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
  if (!m) { console.log("no data-page payload"); return; }
  const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
  const data = (pg.props as Record<string, unknown>).data as { data?: Array<Record<string, unknown>>; last_page?: number; current_page?: number; total?: number } | undefined;
  const rows = data?.data ?? [];
  console.log(`page1 rows: ${rows.length} · total: ${data?.total} · last_page: ${data?.last_page} · current: ${data?.current_page}`);
  // نمونهٔ ردیف — منطقه دارد؟
  const sample = rows[0] as Record<string, unknown>;
  const address = (sample.address ?? {}) as Record<string, unknown>;
  const neighborhood = (address.neighborhood ?? {}) as Record<string, unknown>;
  const detail = (sample.detail ?? {}) as Record<string, unknown>;
  const owner = (sample.owner ?? {}) as Record<string, unknown>;
  console.log("row sample:", JSON.stringify({
    code: sample.code, id: sample.id, name: (sample.name as string ?? "").slice(0, 40),
    area: neighborhood.name, meter: (detail as Record<string, unknown>).property_size,
    ownerName: owner.name, ownerMobile: owner.mobile ? String(owner.mobile).slice(0, 4) + "***" : null,
  }));

  // هم‌پوشانی کدها با DB (فقط صفحهٔ اول)
  const codes = new Set(rows.map((x) => String((x as Record<string, unknown>).code ?? "")).filter(Boolean));
  const dbRows = await db.propertyRecord.findMany({ where: { tenantId: "melketun" }, select: { propertyCode: true, areaName: true } });
  const dbCodes = new Map(dbRows.map((x) => [x.propertyCode, x.areaName]));
  let match = 0, noAreaInDb = 0;
  for (const c of codes) {
    if (dbCodes.has(`MKT-${c}`)) { match++; if (!dbCodes.get(`MKT-${c}`)) noAreaInDb++; }
  }
  console.log(`page1 codes: ${codes.size} · present in DB: ${match} · of which no-area in DB: ${noAreaInDb}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
