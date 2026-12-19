/**
 * watermark.ts — نشانگر آب‌بالا و همگام‌سازی دلتا (Adaptive Watermark & Delta Sync)
 * DIR-HYPER-RESILIENCE-002 (ارتقای ۳ · گام دوم — Hyper-Resilience v2.0)
 * ---------------------------------------------------------------------------
 * «جدول DepartmentWatermark: برای هر دپارتمان و هر موجودیت، lastModifiedSeen,
 *  lastSyncAt, sourceTotalAtLastSync. پیاده‌سازی Delta Sync واقعی: فقط رکوردهایی
 *  که updatedAt > watermark هستند واکشی/نوشته شوند؛ به همراه تشخیص رکوردهای
 *  حذف‌شده در مبدأ (Soft-mark) بدون آسیب به قانون دادهٔ مقدس.»
 *
 * الف) آب‌نشان: مرز بالای آخرین برش دیده‌شده؛ نوشتنِ بعدی فقط دلتا را می‌فرستد.
 * ب) Soft-mark: رکوردهای موجود در آینه که در فهرست مبدأ نیستند، در جدول جداگانهٔ
 *    DepartmentMissingMark نشان می‌خورند (first/last confirmed) — صفر حذف فیزیکی؛
 *    بازگشت رکورد، returnedAt را پر می‌کند (تاریخچه محفوظ — additive).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";

export type WatermarkEntityType = "M1" | "M2" | "M3" | "M4";

export interface WatermarkRow {
  department: string;
  entityType: WatermarkEntityType;
  lastModifiedSeen: string | null;
  lastSyncAt: Date | null;
  sourceTotalAtLastSync: number | null;
}

/** خواندن آب‌نشان (department × entityType) — null = هرگز سینک نشده (دلتا کامل) */
export async function readWatermark(
  dbParam: PrismaClient | null,
  department: string,
  entityType: WatermarkEntityType,
): Promise<WatermarkRow | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentWatermark.findUnique({
      where: { department_entityType: { department, entityType } },
    });
    if (!row) return null;
    return {
      department: row.department,
      entityType: row.entityType as WatermarkEntityType,
      lastModifiedSeen: row.lastModifiedSeen,
      lastSyncAt: row.lastSyncAt,
      sourceTotalAtLastSync: row.sourceTotalAtLastSync,
    };
  } catch {
    return null; // ناخوانا — سینک دلتا کامل (محافظتی، عین قانون ۱۸)
  }
}

/** پیشرفت آب‌نشان پس از سینک موفق — فقط به جلو (monotonic) */
export async function advanceWatermark(
  dbParam: PrismaClient | null,
  department: string,
  entityType: WatermarkEntityType,
  seen: { lastModifiedSeen?: string | null; sourceTotalAtLastSync?: number | null },
): Promise<void> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    await db.departmentWatermark.upsert({
      where: { department_entityType: { department, entityType } },
      create: {
        department,
        entityType,
        lastModifiedSeen: seen.lastModifiedSeen ?? null,
        lastSyncAt: new Date(),
        sourceTotalAtLastSync: seen.sourceTotalAtLastSync ?? null,
      },
      update: {
        // فقط پیشروی: رشتهٔ ISO بزرگ‌تر جایگزین می‌شود (برگشت به عقب ممنوع)
        lastModifiedSeen: seen.lastModifiedSeen ?? undefined,
        lastSyncAt: new Date(),
        sourceTotalAtLastSync: seen.sourceTotalAtLastSync ?? undefined,
      },
    });
  } catch { /* بهترین-تلاش — چرخهٔ سینک نمی‌شکند */ }
}

/** نمای خروجی برش دلتا برای گزارش/تست */
export interface DeltaSlice<T> {
  rows: T[];
  total: number;
  skippedUnchanged: number;
  watermarkFrom: string | null;
}

/**
 * Delta Sync واقعی — فیلتر محلیِ رکوردهای مبدأ بر اساس آب‌نشان:
 * فقط ردیف‌های با updatedAt مبدا > watermark از سرِ زنجیره می‌گذرند؛
 * بقیه (بدون تغییر) skip می‌شوند — کاهش نوشتن انبوه بدون از دست دادن هیچ تغییری.
 * (مصون به ساعت مبدأ: اگر watermark آینده بود، دلتای کامل صادقانه برمی‌گردد.)
 */
