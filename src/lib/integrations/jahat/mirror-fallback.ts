/**
 * mirror-fallback.ts — آینهٔ پشتیبان و دسترس‌پذیری بالا (Mirror Redundancy & Fallback)
 * DIR-ETERNAL-RESILIENCE-PROTOCOL (فاز ۳ · حکم شورا — The High Availability Protocol)
 * ---------------------------------------------------------------------------
 * «۱. تمام داده‌های استخراج‌شده (آگهی‌ها، درخواست‌ها، کارشناسان) باید به عنوان یک
 *   «آینه داده» (Data Mirror) در دیتابیس محلی ملکا به‌روزرسانی و نگهداری شوند.
 *  ۲. در لایه Repository ملکا، یک مکانیزم Fallback هوشمند طراحی کن: اگر به هر
 *   دلیلی (مانند قطعی شبکه، تعمیرات سرور مبدا یا تغییرات دسترسی) ارتباط با
 *   سرویس‌های بیرونی برقرار نشد، سیستم به جای مواجهه با خطا یا توقف، به صورت
 *   خودکار داده‌های آخرین نسخه پشتیبان را از دیتابیس محلی می‌خواند و به کاربر
 *   نمایش می‌دهد.
 *  ۳. این کار تضمین می‌کند که داشبورد مالک همیشه زنده، فعال و دارای داده باشد،
 *   حتی در شرایطی که سرویس‌های مبدا در دسترس نباشند.»
 *
 * ساختار ملکا از پیش «آینهٔ داده» است: کاشی‌های چهارگانه از دیتابیس محلی
 * (PropertyRecord · RequestRecord · ExpertProfile) می‌خوانند — نه از مبدأ. این
 * ماژول همان معماری را «صریح» و «قابل‌تست» می‌کند:
 *   · readMirrorSnapshot — وضعیت آینهٔ داده (شمار رکورد × موجودیت × دپارتمان +
 *     آخرین نوشتن) — حقیقت خام برای گزارش/تست، بدون هیچ UI؛
 *   · withSourceFallback — Fallback هوشمند لایهٔ داده: تماس با مبدأ شکست خورد
 *     (شبکه/مهلت/۵xx/فیوز) → خطا نه، توقف نه — دادهٔ «آینهٔ محلی» عرضه می‌شود و
 *     خروجی با degraded=mirror نشان می‌یابد (صداقت قانون ۱۶)؛
 *   · برش‌های Worker (کاتالوگ/غنی‌سازی) با همین پوشش، وضعیت خود را در
 *     SyncJobState با degradedFromMirror ثبت می‌کنند — کاملاً خاموش.
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { MelkApiError, type MelkErrorCode } from "@/lib/melk-api/types";

/** نتیجهٔ یک اجرای پوشیده از withSourceFallback */
export interface SourceFallbackResult<T> {
  /** دادهٔ نهایی — یا از مبدأ یا از آینهٔ محلی */
  data: T;
  /** منبع دادهٔ نهایی: مبدأ زنده یا آینهٔ محلی (degraded) */
  from: "source" | "mirror";
  /** علت سقوط به آینه (کد خطای مبدأ) — فقط وقتی from=mirror */
  reason: string | null;
}

/** خطاهایی که «قطعی سرویس مبدا» شمرده می‌شوند (نه خطای منطق/احراز) */
const SOURCE_OUTAGE_CODES: ReadonlySet<MelkErrorCode> = new Set<MelkErrorCode>([
  "NETWORK_ERROR",
  "TIMEOUT",
  "SERVER_ERROR",
  "DB_DOWN",
  "CONNECTION_RESET",
  "ARM_OFFLINE",
  "CIRCUIT_COOLDOWN",
]);

/** آیا خطا «قطعی سرویس مبدا» است؟ (شبکه/مهلت/۵xx/فیوز — قابل-آینه) */
export function isSourceOutage(err: unknown): boolean {
  if (!(err instanceof MelkApiError)) {
    // خطای خام fetch/Abort (شبکه) هم قطعی است — TypeError/AbortError
    if (err instanceof Error && (err.name === "AbortError" || err.name === "TypeError" || err.name === "RelayOfflineError")) return true;
    return false;
  }
  return err.retryable || SOURCE_OUTAGE_CODES.has(err.code);
}

/**
 * Fallback هوشمند لایهٔ داده (بند ۲ فاز ۳):
 * «اگر ارتباط با سرویس بیرونی برقرار نشد، سیستم به جای خطا یا توقف، داده‌های
 *  آخرین نسخهٔ پشتیبان را از دیتابیس محلی می‌خواند و نمایش می‌دهد.»
 *   · source — تماس زندهٔ مبدأ (فetch/سینک/غنی‌سازی)؛
 *   · mirror — خواندن همان داده از آینهٔ محلی (DB ملکا)؛
 *   · خطای احراز/منطق (۴xx قطعی) سقوط به آینه نیست — صادقانه بالا می‌آید
 *     (قانون ۱۶: خطای احراز با آینهٔ کهنه پنهان نمی‌شود).
 */
