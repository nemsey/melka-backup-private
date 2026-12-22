/**
 * موتور سینک دپارتمان‌های جهات — PN-087 (گام چهارم: اجرای استخراج داده‌ها)
 * ---------------------------------------------------------------------------
 * سه دپارتمان (کلانشهر/رویال‌ملک/آذرملک) → رکوردهای ملکا در همان کاشی‌های
 * M1 (آگهی · PropertyRecord) و M4 (کارشناسان · ExpertProfile) — ستون tenantId
 * دپارتمان را از مالک تبریز تفکیک می‌کند (ستون «دپارتمان» فهرست‌های چهارگانه).
 *
 * معماری (عین سه‌لایهٔ four-lists.ts — قفل · وضعیت · اجرا):
 *   · لایه ۱: withLock «update:dept:<key>» — صفر اجرای موازی روی یک دپارتمان
 *   · لایه ۲: SyncJobState «dept-<key>» — حقیقت یکپارچهٔ وضعیت برای تنظیمات/گزارش
 *   · لایه ۳: اجرا — این فایل تنها مسیر رسمی (چرخهٔ Worker · دکمهٔ تنظیمات · روت API)
 *
 * قانون اساسی 2.1 در سطح ردیف:
 *   · قانون ۱۹ (برنده در تصادم): updatedAt آگهی مبدا → دروازهٔ runBulkUpsert
 *     (authority.rowTimestamp) — بروزرسانی کارشناس دپارتمان معتبر بازنویسی می‌شود
 *     و در fieldChanges با source="expert_update"/confidence=1.0 ثبت می‌گردد.
 *   · قانون ۰۴ (داده مقدس): نوشتن انبوه از runBulkUpsert با merge non-null —
 *     Null هرگز مقدار پر را بازنویسی نمی‌کند.
 *
 * M2/M3 (درخواست/معاملات): اندپوینت‌های عمومی ندارند (گام دوم — شواهد زنده)؛
 * با اعتبارنامهٔ حساب مدیر هر دپارتمان در آینده از همین موتور فعال می‌شوند.
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { getPropertyRecordRepository } from "@/core/repositories";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES, TENANT_FA, TENANT_FA_FULL } from "@/lib/tenants";
import type { TenantKey } from "@/lib/tenants";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import { fetchAdvisorsV2, fetchEstateDetailV1, fetchEstateListV1, fetchEstateSearchPageV2 } from "./client";
import { adviserAvatarUrl, mapEstateV1DetailPatch, mapEstateV1ToProperty, mapEstateV2ToProperty, toNum } from "./mappers";
import type { JahatEstateV1, JahatEstateV2, JahatAdvisorRow } from "./client";
// DIR-HYPER-RESILIENCE-002 — چهار موتور تاب‌آوری زنجیرهٔ سینک:
// فيوز (Bulkhead) · دفتر کل هش‌خورده · آب‌نشان دلتا · نامهٔ مرده
import { runWithBulkhead } from "./circuit-breaker";
import { appendLedgerEntry } from "./sync-ledger";
import { advanceWatermark, markMissingFromKeys } from "./watermark";
import { enqueueDLQ } from "./dlq";

/** شمار ردیف عمق هر چرخه (آذرملک · estate/get) — پیش‌فرض ۳۵۰؛ -1 = نامحدود (بار نخست) */
export function deptDeepRowsCap(): number {
  const v = Number(process.env.MELK_DEPT_DEEP_ROWS);
  return Number.isFinite(v) ? (v < 0 ? Number.POSITIVE_INFINITY : Math.floor(v)) : 350;
}

/* ═══════════════════════════ شکل خروجی گزارش سینک ═══════════════════════════ */

export interface DeptListingsStats {
  sourceTotal: number;
  pages: number;
  created: number;
  updated: number;
  duplicates: number;
  errors: number;
  expertUpdates: number;
  staleRejected: number;
}

export interface DeptExpertsStats {
  advisorsAtSource: number;
  created: number;
  updated: number;
  duplicates: number;
  errors: number;
}

export interface DeptDeepStats {
  attempted: number;
  enriched: number;
  failed: number;
  remaining: number;
}

export interface DepartmentSyncStage {
  department: string;
  departmentFa: string;
  dialect: string;
  listings: DeptListingsStats | null;
  experts: DeptExpertsStats | null;
  deep: DeptDeepStats | null;
  durationMs: number;
  error: string | null;
  ran: boolean;
  reason?: string;
  /** DIR-HYPER-RESILIENCE-002 — وضعیت فيوز دپارتمان پس از این مرحله (شاهد خاموش) */
  circuit?: "CLOSED" | "OPEN" | "HALF_OPEN";
  /** آیا این مرحله به‌خاطر فيوز باز skip شد؟ (بدون خطا — جداسازی سالم) */
  circuitSkipped?: boolean;
  /** آیا شکست این دپارتمان در صف نامه‌های مرده رفت تا reconciler بازپخش کند؟ */
  dlqEnqueued?: boolean;
}

