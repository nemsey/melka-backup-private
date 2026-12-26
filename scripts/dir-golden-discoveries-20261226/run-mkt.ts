#!/usr/bin/env bun
/** DIR-GOLDEN-DISCOVERIES-2026-12-26 — اجرای مرحلهٔ MKT (پس از بازیابی node_modules) */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT_DIR = "/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226";
const LOG: string[] = [];
function log(s = "") { console.log(s); LOG.push(s); }

async function mktCounts() {
  const r = await db.$queryRawUnsafe(`
    SELECT
      SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) AS ownerName,
      SUM(CASE WHEN ownerMobile IS NOT NULL AND ownerMobile != '' THEN 1 ELSE 0 END) AS ownerMobile,
      SUM(CASE WHEN rawOwnerMobile IS NOT NULL AND rawOwnerMobile != '' THEN 1 ELSE 0 END) AS rawOwnerMobile,
      SUM(CASE WHEN ownerMobile = '09145333818' THEN 1 ELSE 0 END) AS filerPhone
    FROM PropertyRecord WHERE tenantId='melketun'
  `) as unknown as Array<{ ownerName: number | bigint; ownerMobile: number | bigint; rawOwnerMobile: number | bigint; filerPhone: number | bigint }>;
  const m2 = await db.$queryRawUnsafe(`
    SELECT COUNT(*) AS total,
      SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) AS named,
      SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) AS mobile
    FROM RequestRecord WHERE tenantId='melketun'
  `) as unknown as Array<{ total: number | bigint; named: number | bigint; mobile: number | bigint }>;
  const num = (v: number | bigint | null | undefined) => Number(v ?? 0);
  return { m1: { ownerName: num(r[0]?.ownerName), ownerMobile: num(r[0]?.ownerMobile), rawOwnerMobile: num(r[0]?.rawOwnerMobile), filerPhone: num(r[0]?.filerPhone) }, m2: { total: num(m2[0]?.total), named: num(m2[0]?.named), mobile: num(m2[0]?.mobile) } };
}

async function main() {
  const { writeFileSync } = await import("node:fs");
  const before = await mktCounts();
  log(`MKT پیش: ${JSON.stringify(before)}`);
  const { runMktSync } = await import("../../src/lib/integrations/melketun/mkt-connector");
  const stats = await runMktSync(db, { source: "manual" });
  log(`\nسینک MKT: ${JSON.stringify(stats, null, 1)}`);
  const after = await mktCounts();
  log(`\nMKT پس: ${JSON.stringify(after)}`);
  const report = { at: new Date().toISOString(), before, stats, after };
  writeFileSync(`${OUT_DIR}/mkt-golden.json`, JSON.stringify(report, null, 2), "utf8");
  writeFileSync(`${OUT_DIR}/mkt-golden.log`, LOG.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${OUT_DIR}/mkt-golden.log`, LOG.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
