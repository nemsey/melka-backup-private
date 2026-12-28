/**
 * four-lists.ts — PN-083 · هماهنگ‌ساز فراجامع بروزرسانی چهار فهرست داشبورد ملک تبریز
 * ---------------------------------------------------------------------------
 * دستور مالک: «بخش بروزرسانی هر چهار فهرست … به‌گونه‌ای بهینه شود که هماهنگی
 * کامل بین (۱) بخش بروزرسانی فهرست‌های چهارگانه، (۲) بخش بروزرسانی دستی و
 * (۳) بخش کارهای پس‌زمینهٔ تنظیمات ایجاد شود.»
 *
 * چهار فهرست (منبع یگانه — چهار کاشی ریشهٔ هوم · DIR-FF-TILE-003):
 *   M1 آگهی‌ها (arm-listings) · M2 درخواست‌ها (arm-requests)
 *   M3 معاملات (transactions-contracts) · M4 مشاوران (experts)
 *
 * سه لایهٔ هماهنگی:
 *   ┌─ لایهٔ ۱ · اجرا — قفل بین‌فرایندی JobLock با شناسهٔ update:m1..m4:
 *   │   هر مسیر بروزرسانی (چرخهٔ خودکار Worker LCPP · دکمهٔ دستی هر صفحه ·
 *   │   بروزرسانی دستی جامع · برش‌های پایدارساز کاتالوگ) پیش از لمس سامانهٔ
 *   │   مبدأ، قفل همان فهرست را می‌گیرد → صفر اجرای موازی روی یک منبع،
 *   │   صفر آشفتگی نرخ‌محدود (درس ترموکس: ۴۰۱/502 = فشار هم‌زمان).
 *   ├─ لایهٔ ۲ · وضعیت — SyncJobState (پایدار در برابر ری‌استارت) با
 *   │   شناسه‌های list-m1..m4: هر اجرا از هر مسیری، وضعیت/پیشرفت/منبع را در
 *   │   همین ردیف‌ها می‌نویسد → یک حقیقت برای هر سه سطح UI.
 *   └─ لایهٔ ۳ · نمایش — قاب کاشی‌های هوم (FourListsTileChrome) · بخش
 *       بروزرسانی هر فهرست · کارهای پس‌زمینهٔ تنظیمات؛ همه از GET /api/sync/four-lists.
 *
 * مرزها:
 *   · صفر تغییر در توابع موجود (fastPass/deepPass/syncArmCatalog/…) — فقط
 *     پوشش قفل + ثبت وضعیت دور آن‌ها (additive-only).
 *   · پرچم درخواست فوری مشاوران (experts-force.flag) عین الگوی kernel.ts
 *     (lcpp-force.flag) — همان دایرکتوری اجرایی، همان گارد پنج‌دقیقه‌ای.
 *   · شناسه‌ها/برچسب‌ها فقط از همین فایل — هیچ رشته‌ای در UI هاردکد نیست.
 */

import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";
import { withLock, type WithLockResult } from "@/core/runtime/joblock";
import { JobStateService, JOB_IDS, type JobStateView, type SyncJobStatus } from "./job-state";
import { readLcppStatus } from "@/sync/lists/kernel";
import { stageCoverage } from "./sync-stage";
import { relayConfigStatus, relayHeartbeatSummary, type RelayHeartbeatSummary } from "./relay";

/* ═══════════════════════════ تعریف یکتای چهار فهرست ═══════════════════════════ */

export type FourListId = "m1" | "m2" | "m3" | "m4";

export interface FourListDef {
  /** کلید کوتاه — همان که UI و API می‌پذیرند */
  id: FourListId;
  /** ردیف SyncJobState (لایهٔ ۲ — منبع یگانهٔ وضعیت) */
  jobId: string;
  /** ردیف JobLock (لایهٔ ۱ — هماهنگی بین‌فرایندی) */
  lockId: string;
  /** شناسهٔ فهرست در lcpp-status.json (فاز A/B) — M4 چنین فازی ندارد */
  lcppListId: string | null;
  /** برچسب کامل فارسی */
  label: string;
  /** برچسب کوتاه چیپ UI */
  shortLabel: string;
  /** مدل شمارش رکورد برای «تازگی» (نمایش تعداد ردیف زنده) */
  countModel: "propertyRecord" | "requestRecord" | "transactionRecord" | "expertProfile";
  /** فاصلهٔ چرخهٔ کامل خودکار (دقیقه) — پیش‌فرض · با env قابل تنظیم */
  cycleIntervalEnv: string;
  cycleIntervalDefaultMin: number;
}