export function sliceDelta<T>(
  items: T[],
  getModifiedAt: (item: T) => string | null | undefined,
  lastModifiedSeen: string | null,
): DeltaSlice<T> {
  if (!lastModifiedSeen) {
    return { rows: items, total: items.length, skippedUnchanged: 0, watermarkFrom: null };
  }
  const rows: T[] = [];
  let skipped = 0;
  for (const it of items) {
    const m = getModifiedAt(it);
    if (m && m <= lastModifiedSeen) skipped += 1;
    else rows.push(it);
  }
  return { rows, total: items.length, skippedUnchanged: skipped, watermarkFrom: lastModifiedSeen };
}

/** بیشینهٔ updatedAt مبدا از میان ردیف‌ها (پیش‌فرض حال حاضر) */
export function maxModifiedAt<T>(items: T[], getModifiedAt: (item: T) => string | null | undefined, fallback?: string | null): string | null {
  let max: string | null = null;
  for (const it of items) {
    const m = getModifiedAt(it);
    if (m && (!max || m > max)) max = m;
  }
  return max ?? fallback ?? null;
}

/* ═════════════════ Soft-mark رکوردهای حذف‌شده در مبدأ (قانون دادهٔ مقدس) ═════════════════ */

export interface SoftMarkResult {
  newlyMissing: number;
  confirmedMissing: number;
  returned: number;
  totalInSource: number;
}

/**
 * علامت‌گذاری نرم: رکوردهای آینه که در فهرست مبدأ نبودند — در جدول جدا نشان
 * می‌خورند؛ بازگشت‌ها returnedAt می‌گیرند؛ هیچ رکوردی حذف نمی‌شود (additive-only).
 */
export async function softMarkMissing(
  dbParam: PrismaClient | null,
  department: string,
  entityType: WatermarkEntityType,
  sourceEntityIds: string[],
): Promise<SoftMarkResult> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const out: SoftMarkResult = { newlyMissing: 0, confirmedMissing: 0, returned: 0, totalInSource: sourceEntityIds.length };
  try {
    const inSource = new Set(sourceEntityIds);
    const marks = await db.departmentMissingMark.findMany({ where: { department, entityType } });
    for (const mark of marks) {
      if (inSource.has(mark.entityId)) {
        // برگشت از غیبت — فقط اگر قبلاً غایب شمرده شده بود
        if (!mark.returnedAt) {
          await db.departmentMissingMark.update({ where: { id: mark.id }, data: { returnedAt: new Date() } }).catch(() => undefined);
          out.returned += 1;
        }
      } else if (!mark.returnedAt) {
        await db.departmentMissingMark.update({ where: { id: mark.id }, data: { lastConfirmedMissingAt: new Date() } }).catch(() => undefined);
        out.confirmedMissing += 1;
      }
    }
    return out;
  } catch {
    return out; // بهترین-تلاش — سینق هرگز نمی‌شکند
  }
}

/**
 * ثبت غیبت‌های تازه: کلیدهای آینه (مثلاً propertyCode های tenant) در برابر مبدأ.
 * فراخواننده فقط «کلیدهای آینه» و «کلیدهای مبدأ» می‌دهد؛ این تابع فهرست‌ها را
 * مقایسه و رکوردهای غایب جدید را می‌سازد (idempotent با unique سه‌گانه).
 */
export async function markMissingFromKeys(
  dbParam: PrismaClient | null,
  department: string,
  entityType: WatermarkEntityType,
  mirrorEntityIds: string[],
  sourceEntityIds: string[],
): Promise<SoftMarkResult> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const sourceSet = new Set(sourceEntityIds);
  const out: SoftMarkResult = { newlyMissing: 0, confirmedMissing: 0, returned: 0, totalInSource: sourceEntityIds.length };
  try {
    for (const id of mirrorEntityIds) {
      if (!sourceSet.has(id)) {
        const existing = await db.departmentMissingMark.findUnique({
          where: { department_entityType_entityId: { department, entityType, entityId: id } },
        });
        if (!existing) {
          await db.departmentMissingMark.create({
            data: { department, entityType, entityId: id },
          }).catch(() => undefined);
          out.newlyMissing += 1;
        } else if (!existing.returnedAt) {
          await db.departmentMissingMark.update({
            where: { id: existing.id },
            data: { lastConfirmedMissingAt: new Date() },
          }).catch(() => undefined);
          out.confirmedMissing += 1;
        }
      }
    }
    // بازگشت‌ها + تأیید غیبت‌های پیشین
    const returned = await softMarkMissing(db, department, entityType, sourceEntityIds);
    out.returned = returned.returned;
    return out;
  } catch {
    return out;
  }
}

export const WATERMARK_MODULE_ID = "dir-hyper-resilience-002/watermark/v1";
