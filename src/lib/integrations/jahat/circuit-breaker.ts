/**
 * circuit-breaker.ts — فيوز و جداسازی خطای دپارتمان‌ها (Bulkhead & Circuit Breaker)
 * DIR-HYPER-RESILIENCE-002 (ارتقای ۱ · گام دوم — Hyper-Resilience v2.0)
 * ---------------------------------------------------------------------------
 * «هر دپارتمان باید در یک زنجیرهٔ ایزوله (Independent Pipeline) اجرا شود.
 *  قانون: شکست یا حذف یک دپارتمان (MTB) هرگز نباید Promise.all یا حلقهٔ مرکزی
 *  Worker را متوقف کند؛ هر گره try/catch مستقل و تایم‌اوت اختصاصی دارد.»
 *
 * ماشین حالت (عین الگوی مقاوم‌سازی کلاسیک):
 *   CLOSED  → عادی؛ همهٔ تلاش‌ها مجاز.
 *   OPEN    → بعد از آستانهٔ خطاهای متوالی، دپارتمان از چرخهٔ زنده خارج می‌شود
 *             تا cooldownUntil (Backoff تصاعدی + Jitter — مؤدب به مبدأ).
 *   HALF_OPEN → پس از پایان cooldown فقط «یک پروب» مجاز است؛ موفقیت = CLOSED،
 *             شکست = OPEN با cooldown بلندتر.
 *
 * صداقت (قانون ۱۶): هر گذار حالت در همان ردیف ثبت می‌شود — بدون UI، بی‌صدا.
 * قانون دادهٔ مقدس: این جدول فقط وضعیت فيوز است؛ صفر حذف دادهٔ تاریخی.
 * خطای احراز (401/403) هم فيوز را باز می‌کند (عین حکم: «فقط همان دپارتمان به
 * Fallback/آینه برود») — اما علت آن در lastError صادقانه ثبت می‌شود.
 */

import type { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { db as defaultDb } from "@/lib/db";

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

/** آستانهٔ خطاهای متوالی برای گشودن فيوز (پیش‌فرض ۳) */
export const CIRCUIT_FAILURE_THRESHOLD = 3;
/** پایهٔ Backoff تصاعدی (دقیقه) — پیش‌فرض ۱۵ دقیقه */
export const CIRCUIT_BASE_COOLDOWN_MINUTES = 15;
/** سقف cooldown (دقیقه) — پیش‌فرض ۲۴ ساعت */
export const CIRCUIT_MAX_COOLDOWN_MINUTES = 24 * 60;

/** شاهد خروجی ارزیابی فيوز — صادقانه و بدون UI */
export interface CircuitDecision {
  department: string;
  allowed: boolean;
  state: CircuitState;
  /** فقط در حالت OPEN معنا دارد — زمان بازگشایی خودکار */
  cooldownUntil: Date | null;
  /** شمار skipهای صرفه‌جویی‌شده (شاهد جداسازی) */
  openSkips: number;
  reason: string;
}

/** Jitter صادقانه (±۲۰٪) — الگوی ضد-هم‌زمانی تلاش‌ها */
function jitter(ms: number): number {
  const f = 0.8 + Math.random() * 0.4;
  return Math.round(ms * f);
}

/** cooldown تصاعدی: base × 2^(تخلف‌ها) با سقف — به دقیقه */
export function cooldownMsFor(consecutiveFailures: number): number {
  const excess = Math.max(0, consecutiveFailures - CIRCUIT_FAILURE_THRESHOLD);
  const minutes = Math.min(
    CIRCUIT_BASE_COOLDOWN_MINUTES * Math.pow(2, excess),
    CIRCUIT_MAX_COOLDOWN_MINUTES,
  );
  return jitter(minutes * 60_000);
}

/** خواندن وضعیت فيوز یک دپارتمان (بدون تغییر) — null = هنوز ردیف ندارد (CLOSED ضمنی) */
export async function readCircuitBreaker(
  dbParam: PrismaClient | null,
  department: string,
): Promise<{ state: CircuitState; consecutiveFailures: number; cooldownUntil: Date | null; openSkips: number; lastError: string | null } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentCircuitBreaker.findUnique({ where: { department } });
    if (!row) return null;
    return {
      state: row.state as CircuitState,
      consecutiveFailures: row.consecutiveFailures,
      cooldownUntil: row.cooldownUntil,
      openSkips: row.openSkips,
      lastError: row.lastError,
    };
  } catch {
    // جدول ناخوانا — عین ارکستراتور: ادامه با CLOSED ضمنی (قانون ۱۸ — چرخه نمی‌شکند)
    return null;
  }
}