export const FOUR_LISTS: Record<FourListId, FourListDef> = {
  m1: {
    id: "m1", jobId: JOB_IDS.listM1, lockId: "update:m1", lcppListId: "m1-arm-listings",
    label: "فهرست آگهی‌ها (M1)", shortLabel: "آگهی‌ها",
    countModel: "propertyRecord",
    cycleIntervalEnv: "MELK_LCPP_INTERVAL_MINUTES", cycleIntervalDefaultMin: 30,
  },
  m2: {
    id: "m2", jobId: JOB_IDS.listM2, lockId: "update:m2", lcppListId: "m2-arm-requests",
    label: "فهرست درخواست‌ها (M2)", shortLabel: "درخواست‌ها",
    countModel: "requestRecord",
    cycleIntervalEnv: "MELK_LCPP_INTERVAL_MINUTES", cycleIntervalDefaultMin: 30,
  },
  m3: {
    id: "m3", jobId: JOB_IDS.listM3, lockId: "update:m3", lcppListId: "m9-transactions",
    label: "فهرست معاملات (M3)", shortLabel: "معاملات",
    countModel: "transactionRecord",
    cycleIntervalEnv: "MELK_LCPP_INTERVAL_MINUTES", cycleIntervalDefaultMin: 30,
  },
  m4: {
    id: "m4", jobId: JOB_IDS.listM4, lockId: "update:m4", lcppListId: null,
    label: "فهرست مشاوران (M4)", shortLabel: "مشاوران",
    countModel: "expertProfile",
    cycleIntervalEnv: "MELK_EXPERTS_SYNC_INTERVAL_MINUTES", cycleIntervalDefaultMin: 30,
  },
};

export const FOUR_LIST_IDS: readonly FourListId[] = ["m1", "m2", "m3", "m4"];

/** ترجمهٔ امن ورودی UI/API → FourListId (چیزی خارج از چهار فهرست پذیرفته نیست) */
export function parseFourListId(v: unknown): FourListId | null {
  return typeof v === "string" && (FOUR_LIST_IDS as readonly string[]).includes(v) ? (v as FourListId) : null;
}

/* ═══════════════════════════ لایهٔ ۱ — قفل بین‌فرایندی ═══════════════════════════ */

/** پوشش قفل‌دارِ اجرای بروزرسانی یک فهرست — هر برنده فقط یک اجرا (عین withLock) */
export async function withListLock<T>(
  db: PrismaClient,
  listId: FourListId,
  fn: () => Promise<T>,
  opts: { ttlMs?: number; metadata?: Record<string, unknown> } = {},
): Promise<WithLockResult<T>> {
  return withLock(db, FOUR_LISTS[listId].lockId, fn, {
    ttlMs: opts.ttlMs,
    metadata: { list: listId, ...(opts.metadata ?? {}) },
  });
}

/** چه کسی الان قفل این فهرست را دارد؟ (پرس‌وجو — بدون تصرف) */
export async function listLockHolder(
  db: PrismaClient,
  listId: FourListId,
): Promise<{ instanceId: string; expiresAt: Date; stale: boolean; metadata: string | null } | null> {
  const { JobLockService } = await import("@/core/runtime/joblock");
  const svc = new JobLockService(db);
  return svc.holderOf(FOUR_LISTS[listId].lockId);
}

/* ═══════════════════════════ لایهٔ ۲ — وضعیت یکپارچه (SyncJobState) ═══════════════════════════ */

export interface FourListStatePatch {
  status?: SyncJobStatus;
  /** پیشرفت صوری مرحله‌ای (۱..totalPages) — صرفاً نمایشی، صادرکنندهٔ حقیقت همان اجراست */
  lastCompletedPage?: number;
  totalPages?: number;
  detail?: Record<string, unknown>;
}

/** منبع اجرا — در detail ثبت می‌شود تا UI صادقانه «چه چیزی، چه زمانی» را بگوید */
export type UpdateSource = "auto" | "manual" | "forced";

export const SOURCE_LABELS: Record<UpdateSource, string> = {
  auto: "چرخهٔ خودکار",
  manual: "بروزرسانی دستی",
  forced: "درخواست فوری مالک",
};

/** نوشتن وضعیت یکپارچهٔ یک فهرست — تنها گیت رسمی همهٔ مسیرهای بروزرسانی */
export async function upsertFourListState(db: PrismaClient, listId: FourListId, patch: FourListStatePatch): Promise<void> {
  const jobs = new JobStateService(db);
  await jobs.upsert({
    jobId: FOUR_LISTS[listId].jobId,
    jobKind: "sync",
    ...patch,
  });
}

/* ═══════════════════════════ پرچم درخواست فوری مشاوران (عین kernel.ts) ═══════════════════════════ */

function runtimeDir(): string {
  return process.env.MELK_LCPP_RUNTIME_DIR ?? join(process.env.MELKA_REPO_DIR ?? "/home/z/my-project", "upload", ".runtime");
}
function expertsForcePath(): string {
  return join(runtimeDir(), "experts-force.flag");
}

/** درخواست اجرای فوری چرخهٔ مشاوران (پرچم — lcppWatch در ≤۶۰ث برمی‌دارد) */
export function requestExpertsForceRefresh(): boolean {
  try {
    mkdirSync(runtimeDir(), { recursive: true });
    writeFileSync(expertsForcePath(), new Date().toISOString(), "utf8");
    return true;
  } catch {
    return false;
  }
}

