#!/usr/bin/env bun
/**
 * DIR-GOLDEN-DISCOVERIES-2026-12-26 — اجرای شاهکار طلایی (پس‌زمینه)
 * ------------------------------------------------------------------
 * گام‌ها: KSH مالک/متقاضی → RLM مالک/متقاضی → MKT (نگاشت تازه + دفترچهٔ تماس)
 * شاهد: download/DIR-GOLDEN-DISCOVERIES-20261226/golden-run.json + golden-run.log
 * اجرا: bun scripts/dir-golden-discoveries-20261226/run-golden.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT_DIR = "/home/z/my-project/download/DIR-GOLDEN-DISCOVERIES-20261226";
const LOG: string[] = [];
function log(s = "") { console.log(s); LOG.push(s); }

async function counts() {
  const ownerCols = await db.$queryRawUnsafe(`
    SELECT tenantId,
      SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) AS ownerName,
      SUM(CASE WHEN ownerMobile IS NOT NULL AND ownerMobile != '' THEN 1 ELSE 0 END) AS ownerMobile
    FROM PropertyRecord WHERE tenantId IN ('kalanshahr','royalmelk','melketun') GROUP BY tenantId
  `) as unknown as Array<{ tenantId: string; ownerName: number | bigint; ownerMobile: number | bigint }>;
  const m2 = await db.$queryRawUnsafe(`
    SELECT tenantId, COUNT(*) AS total,
      SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) AS named,
      SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) AS mobile
    FROM RequestRecord WHERE tenantId IN ('kalanshahr','royalmelk','melketun') GROUP BY tenantId
  `) as unknown as Array<{ tenantId: string; total: number | bigint; named: number | bigint; mobile: number | bigint }>;
  const num = (v: number | bigint | null | undefined) => Number(v ?? 0);
  return {
    ownerCols: Object.fromEntries(ownerCols.map((r) => [r.tenantId, { ownerName: num(r.ownerName), ownerMobile: num(r.ownerMobile) }])),
    m2: Object.fromEntries(m2.map((r) => [r.tenantId, { total: num(r.total), named: num(r.named), mobile: num(r.mobile) }])),
  };
}

async function main() {
  const { mkdirSync, writeFileSync } = await import("node:fs");
  mkdirSync(OUT_DIR, { recursive: true });
  const before = await counts();
  log(`── شاهکار طلایی — پیش از اجرا ──`);
  log(JSON.stringify(before, null, 1));
  const report: Record<string, unknown> = { at: new Date().toISOString(), before };
  const persist = () => writeFileSync(`${OUT_DIR}/golden-run.json`, JSON.stringify(report, null, 2), "utf8");

  // ═ گام ۱/۲ — کلانشهر (KSH) ═
  const { runGoldenEstateOwnerExtraction, runGoldenRequestPoolExtraction } = await import("../../src/lib/integrations/jahat/golden-extractor");
  log(`\n════ KSH — مالک M1 ════`);
  const kshOwner = await runGoldenEstateOwnerExtraction(db, "kalanshahr", { source: "manual", budgetMs: 40 * 60 * 1000 });
  log(JSON.stringify(kshOwner, null, 1));
  report.kshOwner = kshOwner;
  persist();

  log(`\n════ KSH — متقاضی M2 ════`);
  const kshReq = await runGoldenRequestPoolExtraction(db, "kalanshahr", { source: "manual", budgetMs: 50 * 60 * 1000 });
  log(JSON.stringify(kshReq, null, 1));
  report.kshRequests = kshReq;
  persist();

  // ═ گام ۳ — رویال‌ملک (RLM) ═
  log(`\n════ RLM — مالک M1 ════`);
  const rlmOwner = await runGoldenEstateOwnerExtraction(db, "royalmelk", { source: "manual", budgetMs: 30 * 60 * 1000 });
  log(JSON.stringify(rlmOwner, null, 1));
  report.rlmOwner = rlmOwner;
  persist();

  log(`\n════ RLM — متقاضی M2 (استخر گسترده‌تر از pending) ════`);
  const rlmReq = await runGoldenRequestPoolExtraction(db, "royalmelk", { source: "manual", budgetMs: 40 * 60 * 1000 });
  log(JSON.stringify(rlmReq, null, 1));
  report.rlmRequests = rlmReq;
  persist();

  // ═ گام ۴ — ملکتون (MKT) ═
  log(`\n════ MKT — سینک با نگاشت طلایی مالک + دفترچهٔ تماس ════`);
  const { runMktSync } = await import("../../src/lib/integrations/melketun/mkt-connector");
  const mkt = await runMktSync(db, { source: "manual" });
  log(JSON.stringify(mkt, null, 1));
  report.mkt = mkt;

  const after = await counts();
  report.after = after;
  log(`\n── پس از اجرا ──`);
  log(JSON.stringify(after, null, 1));
  persist();
  const { writeFileSync: wf } = await import("node:fs");
  wf(`${OUT_DIR}/golden-run.log`, LOG.join("\n"), "utf8");
  await db.$disconnect();
}

main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${OUT_DIR}/golden-run.log`, LOG.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