/** شناسهٔ SyncJobState هر دپارتمان — منبع یگانه (jobId) */
export function deptJobId(key: string): string {
  return `dept-${key}`;
}

/* ═══════════════════════════ ۱) واکشی آگهی‌های دپارتمان (M1) ═══════════════════════════ */

/** v2 — همهٔ صفحات estate/search (limit ≤ 48 — کشف زندهٔ API) */
async function fetchAllEstatesV2(dept: JahatDepartment): Promise<{ items: JahatEstateV2[]; pages: number; total: number }> {
  const items: JahatEstateV2[] = [];
  let page = 1;
  let totalPages = 1;
  let total = 0;
  // سقف محافظ ۶۰ صفحه (~۲۸۸۰ آگهی) — بیش از آن نشت داده نیست، گارد ایمنی است
  do {
    const res = await fetchEstateSearchPageV2(dept, page, 48);
    if (page === 1) {
      total = res.total;
      totalPages = Math.max(1, res.totalPages);
    }
    items.push(...res.items.filter((e) => e && typeof e === "object" && e.id));
    page += 1;
  } while (page <= Math.min(totalPages, 60));
  return { items, pages: Math.min(totalPages, 60), total };
}

/** v1 — فهرست کامل آذرملک با برش صفحه‌ای ۵۰۰تایی (سازگار با صفحه‌بندی API) */
async function fetchAllEstatesV1(dept: JahatDepartment): Promise<{ items: JahatEstateV1[]; pages: number; total: number }> {
  const items: JahatEstateV1[] = [];
  let page = 1;
  let pages = 1;
  // سقف محافظ ۱۲ برش (۶۰۰۰) — گارد ایمنی سرور
  do {
    const chunk = await fetchEstateListV1(dept, page, 500);
    if (chunk.length === 0) break;
    items.push(...chunk.filter((e) => e && typeof e === "object" && e.id));
    pages = page;
    page += 1;
  } while (items.length % 500 === 0 && page <= 12);
  return { items, pages, total: items.length };
}

/* ═══════════════════════════ ۲) سینک آگهی‌ها (M1 · PropertyRecord) ═══════════════════════════ */

async function syncListings(
  dept: JahatDepartment,
  sourceRunId: string,
): Promise<{
  stats: DeptListingsStats;
  estatesV2: JahatEstateV2[];
  /** DIR-HYPER-RESILIENCE-002 — شناسه‌های طبیعی مبدأ برای Soft-mark */
  sourceIds: string[];
}> {
  const repo = getPropertyRecordRepository();
  const fetched =
    dept.dialect === "v2-public"
      ? await fetchAllEstatesV2(dept)
      : await fetchAllEstatesV1(dept);

  // نگاشت به ردیف‌های bulk — v2 و v1 مپرهای خودشان را دارند
  const rows =
    dept.dialect === "v2-public"
      ? (fetched.items as JahatEstateV2[]).map((e) => mapEstateV2ToProperty(dept, e))
      : (fetched.items as JahatEstateV1[]).map((e) => mapEstateV1ToProperty(dept, e));

  // PN-087 — provenance هر ردیف: دستهٔ استخراج + زمان استخراج + برچسب اتمی
  // (v2 دادهٔ کامل از همان search دارد → ALL_DONE؛ v1 فاز A است → P0_DONE، عمق به ALL_DONE ارتقا می‌دهد)
  const extractedAt = new Date();
  const stamped = rows.map((r) => ({
    ...r,
    extractedAt,
    extractionBatchId: sourceRunId,
    ...(dept.dialect === "v2-public" ? { syncStage: "ALL_DONE" as const } : { syncStage: "P0_DONE" as const }),
  }));

  // نوشتن انبوه با دروازهٔ قانون ۱۹ (authority = updatedAt مبدا)
  const written = await repo.upsertBulk(stamped, { sourceRunId });
  return {
    stats: {
      sourceTotal: fetched.total,
      pages: fetched.pages,
      created: written.created,
      updated: written.updated,
      duplicates: written.duplicates,
      errors: written.errors,
      expertUpdates: (written as DeptListingsStats & { expertUpdates?: number }).expertUpdates ?? 0,
      staleRejected: (written as DeptListingsStats & { staleRejected?: number }).staleRejected ?? 0,
    },
    // آگهی‌های خام v2 — هویت کارشناسان (advisers) از همین‌جا بدون واکشی مجدد
    estatesV2: dept.dialect === "v2-public" ? (fetched.items as JahatEstateV2[]) : [],
    // DIR-HYPER-RESILIENCE-002 — کلیدهای مبدأ در همان دامنهٔ کلید آینه (propertyCode
    // = codePrefix + estateCode) — مقایسهٔ نرم غیبت‌ها فقط با کلیدهای هم‌دامنه درست است
    sourceIds: stamped.map((r) => String(r.propertyCode)),
  };
}

