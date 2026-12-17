/**
 * DIR-MKT-LIVE-EXTRACTION — رانر کامل فازهای ۲+۳+۵
 * ---------------------------------------------------------------------------
 * اجرا: bun scripts/mkt-live-extraction/run-mkt-live.ts [--public-only] [--crm-only] [--no-details]
 *
 * فاز ۳ (رله): ترنسپورت mktFetch خودکار مستقیم→رله را برمی‌گزیند؛ اگر دستگاه
 * رلهٔ مالک با نسل تازهٔ اسکریپت (whitelist ملکتون) آنلاین باشد، داده زنده
 * از IP گوشی می‌آید.
 * فاز ۲ (سایت عمومی): crawlMktPublicSite — فهرست + جزئیات + درج افزایشی.
 * فاز ۵ (تطبیق): گزارش پوشش قبل/بعد + برچسب صادقانهٔ «محدود به سیاست CRM».
 * قانون ۲۰: هر فراخوانی در AuditLog با endpoint:status:row_count:duration_ms.
 */
import { PrismaClient } from "@prisma/client";
import { runMktSync } from "../../src/lib/integrations/melketun/mkt-connector";
import { crawlMktPublicSite } from "../../src/lib/integrations/melketun/mkt-public-site";
import { mktTransportStatus } from "../../src/lib/integrations/melketun/mkt-relay-transport";

const db = new PrismaClient();
const args = new Set(process.argv.slice(2));
const only = args.has("--public-only") ? "public" : args.has("--crm-only") ? "crm" : "both";

async function audit(action: string, detail: Record<string, unknown>) {
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: { action, actor: "glm:dir-mkt-live-extraction", detail: JSON.stringify(detail), tenantId: "melketun" },
    });
  } catch {
    // بهترین-تلاش — گزارش کنسول همیشه هست
  }
  console.log(`[AUDIT] ${action}: ${JSON.stringify(detail).slice(0, 300)}`);
}

async function coverageSnapshot() {
  const [m1Total, m1Owner, m1OwnerMobile, m1Address, m1Gps, m1Expert, m1PublicUrl,
    m2Total, m2Name, m2Mobile] = await Promise.all([
    db.propertyRecord.count({ where: { tenantId: "melketun" } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", NOT: { rawOwnerName: null } } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", NOT: { ownerMobile: null } } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", NOT: { address: null } } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", detailsJson: { contains: "lat" } } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", NOT: { ownerName: null } } }),
    db.propertyRecord.count({ where: { tenantId: "melketun", NOT: { publicUrl: null } } }),
    db.requestRecord.count({ where: { tenantId: "melketun" } }),
    db.requestRecord.count({ where: { tenantId: "melketun", NOT: { customerName: null } } }),
    db.requestRecord.count({ where: { tenantId: "melketun", NOT: { customerMobile: null } } }),
  ]);
  return {
    m1: { total: m1Total, realOwner: m1Owner, ownerMobile: m1OwnerMobile, address: m1Address, gps: m1Gps, expert: m1Expert, publicUrl: m1PublicUrl },
    m2: { total: m2Total, customerName: m2Name, customerMobile: m2Mobile },
  };
}

