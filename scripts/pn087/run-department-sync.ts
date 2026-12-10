/**
 * PN-087 · اجرای سینک واقعی سه دپارتمان جهات (کلانشهر/رویال‌ملک/آذرملک)
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۱ (گام پنجم/ب): «مستقیماً اطلاعات کاشی‌های چهارگانه را
 * تکمیل کن» — بار نخست: عمق آذرملک کامل (deepRows=2300 = همهٔ رکوردها).
 * خروجی: گزارش صادقانهٔ هر دپارتمان + گواه شمارش پیش/پس (قانون ۴ — دادهٔ مقدس:
 * شمارش تبریز نباید تغییر کند؛ فقط افزودنی).
 *
 * اجرا: bun run scripts/pn087/run-department-sync.ts
 */

/* eslint-disable no-console */
import { PrismaClient } from "@prisma/client";

async function main() {
  const { db } = await import("@/lib/db");
  const prisma = db as unknown as PrismaClient;

  const before = {
    tabrizListings: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizRequests: await prisma.requestRecord.count({ where: { source: "arm" } }),
    kalanshahr: await prisma.propertyRecord.count({ where: { tenantId: "kalanshahr" } }),
    royalmelk: await prisma.propertyRecord.count({ where: { tenantId: "royalmelk" } }),
    azarmelk: await prisma.propertyRecord.count({ where: { tenantId: "azarmelk" } }),
  };
  console.log("[PN-087] شمارش پیش از سینک:", JSON.stringify(before));

  const { syncAllJahatDepartments } = await import("@/lib/integrations/jahat/sync");
  const t0 = Date.now();
  const stages = await syncAllJahatDepartments(prisma, { source: "manual", deepRows: 2300 });
  const durationS = Math.round((Date.now() - t0) / 1000);

  const after = {
    tabrizListings: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizRequests: await prisma.requestRecord.count({ where: { source: "arm" } }),
    kalanshahr: await prisma.propertyRecord.count({ where: { tenantId: "kalanshahr" } }),
    royalmelk: await prisma.propertyRecord.count({ where: { tenantId: "royalmelk" } }),
    azarmelk: await prisma.propertyRecord.count({ where: { tenantId: "azarmelk" } }),
    experts: {
      tabriz: await prisma.expertProfile.count({ where: { tenantId: "melk-tabriz" } }),
      kalanshahr: await prisma.expertProfile.count({ where: { tenantId: "kalanshahr" } }),
      royalmelk: await prisma.expertProfile.count({ where: { tenantId: "royalmelk" } }),
      azarmelk: await prisma.expertProfile.count({ where: { tenantId: "azarmelk" } }),
    },
  };
  console.log("[PN-087] شمارش پس از سینک:", JSON.stringify(after));
  console.log("[PN-087] مدت اجرا:", `${durationS}s`);

  for (const s of stages) {
    console.log(
      `[PN-087] ${s.departmentFa}: ran=${s.ran} listings(src=${s.listings?.sourceTotal} new=${s.listings?.created} upd=${s.listings?.updated} dup=${s.listings?.duplicates} err=${s.listings?.errors} expertUpdates=${s.listings?.expertUpdates} staleRejected=${s.listings?.staleRejected}) experts(src=${s.experts?.advisorsAtSource} new=${s.experts?.created} upd=${s.experts?.updated}) deep(${s.deep ? `att=${s.deep.attempted} enr=${s.deep.enriched} fail=${s.deep.failed} remain=${s.deep.remaining}` : "-"} ) ${s.error ? `error=${s.error}` : ""}`,
    );
  }

  if (before.tabrizListings !== after.tabrizListings || before.tabrizRequests !== after.tabrizRequests) {
    console.error("[PN-087][VIOLATION] شمارش مقدس تبریز تغییر کرد — بررسی فوری!");
    process.exit(1);
  }
  console.log("[PN-087] قانون 4 OK — شمارش ملک تبریز دست‌نخورده (افزودنی-تنها).");
  const report = { ok: true, durationS, stages, before, after };
  const fs = await import("node:fs");
  fs.mkdirSync("download/PN-087", { recursive: true });
  fs.writeFileSync("download/PN-087/sync-run-report.json", JSON.stringify(report, null, 2), "utf8");
  console.log("[PN-087] گزارش: download/PN-087/sync-run-report.json");
  process.exit(0);
}

main().catch((e) => {
  console.error("[PN-087][FATAL]", e);
  process.exit(1);
});