/* ═══════════════════════════ ۳) سینک کارشناسان (M4 · ExpertProfile) ═══════════════════════════ */

/** رکورد کارشناس دپارتمان برای upsert (id پایدار = UUID مشاور یا phone) */
interface DeptExpertRow {
  id: string;
  personnelCode: string;
  fullName: string | null;
  mobile: string | null;
  avatar: string | null;
  saleCount: number | null;
  rentCount: number | null;
  bio: string | null;
}

/** v2 — کارشناسان = advisers رکوردهای آگهی (هویت + تلفن) ⊕ شمار فایل‌های /advisor (به کد) */
function collectExpertsV2(dept: JahatDepartment, estates: JahatEstateV2[], advisors: JahatAdvisorRow[]): DeptExpertRow[] {
  // هویت‌ها از آگهی‌ها (id یکتا + userCode + نام + موبایل)
  const byId = new Map<string, DeptExpertRow>();
  for (const e of estates) {
    for (const adv of e.advisers ?? []) {
      const fullName = [adv.firstName ?? "", adv.lastName ?? ""].join(" ").trim() || null;
      const phone = adv.phoneNumber ?? null;
      const id = adv.id ?? phone ?? `adv-${adv.userCode ?? fullName}`;
      if (!id) continue;
      if (!byId.has(String(id))) {
        byId.set(String(id), {
          id: String(id),
          personnelCode: `${dept.codePrefix}${adv.userCode ?? ""}`.replace(/-$/, "") || `${dept.codePrefix}adv`,
          fullName,
          mobile: phone,
          avatar: adviserAvatarUrl(adv.avatar),
          saleCount: null,
          rentCount: null,
          bio: null,
        });
      }
    }
  }
  // شمارش‌ها از اندپوینت advisor (کلید = code)
  const byCode = new Map<string, JahatAdvisorRow>();
  for (const a of advisors) if (a.code !== undefined && a.code !== null) byCode.set(String(a.code), a);
  for (const row of byId.values()) {
    const bare = row.personnelCode.replace(dept.codePrefix, "");
    const a = byCode.get(bare);
    if (a) {
      row.saleCount = ((toNum(a.files?.FOR_SALE ?? 0) ?? 0) + (toNum(a.files?.PRE_SALE ?? 0) ?? 0)) || 0;
      row.rentCount = (toNum(a.files?.FOR_RENT ?? 0) ?? 0) || 0;
      if (row.fullName === null) row.fullName = [a.firstName ?? "", a.lastName ?? ""].join(" ").trim() || null;
      if (row.mobile === null) row.mobile = a.phoneNumber ?? null;
      if (row.avatar === null) row.avatar = adviserAvatarUrl(a.avatar);
      if (!row.bio) row.bio = a.bio ?? null;
    }
  }
  // مشاورانی که فقط در /advisor هستند و آگهی فعلی ندارند — عین ثبات فهرست
  for (const [code, a] of byCode) {
    const wantCode = `${dept.codePrefix}${code}`;
    if (![...byId.values()].some((r) => r.personnelCode === wantCode)) {
      byId.set(`adv-code-${code}`, {
        id: `adv-code-${code}`,
        personnelCode: wantCode,
        fullName: [a.firstName ?? "", a.lastName ?? ""].join(" ").trim() || null,
        mobile: a.phoneNumber ?? null,
        avatar: adviserAvatarUrl(a.avatar),
        saleCount: ((toNum(a.files?.FOR_SALE ?? 0) ?? 0) + (toNum(a.files?.PRE_SALE ?? 0) ?? 0)) || 0,
        rentCount: (toNum(a.files?.FOR_RENT ?? 0) ?? 0) || 0,
        bio: a.bio ?? null,
      });
    }
  }
  return [...byId.values()];
}