/** آیا پرچم فوری مشاوران هست و تازه است؟ (≤۵ دقیقه — عین peekForceRefresh) */
export function peekExpertsForceRefresh(): boolean {
  try {
    if (!existsSync(expertsForcePath())) return false;
    const ts = readFileSync(expertsForcePath(), "utf8").trim();
    const age = Date.now() - new Date(ts).getTime();
    if (!Number.isFinite(age) || age > 5 * 60_000) return false;
    return true;
  } catch {
    return false;
  }
}

/** پاک‌سازی پرچم پس از شروع اجرای فوری (Worker) */
export function clearExpertsForceRefresh(): void {
  try {
    if (existsSync(expertsForcePath())) unlinkSync(expertsForcePath());
  } catch {
    /* بی‌اهمیت */
  }
}

/* ═══════════════════════════ اجرای سه‌مرحله‌ای مشاوران (M4) — مسیر مشترک ═══════════════════════════ */

export interface ExpertsUpdateOutcome {
  ran: boolean;
  /** علت عدم اجرا: held (قفل زندهٔ دیگری) | raced | no-token */
  reason?: string;
  stage?: Record<string, unknown>;
}

/**
 * بروزرسانی فهرست مشاوران (M4) — تنها مسیر اجرای رسمی (دستی و خودکار یکسان):
 *   قفل update:m4 → سه مرحلهٔ PM (رجیستری → عمق → شمارش) → ثبت وضعیت list-m4.
 * اگر قفل دست دیگری زنده باشد، صادقانه ran=false برمی‌گردد (صفر اجرای موازی).
 */
export async function runExpertsListUpdate(
  db: PrismaClient,
  opts: { pmToken: string | null; source: UpdateSource; deepRows?: number },
): Promise<ExpertsUpdateOutcome> {
  // DIR-CHANGES-TILE-001 (گام سوم · دستور مالک): در «حالت تمام‌ظرفیت» کاشی
  // تغییرات، بروزرسانی هر چهار فهرست — از جمله مشاوران (M4) — متوقف می‌شود.
  try {
    const { isChangesSessionActive } = await import("@/lib/changes/session");
    if (isChangesSessionActive()) {
      await upsertFourListState(db, "m4", {
        status: "idle",
        detail: { source: opts.source, stage: "changes-session-paused", at: new Date().toISOString(), note: "حالت تمام‌ظرفیت کاشی تغییرات فعال — چرخهٔ بعدی پس از پایان نشست اجرا می‌شود." },
      }).catch(() => undefined);
      return { ran: false, reason: "changes-session" };
    }
  } catch {
    /* ماژول نشست نبود — سلوک قبلی */
  }
  if (!opts.pmToken) {
    // بی‌توکن هم صادق باش: وضعیت ثبت می‌شود تا تنظیمات/داشبورد دلیل را بگویند
    // DIR-ARM-CHAIN-V2 — فرم‌های اتصال PM از تنظیمات حذف شده‌اند؛ مسیر زندهٔ
    // توکن = ورود یک‌بار با «کد پرسنلی + پیامک» (زنجیرهٔ مادر یکپارچه).
    await upsertFourListState(db, "m4", {
      status: "failed",
      detail: { source: opts.source, stage: "no-token", error: "توکن PM در دسترس نیست — یک‌بار با «کد پرسنلی + پیامک» وارد شوید تا زنجیرهٔ آرم/PM تازه شود؛ داده‌های موجود از آینهٔ محلی سرو می‌شود.", at: new Date().toISOString() },
    }).catch(() => undefined);
    return { ran: false, reason: "no-token" };
  }

  const res = await withListLock(
    db,
    "m4",
    async () => {
      await upsertFourListState(db, "m4", {
        status: "running", lastCompletedPage: 0, totalPages: 3,
        detail: { source: opts.source, stage: "registry", at: new Date().toISOString() },
      });
      const { syncExpertProfiles } = await import("@/lib/experts/profile-store");
      const stage = await syncExpertProfiles(opts.pmToken, { deepRows: opts.deepRows ?? 40 });
      const ok = !stage.registryError && !stage.countsError;
      // DIR-ARM-CHAIN-V2 — کد/پیام خام انقضای نشست به پیام اقدام‌پذیر ترجمه می‌شود
      const rawErr = stage.registryError ?? stage.countsError ?? null;
      const honestErr = rawErr && (/منقضی|UNAUTHORIZED|OTP_INVALID|احراز/.test(rawErr))
        ? "نشست سامانه آرم/PM منقضی شده است — یک‌بار با «کد پرسنلی + پیامک» وارد شوید؛ داده‌های موجود از آینهٔ محلی سرو می‌شود."
        : rawErr;
      await upsertFourListState(db, "m4", {
        status: ok ? "done" : "failed",
        lastCompletedPage: 3,
        totalPages: 3,
        detail: {
          source: opts.source, stage: "done", finishedAt: new Date().toISOString(),
          registryRows: stage.registryRows, deepEnriched: stage.deepEnriched,
          counts: stage.counts ? { sale: stage.counts.sale, rent: stage.counts.rent } : null,
          error: honestErr,
        },
      });
      return stage as unknown as Record<string, unknown>;
    },
    { metadata: { source: opts.source, list: "m4" } },
  );

  if (!res.ran) return { ran: false, reason: res.reason ?? "held" };
  return { ran: true, stage: res.result };
}

