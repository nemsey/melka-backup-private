/**
 * expert-updates.ts — کاشی «تغییرات» · فید بروزرسانی کارشناسان (CONSTITUTION-2.1 · قانون ۱۹)
 * ---------------------------------------------------------------------------
 * شرط ۳ دستور DIR-CONSTITUTION-2.1-SYNC: هر تغییر پذیرفته‌شده از ارادهٔ کارشناس
 * سامانهٔ مبدا (source="expert_update" · confidence=1.0 — ثبت‌شده در ستون fieldChanges
 * رکوردهای آگهی/درخواست) باید در کاشی «تغییرات» نمایش داده شود.
 *
 * منبع خوراک: PropertyRecord/RequestRecord با lastModifiedAt غیرتهی (ایندکس‌دار —
 * قانون ۱۴: هیچ کوئری بدون ایندکس) — جدیدترین ۲۰ رکورد + بازکردن JSON fieldChanges
 * فقط برای همان ۲۰ ردیف (Select Projection — صفر ستون اضافه).
 */

import { db } from "@/lib/db";

/** یک تغییر فیلد پذیرفته‌شده از کارشناس مبدا (مدخل fieldChanges) */
export interface ExpertFieldChange {
  field: string;
  from: unknown;
  to: unknown;
  kind: string;
  source: string;
  confidence: number;
  at: string;
  runId: string;
}

/** یک قلم فید کاشی: رکورد + تغییراتش */
export interface ExpertUpdateItem {
  entity: "listing" | "request";
  code: string;
  title: string | null;
  by: string | null;
  at: Date | null;
  changes: ExpertFieldChange[];
}

const LIMIT = 20;

/** بازکردن آرایهٔ JSON fieldChanges — تهی/خراب = [] (نمایش هرگز نمی‌شکند) */
function parseFieldChanges(raw: string | null | undefined): ExpertFieldChange[] {
  if (!raw || typeof raw !== "string" || !raw.trim().startsWith("[")) return [];
  try {
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is ExpertFieldChange =>
        !!e && typeof e === "object" && typeof (e as ExpertFieldChange).field === "string",
    );
  } catch {
    return [];
  }
}

/** فید بروزرسانی کارشناسان — جدیدترین ۲۰ رکورد دارای مهر قانون ۱۹ */
export async function expertUpdatesFeed(): Promise<ExpertUpdateItem[]> {
  const [listings, requests] = await Promise.all([
    db.propertyRecord
      .findMany({
        where: { lastModifiedBy: "expert_update", lastModifiedAt: { not: null } },
        orderBy: { lastModifiedAt: "desc" },
        take: LIMIT,
        select: { propertyCode: true, title: true, lastModifiedAt: true, lastModifiedBy: true, fieldChanges: true },
      })
      .catch(() => [] as Array<{ propertyCode: string; title: string | null; lastModifiedAt: Date | null; lastModifiedBy: string | null; fieldChanges: string | null }>),
    db.requestRecord
      .findMany({
        where: { lastModifiedBy: "expert_update", lastModifiedAt: { not: null } },
        orderBy: { lastModifiedAt: "desc" },
        take: LIMIT,
        select: { requestCode: true, title: true, lastModifiedAt: true, lastModifiedBy: true, fieldChanges: true },
      })
      .catch(() => [] as Array<{ requestCode: string; title: string | null; lastModifiedAt: Date | null; lastModifiedBy: string | null; fieldChanges: string | null }>),
  ]);

  const items: ExpertUpdateItem[] = [
    ...listings.map((l) => ({
      entity: "listing" as const,
      code: l.propertyCode,
      title: l.title ?? null,
      by: l.lastModifiedBy ?? null,
      at: l.lastModifiedAt ?? null,
      changes: parseFieldChanges(l.fieldChanges),
    })),
    ...requests.map((r) => ({
      entity: "request" as const,
      code: r.requestCode ?? "",
      title: r.title ?? null,
      by: r.lastModifiedBy ?? null,
      at: r.lastModifiedAt ?? null,
      changes: parseFieldChanges(r.fieldChanges),
    })),
  ]
    .filter((i) => i.code !== "")
    .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0))
    .slice(0, LIMIT);
  return items;
}