/** v1 (آذرملک) — کارشناسان از جزئیات عمق (adviser هر آگهی) با شمارش دسته‌ای */
function collectExpertsV1(
  dept: JahatDepartment,
  details: Map<string, { phone: string; name: string; avatar: string | null; dealType: string | null }>,
): DeptExpertRow[] {
  const saleByPhone = new Map<string, number>();
  const rentByPhone = new Map<string, number>();
  const metaByPhone = new Map<string, { name: string; avatar: string | null }>();
  for (const d of details.values()) {
    if (!d.phone) continue;
    if (!metaByPhone.has(d.phone)) metaByPhone.set(d.phone, { name: d.name || d.phone, avatar: d.avatar ?? null });
    if (d.dealType === "FOR_RENT") rentByPhone.set(d.phone, (rentByPhone.get(d.phone) ?? 0) + 1);
    else saleByPhone.set(d.phone, (saleByPhone.get(d.phone) ?? 0) + 1);
  }
  return [...metaByPhone.entries()].map(([phone, meta]) => ({
    id: `${dept.codePrefix}adv-${phone}`,
    personnelCode: `${dept.codePrefix}adv-${phone}`,
    fullName: meta.name || null,
    mobile: phone,
    avatar: meta.avatar,
    saleCount: saleByPhone.get(phone) ?? 0,
    rentCount: rentByPhone.get(phone) ?? 0,
    bio: null,
  }));
}

/** upsert کارشناس دپارتمان — additive non-null (قانون داده مقدس؛ منبع فاقد updated_at = دروازه ۱۹ خاموش) */
async function upsertExpertRows(
  db: PrismaClient,
  dept: JahatDepartment,
  rows: DeptExpertRow[],
  sourceRunId: string,
): Promise<DeptExpertsStats> {
  const stats = { advisorsAtSource: rows.length, created: 0, updated: 0, duplicates: 0, errors: 0 };
  for (const r of rows) {
    try {
      const existing = await db.expertProfile.findUnique({ where: { id: r.id } });
      const base = {
        personnelCode: r.personnelCode,
        fullName: r.fullName,
        mobile: r.mobile,
        roleTitle: "مشاور املاک",
        businessTitle: dept.fa,
        active: true,
        saleCount: r.saleCount ?? 0,
        rentCount: r.rentCount ?? 0,
        syncedAt: new Date(),
      };
      if (!existing) {
        await db.expertProfile.create({
          data: {
            id: r.id,
            tenantId: TENANT_DB_VALUES[dept.key],
            ...base,
            rawRegistryJson: JSON.stringify({ ...r, department: dept.key, source: "jahat" }),
          },
        });
        stats.created += 1;
      } else {
        // ادغام non-null — مقادیر پرِ موجود (سمت PM/تولید) هرگز پاک نمی‌شوند
        const patch = mergeNonNullUpdate(base);
        const changed = Object.entries(patch).some(([k, v]) => !Object.is(existing[k as keyof typeof existing], v));
        await db.expertProfile.update({ where: { id: r.id }, data: patch as never });
        if (changed) stats.updated += 1;
        else stats.duplicates += 1;
      }
      void sourceRunId;
    } catch {
      stats.errors += 1;
    }
  }
  return stats;
}

/* ═══════════════════════════ ۴) غنی‌سازی عمق آذرملک (لایه ۲) ═══════════════════════════ */

/** جزئیات آگهی‌های فاقد عمق (اولویت: جدیدترین) → وصلهٔ غیرتهی + کارشناس + مهر قانون ۱۹
 * PN-087 — عمق آذرملک دسته‌ای-موازی (۴ همزمان + مکث ۲۰۰ms بین دسته‌ها — مؤدب به API عمومی؛ ۲۲۱۴ رکورد ≈ ۱۰ دقیقه) */
async function syncAzarmelkDeep(
  db: PrismaClient,
  dept: JahatDepartment,
  cap: number,
): Promise<{ deep: DeptDeepStats; experts: Map<string, { phone: string; name: string; avatar: string | null; dealType: string | null }> }> {
  const pending = await db.propertyRecord.findMany({
    where: { tenantId: TENANT_DB_VALUES[dept.key] },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: cap,
    select: { id: true },
  });
  const remaining = await db.propertyRecord.count({ where: { tenantId: TENANT_DB_VALUES[dept.key] } });
  const advisers = new Map<string, { phone: string; name: string; avatar: string | null; dealType: string | null }>();
  const out = { attempted: 0, enriched: 0, failed: 0, remaining };

  // دسته‌های ۴تایی — موازی درون دسته، ترتیبی میان دسته‌ها (Promise.allSettled)
  for (let i = 0; i < pending.length; i += 4) {
    const slice = pending.slice(i, i + 4);
    await Promise.allSettled(
      slice.map(async (p) => {
        out.attempted += 1;
        try {
          const detail = await fetchEstateDetailV1(dept, p.id);
          if (!detail) return;
          const { patch, adviserPhone, adviserName, dealType, updatedAt } = mapEstateV1DetailPatch(dept, detail);
          const clean = mergeNonNullUpdate(patch);
          if (Object.keys(clean).length > 0) {
            clean.syncStage = "ALL_DONE";
            const data: Record<string, unknown> = { ...clean };
            // قانون ۱۹ (شرط ۳-مانند): پذیرش با updated_at مبدا — مهر آب پیش می‌رود
            if (updatedAt) data.lastSyncedAt = updatedAt;
            await db.propertyRecord.update({ where: { id: p.id }, data: data as never });
            out.enriched += 1;
          }
          if (adviserPhone) {
            advisers.set(p.id, {
              phone: adviserPhone,
              name: adviserName ?? adviserPhone,
              avatar: adviserAvatarUrl(detail.adviser?.avatar),
              dealType: dealType ?? detail.category?.dealType ?? null,
            });
          }
        } catch {
          out.failed += 1; // خطای نرم — برش بعدی دوباره تلاش می‌کند
        }
      }),
    );
    // مؤدب به API عمومی آذرملک (هر فراخوانی ~۱ث) — مکث ۲۰۰ms میان دسته‌ها
    await new Promise((r) => setTimeout(r, 200));
  }
  return { deep: out, experts: advisers };
}