/* ═══════════════════════════ نمای یکپارچهٔ خواندنی (GET /api/sync/four-lists) ═══════════════════════════ */

export interface FourListUnified {
  id: FourListId;
  jobId: string;
  label: string;
  shortLabel: string;
  /** وضعیت از SyncJobState (idle تا وقتی هیچ اجرایی ثبت نشده) */
  status: SyncJobStatus;
  /** فاز LCPP فایل‌محور برای M1/M2/M3 (compat) — M4: null */
  lcppPhase: string | null;
  progressPercent: number;
  /** منبع آخرین اجرا (auto/manual/forced) + برچسب فارسی */
  source: UpdateSource | null;
  sourceLabel: string | null;
  lastCompletedPage: number;
  totalPages: number;
  /** آخرین رکورد نوشته‌شده در آخرین اجرا (از detail.lastWritten) */
  lastWritten: number | null;
  /** زمان آخرین به‌روزرسانی ردیف وضعیت */
  updatedAt: string | null;
  /** برآورد چرخهٔ کامل بعدی (ISO) — از فاصلهٔ تنظیم‌شدهٔ همان فهرست */
  nextCycleAt: string | null;
  /** شمار رکورد زندهٔ فهرست (کش ۳۰ ثانیه — پرس‌وجوی سنگین نه) */
  rows: number | null;
  /** DIR-SUPER-UPDATE-001 (گام دوم) — پوشش غنی‌سازی لایهٔ ۲ (کش ۶۰ ثانیه):
   *  فقط M1 (آگهی) و M2 (درخواست) غنی‌سازی زنجیره‌ای دارند؛ M3/M4 → null */
  enrich: { total: number; complete: number; pending: number } | null;
  /** DIR-SUPER-UPDATE-001 — نقطهٔ ازسرگیری (SyncCheckpoint) — فقط M1/M2؛
   *  همان اطلاعاتی که بخش بروزرسانی داخل فهرست نشان می‌داد (صفحه/پوشش منبع) */
  checkpoint: { phase: string; lastCompletedPage: number; totalPages: number; totalAtSource: number; updatedAt: string; completedAt: string | null } | null;
  /** قفل این لحظهٔ فهرست در دست چه کسی است (running بین‌فرایندی) */
  lockHeldBy: string | null;
  /** DIR-SUPER-STRUCT-001 (بخش الف · ۱) — پوشش برچسب اتمی هر رکورد
   *  (P0_DONE/P1_DONE/ALL_DONE) — فقط M1/M2؛ M3/M4 → null */
  stage: { p0: number; p1: number; all: number; unmarked: number; total: number; completePct: number } | null;
  detail: Record<string, unknown> | null;
}

export interface FourListsUnifiedView {
  running: boolean;
  lists: Record<FourListId, FourListUnified>;
  /** DIR-SUPER-DEPT-001 (رابعاً/خامساً · دستور مالک «تغییرات کاشی‌ها») — نوار
   *  وضعیت سه دپارتمان جهات (کلانشهر/رویال‌ملک/آذرملک) در بخش فوق پیشرفته:
   *  سینک آگهی+کارشناس (dept-*) + شمار درخواست استخراج‌شده — همان حقیقت تنظیمات. */
  departments: Array<{
    key: string;
    fa: string;
    /** DIR-SYNERGY-MASTER (اولاً) — اختصار دپارتمان در بینش کاشی‌ها (KSH/RLM/AZM) */
    short: string;
    dialect: string;
    jobId: string;
    status: string | null;
    updatedAt: string | null;
    rows: { listings: number; experts: number; requests: number };
    detail: Record<string, unknown> | null;
  }>;
  /** DIR-SUPER-STRUCT-001 (بخش ج · ۱) — بستگی فهرست‌ها به رله:
   *  ضربان قلب watchDog ترموکس (۳۰ث) + وضعیت silent/warning/alive —
   *  سه+ ضربان غایب = هشدار «رلهٔ ترموکس قطع شده است» در داشبورد */
  relay: { mode: string; active: boolean; heartbeat: RelayHeartbeatSummary } | null;
  /** DIR-MKT-KSH-GOLDEN200-20261227 (گام دوم) — لایهٔ هوش پوشش طلایی:
   *  پوشش ستون مالک M1 و ستون متقاضی M2 به تفکیک دپارتمان از دادهٔ زنده +
   *  آخرین نتیجهٔ ماژول‌های طلایی (پیوند امضا · مثلث‌بندی) — سوخت «بینش
   *  هوشمند» و دکمه‌های اجرای کشف طلایی در بخش فوق پیشرفته هوشمند. */
  golden: {
    m1: Array<{ dept: string; short: string; total: number; named: number; mobiled: number; pct: number }>;
    m2: Array<{ dept: string; short: string; total: number; named: number; mobiled: number; pct: number }>;
    lastRuns: Array<{ jobId: string; label: string; detail: string | null; at: string | null }>;
  } | null;
  /** وضعیت فایل LCPP عیناً (compat — /api/sync/lcpp همچنان برقرار است) */
  lcpp: ReturnType<typeof readLcppStatus>;
}