/**
 * آیا تلاش زنده برای این دپارتمان مجاز است؟
 * CLOSED → بله · OPEN+سررسید → HALF_OPEN (یک پروب) · OPEN → خیر (skip صادقانه)
 */
export async function canAttempt(dbParam: PrismaClient | null, department: string): Promise<CircuitDecision> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  let row: { state: string; cooldownUntil: Date | null; openSkips: number; consecutiveFailures: number } | null = null;
  try {
    row = await db.departmentCircuitBreaker.findUnique({ where: { department } });
  } catch {
    row = null;
  }
  if (!row || row.state === "CLOSED") {
    return { department, allowed: true, state: "CLOSED", cooldownUntil: null, openSkips: row?.openSkips ?? 0, reason: "CLOSED — تلاش زنده مجاز" };
  }
  if (row.state === "OPEN") {
    const until = row.cooldownUntil;
    if (until && until.getTime() > Date.now()) {
      // هنوز cooldown — skip صادقانه (شمارش شاهد)؛ حلقهٔ مرکزی ادامه دارد
      try {
        await db.departmentCircuitBreaker.update({ where: { department }, data: { openSkips: { increment: 1 } } });
      } catch { /* بهترین-تلاش */ }
      return { department, allowed: false, state: "OPEN", cooldownUntil: until, openSkips: (row.openSkips ?? 0) + 1, reason: `OPEN — بازگشایی خودکار ${until.toISOString()}` };
    }
    // سررسید گذشته → HALF_OPEN: یک پروب مجاز
    try {
      await db.departmentCircuitBreaker.update({ where: { department }, data: { state: "HALF_OPEN" } });
    } catch { /* بهترین-تلاش */ }
    return { department, allowed: true, state: "HALF_OPEN", cooldownUntil: until, openSkips: row.openSkips ?? 0, reason: "HALF_OPEN — یک پروب آزمون بازگشایی" };
  }
  // HALF_OPEN — پروب در جریان؛ تلاش بعدی فقط پس از تعیین نتیجهٔ همین پروب
  return { department, allowed: false, state: "HALF_OPEN", cooldownUntil: row.cooldownUntil, openSkips: row.openSkips ?? 0, reason: "HALF_OPEN — پروب در جریان" };
}

/** ثبت موفقیت — فيوز می‌بندد و شمار خطاها صفر می‌شود (بازگشایی واقعی).
 *  نامه‌های مردهٔ deferred این دپارتمان هم دوباره صف می‌شوند (تداوم خود-ترمیم). */
export async function recordCircuitSuccess(dbParam: PrismaClient | null, department: string): Promise<void> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    await db.departmentCircuitBreaker.upsert({
      where: { department },
      create: { department, state: "CLOSED", consecutiveFailures: 0, openSkips: 0 },
      update: { state: "CLOSED", consecutiveFailures: 0, openedAt: null, cooldownUntil: null, lastError: null },
    });
  } catch { /* بهترین-تلاش — چرخه هرگز نمی‌شکند */ }
  // فيوز بست → نامه‌های مردهٔ معلقِ این دپارتمان دوباره pending می‌شوند تا
  // sync-reconciler در چرخهٔ بعد بازپخششان کند (قانون تداوم — نه گم‌شدن کار)
  try {
    await db.syncDLQ.updateMany({
      where: { department, status: "deferred" },
      data: { status: "pending", nextAttemptAt: new Date(Date.now() + 60_000) },
    });
  } catch { /* بهترین-تلاش — جدول DLQ شاید هنوز نباشد */ }
}