/* ═══════════════════════════ ۵) اجرای کامل یک دپارتمان (با قفل + وضعیت) ═══════════════════════════ */

export async function syncJahatDepartment(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "forced"; deepRows?: number } = {},
): Promise<DepartmentSyncStage> {
  const db = dbParam ?? defaultDb as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  const jobs = new JobStateService(db);
  const t0 = Date.now();
  const source = opts.source ?? "manual";
  if (!dept) {
    return {
      department: deptKey, departmentFa: deptKey, dialect: "-", listings: null, experts: null, deep: null,
      durationMs: 0, error: "دپارتمان شناخته نشد", ran: false, reason: "unknown-department",
    };
  }
  const res = await withLock(db, `update:dept:${dept.key}`, async () => {
    await jobs.upsert({
      jobId: deptJobId(dept.key),
      jobKind: "sync",
      status: "running",
      detail: { source, stage: "listings", at: new Date().toISOString() },
    }).catch(() => undefined);
    const sourceRunId = `dept-${dept.key}-${Date.now()}`;

    // ── الف) آگهی‌ها (M1) ──
    const { stats: listings, estatesV2, sourceIds: fetchedIds } = await syncListings(dept, sourceRunId);
    await jobs.upsert({
      jobId: deptJobId(dept.key), jobKind: "sync", status: "running",
      lastCompletedPage: 1, totalPages: 3,
      detail: { source, stage: "experts", listings: `${listings.created}+${listings.updated}/${listings.sourceTotal}`, at: new Date().toISOString() },
    }).catch(() => undefined);

    // ── ب) عمق آذرملک (لایه ۲) + کارشناسان از جزئیات ──
    let deep: DeptDeepStats | null = null;
    let v1Advisers = new Map<string, { phone: string; name: string; avatar: string | null; dealType: string | null }>();
    if (dept.dialect === "v1-client") {
      const cap = opts.deepRows !== undefined ? opts.deepRows : deptDeepRowsCap();
      const res1 = await syncAzarmelkDeep(db, dept, cap);
      deep = res1.deep;
      v1Advisers = res1.experts;
    }

    // ── ج) کارشناسان (M4) ──
    let experts: DeptExpertsStats | null = null;
    if (dept.dialect === "v2-public") {
      const advisors = await fetchAdvisorsV2(dept);
      const rows = collectExpertsV2(dept, estatesV2, advisors);
      experts = await upsertExpertRows(db, dept, rows, sourceRunId);
    } else {
      const rows = collectExpertsV1(dept, v1Advisers);
      experts = await upsertExpertRows(db, dept, rows, sourceRunId);
    }

    await jobs.upsert({
      jobId: deptJobId(dept.key), jobKind: "sync", status: "done",
      lastCompletedPage: 3, totalPages: 3,
      detail: {
        source, stage: "done", finishedAt: new Date().toISOString(),
        listings, experts, deep,
      },
    }).catch(() => undefined);

    // ── د) DIR-HYPER-RESILIENCE-002 — تثبیت زنجیرهٔ تاب‌آوری پس از سینک موفق ──
    // دفتر کل هش‌خورده (M1 + M4) + پیشرفت آب‌نشان + علامت نرم رکوردهای حذف‌شده در مبدأ
    try {
      const writtenRows = listings.created + listings.updated;
      await appendLedgerEntry(db, {
        department: dept.key,
        entityType: "M1",
        batchId: sourceRunId,
        rowsUpserted: writtenRows,
        rowsSkipped: listings.duplicates + listings.staleRejected,
        watermarkFrom: null,
        watermarkTo: new Date().toISOString(),
      });
      if (experts) {
        await appendLedgerEntry(db, {
          department: dept.key,
          entityType: "M4",
          batchId: sourceRunId,
          rowsUpserted: experts.created + experts.updated,
          rowsSkipped: experts.duplicates,
          watermarkTo: new Date().toISOString(),
        });
        await advanceWatermark(db, dept.key, "M4", { sourceTotalAtLastSync: experts.advisorsAtSource });
      }
      await advanceWatermark(db, dept.key, "M1", { sourceTotalAtLastSync: listings.sourceTotal });
      // Soft-mark: کلیدهای آینه در برابر فهرست مبدأ — صفر حذف فیزیکی (قانون دادهٔ مقدس)
      const mirrorCodes = await db.propertyRecord.findMany({
        where: { tenantId: TENANT_DB_VALUES[dept.key] },
        select: { propertyCode: true },
      }).then((rs) => rs.map((r) => r.propertyCode));
      const sourceIds = (fetchedIds as string[]);
      if (sourceIds.length > 0) {
        await markMissingFromKeys(db, dept.key, "M1", mirrorCodes, sourceIds);
      }
    } catch { /* تثبیت بهترین-تلاش — سینک موفق هرگز نمی‌شکند (قانون ۱۸) */ }

    return { listings, experts, deep } as { listings: DeptListingsStats; experts: DeptExpertsStats; deep: DeptDeepStats | null };
  }, { metadata: { department: dept.key, source } });

  if (!res.ran) {
    return {
      department: dept.key, departmentFa: dept.fa, dialect: dept.dialect, listings: null, experts: null, deep: null,
      durationMs: Date.now() - t0, error: null, ran: false, reason: res.reason ?? "held",
    };
  }
  const r = res.result as { listings: DeptListingsStats; experts: DeptExpertsStats; deep: DeptDeepStats | null };
  return {
    department: dept.key, departmentFa: dept.fa, dialect: dept.dialect,
    listings: r.listings, experts: r.experts, deep: r.deep,
    durationMs: Date.now() - t0, error: null, ran: true,
  };
}

