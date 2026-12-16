/**
 * dlq.ts — صف نامه‌های مرده و خود-ترمیمی (Dead Letter Queue & Self-Healing)
 * DIR-HYPER-RESILIENCE-002 (ارتقای ۴ · گام دوم — Hyper-Resilience v2.0)
 * ---------------------------------------------------------------------------
 * «جدول SyncDLQ: ثبت هر عملیات ناموفق (با دلیل، تعداد تلاش، زمان بعدی).
 *  Job جدید sync-reconciler: هر ۱ ساعت DLQ را بازپخش (Replay) می‌کند؛ اگر MTB
 *  در دسترس نبود، در حالت deferred می‌ماند و بقیه را بلاک نمی‌کند.
 *  حلقهٔ تطبیق (Reconciliation Loop): مقایسهٔ دوره‌ای COUNT(*) بین آینه و
 *  منبع (در صورت دسترسی) و شفای خودکار رکوردهای جامانده با منطق UNION.»
 *
 * بازپخش از سه مسیر عمل می‌کند (بدون راز — payload فقط پیکربینی است):
 *   · dept-sync        → syncJahatDepartment (اگر دپارتمان جهات باشد)
 *   · renewal          → تمدید سشن همان دپارتمان (MTB) — شکست = deferred صادقانه
 *   · discovery        → چرخهٔ کشف همان گره
 * شکست دوباره → attempts++ و Backoff تصاعدی؛ بیش از MAX_ATTEMPTS = dead
 * (سنگ قبر صادقانه — هرگز حذف نمی‌شود؛ قانون دادهٔ مقدس).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { JobStateService } from "@/lib/melk-api/job-state";

export const SYNC_RECONCILER_JOB_ID = "sync-reconciler";
/** سقف تلاش بازپخش قبل از dead */
export const DLQ_MAX_ATTEMPTS = 5;
/** پایهٔ Backoff بازپخش (دقیقه) */
export const DLQ_RETRY_BASE_MINUTES = 30;

export type DLQStatus = "pending" | "replayed" | "deferred" | "dead";

/** صف‌گذاری یک عملیات ناموفق — idempotent بر اساس (department, entityType, operation, batch) */
export async function enqueueDLQ(
  dbParam: PrismaClient | null,
  entry: {
    department: string;
    entityType: string;
    operation: string;
    reason: string;
    payloadJson?: string | null;
    batchKey?: string;
  },
): Promise<void> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    // اگر همان دستهٔ شکست‌خورده هنوز pending است، تازه‌اش نکنیم — فقط علت و زمان بعدی
    // DIR-ARM-CHAIN-V2 (ترمیم): batchKey همیشه در payloadJson ذخیره می‌شود تا
    // تطبیق واقعی معنا پیدا کند (پیش از این payloadJson همیشه null بود، شرط
    // includes هرگز برقرار نمی‌شد و هر چرخهٔ شکست‌خورده یک ردیف تازه می‌ساخت —
    // بالون‌شدن صف مرده در خرابی‌های ممتد).
    const existing = await db.syncDLQ.findFirst({
      where: { department: entry.department, entityType: entry.entityType, operation: entry.operation, status: "pending" },
    });
    const payloadJson = entry.payloadJson ?? (entry.batchKey ? JSON.stringify({ batchKey: entry.batchKey }) : null);
    if (existing && (!entry.batchKey || (existing.payloadJson ?? "").includes(entry.batchKey))) {
      await db.syncDLQ.update({
        where: { id: existing.id },
        data: { reason: String(entry.reason).slice(0, 500), payloadJson },
      }).catch(() => undefined);
      return;
    }
    await db.syncDLQ.create({
      data: {
        department: entry.department,
        entityType: entry.entityType,
        operation: entry.operation,
        reason: String(entry.reason).slice(0, 500),
        payloadJson,
        attempts: 0,
        nextAttemptAt: new Date(Date.now() + DLQ_RETRY_BASE_MINUTES * 60_000),
        status: "pending",
      },
    });
  } catch { /* بهترین-تلاش — چرخهٔ اصلی هرگز نمی‌شکند */ }
}

/** Backoff تصاعدی بازپخش: ۳۰م × 2^attempts با سقف ۲۴ ساعت */
export function dlqBackoffMs(attempts: number): number {
  const minutes = Math.min(DLQ_RETRY_BASE_MINUTES * Math.pow(2, Math.max(0, attempts)), 24 * 60);
  return minutes * 60_000;
}

/** شمارش بازپخش برای گزارش/تست */
export async function readDLQStats(dbParam: PrismaClient | null): Promise<Record<string, number>> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const out: Record<string, number> = { pending: 0, replayed: 0, deferred: 0, dead: 0 };
  try {
    const rows = await db.syncDLQ.groupBy({ by: ["status"], _count: { _all: true } });
    for (const r of rows) out[r.status] = r._count._all;
  } catch { /* تهی صادقانه */ }
  return out;
}

/** نتیجهٔ یک چرخهٔ بازپخش — شاهد زندهٔ خود-ترمیمی */
export interface ReconcilerResult {
  ran: boolean;
  scanned: number;
  replayed: number;
  deferred: number;
  failed: number;
  markedDead: number;
  reconciliation: Array<{
    department: string;
    entityType: string;
    mirrorCount: number;
    sourceTotalAtLastSync: number | null;
    drift: number;
    drifted: boolean;
  }>;
  durationMs: number;
}

/**
 * چرخهٔ sync-reconciler (هر ساعت): بازپخش DLQ + حلقهٔ تطبیق آینه↔دفتر کل.
 * هر عملیات در زنجیرهٔ ایزولهٔ خودش — شکست MTB هیچ‌وقت KSH/RLM/AZM را بلاک نمی‌کند.
 */
