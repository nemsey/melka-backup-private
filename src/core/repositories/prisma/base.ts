/**
 * پایه مشترک پیاده‌سازی‌های Prisma — PHASE 2 (P2-01)
 * ------------------------------------------------------
 * اصول:
 *  ۱) تنها لایه‌ای که db (PrismaClient) را لمس می‌کند.
 *  ۲) نمونه PrismaClient تزریق‌پذیر است — تست‌ها پایگاه ایزوله
 *     (db/test-repository.db طبق E.3) تزریق می‌کنند؛ پیش‌فرض = db تولید.
 *  ۳) خواندن‌ها ردیف Prisma را عیناً برمی‌گردانند ( typing ساختاری با DTO) —
 *     بدون نگاشت runtime ⇒ خروجی JSON روت‌ها بایت‌به‌بایت یکسان می‌ماند.
 */
import { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";

/** نوع سازنده با تزریق کلاینت اختیاری */
export interface PrismaRepoDeps {
  client?: PrismaClient;
}

/** کلاینت پیش‌فرض (تولید) یا تزریقی (تست) */
export function resolveClient(deps?: PrismaRepoDeps): PrismaClient {
  return deps?.client ?? db;
}

// ==========================================================================
// P6.5-03 — ابزارهای مشترک نوشتار انبوه (Bulk Import)
// ==========================================================================

/** آمار یک دسته نوشتار انبوه — عین قرارداد interfaces/bulk-write.repository.ts */
export interface BulkWriteStats {
  created: number;
  updated: number;
  duplicates: number;
  errors: number;
}

/** هم‌ارزی مقدار با حمایت Date (مقایسه زمانی، نه مرجعی) */
export function sameBulkValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Date || b instanceof Date) return false;
  return a === b;
}

/**
 * P6.5-04-e-v2 — فیلدهای مهر provenance/حسابرسی: همیشه به‌روز می‌شوند اما
 * «تغییر محتوایی» حساب نمی‌شوند (عین syncedAt/sourceRunId — §۲.۴ طراحی؛
 * وگرنه هر اجرای مجدد idempotent به‌عنوان update شمرده می‌شد).
 */
const PROVENANCE_FIELDS = new Set([
  "syncedAt",
  "sourceRunId",
  "extractedAt",
  "extractionBatchId",
  "normalizationVersion",
  "rawSourceVersion",
]);

/**
 * §۲.۴ طراحی — merge non-null: کلیدهای تهی/undefined از update-payload حذف می‌شوند
 * تا مقدار موجود بازنویسی نشود («جدیدترین داده غیرتهی برنده»).
 */