/**
 * سینک هر سه دپارتمان — DIR-HYPER-RESILIENCE-002 (ارتقای ۱ · Bulkhead):
 * هر دپارتمان در زنجیرهٔ ایزولهٔ خودش با try/catch مستقل + فيوز + تایم‌اوت اختصاصی؛
 * «شکست یا حذف یک دپارتمان (MTB) هرگز حلقهٔ مرکزی Worker را متوقف نمی‌کند» —
 * شکست هر گره صادقانه در همان stage ثبت و در SyncDLQ صف می‌شود تا sync-reconciler
 * بازپخش کند؛ بقیهٔ دپارتمان‌ها همان چرخه، سالم سینک می‌شوند (صفر Cascade Failure).
 */
export async function syncAllJahatDepartments(
  db: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "forced"; deepRows?: number } = {},
): Promise<DepartmentSyncStage[]> {
  const database = (db ?? defaultDb) as unknown as PrismaClient;
  const out: DepartmentSyncStage[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    // فيوز دپارتمان — اگر باز باشد skip صادقانه (بدون خطا، بدون کند شدن چرخه)
    const bulk = await runWithBulkhead(
      database,
      key,
      () => syncJahatDepartment(database, key, opts),
      { timeoutMs: 20 * 60_000 }, // تایم‌اوت اختصاصی هر دپارتمان (AZM عمق‌دار طولانی‌تر)
    );
    if (bulk.skipped) {
      // فيوز باز — skip خاموش؛ دادهٔ تاریخی از آینه سرو می‌شود (تداوم بی‌وقفه)
      const dept = getJahatDepartment(key);
      out.push({
        department: key,
        departmentFa: dept?.fa ?? key,
        dialect: dept?.dialect ?? "-",
        listings: null, experts: null, deep: null,
        durationMs: bulk.durationMs,
        error: null, ran: false,
        reason: bulk.error ?? "circuit-open",
        circuit: bulk.circuit,
        circuitSkipped: true,
      });
      continue;
    }
    if (bulk.ok && bulk.data) {
      out.push({ ...bulk.data, circuit: bulk.circuit });
      continue;
    }
    // شکست ایزوله — stage خطادار + صف نامهٔ مرده؛ حلقه ادامه دارد
    await enqueueDLQ(database, {
      department: key,
      entityType: "M1",
      operation: "dept-sync",
      reason: bulk.error ?? "unknown",
      batchKey: `dept-${key}`,
    });
    const dept = getJahatDepartment(key);
    out.push({
      department: key,
      departmentFa: dept?.fa ?? key,
      dialect: dept?.dialect ?? "-",
      listings: null, experts: null, deep: null,
      durationMs: bulk.durationMs,
      error: bulk.error,
      ran: false,
      reason: "isolated-failure",
      circuit: bulk.circuit,
      dlqEnqueued: true,
    });
  }
  return out;
}

