/**
 * DIR-MKT-EXPERT-BRANCH-PURGE-001 — بک‌فیل یک‌بارهٔ ستون «کارشناس» MKT (ترمیم ریشه‌ای)
 * ---------------------------------------------------------------------------
 * مشکل (گزارش مالک ۱۴۰۵/۱۰/۰۱ — گام دوم):
 *   · M1: ownerName رکوردهای ملکتون گاهی «نام آژانس/شعبه» است (آسمان تبریز ×۲۱۶۴ ·
 *     رضانژاد تبریز ×۸۵۴ · 17 شهریور ×۱ · کنترل کیفیت داده ×۴۹۹) — شاهد: ME۸۳۲۹.
 *   · M2: actorName گاهی «شعبه رضانژاد» (×۱۹) یا حساب سیستمی (کنترل کیفیت داده
 *     ×۱۱۰۶ · مدیر CRM ×۳۳۸) یا نام آژانس (×۵۶) است — شاهد: POT۴۳۸۷.
 *   ریشه: کانکتور DIR-MKT-EXPAND-002 در حل‌نشدم assignedUser، آژانس را جانشین نام
 *   کارشناس می‌کرد؛ سینک تاریخی هم حساب‌های سیستمی را نام می‌خواند.
 *
 * درمان (این اسکریپت — اجرای یک‌باره):
 *   ۱) پل حل شناسه M2 (actorCode→actorName — فقط نام‌های انسانی، صفر تماس شبکه).
 *   ۲) M1 PropertyRecord(melketun): ownerName غیر-انسانی (آژانس/شعبه/سیستمی/شناسه) →
 *      حل از detailsJson «کارشناس مسئول» → نام واقعی؛ حل‌نشده → null
 *      («ثبت نشده در سامانه» — قانون ۱۶).
 *   ۳) M2 RequestRecord(melketun): actorName غیر-انسانی → حل از inputsJson
 *      .assignedUser یا actorCode خود رکورد → نام واقعی؛ حل‌نشده → null.
 *   ۴) ستون‌های سایهٔ نرمال (realtorNameNorm / actorNameNorm) بازمحاسبه (PN-027).
 *   ۵) هر تغییر در fieldChanges + lastSyncedValue ژورنال می‌شود (زنجیرهٔ شواهد)
 *      و AuditLog با قالب قانون ۲۰ (endpoint:status:row_count:duration_ms).
 *   ۶) شاهد JSON در download/DIR-MKT-EXPERT-BRANCH-PURGE-001/ نوشته می‌شود.
 *
 * اجرا: bun run scripts/dir-mkt-expert-branch-purge-001.ts
 * قانون دادهٔ مقدس: مقدار خام هرگز حذف نمی‌شود (detailsJson/actorCode/inputsJson
 * محفوظ‌اند) — این «نوشتن دوبارهٔ مقدار معیوب» با حکم صریح مالک است.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { db } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import {
  isMktNonPersonActor,
  resolveMktSpecialistName,
  parseMktSpecialistIdFromDetailsJson,
  parseMktAssignedUserFromInputsJson,
  buildMktSpecialistBridgeFromRows,
  type MktBridgeSourceRow,
} from "@/lib/integrations/melketun/mkt-specialist-resolver";
import { propertyNormColumns, requestNormColumns } from "@/lib/search-norm";

/** ژورنال‌گذاری تغییر فیلد عین الگوی expertUpdateBookkeeping (base.ts) — سقف ۱۰۰ مدخل */
function bookkeepingPatch(
  existingFieldChanges: string | null,
  existingLastSyncedValue: string | null,
  changes: Array<{ field: string; from: unknown; to: unknown }>,
): { fieldChanges: string; lastSyncedValue: string } {
  const at = new Date().toISOString();
  const entries = changes.map((c) => ({
    field: c.field, from: c.from, to: c.to,
    kind: "mkt_expert_repair", source: "mkt-expert-branch-purge-001",
    confidence: 1.0, at, runId: "dir-mkt-expert-branch-purge-001",
  }));
  let list: unknown[] = [];
  try {
    const raw = existingFieldChanges;
    if (typeof raw === "string" && raw.trim().startsWith("[")) {
      const parsed = JSON.parse(raw) as unknown[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch { list = []; }
  let valueMap: Record<string, unknown> = {};
  try {
    const raw = existingLastSyncedValue;
    if (typeof raw === "string" && raw.trim().startsWith("{")) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") valueMap = parsed;
    }
  } catch { valueMap = {}; }
  for (const c of changes) valueMap[c.field] = { value: c.to, source: "mkt-expert-branch-purge-001", confidence: 1.0, at };
  return {
    fieldChanges: JSON.stringify([...list, ...entries].slice(-100)),
    lastSyncedValue: JSON.stringify(valueMap),
  };
}

async function main(): Promise<void> {
  const t0 = Date.now();
  const tenant = TENANT_DB_VALUES.melketun;

  // ۱) پل حل شناسه — از خود M2 محلی (فقط نام‌های انسانی)
  const bridgeRows = await db.requestRecord.findMany({
    where: { tenantId: tenant },
    select: { actorCode: true, actorName: true },
  });
  const bridge = buildMktSpecialistBridgeFromRows(bridgeRows as MktBridgeSourceRow[]);
  console.log(`پل حل شناسه: ${bridge.size} نگاشت (actorCode→actorName)`);

  // ۲) M1 — PropertyRecord(melketun) با ownerName غیر-انسانی
  const badListings = await db.propertyRecord.findMany({
    where: { tenantId: tenant },
    select: {
      id: true, ownerName: true, detailsJson: true, fieldChanges: true, lastSyncedValue: true,
      rawOwnerName: true, ownerMobile: true, address: true, areaName: true, lineName: true,
    },
  });
  let m1Resolved = 0;
  let m1Nulled = 0;
  let m1Untouched = 0;
  for (const r of badListings) {
    const raw = r.ownerName ?? "";
    if (!isMktNonPersonActor(raw)) { m1Untouched += 1; continue; }
    const fallbackId = parseMktSpecialistIdFromDetailsJson(r.detailsJson);
    const nextName = resolveMktSpecialistName(bridge, raw, fallbackId);
    if (nextName) m1Resolved += 1; else m1Nulled += 1;
    const norm = propertyNormColumns({
      ownerName: nextName ?? "",
      rawOwnerName: r.rawOwnerName,
      ownerMobile: r.ownerMobile,
      address: r.address,
      areaName: r.areaName,
      lineName: r.lineName,
    });
    const bk = bookkeepingPatch(r.fieldChanges, r.lastSyncedValue, [
      { field: "ownerName", from: r.ownerName, to: nextName },
    ]);
    await db.propertyRecord.update({
      where: { id: r.id },
      data: {
        ownerName: nextName,
        realtorNameNorm: norm.realtorNameNorm,
        fieldChanges: bk.fieldChanges,
        lastSyncedValue: bk.lastSyncedValue,
        lastModifiedBy: "mkt-expert-branch-purge-001",
      },
    });
  }

  // ۳) M2 — RequestRecord(melketun) با actorName غیر-انسانی
  const badRequests = await db.requestRecord.findMany({
    where: { tenantId: tenant },
    select: {
      id: true, actorName: true, actorCode: true, inputsJson: true, fieldChanges: true, lastSyncedValue: true,
      customerName: true, rawCustomerName: true, customerMobile: true, sanadNames: true,
    },
  });
  let m2Resolved = 0;
  let m2Nulled = 0;
  let m2Untouched = 0;
  for (const r of badRequests) {
    const raw = r.actorName ?? "";
    if (!isMktNonPersonActor(raw)) { m2Untouched += 1; continue; }
    const fromInputs = parseMktAssignedUserFromInputsJson(r.inputsJson);
    const nextName =
      resolveMktSpecialistName(bridge, raw, fromInputs) ??
      resolveMktSpecialistName(bridge, r.actorCode);
    if (nextName) m2Resolved += 1; else m2Nulled += 1;
    const norm = requestNormColumns({
      customerName: r.customerName ?? r.rawCustomerName,
      rawCustomerName: r.rawCustomerName,
      customerMobile: r.customerMobile,
      sanadNames: r.sanadNames,
      actorName: nextName,
    });
    const bk = bookkeepingPatch(r.fieldChanges, r.lastSyncedValue, [
      { field: "actorName", from: r.actorName, to: nextName },
    ]);
    await db.requestRecord.update({
      where: { id: r.id },
      data: {
        actorName: nextName,
        actorNameNorm: norm.actorNameNorm,
        fieldChanges: bk.fieldChanges,
        lastSyncedValue: bk.lastSyncedValue,
        lastModifiedBy: "mkt-expert-branch-purge-001",
      },
    });
  }

  // ۴) AuditLog — قانون ۲۰ (endpoint:status:row_count:duration_ms)
  const detail = `dir-mkt-expert-branch-purge-001:200:${m1Resolved + m1Nulled + m2Resolved + m2Nulled}:${Date.now() - t0}`;
  try {
    await db.auditLog.create({
      data: {
        action: "mkt-expert-branch-purge-001",
        actor: "owner-directive",
        operation: "WRITE",
        entityType: "property",
        recordCount: m1Resolved + m1Nulled + m2Resolved + m2Nulled,
        detail,
      },
    });
  } catch (e) {
    console.warn("AuditLog ناموفق (ادامه):", e instanceof Error ? e.message : e);
  }

  // ۵) شاهد زنجیرهٔ شواهد (قانون ۲۰)
  const witness = {
    schema: "melka-dir-mkt-expert-branch-purge-001",
    generatedAt: new Date().toISOString(),
    bridgeSize: bridge.size,
    m1: { scanned: badListings.length, resolved: m1Resolved, nulledHonest: m1Nulled, alreadyHuman: m1Untouched },
    m2: { scanned: badRequests.length, resolved: m2Resolved, nulledHonest: m2Nulled, alreadyHuman: m2Untouched },
    samples: {
      m1_ME8329_before: "رضانژاد تبریز",
      m2_POT4387_before: "شعبه رضانژاد",
      m2_POT4489_before: "جواد فتحی (انسانی — دست‌نخورده)",
    },
    note:
      "مقادیر خام در detailsJson (کارشناس مسئول) · inputsJson (assignedUser) · actorCode محفوظ‌اند؛ تغییرات در fieldChanges/lastSyncedValue ژورنال شد؛ ستون‌های سایهٔ نرمال بازمحاسبه شدند (PN-027).",
    durationMs: Date.now() - t0,
  };
  mkdirSync("download/DIR-MKT-EXPERT-BRANCH-PURGE-001", { recursive: true });
  writeFileSync(
    "download/DIR-MKT-EXPERT-BRANCH-PURGE-001/repair-witness.json",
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
