/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · تکمیل نهایی خزش سایت MKT + پیوند طلایی
 * ---------------------------------------------------------------------------
 * ادامهٔ خزش از چک‌پوینت (صفحهٔ ~۲۲۰ → 404 = پایان طبیعی فهرست) — فاز اعمال
 * (apply) با کل ۲٬۱۸۳ آگهی مرحله‌بندی‌شده اجرا می‌شود (وصلهٔ منطقه/نوع از خود
 * سایت · فقط خانهٔ خالی) سپس پیوند طلایی مالک M1 و مثلث‌بندی‌ها با تازگی دستی.
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const { runMktSiteAdvertsGoldenCrawl } = await import("../../src/lib/integrations/melketun/mkt-owner-golden");
  const { runMktOwnerGoldenJoin } = await import("../../src/lib/integrations/melketun/mkt-owner-golden-join");

  const st = await db.syncJobState.findUnique({ where: { jobId: "mkt-owner-golden-adverts" } });
  const pd = JSON.parse(String(st?.detailJson ?? "{}")) as { complete?: boolean; nextPage?: number; stagedRows?: unknown[] };
  console.log(`checkpoint: complete=${pd.complete} nextPage=${pd.nextPage ?? "?"} staged=${pd.stagedRows?.length ?? 0}`);

  let crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 10 * 60 * 1000 });
  console.log(`round 1: complete=${crawl.complete} state=${crawl.state} · ${crawl.detail}`);
  let guard = 0;
  while (!crawl.complete && crawl.state === "ok" && guard < 5) {
    crawl = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual", budgetMs: 10 * 60 * 1000 });
    console.log(`round ${guard + 2}: complete=${crawl.complete} · ${crawl.detail}`);
    guard++;
  }

  const j = await runMktOwnerGoldenJoin(db, { source: "manual" });
  console.log("JOIN:", JSON.stringify({
    joinable: j.joinable, uniqueJoined: j.uniqueJoined, ambiguous: j.ambiguous, noMatch: j.noMatch,
    expertGuard: j.expertGuard, alreadyOwned: j.alreadyOwned,
    ownerNamed: j.ownerNamed, ownerMobiled: j.ownerMobiled, durationMs: j.durationMs,
  }, null, 1));

  const { runApplicantAreaTriangulation } = await import("../../src/lib/integrations/applicant-area-triangulation");
  for (const src of ["kalanshahr", "melketun"] as const) {
    const tr = await runApplicantAreaTriangulation(db, src, { sourceRun: `final2-tri-${src}-${Date.now()}` });
    console.log(`tri ${src}: ${tr.detail}`);
  }

  const m1 = await db.propertyRecord.findMany({ where: { tenantId: "melketun" }, select: { rawOwnerName: true, ownerMobile: true, areaName: true } });
  console.log(`FINAL: M1 MKT مالک: ${m1.filter((r) => r.rawOwnerName?.trim()).length} نام / ${m1.filter((r) => r.ownerMobile?.trim()).length} موبایل از ${m1.length} · بی‌منطقه: ${m1.filter((r) => !r.areaName).length}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
