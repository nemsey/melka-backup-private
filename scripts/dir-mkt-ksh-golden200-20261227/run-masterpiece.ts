/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · اجرای شاهکار (manual · زنده)
 * ---------------------------------------------------------------------------
 * ترتیب (هر مرحله با قفل/بودجه/تازگی خود — شکست مرحله بعدی را نمی‌شکند):
 *   ۱) خزش کامل سایت MKT (۲۱۹ صفحه · دادهٔ تازه + مالک مستقیم + بازیابی منطقه)
 *   ۲) شاهکار MKT — پیوند طلایی امضای ملک ستون مالک M1 (+گام صفر بازیابی عنوان)
 *   ۳) شاهکار KSH — مثلث‌بندی جغرافیایی متقاضی M2 کلانشهر
 *   ۴) شاهکار MKT — مثلث‌بندی جغرافیایی متقاضی M2 ملکتون
 *   ۵) راستی‌آزمایی پوشش نهایی (شمارش زنده)
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const order = process.argv[2] ?? "all";

  // ── ۱) خزش سایت ──
  if (order === "all" || order === "crawl") {
    const { runMktSiteAdvertsGoldenCrawl, runMktOwnerDecontamination } = await import(
      "../../src/lib/integrations/melketun/mkt-owner-golden"
    );
    console.log("── گام ۱: خزش کامل سایت MKT ──");
    const forceCrawl = process.argv[3] === "force";
    let crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 16 * 60 * 1000, force: forceCrawl });
    console.log(`خزش: ${crawl.detail}`);
    let guard = 0;
    while (!crawl.complete && crawl.state === "ok" && guard < 3) {
      crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 16 * 60 * 1000 });
      console.log(`ادامه خزش: ${crawl.detail}`);
      guard++;
    }
    const dec = await runMktOwnerDecontamination(db, { source: "manual" });
    console.log(`پاک‌سازی مالک: purged=${dec.purged}`);
  }

  // ── ۲) شاهکار MKT — پیوند طلایی مالک M1 ──
  if (order === "all" || order === "join") {
    const { runMktOwnerGoldenJoin } = await import("../../src/lib/integrations/melketun/mkt-owner-golden-join");
    console.log("── گام ۲: شاهکار MKT — پیوند طلایی امضای ملک M1 ──");
    const j = await runMktOwnerGoldenJoin(db, { source: "manual" });
    console.log(JSON.stringify({
      state: j.state, mktTotal: j.mktTotal, joinable: j.joinable, uniqueJoined: j.uniqueJoined,
      ambiguous: j.ambiguous, noMatch: j.noMatch, expertGuard: j.expertGuard, alreadyOwned: j.alreadyOwned,
      areaRecovered: j.areaRecovered, meterageRecovered: j.meterageRecovered,
      ownerNamed: j.ownerNamed, ownerMobiled: j.ownerMobiled, indexRows: j.indexRows, durationMs: j.durationMs,
    }, null, 1));
  }

  // ── ۳ و ۴) مثلث‌بندی جغرافیایی متقاضی ──
  if (order === "all" || order === "tri") {
    const { runApplicantAreaTriangulation } = await import("../../src/lib/integrations/applicant-area-triangulation");
    for (const src of ["kalanshahr", "melketun"] as const) {
      console.log(`── گام ${src === "kalanshahr" ? "۳" : "۴"}: مثلث‌بندی متقاضی ${src} ──`);
      const tr = await runApplicantAreaTriangulation(db, src, { sourceRun: `manual-tri-${src}-${Date.now()}` });
      console.log(JSON.stringify({
        state: tr.state, candidates: tr.candidates, bookResolved: tr.bookResolved,
        footprintUnique: tr.footprintUnique, triangulated: tr.triangulated,
        ambiguous: tr.ambiguous, unresolved: tr.unresolved, expertGuard: tr.expertGuard,
        bookKeys: tr.bookKeys, footprintKeys: tr.footprintKeys, durationMs: tr.durationMs,
      }, null, 1));
    }
  }

  // ── ۵) راستی‌آزمایی پوشش نهایی ──
  {
    console.log("── راستی‌آزمایی پوشش نهایی ──");
    const m1 = await db.propertyRecord.findMany({ where: { tenantId: "melketun" }, select: { rawOwnerName: true, ownerMobile: true } });
    const m2k = await db.requestRecord.findMany({ where: { source: "kalanshahr" }, select: { customerName: true, customerMobile: true } });
    const m2m = await db.requestRecord.findMany({ where: { source: { in: ["melketun", "melketun-website-public"] } }, select: { customerName: true, customerMobile: true } });
    console.log(`M1 MKT مالک: ${m1.filter((r) => r.rawOwnerName?.trim()).length} نام / ${m1.filter((r) => r.ownerMobile?.trim()).length} موبایل از ${m1.length}`);
    console.log(`M2 KSH متقاضی: ${m2k.filter((r) => r.customerName?.trim()).length} نام / ${m2k.filter((r) => r.customerMobile?.trim()).length} موبایل از ${m2k.length}`);
    console.log(`M2 MKT متقاضی: ${m2m.filter((r) => r.customerName?.trim()).length} نام / ${m2m.filter((r) => r.customerMobile?.trim()).length} موبایل از ${m2m.length}`);
  }
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