/** کش شمار رکوردها — ۳۰ ثانیه؛ شمارش هر ۱۰-۳۰ثانیهٔ UI یعنی ضربهٔ DB نه */
const rowsCache = new Map<FourListId, { at: number; rows: number }>();
const ROWS_CACHE_MS = 30_000;

/** DIR-SUPER-UPDATE-001 — کش پوشش غنی‌سازی (۶۰ث؛ عین الگوی کش تجمع M1/M2 در روت‌ها)
 *  تا بخش فوق پیشرفته بدون فشار DB این شاخص حیاتی را نشان دهد */
const enrichCache = new Map<FourListId, { at: number; value: { total: number; complete: number; pending: number } }>();
const ENRICH_CACHE_MS = 60_000;

/** پوشش غنی‌سازی لایهٔ ۲ — فقط M1/M2 معنا دارد (زنجیرهٔ ARM)؛ بقیه null */
async function countEnrich(db: PrismaClient, listId: FourListId): Promise<{ total: number; complete: number; pending: number } | null> {
  if (listId !== "m1" && listId !== "m2") return null;
  const hit = enrichCache.get(listId);
  if (hit && Date.now() - hit.at < ENRICH_CACHE_MS) return hit.value;
  try {
    let value: { total: number; complete: number; pending: number };
    if (listId === "m1") {
      // عین PropertyRepository.countEnrichment (منبع یگانه: extractedBatchId)
      const [total, pending] = await Promise.all([
        (db.propertyRecord as unknown as { count(args: unknown): Promise<number> }).count({ where: { tenantId: "melk-tabriz" } }),
        (db.propertyRecord as unknown as { count(args: unknown): Promise<number> }).count({ where: { tenantId: "melk-tabriz", extractionBatchId: null } }),
      ]);
      value = { total, pending, complete: total - pending };
    } else {
      // عین RequestRepository.countArmEnrichment (source='arm')
      const [total, pending] = await Promise.all([
        (db.requestRecord as unknown as { count(args: unknown): Promise<number> }).count({ where: { source: "arm" } }),
        (db.requestRecord as unknown as { count(args: unknown): Promise<number> }).count({ where: { source: "arm", extractionBatchId: null } }),
      ]);
      value = { total, pending, complete: total - pending };
    }
    enrichCache.set(listId, { at: Date.now(), value });
    return value;
  } catch {
    return hit ? hit.value : null;
  }
}

async function countRows(db: PrismaClient, listId: FourListId): Promise<number | null> {
  const hit = rowsCache.get(listId);
  if (hit && Date.now() - hit.at < ROWS_CACHE_MS) return hit.rows;
  try {
    const model = db[FOUR_LISTS[listId].countModel] as unknown as { count(): Promise<number> };
    const rows = await model.count();
    rowsCache.set(listId, { at: Date.now(), rows });
    return rows;
  } catch {
    return hit ? hit.rows : null;
  }
}

/** DIR-SUPER-UPDATE-001 — نقطهٔ ازسرگیری (کش ۶۰ث) — فقط M1/M2 (همان نام‌های روت فهرست) */
const checkpointCache = new Map<FourListId, { at: number; value: FourListUnified["checkpoint"] }>();
const CHECKPOINT_CACHE_MS = 60_000;

async function readCheckpoint(listId: FourListId): Promise<FourListUnified["checkpoint"]> {
  if (listId !== "m1" && listId !== "m2") return null;
  const hit = checkpointCache.get(listId);
  if (hit && Date.now() - hit.at < CHECKPOINT_CACHE_MS) return hit.value;
  try {
    const { getIntegrationRepository } = await import("@/core/repositories");
    const cp = await getIntegrationRepository().getSyncCheckpoint(listId === "m1" ? "listings" : "requests");
    const value: FourListUnified["checkpoint"] = cp
      ? {
          phase: String(cp.phase ?? ""),
          lastCompletedPage: cp.lastCompletedPage ?? 0,
          totalPages: cp.totalPages ?? 0,
          totalAtSource: cp.totalAtSource ?? 0,
          updatedAt: cp.updatedAt instanceof Date ? cp.updatedAt.toISOString() : String(cp.updatedAt ?? ""),
          completedAt: cp.completedAt instanceof Date ? cp.completedAt.toISOString() : cp.completedAt ?? null,
        }
      : null;
    checkpointCache.set(listId, { at: Date.now(), value });
    return value;
  } catch {
    return hit ? hit.value : null;
  }
}

