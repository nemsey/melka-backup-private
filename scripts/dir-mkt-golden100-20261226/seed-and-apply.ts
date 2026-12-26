#!/usr/bin/env bun
/**
 * seed-and-apply.ts — DIR-MKT-GOLDEN100-20261226 · کاشت دادهٔ خزش در checkpoint
 * و اجرای فاز اعمال ماژول پروداکشن (طبقه‌بندی طلایی + وصله‌ها).
 * ---------------------------------------------------------------------------
 * ۱) ردیف‌های جمع‌شدهٔ crawl-site-adverts.ts را به قالب SiteAdRow ماژول تبدیل
 *    و در checkpoint کاری (SyncJobState) می‌کارد: {nextPage: 231, stagedRows}.
 * ۲) runMktSiteAdvertsGoldenCrawl اجرا می‌شود — چون nextPage > سقف، فاز خزش
 *    بی‌درنگ تمام و فاز ۲ (اعمال با شمارش ناشران) اجرا می‌شود.
 */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };

async function main() {
  const { readFileSync, existsSync } = await import("node:fs");
  const DATA = "/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/adverts-crawl-rows.json";
  if (!existsSync(DATA)) { log("فایل خزش نیست"); process.exit(2); }
  const raws = JSON.parse(readFileSync(DATA, "utf8")) as Array<Record<string, unknown>>;
  log(`ردیف‌های خزش: ${raws.length}`);

  const toNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
    if (typeof v === "string") { const n = Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; }
    return null;
  };

  const stagedRows: Array<Record<string, unknown>> = [];
  for (const raw of raws) {
    const owner = (raw.owner ?? {}) as { name?: string; mobile?: string };
    const detail = (raw.detail ?? {}) as Record<string, unknown>;
    const address = (raw.address ?? {}) as Record<string, unknown>;
    const neighborhood = (address.neighborhood ?? {}) as Record<string, unknown>;
    const dealType = (detail.deal_type ?? {}) as Record<string, unknown>;
    const propType = (detail.property_type ?? {}) as Record<string, unknown>;
    const priceObj = (raw.price ?? {}) as Record<string, unknown>;
    stagedRows.push({
      code: String(raw.code ?? ""),
      siteId: String(raw.id ?? ""),
      name: typeof raw.name === "string" ? raw.name : null,
      ownerName: typeof owner.name === "string" ? owner.name : null,
      ownerMobile: owner.mobile ? String(owner.mobile).replace(/\D/g, "") : null,
      price: toNum(priceObj.price),
      depositPrice: toNum(priceObj.prepayment),
      rentPrice: toNum(priceObj.rent),
      meterage: toNum(detail.property_size),
      buildYear: toNum(detail.builtYear),
      dealTypeName: typeof dealType.label === "string" ? dealType.label : null,
      propertyTypeName: typeof propType.label === "string" ? propType.label : null,
      areaName: typeof neighborhood.name === "string" ? neighborhood.name : null,
      addressText: typeof address.description === "string" ? address.description : null,
      lat: toNum(address.latitude),
      lng: toNum(address.longitude),
      publicUrl: `/آگهی/${String(raw.id ?? "")}/${String(raw.slug ?? "x")}`,
    });
  }

  // کاشت checkpoint — nextPage > سقف ⇒ فاز خزش بی‌درنگ تمام ⇒ فاز اعمال
  const jobs = new (await import("../../src/lib/melk-api/job-state")).JobStateService(db);
  await jobs.upsert({
    jobId: "mkt-owner-golden-adverts", jobKind: "sync", status: "done",
    detail: { stage: "partial", nextPage: 231, stagedRows, finishedAt: new Date().toISOString() },
  });
  log(`checkpoint کاشته شد (${stagedRows.length} ردیف) — اجرای فاز اعمال...`);

  const { runMktSiteAdvertsGoldenCrawl } = await import("../../src/lib/integrations/melketun/mkt-owner-golden");
  const r = await runMktSiteAdvertsGoldenCrawl(db, { source: "manual" });
  log(`نتیجه: state=${r.state} · ${r.detail}`);
  log(`آمار: ads=${r.adsSeen} created=${r.adsCreated} updated=${r.adsUpdated} direct=${r.ownersDirect} realtor=${r.realtorFilled} complete=${r.complete}`);

  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  await db.$disconnect();
  process.exit(1);
});