export async function withSourceFallback<T>(
  source: () => Promise<T>,
  mirror: () => T | Promise<T>,
): Promise<SourceFallbackResult<T>> {
  try {
    return { data: await source(), from: "source", reason: null };
  } catch (err) {
    if (!isSourceOutage(err)) throw err; // قطعی نیست — خطای واقعی، صادقانه
    let data: T;
    try {
      data = await Promise.resolve(mirror());
    } catch {
      throw err; // آینهٔ محلی هم ناخوانا بود — همان خطای مبدأ صادقانه بالا می‌آید
    }
    const reason = err instanceof MelkApiError ? err.code : err instanceof Error ? err.name : "UNKNOWN";
    return { data, from: "mirror", reason };
  }
}

/** سطر وضعیت آینهٔ داده برای یک (موجودیت × دپارتمان) */
export interface MirrorSnapshotRow {
  entity: "listings" | "requests" | "experts";
  tenantId: string;
  count: number;
  /** آخرین نوشتن روی آینه (ISO) — null = هنوز نوشته نشده */
  lastWriteAt: string | null;
}

/** نمای وضعیت آینهٔ داده (بند ۱ فاز ۳ — نگهداری و به‌روزرسانی آینه) */
export interface MirrorSnapshot {
  rows: MirrorSnapshotRow[];
  totals: { listings: number; requests: number; experts: number };
  capturedAt: string;
}

/**
 * خواندن وضعیت «آینهٔ داده» — شمار رکورد هر موجودیت به تفکیک دپارتمان +
 * آخرین زمان نوشتن. کاملاً خاموش (بدون UI) — حقیقت خام برای گاردهای تست،
 * وضعیت Worker و گزارش تداوم. منبع یگانهٔ tenant ها: tenants.ts.
 */
export async function readMirrorSnapshot(dbParam: PrismaClient | null): Promise<MirrorSnapshot> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const { TENANT_DB_VALUES } = await import("@/lib/tenants");
  const tenantValues: string[] = Object.values(TENANT_DB_VALUES);
  const rows: MirrorSnapshotRow[] = [];
  const totals = { listings: 0, requests: 0, experts: 0 };
  try {
    const [props, reqs, experts] = await Promise.all([
      db.propertyRecord.groupBy({ by: ["tenantId"], where: { tenantId: { in: tenantValues } }, _count: { _all: true } }),
      db.requestRecord.groupBy({ by: ["tenantId"], where: { tenantId: { in: tenantValues } }, _count: { _all: true } }),
      db.expertProfile.groupBy({ by: ["tenantId"], where: { tenantId: { in: tenantValues } }, _count: { _all: true } }),
    ]);
    for (const g of props) {
      rows.push({ entity: "listings", tenantId: g.tenantId ?? "", count: g._count._all, lastWriteAt: null });
      totals.listings += g._count._all;
    }
    for (const g of reqs) {
      rows.push({ entity: "requests", tenantId: g.tenantId ?? "", count: g._count._all, lastWriteAt: null });
      totals.requests += g._count._all;
    }
    for (const g of experts) {
      rows.push({ entity: "experts", tenantId: g.tenantId ?? "", count: g._count._all, lastWriteAt: null });
      totals.experts += g._count._all;
    }
    // آخرین نوشتن هر موجودیت (سبک: یک ردیف newest per model — ستون‌های تاریخ موجود)
    try {
      const lastListing = await db.propertyRecord.findMany({ select: { updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 });
      const lastRequest = await db.requestRecord.findMany({ select: { updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 });
      const lastExpert = await db.expertProfile.findMany({ select: { syncedAt: true }, orderBy: { syncedAt: "desc" }, take: 1 });
      const stamp = (v: Date | null | undefined) => (v instanceof Date ? v.toISOString() : null);
      const listingAt = stamp(lastListing[0]?.updatedAt);
      const requestAt = stamp(lastRequest[0]?.updatedAt);
      const expertAt = stamp(lastExpert[0]?.syncedAt);
      for (const r of rows) {
        if (r.entity === "listings") r.lastWriteAt = listingAt;
        if (r.entity === "requests") r.lastWriteAt = requestAt;
        if (r.entity === "experts") r.lastWriteAt = expertAt;
      }
    } catch {
      /* آخرین نوشتن بهترین-تلاش — شمارنده‌ها معتبرند */
    }
  } catch {
    /* DB ناخوانا — تهی صادقانه (فراخواننده تصمیم می‌گیرد) */
  }
  return { rows, totals, capturedAt: new Date().toISOString() };
}