/* ═══════════════════════════ ۶) نمای وضعیت دپارتمان‌ها (تنظیمات/گزارش) ═══════════════════════════ */

export interface DepartmentStatusView {
  key: string;
  fa: string;
  /** DIR-SYNERGY-MASTER (اولاً) — اختصار نمایشی دپارتمان در بینش کاشی‌ها (KSH/RLM/AZM) */
  short: string;
  apiBase: string;
  website: string;
  dialect: string;
  jobId: string;
  status: string | null;
  updatedAt: string | null;
  detail: Record<string, unknown> | null;
  rows: { listings: number; experts: number; requests: number };
  extractable: { listings: boolean; experts: boolean; requests: boolean; transactions: boolean };
}

/** شمار رکورد + آخرین وضعیت سینک هر دپارتمان (بخش تنظیمات · گام ششم)
 *  DIR-SUPER-DEPT-001 (رابعاً/خامساً) — درخواست‌های ثبت‌شدهٔ هر دپارتمان در کاتالوگ
 *  (RequestRecord با tenantId دپارتمان) نیز شمرده می‌شوند — شمارش صادقانهٔ رکورد واقعی. */
export async function readJahatDepartmentsStatus(dbParam: PrismaClient | null): Promise<DepartmentStatusView[]> {
  const db = dbParam ?? defaultDb as unknown as PrismaClient;
  const jobs = new JobStateService(db);
  const [propCounts, expertCounts, requestCounts] = await Promise.all([
    db.propertyRecord.groupBy({ by: ["tenantId"], where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k as TenantKey]) } }, _count: { _all: true } }),
    db.expertProfile.groupBy({ by: ["tenantId"], where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k as TenantKey]) } }, _count: { _all: true } }),
    db.requestRecord.groupBy({ by: ["tenantId"], where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k as TenantKey]) } }, _count: { _all: true } }),
  ]);
  const propByTenant = new Map(propCounts.map((g) => [g.tenantId ?? "", g._count._all]));
  const expertByTenant = new Map(expertCounts.map((g) => [g.tenantId ?? "", g._count._all]));
  const requestByTenant = new Map(requestCounts.map((g) => [g.tenantId ?? "", g._count._all]));

  // DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول) — گرهٔ ملک تبریز هم ردیف
  // وضعیت اکوسیستم است: شمار رکورد واقعی (M1 آگهی · M2 درخواست · پرسنل PM) +
  // وضعیت سینک خودکار پس‌زمینه (SyncState خودِ سامانه ARM) — عین ردیف جهات‌ها.
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً — ریشه‌یابی اختلاف آمار کارشناسان):
  //   شمار «کارشناس» گرهٔ ملک تبریز پیش از این از جدول موازی ExpertRecord (آینهٔ کهنهٔ ARM ·
  //   ۳۲۲ ردیف) خوانده می‌شد در حالی که ردیف سه دپارتمان جهات و کاشی M4 از ExpertProfile
  //   می‌خوانند — دو منبع، دو عدد، یک برچسب = اختلاف ۳۲۲/۲۳۵. منبع یگانهٔ «پرسنل ثبت‌شده»
  //   از امروز ExpertProfile است (MTB=tenantId ملک تبریز) — جمع چهار ردیف = کل کاشی M4.
  const tabrizCounts = await Promise.all([
    db.propertyRecord.count({ where: { tenantId: TENANT_DB_VALUES.tabriz } }).catch(() => 0),
    db.expertProfile.count({ where: { tenantId: TENANT_DB_VALUES.tabriz } }).catch(() => 0),
    db.requestRecord.count({ where: { tenantId: TENANT_DB_VALUES.tabriz } }).catch(() => 0),
    db.syncState.findUnique({ where: { id: "singleton" } }).catch(() => null),
  ]);
  const [tabrizListings, tabrizExperts, tabrizRequests, tabrizSyncState] = tabrizCounts as [number, number, number, { lastSyncedAt: Date | null; lastSuccessAt: Date | null; lastError: string | null } | null];

  const views: DepartmentStatusView[] = [];
  // گرهٔ ملک تبریز — اول (ترتیب tenant رجیستری MTB · KSH · RLM · AZM)
  views.push({
    key: "tabriz",
    fa: TENANT_FA_FULL.tabriz,
    short: TENANT_FA.tabriz,
    apiBase: "https://arus-api.melketabriz.ir/api/apm/",
    website: "https://arm.melketabriz.ir",
    dialect: "arm-pm",
    jobId: "dept-sync-tabriz",
    status: tabrizSyncState ? (tabrizSyncState.lastError ? "failed" : tabrizSyncState.lastSuccessAt ? "done" : "idle") : null,
    updatedAt: tabrizSyncState?.lastSyncedAt ? tabrizSyncState.lastSyncedAt.toISOString() : null,
    detail: null,
    rows: { listings: tabrizListings, experts: tabrizExperts, requests: tabrizRequests },
    extractable: { listings: true, experts: true, requests: true, transactions: true },
  });
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    const dept = getJahatDepartment(key);
    if (!dept) continue;
    const st = await jobs.get(deptJobId(key)).catch(() => null);
    const detail = st?.detail ?? null;
    views.push({
      key: dept.key,
      fa: dept.fa,
      short: TENANT_FA[dept.key],
      apiBase: dept.apiBase,
      website: dept.website,
      dialect: dept.dialect,
      jobId: deptJobId(key),
      status: st?.status ?? null,
      updatedAt: st?.updatedAt ?? null,
      detail,
      rows: {
        listings: propByTenant.get(TENANT_DB_VALUES[dept.key]) ?? 0,
        experts: expertByTenant.get(TENANT_DB_VALUES[dept.key]) ?? 0,
        requests: requestByTenant.get(TENANT_DB_VALUES[dept.key]) ?? 0,
      },
      extractable: { listings: true, experts: true, requests: true, transactions: false },
    });
  }

  // DIR-ASH-LISTS-001 (گام دوم مالک — «فهرست‌های سه‌گانه») — ردیف آشیانه (ASH):
  // سایت ashyaneh.co با حساب شخصی موبایل+رمز؛ شمار سه فهرست (آگهی · کارشناس ·
  // درخواست) از DB و وضعیت آخرین استخراج حساس از SyncJobState ash-sensitive-sync —
  // عین ردیف سایر دپارتمان‌ها. مکان: قبل از MKT (ترتیب اکوسیستم MTB·KSH·RLM·AZM·ASH·MKT).
  try {
    const { readAshStatus } = await import("../ashyaneh/ashyaneh-connector");
    const ash = await readAshStatus(db);
    views.push({
      key: ash.key,
      fa: ash.fa,
      short: ash.short,
      apiBase: ash.website,
      website: ash.website,
      dialect: "ashyaneh-web (حساب شخصی — موبایل + رمز)",
      jobId: "ash-sensitive-sync",
      status: ash.lastSyncState === "ok" ? "done" : ash.lastSyncState ? "failed" : null,
      updatedAt: ash.lastSyncAt,
      detail: ash.lastSyncDetail ? { note: ash.lastSyncDetail } : null,
      rows: {
        listings: ash.rows.listings,
        experts: ash.rows.experts,
        requests: ash.rows.requests,
      },
      extractable: { listings: true, experts: true, requests: true, transactions: false },
    });
  } catch {
    // خواندن وضعیت آشیانه ناموفق — ردیف نمی‌سازیم (صداقت؛ حلقه ادامه دارد)
  }

  // DIR-MKT-EXPAND-002 · گام سوم (نکتهٔ ۲ حکم — وضعیت اتصال) — ردیف ملکتون (MKT):
  // CRM اختصاصی Vtiger (melketun.app) با حساب شخصی یوزر+پسورد؛ شمار رکورد از DB
  // و وضعیت آخرین سینک از SyncJobState dept-melketun — عین ردیف سایر دپارتمان‌ها.
  try {
    const { readMktStatus } = await import("../melketun/mkt-connector");
    const mkt = await readMktStatus(db);
    views.push({
      key: mkt.key,
      fa: mkt.fa,
      short: mkt.short,
      apiBase: mkt.apiBase,
      website: mkt.website,
      dialect: "vtiger-inertia (حساب شخصی — یوزر + پسورد)",
      jobId: "dept-melketun",
      status: mkt.lastSyncState === "ok" ? "done" : mkt.lastSyncState ? "failed" : null,
      updatedAt: mkt.lastSyncAt,
      detail: mkt.lastSyncDetail ? { note: mkt.lastSyncDetail } : null,
      rows: mkt.rows,
      extractable: { listings: true, experts: true, requests: true, transactions: false },
    });
  } catch {
    // خواندن وضعیت ملکتون ناموفق — ردیف نمی‌سازیم (صداقت؛ حلقه ادامه دارد)
  }
  return views;
}