/** ثبت شکست — شمارش متوالی؛ عبور از آستانه = OPEN با Backoff تصاعدی + Jitter */
export async function recordCircuitFailure(dbParam: PrismaClient | null, department: string, reason: string): Promise<{ state: CircuitState; cooldownUntil: Date | null }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const shortReason = String(reason ?? "unknown").slice(0, 300);
  try {
    const existing = await db.departmentCircuitBreaker.findUnique({ where: { department } });
    const failures = (existing?.consecutiveFailures ?? 0) + 1;
    const shouldOpen = failures >= CIRCUIT_FAILURE_THRESHOLD;
    const cooldownUntil = shouldOpen ? new Date(Date.now() + cooldownMsFor(failures)) : null;
    await db.departmentCircuitBreaker.upsert({
      where: { department },
      create: {
        department,
        state: shouldOpen ? "OPEN" : "CLOSED",
        consecutiveFailures: failures,
        openedAt: shouldOpen ? new Date() : null,
        cooldownUntil,
        lastError: shortReason,
      },
      update: {
        state: shouldOpen ? "OPEN" : existing?.state === "HALF_OPEN" ? "OPEN" : existing?.state ?? "CLOSED",
        // شکست پروب HALF_OPEN هم فيوز را باز می‌کند (با cooldown تازه)
        consecutiveFailures: failures,
        openedAt: shouldOpen || existing?.state === "HALF_OPEN" ? new Date() : existing?.openedAt ?? null,
        cooldownUntil: shouldOpen || existing?.state === "HALF_OPEN" ? cooldownUntil ?? new Date(Date.now() + cooldownMsFor(failures)) : existing?.cooldownUntil ?? null,
        lastError: shortReason,
      },
    });
    return { state: shouldOpen ? "OPEN" : "CLOSED", cooldownUntil };
  } catch {
    return { state: "CLOSED", cooldownUntil: null }; // بهترین-تلاش — چرخه ادامه دارد
  }
}

/**
 * پیچ‌ومَهرِ Bulkhead (هستهٔ ارتقای ۱): اجرای یک گره در زنجیرهٔ ایزوله با
 * try/catch مستقل + تایم‌اوت اختصاصی + فيوز. خروجی هرگز throw نمی‌کند —
 * «شکست یا حذف یک دپارتمان هرگز حلقهٔ مرکزی را متوقف نمی‌کند».
 */
export interface BulkheadResult<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
  circuit: CircuitState;
  /** آیا اجرا به‌خاطر فيوز باز skip شد؟ */
  skipped: boolean;
  timedOut: boolean;
  durationMs: number;
}

export async function runWithBulkhead<T>(
  dbParam: PrismaClient | null,
  department: string,
  task: () => Promise<T>,
  options: { timeoutMs?: number } = {},
): Promise<BulkheadResult<T>> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const timeoutMs = options.timeoutMs ?? 15 * 60_000; // تایم‌اوت اختصاصی پیش‌فرض ۱۵ دقیقه
  const t0 = Date.now();
  const decision = await canAttempt(db, department);
  if (!decision.allowed) {
    return { ok: false, data: null, error: `CIRCUIT_OPEN — ${decision.reason}`, circuit: decision.state, skipped: true, timedOut: false, durationMs: Date.now() - t0 };
  }
  let timedOut = false;
  try {
    const data = await Promise.race([
      task(),
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          timedOut = true;
          reject(new Error(`BULKHEAD_TIMEOUT — دپارتمان ${department} پس از ${Math.round(timeoutMs / 1000)}s پاسخ نداد (زنجیرهٔ ایزوله)`));
        }, timeoutMs).unref?.();
      }),
    ]);
    await recordCircuitSuccess(db, department);
    return { ok: true, data, error: null, circuit: "CLOSED", skipped: false, timedOut: false, durationMs: Date.now() - t0 };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await recordCircuitFailure(db, department, message);
    return { ok: false, data: null, error: message, circuit: (await readCircuitBreaker(db, department))?.state ?? "CLOSED", skipped: false, timedOut, durationMs: Date.now() - t0 };
  }
}

/** شناسهٔ ثابت برای شاهد/تست */
export const CIRCUIT_BREAKER_MODULE_ID = "dir-hyper-resilience-002/circuit-breaker/v1";

/** اثرانگشت پیکربندی — برای تست و شاهد زنده */
export function circuitConfigFingerprint(): string {
  return createHash("sha256")
    .update(`${CIRCUIT_FAILURE_THRESHOLD}|${CIRCUIT_BASE_COOLDOWN_MINUTES}|${CIRCUIT_MAX_COOLDOWN_MINUTES}`)
    .digest("hex")
    .slice(0, 16);
}