async function main() {
  const t0 = Date.now();
  console.log("═══ DIR-MKT-LIVE-EXTRACTION — شروع ═══");
  const before = await coverageSnapshot();
  console.log("پوشش قبل:", JSON.stringify(before, null, 2));
  await audit("DIR_MKT_LIVE_RUN_START", { before, transport: mktTransportStatus(), only });

  // ── فاز ۳ + CRM (M1 نمای خصوصی ۵۰ · M2 نمای ۱۹ · M4 کارشناسان) ──
  if (only === "both" || only === "crm") {
    console.log("\n── فاز CRM (melketun.app از طریق ترنسپورت دولایه) ──");
    const tCrm = Date.now();
    const stats = await runMktSync(db, { source: "manual" });
    await audit("DIR_MKT_LIVE_CRM_SYNC", {
      state: stats.state, detail: stats.detail,
      m1_written: stats.listingsWritten, m1_candidates: stats.listingsCandidates,
      m2_written: stats.requestWritten, m2_candidates: stats.requestCandidates,
      m4_written: stats.expertsWritten, duration_ms: Date.now() - tCrm,
    });
  }

  // ── فاز ۲ + سایت عمومی (2,112 آگهی زنده) ──
  if (only === "both" || only === "public") {
    console.log("\n── فاز سایت عمومی (melketun.com/adverts) ──");
    const tPub = Date.now();
    const crawl = await crawlMktPublicSite(db, {
      withDetails: !args.has("--no-details"),
      audit: (d) => { void audit("DIR_MKT_LIVE_PUBLIC_PAGE", d); },
    });
    await audit("DIR_MKT_LIVE_PUBLIC_CRAWL_DONE", {
      pages: crawl.pagesFetched, listings_seen: crawl.listingsSeen, unique_codes: crawl.rowsExtracted,
      details_fetched: crawl.detailsFetched, details_ok: crawl.detailsOk,
      updated: crawl.updated, created: crawl.created,
      errors: crawl.errors.slice(0, 10), duration_ms: Date.now() - tPub,
      sample: crawl.sample.slice(0, 3),
    });
  }

  // ── فاز ۵ — گزارش پوشش بعد + دلتا ──
  const after = await coverageSnapshot();
  const delta = {
    m1: {
      total: after.m1.total - before.m1.total,
      realOwner: after.m1.realOwner - before.m1.realOwner,
      ownerMobile: after.m1.ownerMobile - before.m1.ownerMobile,
      address: after.m1.address - before.m1.address,
      gps: after.m1.gps - before.m1.gps,
      expert: after.m1.expert - before.m1.expert,
      publicUrl: after.m1.publicUrl - before.m1.publicUrl,
    },
    m2: {
      total: after.m2.total - before.m2.total,
      customerName: after.m2.customerName - before.m2.customerName,
      customerMobile: after.m2.customerMobile - before.m2.customerMobile,
    },
  };
  console.log("\n── فاز ۵ — جدول پوشش قبل/بعد (MKT) ──");
  const table = [
    ["شاخص", "قبل", "بعد", "رشد"],
    ["M1 کل", String(before.m1.total), String(after.m1.total), `+${delta.m1.total}`],
    ["M1 مالک واقعی", String(before.m1.realOwner), String(after.m1.realOwner), `+${delta.m1.realOwner}`],
    ["M1 موبایل مالک", String(before.m1.ownerMobile), String(after.m1.ownerMobile), `+${delta.m1.ownerMobile}`],
    ["M1 آدرس", String(before.m1.address), String(after.m1.address), `+${delta.m1.address}`],
    ["M1 GPS", String(before.m1.gps), String(after.m1.gps), `+${delta.m1.gps}`],
    ["M1 کارشناس", String(before.m1.expert), String(after.m1.expert), `+${delta.m1.expert}`],
    ["M1 نشانی عمومی", String(before.m1.publicUrl), String(after.m1.publicUrl), `+${delta.m1.publicUrl}`],
    ["M2 کل", String(before.m2.total), String(after.m2.total), `+${delta.m2.total}`],
    ["M2 نام متقاضی", String(before.m2.customerName), String(after.m2.customerName), `+${delta.m2.customerName}`],
    ["M2 موبایل متقاضی", String(before.m2.customerMobile), String(after.m2.customerMobile), `+${delta.m2.customerMobile}`],
  ];
  console.table(table);
  await audit("DIR_MKT_LIVE_RUN_DONE", {
    before, after, delta, duration_ms: Date.now() - t0,
    honestNote: "ستون مالک واقعی برای رکوردهای فقط-عمومی = محدود به سیاست CRM (سقف ۵۰ نمای خصوصی) — هیچ داده‌ای ساخته نشده (قانون ۱۶)",
  });
  console.log(`\n═══ پایان — ${Date.now() - t0}ms ═══`);
  await db.$disconnect();
  process.exit(0);
}

main().catch(async (e) => {
  console.error("خطای رانر:", e);
  await audit("DIR_MKT_LIVE_RUN_ERROR", { error: String(e).slice(0, 400) });
  await db.$disconnect();
  process.exit(1);
});
