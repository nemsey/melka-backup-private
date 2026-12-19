/**
 * DIR-MKT-EXPERT-RESOLVE-001 — بک‌فیل یک‌بارهٔ نام کارشناسان MKT (ترمیم دادهٔ ذخیره‌شده)
 * ---------------------------------------------------------------------------
 * مشکل: ستون «کارشناس» M1/M2 ملکتون شناسهٔ خام vtiger (مثل 19x617) نشان می‌داد —
 * کانکتور بازنویسی‌شدهٔ DIR-MKT-EXPAND-002 حلِ نام سینک تاریخی (PN-047 v3) را گم
 * کرده بود و assignedUser خام را عیناً در ownerName (M1) و actorName (M2) می‌نوشت؛
 * با upsert، نام‌های حل‌شدهٔ قدیمی نیز بازنویسی شدند.
 *
 * این اسکریپت (اجرای یک‌باره روی سرور تولیدی):
 *   ۱) پل حل شناسه را از M2 محلی می‌سازد (actorCode→actorName — صفر تماس شبکه؛
 *      شواهد زندهٔ بازیابی PN-059: ۶۲ نگاشت · پوشش ۱۰۰٪ نمونهٔ ۵۳ شناسه‌ای CRM).
 *   ۲) PropertyRecord(melketun): هر ردیفی که ownerName شناسهٔ خام است → نام حل‌شده؛
 *      حل‌نشده → null («ثبت نشده در سامانه» — شناسهٔ خام در detailsJson محفوظ است).
 *   ۳) RequestRecord(melketun): هر ردیفی که actorName شناسهٔ خام است → نام حل‌شده.
 *   ۴) ستون‌های سایهٔ نرمال (realtorNameNorm / actorNameNorm) بازمحاسبه می‌شوند
 *      (PN-027 — فیلتر متنی SQL از همین ستون‌ها می‌خواند).
 *   ۵) شاهد JSON در download/DIR-MKT-EXPERT-RESOLVE-001/ نوشته می‌شود (زنجیرهٔ شواهد).
 *
 * اجرا: bun run docs/archive/scripts/dir-mkt-expert-resolve-001-backfill.ts
 * قانون دادهٔ مقدس: additive-only نیست اما «نوشتن دوبارهٔ مقدار معیوب» است —
 * مقدار خام هرگز حذف نمی‌شود (detailsJson/actorCode/ژورنال AuditLog).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { db } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import {
  isVtigerUserId,
  resolveMktSpecialistName,
  buildMktSpecialistBridgeFromRows,
  type MktBridgeSourceRow,
} from "@/lib/integrations/melketun/mkt-specialist-resolver";
import { propertyNormColumns, requestNormColumns } from "@/lib/search-norm";

async function main(): Promise<void> {
  const t0 = Date.now();
  const tenant = TENANT_DB_VALUES.melketun;

  // ۱) پل حل شناسه — از خود M2 محلی (بدون تماس شبکه)
  const bridgeRows = await db.requestRecord.findMany({
    where: { tenantId: tenant },
    select: { actorCode: true, actorName: true },
  });
  const bridge = buildMktSpecialistBridgeFromRows(bridgeRows as MktBridgeSourceRow[]);
  console.log(`پل حل شناسه: ${bridge.size} نگاشت (actorCode→actorName)`);

  // ۲) M1 — PropertyRecord(melketun) با ownerName شناسهٔ خام
  const badListings = await db.propertyRecord.findMany({
    where: { tenantId: tenant },
    select: { id: true, ownerName: true, armBranchTitle: true, rawOwnerName: true, ownerMobile: true, address: true, areaName: true, lineName: true },
  });
  let m1Resolved = 0;
  let m1Nulled = 0;
  for (const r of badListings) {
    const raw = r.ownerName ?? "";
    if (!isVtigerUserId(raw)) continue;
    const resolved = resolveMktSpecialistName(bridge, raw);
    const nextName = resolved ?? null;
    if (resolved) m1Resolved += 1;
    else m1Nulled += 1;
    const norm = propertyNormColumns({
      ownerName: nextName ?? "",
      rawOwnerName: r.rawOwnerName,
      ownerMobile: r.ownerMobile,
      address: r.address,
      areaName: r.areaName,
      lineName: r.lineName,
    });
    await db.propertyRecord.update({
      where: { id: r.id },
      data: { ownerName: nextName, realtorNameNorm: norm.realtorNameNorm },
    });
  }

  // ۳) M2 — RequestRecord(melketun) با actorName شناسهٔ خام
  const badRequests = await db.requestRecord.findMany({
    where: { tenantId: tenant },
    select: { id: true, actorName: true, actorCode: true, customerName: true, rawCustomerName: true, customerMobile: true, sanadNames: true },
  });
  let m2Resolved = 0;
  let m2Nulled = 0;
  for (const r of badRequests) {
    const raw = r.actorName ?? "";
    if (!isVtigerUserId(raw)) continue;
    const resolved = resolveMktSpecialistName(bridge, raw);
    const nextName = resolved ?? null;
    if (resolved) m2Resolved += 1;
    else m2Nulled += 1;
    const norm = requestNormColumns({
      customerName: r.customerName ?? r.rawCustomerName,
      rawCustomerName: r.rawCustomerName,
      customerMobile: r.customerMobile,
      sanadNames: r.sanadNames,
      actorName: nextName,
    });
    await db.requestRecord.update({
      where: { id: r.id },
      data: { actorName: nextName, actorNameNorm: norm.actorNameNorm },
    });
  }

  // ۴) شاهد زنجیرهٔ شواهد (قانون ۲۰)
  const witness = {
    schema: "melka-dir-mkt-expert-resolve-001-backfill",
    generatedAt: new Date().toISOString(),
    bridgeSize: bridge.size,
    m1: { scanned: badListings.length, resolved: m1Resolved, nulledHonest: m1Nulled },
    m2: { scanned: badRequests.length, resolved: m2Resolved, nulledHonest: m2Nulled },
    note:
      "مقادیر خام در detailsJson (کارشناس مسئول) و actorCode محفوظ‌اند؛ ستون‌های سایهٔ نرمال بازمحاسبه شدند (PN-027).",
    durationMs: Date.now() - t0,
  };
  mkdirSync("download/DIR-MKT-EXPERT-RESOLVE-001", { recursive: true });
  writeFileSync(
    "download/DIR-MKT-EXPERT-RESOLVE-001/backfill-witness.json",
    JSON.stringify(witness, null, 2),
    "utf8",
  );
  console.log("انجام شد:", JSON.stringify(witness, null, 2));
  process.exit(0);
}

void main().catch((e) => {
  console.error("شکست بک‌فیل:", e);
  process.exit(1);
});