function envInt(name: string, def: number, min: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= min ? Math.floor(v) : def;
}

function nextCycleAt(listId: FourListId, refISO: string | null): string | null {
  if (!refISO) return null;
  const def = FOUR_LISTS[listId];
  const t = new Date(refISO).getTime();
  if (!Number.isFinite(t)) return null;
  return new Date(t + envInt(def.cycleIntervalEnv, def.cycleIntervalDefaultMin, 5) * 60_000).toISOString();
}

/** مرجع زمان «آخرین اجرا» برای برآورد چرخهٔ بعدی M1/M2/M3 = پایان آخرین چرخهٔ LCPP */
function lcppRefISO(): string | null {
  const s = readLcppStatus();
  return s.finishedAt ?? s.startedAt ?? null;
}

/**
 * نمای یکپارچهٔ چهار فهرست — ادغام SyncJobState (حقیقت اجرا) + lcpp-status.json
 * (فاز A/B) + JobLock (اجراهای زنده) + شمار رکورد (تازگی داده).
 * هر سه سطح UI فقط همین را می‌خوانند (یک حقیقت، سه نمایش).
 */
export async function readFourListsUnified(db: PrismaClient): Promise<FourListsUnifiedView> {
  const jobs = new JobStateService(db);
  const lcpp = readLcppStatus();
  const states = new Map<string, JobStateView>();
  for (const id of FOUR_LIST_IDS) {
    const st = await jobs.get(FOUR_LISTS[id].jobId).catch(() => null);
    if (st) states.set(FOUR_LISTS[id].jobId, st);
  }

  const lists = {} as Record<FourListId, FourListUnified>;
  let running = false;

  for (const id of FOUR_LIST_IDS) {
    const def = FOUR_LISTS[id];
    const st = states.get(def.jobId) ?? null;
    const detail = (st?.detail ?? null) as Record<string, unknown> | null;
    const source = (detail && (typeof detail.source === "string" ? detail.source : null)) as UpdateSource | null;
    const holder = await listLockHolder(db, id).catch(() => null);
    const lockHeldBy = holder && !holder.stale ? holder.instanceId : null;
    // DIR-ARM-CHAIN-V2 — گارد چسبیدن running: اگر وضعیت running است ولی نه قفلی
    // زنده در دست است و نه در ۲۰ دقیقهٔ اخیر به‌روز شده، یعنی اجرایی بی‌نگهبان
    // مانده (شاهد: list-m1 stage=enrich از ۰۴:۰۵ امروز که هرگز تمام نشد) —
    // نمایش صادقانه «failed» با علت کهنه‌شدن، نه «در حال بروزرسانی» ابدی.
    let staleRunning = false;
    if (st?.status === "running" && lockHeldBy === null) {
      const ageMs = st.updatedAt ? Date.now() - new Date(st.updatedAt).getTime() : Infinity;
      if (ageMs > 20 * 60_000) staleRunning = true;
    }
    const isRunning = (st?.status === "running" && !staleRunning) || lockHeldBy !== null;
    if (isRunning) running = true;

    lists[id] = {
      id,
      jobId: def.jobId,
      label: def.label,
      shortLabel: def.shortLabel,
      status: (staleRunning ? "failed" : (st?.status ?? "idle")) as SyncJobStatus,
      lcppPhase: def.lcppListId ? (lcpp.lists[def.lcppListId]?.phase ?? null) : null,
      progressPercent: st?.progressPercent ?? 0,
      source: source && source in SOURCE_LABELS ? source : null,
      sourceLabel: source && source in SOURCE_LABELS ? SOURCE_LABELS[source] : null,
      lastCompletedPage: st?.lastCompletedPage ?? 0,
      totalPages: st?.totalPages ?? 0,
      lastWritten: detail && typeof detail.lastWritten === "number" ? detail.lastWritten : null,
      updatedAt: st?.updatedAt ?? null,
      nextCycleAt: nextCycleAt(id, def.lcppListId ? lcppRefISO() : (st?.updatedAt ?? null)),
      rows: await countRows(db, id),
      enrich: await countEnrich(db, id),
      checkpoint: await readCheckpoint(id),
      lockHeldBy,
      stage: id === "m1" || id === "m2" ? await stageCoverage(db, id).catch(() => null) : null,
      detail: staleRunning
        ? { ...(detail ?? {}), error: "اجرای قبلی این فهرست بی‌نگهبان رها شد (فرایند اجراکننده از میان رفت) — چرخهٔ بعدی خودکار ادامه می‌دهد." }
        : detail,
    };
  }

  // DIR-SUPER-STRUCT-001 (بخش ج) — بستگی فهرست‌ها به رله (ضربان + مود):
  // قطعی رله یعنی چرخه‌های آینده ARM معلق می‌مانند — داشبورد باید بگوید.
  let relay: FourListsUnifiedView["relay"] = null;
  try {
    const cfg = relayConfigStatus();
    relay = { mode: cfg.mode, active: cfg.active, heartbeat: await relayHeartbeatSummary() };
  } catch {
    relay = null;
  }

  // DIR-SUPER-DEPT-001 (رابعاً/خامساً) — نوار وضعیت دپارتمان‌های جهات (کش ۳۰ث —
  // همان منبع حقیقت تنظیمات: dept-* + شمار رکورد/درخواست هر دپارتمان).
  let departments: FourListsUnifiedView["departments"] = [];
  try {
    const hit = departmentsCache.get("all");
    if (hit && Date.now() - hit.at < DEPARTMENTS_CACHE_MS) {
      departments = hit.value;
    } else {
      const { readJahatDepartmentsStatus } = await import("@/lib/integrations/jahat/sync");
      const views = await readJahatDepartmentsStatus(db);
      departments = views.map((v) => ({
        key: v.key,
        fa: v.fa,
        short: v.short,
        dialect: v.dialect,
        jobId: v.jobId,
        status: v.status,
        updatedAt: v.updatedAt,
        rows: v.rows,
        detail: v.detail,
      }));
      departmentsCache.set("all", { at: Date.now(), value: departments });
    }
  } catch {
    departments = [];
  }

  // DIR-MKT-KSH-GOLDEN200-20261227 (گام دوم · فوق پیشرفته هوشمند) — پوشش طلایی
  // به تفکیک دپارتمان (کش ۶۰ث) + آخرین نتیجهٔ ماژول‌های طلایی.
  let golden: FourListsUnifiedView["golden"] = null;
  try {
    golden = await buildGoldenCoverage(db);
  } catch {
    golden = null;
  }

  return { running: running || lcpp.running, lists, departments, relay, golden, lcpp };
}

