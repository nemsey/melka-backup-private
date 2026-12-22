/**
 * DIR-ASHYANEH-EXTRACT-001 — رانر رسمی فازهای ۱ + ۲ + ۳ (استخراج آشیانه)
 * ---------------------------------------------------------------------------
 * اجرا:
 *   bun scripts/dir-ashyaneh-extract-001/run-extraction.ts [--listings-only|--advisors-only|--probe-requests|--no-advisor-details|--max-pages N]
 *
 * قانون ۲۰: هر فراخوانی HTTP در AuditLog (endpoint:status:row_count:duration_ms).
 * قانون ۱۳: ۱.۵ ثانیه بین صفحات (خزش ترتیبی).
 * قانون ۲۱: تأییدیهٔ شورا — DIR-ASHYANEH-EXTRACT-001 (P0 · 72h).
 */
import { PrismaClient } from "@prisma/client";
import {
  ASH_TENANT_ID,
  crawlAshyanehListings,
  crawlAshyanehAdvisors,
  probeAshyanehRequests,
} from "../../src/lib/integrations/ashyaneh/ashyaneh-public-site";

const db = new PrismaClient();
const args = new Set(process.argv.slice(2));
const maxPagesArg = (() => {
  const i = process.argv.indexOf("--max-pages");
  return i >= 0 ? Number(process.argv[i + 1]) : undefined;
})();

async function audit(action: string, detail: Record<string, unknown>) {
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: { action, actor: "glm:dir-ashyaneh-extract-001", detail: JSON.stringify(detail), tenantId: ASH_TENANT_ID },
    });
  } catch {
    /* بهترین-تلاش — گزارش کنسول همیشه هست */
  }
  console.log(`[AUDIT] ${action}: ${JSON.stringify(detail).slice(0, 260)}`);
}

async function coverage() {
  const cov = await Promise.all([
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID } }),
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID } }), // propertyCode همیشه پر است (@unique non-null)
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ title: { not: null } }] } }),
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ areaName: { not: null } }] } }),
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ meterage: { not: null } }] } }),
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ NOT: { price: null } }, { NOT: { depositPrice: null } }] } }),
    db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ ownerName: { not: null } }] } }),
    db.expertProfile.count({ where: { tenantId: ASH_TENANT_ID } }),
    db.expertProfile.count({ where: { tenantId: ASH_TENANT_ID, OR: [{ mobile: { not: null } }] } }),
  ]);
  const m1Total = cov[0], m1Code = cov[1], m1Title = cov[2], m1Area = cov[3], m1Size = cov[4], m1Price = cov[5], m1Advisor = cov[6], m4Total = cov[7], m4Mobile = cov[8];
  return {
    m1: { total: m1Total, code: m1Code, title: m1Title, area: m1Area, size: m1Size, price: m1Price, advisor: m1Advisor },
    m4: { total: m4Total, withMobile: m4Mobile },
  };
}

async function main() {
  const t0 = Date.now();
  console.log("═══ DIR-ASHYANEH-EXTRACT-001 — استخراج آشیانه (ashyaneh.co) ═══");
  const before = await coverage();
  console.log("پوشش قبل:", JSON.stringify(before, null, 2));
  await audit("DIR_ASHYANEH_RUN_START", { before });

  const out: Record<string, unknown> = { before };

  // ── فاز ۱: M1 آگهی‌ها ──
  if (!args.has("--advisors-only") && !args.has("--probe-requests")) {
    console.log("\n── فاز ۱ (M1): خزش فهرست جستجو /Home/Search ──");
    const t1 = Date.now();
    const listings = await crawlAshyanehListings(db, {
      maxPages: maxPagesArg,
      audit: (d) => { void audit("DIR_ASHYANEH_LIST_PAGE", d); },
    });
    out.listings = listings;
    await audit("DIR_ASHYANEH_LISTINGS_DONE", { ...listings, duration_ms: Date.now() - t1 });
    console.log(
      `فاز ۱ ✓ صفحات=${listings.pagesFetched} (سالم ${listings.pagesOk}) · یکتا=${listings.uniqueListings} · ایجاد=${listings.created} · به‌روز=${listings.updated} · خطا=${listings.errors.length}`,
    );
  }

  // ── فاز ۲: M4 مشاوران ──
  if (!args.has("--listings-only") && !args.has("--probe-requests")) {
    console.log("\n── فاز ۲ (M4): خزش مشاوران /Advisors ──");
    const t2 = Date.now();
    const advisors = await crawlAshyanehAdvisors(db, {
      fetchAdvisorDetails: !args.has("--no-advisor-details"),
      audit: (d) => { void audit("DIR_ASHYANEH_ADVISOR_PAGE", d); },
    });
    out.advisors = advisors;
    await audit("DIR_ASHYANEH_ADVISORS_DONE", { ...advisors, duration_ms: Date.now() - t2 });
    console.log(
      `فاز ۲ ✓ مشاوران=${advisors.advisorsSeen} · جزئیات=${advisors.detailsFetched} · ایجاد=${advisors.created} · به‌روز=${advisors.updated} · خطا=${advisors.errors.length}`,
    );
  }

  // ── فاز ۳: M2 درخواست‌ها (بررسی صادقانه) ──
  if (!args.has("--listings-only") && !args.has("--advisors-only")) {
    console.log("\n── فاز ۳ (M2): بررسی درخواست‌های عمومی ──");
    const t3 = Date.now();
    const probe = await probeAshyanehRequests({
      audit: (d) => { void audit("DIR_ASHYANEH_REQUESTS_PROBE", d); },
    });
    out.m2Probe = probe;
    await audit("DIR_ASHYANEH_REQUESTS_VERDICT", { available: probe.available, witnesses: probe.witnesses, duration_ms: Date.now() - t3 });
    console.log(`فاز ۳ ✓ حکم: ${probe.available ? "موجود" : "M2_ASHYANEH_UNAVAILABLE (عمومی نیست)"}`);
    for (const w of probe.witnesses) console.log(`   شاهد: ${w}`);
  }

  const after = await coverage();
  out.after = after;
  console.log("\nپوشش بعد:", JSON.stringify(after, null, 2));
  const durationMs = Date.now() - t0;
  out.duration_ms = durationMs;
  await audit("DIR_ASHYANEH_RUN_DONE", { after, duration_ms });

  // گزارش JSON سرّی در download (شاهد زندهٔ فرمان)
  const { writeFileSync, mkdirSync } = await import("node:fs");
  mkdirSync("/home/z/my-project/download/DIR-ASHYANEH-EXTRACT-001", { recursive: true });
  writeFileSync(
    "/home/z/my-project/download/DIR-ASHYANEH-EXTRACT-001/EXTRACTION-RESULT.json",
    JSON.stringify(out, null, 2),
    "utf8",
  );
  console.log(`\n═══ پایان — ${Math.round(durationMs / 1000)}s · گزارش: download/DIR-ASHYANEH-EXTRACT-001/EXTRACTION-RESULT.json ═══`);
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("خطای مهلک:", e);
  await audit("DIR_ASHYANEH_RUN_ERROR", { error: String(e).slice(0, 400) });
  await db.$disconnect();
  process.exit(1);
});