export async function runSyncReconciler(dbParam: PrismaClient | null): Promise<ReconcilerResult> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const jobs = new JobStateService(db);
  await jobs.upsert({
    jobId: SYNC_RECONCILER_JOB_ID,
    jobKind: "sync",
    status: "running",
    detail: { stage: "replay", at: new Date().toISOString() },
  }).catch(() => undefined);

  const out: ReconcilerResult = { ran: true, scanned: 0, replayed: 0, deferred: 0, failed: 0, markedDead: 0, reconciliation: [], durationMs: 0 };

  // ── الف) بازپخش نامه‌های مردهٔ سررسیدشده ──
  let due: Array<{
    id: string; department: string; entityType: string; operation: string;
    attempts: number; reason: string | null; status: string;
  }> = [];
  try {
    due = await db.syncDLQ.findMany({
      where: { status: "pending", nextAttemptAt: { lte: new Date() } },
      take: 20,
      orderBy: { nextAttemptAt: "asc" },
    });
  } catch { /* جدول ناخوانا — چرخهٔ بعدی */ }

  for (const item of due) {
    out.scanned += 1;
    // فيوز دپارتمان باز؟ → deferred صادقانه (بلاک نکردن بقیه — عین حکم)
    let breaker: { state: string } | null = null;
    try {
      breaker = await db.departmentCircuitBreaker.findUnique({ where: { department: item.department } });
    } catch { breaker = null; }
    if (breaker?.state === "OPEN") {
      await db.syncDLQ.update({ where: { id: item.id }, data: { status: "deferred" } }).catch(() => undefined);
      out.deferred += 1;
      continue;
    }
    // بازپخش واقعی — مسیر زندهٔ دپارتمان
    const replayed = await replayOne(db, item).catch(() => false);
    if (replayed) {
      await db.syncDLQ.update({ where: { id: item.id }, data: { status: "replayed", updatedAt: new Date() } }).catch(() => undefined);
      out.replayed += 1;
    } else {
      const attempts = item.attempts + 1;
      const dead = attempts >= DLQ_MAX_ATTEMPTS;
      await db.syncDLQ.update({
        where: { id: item.id },
        data: {
          attempts,
          status: dead ? "dead" : "pending",
          nextAttemptAt: new Date(Date.now() + dlqBackoffMs(attempts)),
          lastError: `replay-failed-attempt-${attempts}`,
        },
      }).catch(() => undefined);
      if (dead) out.markedDead += 1;
      else out.failed += 1;
    }
  }

  // ── ب) حلقهٔ تطبیق: آینه (COUNT محلی) در برابر sourceTotalAtLastSync دفتر/آب‌نشان ──
  try {
    const watermarks = await db.departmentWatermark.findMany();
    for (const w of watermarks) {
      const mirrorCount = await countMirror(db, w.department, w.entityType);
      const drift = (w.sourceTotalAtLastSync ?? mirrorCount) - mirrorCount;
      out.reconciliation.push({
        department: w.department,
        entityType: w.entityType,
        mirrorCount,
        sourceTotalAtLastSync: w.sourceTotalAtLastSync,
        drift,
        drifted: drift > 0,
      });
    }
  } catch { /* تطبیق بهترین-تلاش */ }

  out.durationMs = Date.now() - t0;
  await jobs.upsert({
    jobId: SYNC_RECONCILER_JOB_ID,
    jobKind: "sync",
    status: "done",
    detail: { stage: "done", out, finishedAt: new Date().toISOString() },
  }).catch(() => undefined);
  return out;
}

/** شمارش آینهٔ محلی برای یک (دپارتمان × موجودیت) */
async function countMirror(db: PrismaClient, department: string, entityType: string): Promise<number> {
  const { TENANT_DB_VALUES } = await import("@/lib/tenants");
  const tenant = (TENANT_DB_VALUES as Record<string, string>)[department];
  if (!tenant) return 0;
  switch (entityType) {
    case "M1":
      return await db.propertyRecord.count({ where: { tenantId: tenant } }).catch(() => 0);
    case "M2":
      return await db.requestRecord.count({ where: { tenantId: tenant } }).catch(() => 0);
    case "M3":
      return await db.transactionRecord.count({ where: { tenantId: tenant } }).catch(() => 0);
    case "M4":
      return await db.expertProfile.count({ where: { tenantId: tenant } }).catch(() => 0);
    default:
      return 0;
  }
}

/** بازپخش یک عملیات — فقط مسیرهای بی‌خطر و بدون راز */
async function replayOne(db: PrismaClient, item: { department: string; entityType: string; operation: string }): Promise<boolean> {
  const { runWithBulkhead } = await import("./circuit-breaker");
  if (item.operation === "dept-sync" || item.operation === "discovery") {
    const { syncJahatDepartment } = await import("./sync");
    const res = await runWithBulkhead(db, item.department, () => syncJahatDepartment(db, item.department, { source: "auto" }), { timeoutMs: 15 * 60_000 });
    return res.ok;
  }
  if (item.operation === "renewal") {
    // تمدید MTB — زنجیرهٔ تازه‌سازی؛ شکست = false (deferred/pending بعدی)
    const { refreshArmTokenFromVault } = await import("./tabriz-node").catch(() => ({ refreshArmTokenFromVault: null }));
    if (!refreshArmTokenFromVault) return false;
    const res = await runWithBulkhead(db, item.department, () => refreshArmTokenFromVault(db).then((r) => r ?? Promise.reject(new Error("refresh-chain-unavailable"))), { timeoutMs: 2 * 60_000 });
    return res.ok;
  }
  return false; // عملیات ناشناخته — صادقانه شکست (dead پس از سقف تلاش)
}

export const DLQ_MODULE_ID = "dir-hyper-resilience-002/dlq/v1";