/** DIR-SUPER-DEPT-001 — کش وضعیت دپارتمان‌ها (۳۰ث — پرس‌وجوی groupBy سبک اما هر ۱۰-۳۰ث UI) */
const departmentsCache = new Map<string, { at: number; value: FourListsUnifiedView["departments"] }>();
const DEPARTMENTS_CACHE_MS = 30_000;

/* ═════════════════════ DIR-MKT-KSH-GOLDEN200-20261227 (گام دوم) — پوشش طلایی ═════════════════════ */

/** دپارتمان‌های پوشش طلایی — برچسب کوتاه (عین tenants) */
const GOLDEN_DEPTS: Array<{ tenant: string; short: string }> = [
  { tenant: "melk-tabriz", short: "MTB" },
  { tenant: "kalanshahr", short: "KSH" },
  { tenant: "azarmelk", short: "AZM" },
  { tenant: "royalmelk", short: "RLM" },
  { tenant: "melketun", short: "MKT" },
  { tenant: "ashyaneh", short: "ASH" },
];

const goldenCache = new Map<string, { at: number; value: FourListsUnifiedView["golden"] }>();
const GOLDEN_CACHE_MS = 60_000;

type GoldenDeptCoverage = { dept: string; short: string; total: number; named: number; mobiled: number; pct: number };
type GoldenLastRun = { jobId: string; label: string; detail: string | null; at: string | null };

/** شمارش سبک پوشش طلایی — گروهی روی دیتای زنده (کش ۶۰ث)
 *  DIR-step2-GOLDEN300 (بهینه‌سازی فراجامع بخش بروزرسانی — سرعت): پیش از این
 *  بلوک ۲۷ کوئری متوالی می‌زد (۶ دپارتمان × ۳ + ۵ منبع M2 × ۳)؛ اکنون با دو
 *  پرس‌وجوی گروهی خام SQLite همهٔ اعداد در یک پاس استخراج می‌شود (۲۷ ← ۲) —
 *  همان اعداد، همان معنا، ~۱۳ برابر تعامل کمتر با DB. */
