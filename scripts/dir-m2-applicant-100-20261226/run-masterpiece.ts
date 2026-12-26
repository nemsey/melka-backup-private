#!/usr/bin/env bun
/**
 * run-masterpiece.ts — DIR-M2-APPLICANT-100-20261226 — اجرای شاهکار متقاضی M2
 * ---------------------------------------------------------------------------
 * گام اول (MKT): عنوان → دفترچهٔ تماس CRM → حل‌گر بین‌دپارتمانی
 * گام دوم (KSH): پیوند UUID متقاضی↔مالک → حل‌گر بین‌دپارتمانی (+ RLM همراه)
 * گام سوم (ASH): دیده‌بان مبدأ + وضعیت صادقانه + خط لولهٔ خودکار مسلح
 * شاهد: download/DIR-M2-APPLICANT-100-20261226/masterpiece-run.json
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function m2Counts() {
  const raw = await db.$queryRawUnsafe(`
    SELECT source,
      COUNT(*) AS total,
      SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) AS named,
      SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) AS mobile
    FROM RequestRecord WHERE source IN ('melketun','kalanshahr','royalmelk','azarmelk','melketun-website-public') GROUP BY source
  `) as unknown as Array<{ source: string; total: number | bigint; named: number | bigint; mobile: number | bigint }>;
  return raw.map((r) => ({ source: r.source, total: Number(r.total), named: Number(r.named), mobile: Number(r.mobile) }));
}

async function main() {
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const OUT_DIR = "/home/z/my-project/download/DIR-M2-APPLICANT-100-20261226";
  const before = await m2Counts();
  log(`── شاهکار متقاضی M2 — پیش از اجرا ──`);
  for (const r of before) log(`  ${r.source}: total=${r.total} · نام=${r.named} · موبایل=${r.mobile}`);
  const report: Record<string, unknown> = { at: new Date().toISOString(), before };
  // مقاوم در برابر پاک‌کنندهٔ محیط: هر بار مkdir تازه + خطای نوشتن هرگز چرخه را نمی‌کند (قانون ۱۸)
  const persist = () => {
    try {
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(`${OUT_DIR}/masterpiece-run.json`, JSON.stringify(report, null, 2), "utf8");
    } catch { /* پاک‌کننده — داده در حافظه است و پایان کار بازنویسی می‌کند */ }
  };
  persist();

  /* ═ گام اول — MKT ═ */
  log(`\n════ گام اول — MKT: استخراج نام از عنوان ════`);
  const { runMktTitleNameExtraction, runMktContactsSearchCompletion } =
    await import("../../src/lib/integrations/melketun/mkt-applicant-resolver");
  const t = await runMktTitleNameExtraction(db, { sourceRun: `masterpiece-mkt-title-${Date.now()}` });
  log(JSON.stringify(t, null, 1));
  report.mktTitle = t;
  persist();

  log(`\n════ گام اول — MKT: جستجوی دفترچهٔ تماس CRM ════`);
  const c = await runMktContactsSearchCompletion(db, { source: "manual", budgetMs: 25 * 60 * 1000 });
  log(JSON.stringify(c, null, 1));
  report.mktContacts = c;
  persist();

  const { resolveApplicantPhonesViaXdb } = await import("../../src/lib/integrations/applicant-resolver");
  log(`\n════ گام اول — MKT: حل‌گر بین‌دپارتمانی ════`);
  const x1 = await resolveApplicantPhonesViaXdb(db, "melketun", { sourceRun: `masterpiece-xdb-mkt-${Date.now()}` });
  log(JSON.stringify(x1, null, 1));
  report.mktXdb = x1;
  persist();

  /* ═ گام دوم — KSH (+ RLM همراه) ═ */
  const { runGoldenApplicantUuidJoin } = await import("../../src/lib/integrations/jahat/applicant-uuid-join");
  for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
    log(`\n════ گام دوم — ${deptKey.toUpperCase()}: پیوند UUID متقاضی↔مالک ════`);
    const j = await runGoldenApplicantUuidJoin(db, deptKey, { source: "manual", budgetMs: 25 * 60 * 1000 });
    log(JSON.stringify(j, null, 1));
    report[`${deptKey}UuidJoin`] = j;
    persist();
    log(`\n════ گام دوم — ${deptKey.toUpperCase()}: حل‌گر بین‌دپارتمانی ════`);
    const x = await resolveApplicantPhonesViaXdb(db, deptKey, { sourceRun: `masterpiece-xdb-${deptKey}-${Date.now()}` });
    log(JSON.stringify(x, null, 1));
    report[`${deptKey}Xdb`] = x;
    persist();
  }

  /* ═ آذرمیلک — هم‌خانواده (همان ماژول، بدون گام جدا) ═ */
  log(`\n════ AZM: حل‌گر بین‌دپارتمانی ════`);
  const xa = await resolveApplicantPhonesViaXdb(db, "azarmelk", { sourceRun: `masterpiece-xdb-azm-${Date.now()}` });
  log(JSON.stringify(xa, null, 1));
  report.azmXdb = xa;
  persist();

  /* ═ گام سوم — ASH ═ */
  log(`\n════ گام سوم — ASH: دیده‌بان مبدأ ════`);
  const { probeAshOrigin, runAshSensitiveExtraction } = await import("../../src/lib/integrations/ashyaneh/ashyaneh-connector");
  const origin = await probeAshOrigin(db);
  log(JSON.stringify(origin, null, 1));
  report.ashOrigin = origin;
  persist();
  if (origin.up) {
    log(`مبدأ بازگشته — اجرای استخراج حساس ASH…`);
    const ash = await runAshSensitiveExtraction(db, { source: "manual" });
    log(JSON.stringify(ash, null, 1));
    report.ashExtraction = ash;
  } else {
    log(`مبدأ هنوز قطع است — خط لولهٔ خودکار مسلح (چرخهٔ Worker به‌محض بازگشت ادامه می‌دهد)`);
  }
  persist();

  const after = await m2Counts();
  log(`\n── پس از اجرا ──`);
  for (const r of after) log(`  ${r.source}: total=${r.total} · نام=${r.named} · موبایل=${r.mobile}`);
  report.after = after;
  persist();
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(`${OUT_DIR}/masterpiece-run.log`, OUT.join("\n"), "utf8");
  } catch { /* پاک‌کنندهٔ محیط */ }
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  try {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync("/home/z/my-project/download/DIR-M2-APPLICANT-100-20261226", { recursive: true });
    writeFileSync("/home/z/my-project/download/DIR-M2-APPLICANT-100-20261226/masterpiece-run.log", OUT.join("\n"), "utf8");
  } catch { /* پاک‌کنندهٔ محیط */ }
  await db.$disconnect();
  process.exit(1);
});