export function mergeNonNullUpdate(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

// ==========================================================================
// CONSTITUTION-2.1 · قانون ۱۹ — حاکمیت اراده کارشناس (برنده در تصادم)
// ==========================================================================

/**
 * فیلدهای کتاب‌حساب حاکمیتی قانون ۱۹ — نه در «تغییر محتوایی» شمرده می‌شوند و نه
 * دادهٔ کهنه می‌تواند آن‌ها را بازنویسی کند (عین PROVENANCE_FIELDS + مهرهای قانون ۱۹).
 */
const GOVERNANCE_FIELDS = new Set([
  ...PROVENANCE_FIELDS,
  "lastSyncedAt",
  "lastSyncedValue",
  "lastModifiedBy",
  "lastModifiedAt",
  "fieldChanges",
]);

/** یک مدخل ثبت‌شده در ستون fieldChanges (عین قرارداد PN-050 + قانون ۱۹/شرط ۳) */
export interface FieldChangeEntry {
  field: string;
  from: unknown;
  to: unknown;
  kind: string;
  source: "expert_update";
  confidence: number;
  at: string;
  runId: string;
}

/** نتیجهٔ دروازهٔ قانون ۱۹ برای یک ردیف هم‌زمان با رکورد موجود */
export interface Law19Gate {
  /** true = بازنویسی معتبر مجاز (شرط ۲) */
  authoritative: boolean;
  /** true = updated_at مبدا اکیداً جدیدتر است → ثبت fieldChanges (شرط ۳) */
  expertUpdate: boolean;
  /** updated_at ردیف مبدا (ملک تبریز) */
  sourceUpdatedAt: Date | null;
  /** last_synced_at رکورد موجود (ملکا) */
  lastSyncedAt: Date | null;
}

/**
 * پیکربندی دروازهٔ قانون ۱۹ برای runBulkUpsert (فقط کاتالوگ‌های ARM فعالش می‌کنند؛
 * غنی‌سازی/ملکتون که armUpdatedAt ندارند عین رفتار پیشین می‌مانند — سکوت = میراث).
 */
export interface AuthorityConfig<TInput> {
  /** استخراج updated_at ردیف مبدا — تنها منبع آن mapArm*ListRow است (armUpdatedAt) */
  rowTimestamp: (row: TInput) => Date | null;
}

/** سنجش دروازهٔ قانون ۱۹: updated_at(مبدا) در برابر last_synced_at(ملکا) */
function law19Gate(
  sourceUpdatedAt: Date | null,
  existing: Record<string, unknown>,
): Law19Gate {
  const lastRaw = existing["lastSyncedAt"];
  const lastSyncedAt =
    lastRaw instanceof Date ? lastRaw : null;
  // بدون سیگنال زمانی مبدا (غنی‌سازی/ملکتون) یا بدون مهر آبِ موجود (رکورد پیشین) →
  // رفتار میراثی (بازنویسی غیرتهی) — قانون ۱۹ فقط با سیگنال کامل داوری می‌کند.
  if (!sourceUpdatedAt || !lastSyncedAt) {
    return { authoritative: true, expertUpdate: false, sourceUpdatedAt, lastSyncedAt };
  }
  const newer = sourceUpdatedAt.getTime() > lastSyncedAt.getTime();
  return {
    authoritative: newer,
    expertUpdate: newer,
    sourceUpdatedAt,
    lastSyncedAt,
  };
}

/**
 * کتاب‌حساب قانون ۱۹ (شرط ۳) — وصله‌های provenance برای update-payload:
 *   · fieldChanges: الحاق مدخل‌های تازه به آرایهٔ JSON موجود (سقف ۱۰۰ — آخرین‌ها می‌مانند)
 *   · lastSyncedValue: نقشهٔ فیلد → {value, source, confidence, at}
 *   · lastSyncedAt/lastModifiedAt/lastModifiedBy: مهرهای سطح رکورد
 * هر شکستِ JSON موجود = صادقانه از نو (آرایهٔ تازه) — حسابرسی هرگز سینک را نمی‌شکند.
 */
export function expertUpdateBookkeeping(
  existing: Record<string, unknown>,
  changes: Array<{ field: string; from: unknown; to: unknown }>,
  sourceUpdatedAt: Date,
  sourceRunId: string,
): Record<string, unknown> {
  const at = new Date().toISOString();
  const entries: FieldChangeEntry[] = changes.map((c) => ({
    field: c.field,
    from: c.from,
    to: c.to,
    kind: "expert_update",
    source: "expert_update",
    confidence: 1.0,
    at,
    runId: sourceRunId,
  }));

  let list: unknown[] = [];
  try {
    const raw = existing["fieldChanges"];
    if (typeof raw === "string" && raw.trim().startsWith("[")) {
      const parsed = JSON.parse(raw) as unknown[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {
    list = []; // JSON موجود خراب — صادقانه از نو
  }
  const merged = [...list, ...entries].slice(-100);

  let valueMap: Record<string, unknown> = {};
  try {
    const raw = existing["lastSyncedValue"];
    if (typeof raw === "string" && raw.trim().startsWith("{")) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") valueMap = parsed;
    }
  } catch {
    valueMap = {};
  }
  for (const c of changes) {
    valueMap[c.field] = { value: c.to, source: "expert_update", confidence: 1.0, at };
  }

  return {
    fieldChanges: JSON.stringify(merged),
    lastSyncedValue: JSON.stringify(valueMap),
    lastSyncedAt: sourceUpdatedAt,
    lastModifiedAt: new Date(),
    lastModifiedBy: "expert_update",
  };
}

/**
 * قلب الگوی upsertBulk مشترک همه مخازن:
 *  · رکورد جدید → create (با sourceRunId)
 *  · رکورد موجود → update با merge non-null + syncedAt/sourceRunId همیشه تازه
 *  · محتوای تغییرنیافته → duplicates (فقط فیلدهای حسابرسی جابه‌جا می‌شوند)
 *  · خطای رکورد منفرد → errors (دسته را نمی‌شکند — PARTIAL در سطح خط لوله)
 *
 * P6.5-10 — پارامتر touchSyncedAt: مدل‌هایی که ستون syncedAt ندارند
 * (مثل RequestRecord) باید false بدهند؛ پیش از این، مسیر update چنین
 * مخزن‌هایی همیشه با «Unknown argument syncedAt» خطا می‌خورد (کشف تست P6.5-10).
 */
export async function runBulkUpsert<TInput>(params: {
  rows: readonly TInput[];
  toData: (row: TInput) => Record<string, unknown>;
  findExisting: (row: TInput) => Promise<Record<string, unknown> | null>;
  createRow: (data: Record<string, unknown>) => Promise<unknown>;
  updateRow: (data: Record<string, unknown>) => Promise<unknown>;
  sourceRunId: string;
  /** پیش‌فرض true — فقط برای مدل‌های دارای ستون syncedAt */
  touchSyncedAt?: boolean;
  /** CONSTITUTION-2.1 · قانون ۱۹ — دروازهٔ برنده در تصادم (آگهی/درخواست ARM) */
  authority?: AuthorityConfig<TInput>;
}): Promise<BulkWriteStats & { expertUpdates?: number; staleRejected?: number }> {
  const stats: BulkWriteStats & { expertUpdates?: number; staleRejected?: number } = {
    created: 0, updated: 0, duplicates: 0, errors: 0, expertUpdates: 0, staleRejected: 0,
  };
  const touchSyncedAt = params.touchSyncedAt !== false;
  for (const row of params.rows) {
    try {
      const mapped = params.toData(row);
      const existing = await params.findExisting(row);
      if (!existing) {
        const createData: Record<string, unknown> = { ...mapped, sourceRunId: params.sourceRunId };
        // قانون ۱۹ — مهر آبِ سینک از تولد رکورد: lastSyncedAt = updated_at مبدا
        if (params.authority) {
          const srcTs = params.authority.rowTimestamp(row);
          if (srcTs) createData.lastSyncedAt = srcTs;
        }
        await params.createRow(createData);
        stats.created += 1;
      } else {
        const payload = mergeNonNullUpdate(mapped);
        // ─── قانون ۱۹ · دروازهٔ برنده در تصادم (CONSTITUTION-2.1 · شرط ۱/۲/۳) ───
        const gate = params.authority
          ? law19Gate(params.authority.rowTimestamp(row), existing)
          : null;
        if (gate && !gate.authoritative) {
          // دادهٔ کهنه/تکراری مبدا (updated_at ≤ last_synced_at) — «داده مقدس» محافظت
          // می‌شود: فقط جای‌خالی پر می‌شود؛ فیلد پرِ متفاوت رد (ردِ صادقانه در آمار).
          for (const k of Object.keys(payload)) {
            if (GOVERNANCE_FIELDS.has(k) || k === "id" || k === "propertyCode" || k === "requestCode") continue;
            const incoming = payload[k];
            if (incoming !== undefined && existing[k] != null && !sameBulkValue(existing[k], incoming)) {
              delete payload[k];
              stats.staleRejected = (stats.staleRejected ?? 0) + 1;
            }
          }
        }
        // آیا محتوای معنوی تغییر کرده؟ (id + فیلدهای حسابرسی/provenance/حاکمیتی مستثنی‌اند)
        const changed = Object.entries(payload).some(
          ([k, v]) => !GOVERNANCE_FIELDS.has(k) && k !== "id" && !sameBulkValue(existing[k], v),
        );
        if (gate?.expertUpdate && changed) {
          // شرط ۳ — ثبت تغییرات پذیرفته‌شده در fieldChanges با source="expert_update"
          // و confidence=1.0 (+ مهرهای lastSyncedAt/lastModifiedAt/lastModifiedBy).
          // فیلد timestampKey (آینهٔ updated_at مبدا) provenance است نه محتوا — مهر
          // lastSyncedAt خودش آن را ثبت می‌کند؛ از فهرست تغییرات مستثنی می‌ماند.
          const diffs: Array<{ field: string; from: unknown; to: unknown }> = [];
          for (const [k, v] of Object.entries(payload)) {
            if (GOVERNANCE_FIELDS.has(k) || k === "id" || k === "propertyCode" || k === "requestCode") continue;
            if (k === "createdAt") continue;
            if (v !== undefined && existing[k] !== undefined && !sameBulkValue(existing[k], v)) {
              diffs.push({ field: k, from: existing[k], to: v });
            }
          }
          Object.assign(
            payload,
            expertUpdateBookkeeping(existing, diffs, gate.sourceUpdatedAt as Date, params.sourceRunId),
          );
          stats.expertUpdates = (stats.expertUpdates ?? 0) + 1;
        } else if (gate?.sourceUpdatedAt) {
          // بازنویسی معتبر بدون تغییر محتوا (دادهٔ یکسان) — فقط مهر آب پیش می‌رود
          payload.lastSyncedAt = gate.sourceUpdatedAt;
        }
        await params.updateRow({
          ...payload,
          ...(touchSyncedAt ? { syncedAt: new Date() } : {}),
          sourceRunId: params.sourceRunId,
        });
        if (changed) stats.updated += 1;
        else stats.duplicates += 1;
      }
    } catch {
      stats.errors += 1;
    }
  }
  return stats;
}