async function buildGoldenCoverage(db: PrismaClient): Promise<FourListsUnifiedView["golden"]> {
  const hit = goldenCache.get("all");
  if (hit && Date.now() - hit.at < GOLDEN_CACHE_MS) return hit.value;

  // M1 — ستون مالک (rawOwnerName + ownerMobile) به تفکیک دپارتمان — یک کوئری گروهی
  const m1: GoldenDeptCoverage[] = [];
  try {
    const rows = await db.$queryRawUnsafe(
      `SELECT tenantId AS tenant, COUNT(*) AS total, ` +
      `SUM(CASE WHEN rawOwnerName IS NOT NULL AND TRIM(rawOwnerName) <> '' THEN 1 ELSE 0 END) AS named, ` +
      `SUM(CASE WHEN ownerMobile IS NOT NULL AND TRIM(ownerMobile) <> '' THEN 1 ELSE 0 END) AS mobiled ` +
      `FROM PropertyRecord WHERE tenantId IN ('melk-tabriz','kalanshahr','azarmelk','royalmelk','melketun','ashyaneh') GROUP BY tenantId`,
    ).catch(() => [] as Array<{ tenant: string | null; total: number | bigint; named: number | bigint; mobiled: number | bigint }>);
    const byTenant = new Map<string, { total: number; named: number; mobiled: number }>();
    for (const r of rows as Array<{ tenant: string | null; total: number | bigint; named: number | bigint; mobiled: number | bigint }>) {
      if (!r.tenant) continue;
      byTenant.set(r.tenant, {
        total: Number(r.total), named: Number(r.named), mobiled: Number(r.mobiled),
      });
    }
    for (const d of GOLDEN_DEPTS) {
      const row = byTenant.get(d.tenant);
      if (!row) continue;
      const { total, named, mobiled: mob } = row;
      m1.push({ dept: d.tenant, short: d.short, total, named, mobiled: mob, pct: total > 0 ? Math.round((mob / total) * 100) : 0 });
    }
  } catch { /* پوشش طلایی بهترین-تلاش — هرگز بخش اصلی را نمی‌شکند */ }

  // M2 — ستون متقاضی (customerName + customerMobile) به تفکیک منبع — یک کوئری گروهی
  const m2: GoldenDeptCoverage[] = [];
  const M2_SOURCES: Array<{ source: string[]; short: string; dept: string }> = [
    { source: ["arm"], short: "MTB", dept: "melk-tabriz" },
    { source: ["kalanshahr"], short: "KSH", dept: "kalanshahr" },
    { source: ["azarmelk"], short: "AZM", dept: "azarmelk" },
    { source: ["royalmelk"], short: "RLM", dept: "royalmelk" },
    { source: ["melketun", "melketun-website-public"], short: "MKT", dept: "melketun" },
  ];
  try {
    const rows = await db.$queryRawUnsafe(
      `SELECT source, COUNT(*) AS total, ` +
      `SUM(CASE WHEN customerName IS NOT NULL AND TRIM(customerName) <> '' THEN 1 ELSE 0 END) AS named, ` +
      `SUM(CASE WHEN customerMobile IS NOT NULL AND TRIM(customerMobile) <> '' THEN 1 ELSE 0 END) AS mobiled ` +
      `FROM RequestRecord WHERE source IN ('arm','kalanshahr','azarmelk','royalmelk','melketun','melketun-website-public') GROUP BY source`,
    ).catch(() => [] as Array<{ source: string; total: number | bigint; named: number | bigint; mobiled: number | bigint }>);
    const bySource = new Map<string, { total: number; named: number; mobiled: number }>();
    for (const r of rows as Array<{ source: string; total: number | bigint; named: number | bigint; mobiled: number | bigint }>) {
      bySource.set(r.source, { total: Number(r.total), named: Number(r.named), mobiled: Number(r.mobiled) });
    }
    for (const d of M2_SOURCES) {
      const total = d.source.reduce((acc, s) => acc + (bySource.get(s)?.total ?? 0), 0);
      const named = d.source.reduce((acc, s) => acc + (bySource.get(s)?.named ?? 0), 0);
      const mob = d.source.reduce((acc, s) => acc + (bySource.get(s)?.mobiled ?? 0), 0);
      if (total > 0) m2.push({ dept: d.dept, short: d.short, total, named, mobiled: mob, pct: Math.round((mob / total) * 100) });
    }
  } catch { /* بهترین-تلاش */ }

  // آخرین اجراهای ماژول‌های طلایی — سوخت بینش هوشمند
  const lastRuns: GoldenLastRun[] = [];
  try {
    const jobs = new JobStateService(db);
    const GOLDEN_JOBS: Array<{ id: string; label: string }> = [
      { id: "mkt-owner-golden-join", label: "پیوند طلایی مالک MKT" },
      { id: "ash-owner-golden-join", label: "پیوند طلایی مالک ASH" },
      { id: "golden-contact-graph", label: "گراف تماس طلایی (دوسویه)" },
      { id: "applicant-area-triangulation-kalanshahr", label: "مثلث‌بندی متقاضی KSH" },
      { id: "applicant-area-triangulation-melketun", label: "مثلث‌بندی متقاضی MKT" },
    ];
    for (const j of GOLDEN_JOBS) {
      const st = await jobs.get(j.id).catch(() => null);
      if (!st) continue;
      const detail = (st.detail ?? null) as Record<string, unknown> | null;
      const stats = detail && typeof detail.stats === "object"
        ? (detail.stats as Record<string, unknown>)
        : null;
      const at = detail && typeof detail.finishedAt === "string" ? detail.finishedAt : null;
      lastRuns.push({
        jobId: j.id, label: j.label,
        detail: stats && typeof stats.detail === "string" ? stats.detail.slice(0, 300) : null,
        at,
      });
    }
  } catch { /* بهترین-تلاش */ }

  const value = { m1, m2, lastRuns } as FourListsUnifiedView["golden"];
  goldenCache.set("all", { at: Date.now(), value });
  return value;
}
