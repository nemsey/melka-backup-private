/**
 * DIR-step2-GOLDEN300 · اجرای شاهکار گام دوم (manual · زنده)
 * ---------------------------------------------------------------------------
 * ترتیب (هر مرحله با قفل/بودجه/تازگی خود — شکست مرحله بعدی را نمی‌شکند · قانون ۱۸):
 *   ۱) crawl — ادامهٔ خزش سایت MKT از checkpoint (صفحهٔ ۱۹۳ → پایان) + پاک‌سازی
 *   ۲) join  — پیوند طلایی مالک MKT + حل‌گر شاخص مالکان + متقاضی‌های MKT/KSH
 *   ۳) graph — شاهکار نوآور: گراف تماس طلایی (حل‌گر دوسویهٔ نام↔موبایل اکوسیستم)
 *   ۴) check — راستی‌آزمایی پوشش نهایی (شمارش زندهٔ M1/M2)
 *
 * اجرا: bun run scripts/dir-step2-golden300/run-masterpiece.ts [order] [force]
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const order = process.argv[2] ?? "all";
  const force = process.argv[3] === "force";

  // ── ۱) خزش سایت MKT (ادامه از checkpoint) ──
  if (order === "all" || order === "crawl") {
    const { runMktSiteAdvertsGoldenCrawl, runMktOwnerDecontamination } = await import(
      "../../src/lib/integrations/melketun/mkt-owner-golden"
    );
    console.log("── گام ۱: ادامهٔ خزش سایت MKT از checkpoint ──");
    let crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 14 * 60 * 1000, force });
    console.log(`خزش: ${crawl.detail}`);
    let guard = 0;
    while (!crawl.complete && crawl.state === "ok" && guard < 4) {
      crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 14 * 60 * 1000 });
      console.log(`ادامه خزش: ${crawl.detail}`);
      guard += 1;
    }
    if (crawl.state === "network") {
      console.log(`⚠️ شبکه: ${crawl.detail} — رله را بعداً دوباره امتحان کنید`);
    }
    const dec = await runMktOwnerDecontamination(db, { source: "manual" });
    console.log(`پاک‌سازی مالک: purged=${dec.purged}`);
  }

  // ── ۲) پیوند طلایی MKT + حل‌گرها + مثلث‌بندی ──
  if (order === "all" || order === "join") {
    const { runMktOwnerGoldenJoin } = await import("../../src/lib/integrations/melketun/mkt-owner-golden-join");
    console.log("── گام ۲: پیوند طلایی مالک M1 MKT ──");
    const j = await runMktOwnerGoldenJoin(db, { source: "manual" });
    console.log(JSON.stringify({
      state: j.state, mktTotal: j.mktTotal, joinable: j.joinable, uniqueJoined: j.uniqueJoined,
      ambiguous: j.ambiguous, noMatch: j.noMatch, expertGuard: j.expertGuard, alreadyOwned: j.alreadyOwned,
      ownerNamed: j.ownerNamed, ownerMobiled: j.ownerMobiled, indexRows: j.indexRows, durationMs: j.durationMs,
    }, null, 1));

    const { runMktTitleNameExtraction, runMktContactsSearchCompletion } = await import(
      "../../src/lib/integrations/melketun/mkt-applicant-resolver"
    );
    const { resolveApplicantPhonesViaXdb } = await import("../../src/lib/integrations/applicant-resolver");
    const t = await runMktTitleNameExtraction(db, { sourceRun: `g300-title-${Date.now()}` });
    console.log(`عنوان MKT: ${t.detail}`);
    const c = await runMktContactsSearchCompletion(db, { source: "manual" });
    console.log(`دفترچهٔ CRM: ${c.detail}`);
    for (const src of ["melketun", "kalanshahr", "royalmelk", "azarmelk", "arm"] as const) {
      const x = await resolveApplicantPhonesViaXdb(db, src, { sourceRun: `g300-xdb-${src}-${Date.now()}` });
      console.log(`حل‌گر xdb ${src}: ${x.detail || x.state}`);
    }
    const { runApplicantAreaTriangulation } = await import("../../src/lib/integrations/applicant-area-triangulation");
    for (const dept of ["melketun", "kalanshahr"] as const) {
      const tr = await runApplicantAreaTriangulation(db, dept, { sourceRun: `g300-tri-${dept}-${Date.now()}` });
      console.log(`مثلث‌بندی ${dept}: ${tr.detail || tr.state}`);
    }
  }

  // ── ۳) شاهکار نوآور گام دوم: گراف تماس طلایی ──
  if (order === "all" || order === "graph") {
    const { runGoldenContactGraph } = await import("../../src/lib/integrations/golden-contact-graph");
    console.log("── گام ۳: گراف تماس طلایی (دوسویهٔ نام↔موبایل اکوسیستم) ──");
    const g = await runGoldenContactGraph(db, { source: "manual", force });
    console.log(JSON.stringify(g, null, 1));
  }

  // ── ۴) راستی‌آزمایی پوشش نهایی ──
  if (order === "all" || order === "check") {
    const T: Record<string, string> = {
      "melk-tabriz": "MTB", kalanshahr: "KSH", royalmelk: "RLM",
      azarmelk: "AZM", melketun: "MKT", ashyaneh: "ASH",
    };
    console.log("── گام ۴: پوشش نهایی زنده ──");
    const m1 = await db.propertyRecord.groupBy({
      by: ["tenantId"], _count: { _all: true },
      where: { rawOwnerName: { not: null }, ownerMobile: { not: null } },
    });
    const m1t = await db.propertyRecord.groupBy({ by: ["tenantId"], _count: { _all: true } });
    console.log("M1 مالک (rawOwnerName+ownerMobile):");
    for (const r of m1t) {
      const done = m1.find((x) => x.tenantId === r.tenantId)?._count._all ?? 0;
      const total = r._count._all;
      console.log(`  ${T[r.tenantId ?? "?"] ?? r.tenantId}: ${done}/${total} (${Math.round((done / total) * 1000) / 10}%)`);
    }
    const m2 = await db.requestRecord.groupBy({
      by: ["tenantId"], _count: { _all: true },
      where: { customerName: { not: null }, customerMobile: { not: null } },
    });
    const m2t = await db.requestRecord.groupBy({ by: ["tenantId"], _count: { _all: true } });
    console.log("M2 متقاضی (customerName+customerMobile):");
    for (const r of m2t) {
      const done = m2.find((x) => x.tenantId === r.tenantId)?._count._all ?? 0;
      const total = r._count._all;
      console.log(`  ${T[r.tenantId ?? "?"] ?? r.tenantId}: ${done}/${total} (${Math.round((done / total) * 1000) / 10}%)`);
    }
  }

  await db.$disconnect();
}

main().catch((e) => { console.error("شکست:", e); process.exit(1); });
