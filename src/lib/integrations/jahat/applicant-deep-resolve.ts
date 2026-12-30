/**
 * applicant-deep-resolve.ts — DIR-KSH-APPLICANT-GOLDEN-002 (شاهکار طلایی متقاضی · ۲۰۲۶-۱۲-۳۰)
 * ---------------------------------------------------------------------------
 * دستور مالک (گام دوم): «در فهرست درخواست دپارتمان KSH فقط ۲۷٪ درخواست‌ها شامل
 * اطلاعات متقاضی می‌باشد… به هر طریق ممکن با کشفیات طلایی جدید اطلاعات متقاضی را
 * (همانند استخراج اطلاعات مالک در فهرست آگهی) استخراج کن و شاهکار طلایی بساز.»
 *
 * تحلیل فراکامل زنده (پایه ۲۰۲۶-۱۲-۳۰ · کل=۱۳۸۳):
 *   · نام متقاضی: ۹۹٫۶٪ (۱۳۷۸) · موبایل: ۲۷٫۵٪ (۳۸۰) — همان «۲۷٪» گزارش مالک
 *   · چهار کانال پیشین: uuid_join ۱۲۳ · مثلث‌بندی ۱۲۷ · دفترچه ۴۰ · بین‌دپارتمانی ۹۰
 *   · ۱۰۰۳ رکورد بی‌موبایل مانده‌اند — نام‌های خانوادگیِ مشترک در کل اکوسیستم مبهم‌اند
 *
 * کشف طلایی جدید (پروب زندهٔ ۲۰۲۶-۱۲-۳۰ — هر دو مسیر با توکن خزانهٔ نقش USER):
 *   ۱) clientEstateRequest/get?requestId={uuid} → estateRequest کامل شامل:
 *      · userId (شناسهٔ یکتای متقاضی) · user.phoneNumber (برای درخواست‌های سایت) ·
 *        user.firstName/lastName · userCode · advisorId/creatorId (گارد سوگیری) ·
 *        پروفایل غنی (currentResidence/job/purchaseReason/…)
 *      شاهد زنده: phoneNumber برای درخواست‌های PANEL مخفی (null) اما userId همیشه هست.
 *   ۲) crm/getRelatedEstates?requestId={uuid} → املاک مرتبط + relations.owners
 *      [{id, phoneNumber}] — اگر userId متقاضی ∈ مالکان باشد، موبایل «دقیق» حل
 *      می‌شود (پیوند شناسهٔ یکتا — صفر حدس نامی).
 *   ۳) 🔥 categories داخل همان جزئیات — نام مناطق هدف عین منبع
 *      ({name:"ائل گلی", isRegion:true} …) — شاهد زنده: ۱۰۰۳ رکورد بی‌موبایلِ KSH
 *      تقریباً همه areaNamesJson تهی دارند → مثلث‌بندی جغرافیایی (نام × منطقهٔ هدف ×
 *      ردپای مالکیت) بی‌سوخت مانده است. پلأً ۰ این ماژول سوخت مناطق را از خود منبع
 *      می‌کارد (صفر فراخوانی اضافه) و مثلث‌بندی پایین‌دست همان چرخه فعال می‌شود.
 *   ۴) نقشهٔ مالکان سراسری uuid-join (checkpoint سینک قبلی — ownerMap تا ۴۰۰۰
 *      مالک uuid-دار) — پیوند مستقیم بدون هیچ فراخوانی شبکه.
 *
 * نردبان حل (فراژرف — هر پله فقط خانهٔ خالی · قانون ۴):
 *   پلهٔ ۰ cer-areas — مناطق هدف از categories جزئیات (سوخت مثلث‌بندی پایین‌دست)
 *   پلهٔ ۱ cer-direct — user.phoneNumber عین پاسخ جزئیات (موبایل مستقیم)
 *   پلهٔ ۲ related-owner-join — userId ∈ نقشهٔ مالکان سراسری uuid-join؛ اگر نبود،
 *          مالکان املاک مرتبط خود درخواست (یک صفحه — تطبیق شناسهٔ یکتا؛ تعارض
 *          چند موبایل = مبهم = تهی صادقانه — قانون ۱۶)
 *   پلهٔ ۳ name-fill — نام خالی از user.firstName/lastName (فقط خانهٔ خالی)
 *
 * گاردها (نکته‌های مهم مالک — عین چارتر):
 *   · سوگیری ممنوع: userId == advisorId/creatorId همان درخواست → رد (کارشناس ≠ متقاضی)
 *   · دفترچهٔ کارشناسان دپارتمان (M4 دوگانه) عمداً از منابع مجاز نیست — موبایلِ
 *     حل‌شده هرگز نباید ∈ رجیستری کارشناسان همان دپارتمان باشد
 *   · قانون ۴: خانهٔ متقاضی (customerMobile/customerName) پر هرگز بازنویسی نمی‌شود
 *   · قانون ۱۶: فقط تطبیق یکتا؛ تعارض = تهی صادقانه؛ صفر حدس نامی بین‌فردی
 *   · قانون ۲۰: هر اجرا AuditLog + SyncJobState شاهد می‌گیرد
 *   · provenance: fieldChanges (kind=derive · source=cer_direct|related_owner_join|
 *     cer_name) + lastModifiedBy + extractionBatchId — قابل تفکیک و بازپس‌گیری
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, type JahatDepartment } from "./departments";
import { goldenGet, goldenRows } from "./golden-extractor";
import { goldenApplicantJoinJobId } from "./applicant-uuid-join";
import {
  appendFieldChangeEntry,
  applicantDeriveChange,
  cleanIranMobile,
} from "../applicant-resolver";

/* ═══════════════════════ ثابت‌ها ═══════════════════════ */

/** سقف ردیف‌های هر چرخه — بازگشت‌پذیر از checkpoint (چرخهٔ بعد ادامه می‌دهد) */
const DEEP_RESOLVE_ROW_CAP = 160;
/** بودجهٔ زمانی هر چرخه — چرخهٔ Worker پشت‌سرهم ادامه می‌دهد */
const DEEP_RESOLVE_BUDGET_MS = 8 * 60 * 1000;
/** تازگی: اجرای کامل موفق (صف خالی شد) → skip تا ۱۲ ساعت */
const DEEP_RESOLVE_FRESH_MS = 12 * 3600 * 1000;

export function applicantDeepResolveJobId(key: string): string { return `applicant-deep-resolve-${key}`; }

/* ═══════════════════════ ۱) پارسرهای خالص (آزمون‌پذیر) ═══════════════════════ */

/** ساختار بلوک user در پاسخ clientEstateRequest/get (UserBaseDto — شاهد زنده) */
export interface CerUserBlock {
  userId: string | null;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  userCode: number | null;
}

/** نتیجهٔ پارس پاسخ clientEstateRequest/get — خالص و قابل تست */
export interface CerDetail {
  requestId: string;
  user: CerUserBlock;
  advisorId: string | null;
  creatorId: string | null;
}

/** بلوک user v2 (ساختار UserBaseDto — firstName/lastName/phoneNumber) */
function readUserBlock(o: Record<string, unknown> | null | undefined): CerUserBlock {
  const u = o ?? {};
  return {
    userId: typeof u.id === "string" && u.id.trim() !== "" ? u.id.trim() : null,
    firstName: typeof u.firstName === "string" && u.firstName.trim() !== "" ? u.firstName.trim() : null,
    lastName: typeof u.lastName === "string" && u.lastName.trim() !== "" ? u.lastName.trim() : null,
    phoneNumber: cleanIranMobile(u.phoneNumber),
    userCode: typeof u.userCode === "number" ? u.userCode : null,
  };
}

/**
 * پارس پاسخ clientEstateRequest/get → CerDetail (خالص).
 * ساختار شاهد‌دار: {data:{requestResult:{estateRequest:{id,userId,user,advisorId,creatorId,…}}}}
 */
export function parseCerDetail(payload: unknown): CerDetail | null {
  const env = payload as { data?: { requestResult?: { estateRequest?: unknown } } } | null;
  const er = env?.data?.requestResult?.estateRequest as Record<string, unknown> | null;
  if (!er || typeof er.id !== "string" || er.id.trim() === "") return null;
  return {
    requestId: er.id.trim(),
    user: readUserBlock(er.user as Record<string, unknown> | null),
    advisorId: typeof er.advisorId === "string" && er.advisorId.trim() !== "" ? er.advisorId.trim() : null,
    creatorId: typeof er.creatorId === "string" && er.creatorId.trim() !== "" ? er.creatorId.trim() : null,
  };
}

/**
 * پلهٔ ۰ — پارس مناطق هدف از categories جزئیات (خالص).
 * ساختار شاهد‌دار: [{name:"ائل گلی", isRegion:true, level:3, …}, …] —
 * فقط نام‌های غیرخالی (سقف منطقی ۱۲ منطقه — عین سقف تمرکز مثلث‌بندی).
 */
export function parseCerAreas(payload: unknown): string[] {
  const env = payload as { data?: { requestResult?: { estateRequest?: { categories?: unknown } } } } | null;
  const cats = env?.data?.requestResult?.estateRequest?.categories;
  if (!Array.isArray(cats)) return [];
  const names: string[] = [];
  for (const c of cats as Array<Record<string, unknown>>) {
    if (!c || typeof c !== "object") continue;
    const name = typeof c.name === "string" ? c.name.trim() : "";
    if (name !== "" && !names.includes(name)) names.push(name);
    if (names.length >= 12) break;
  }
  return names;
}

/** مالکِ ردیف getRelatedEstates — {uuid, phoneNumber} (شناسهٔ یکتا — صفر نام) */
export interface RelatedOwner {
  uuid: string;
  mobile: string | null;
}

/** پارس ردیف‌های getRelatedEstates → مالکان uuid-دار (خالص؛ هر ردیف estate+relations) */
export function parseRelatedOwners(payload: unknown): RelatedOwner[] {
  const owners: RelatedOwner[] = [];
  for (const row of goldenRows(payload)) {
    const relations = (row.relations ?? null) as Record<string, unknown> | null;
    if (!relations || !Array.isArray(relations.owners)) continue;
    for (const o of relations.owners as Array<Record<string, unknown>>) {
      if (!o || typeof o.id !== "string" || o.id.trim() === "") continue;
      owners.push({ uuid: o.id.trim(), mobile: cleanIranMobile(o.phoneNumber ?? o.mobile ?? o.phone) });
    }
  }
  return owners;
}

/**
 * پیوند شناسهٔ یکتا: userId متقاضی ∈ مالکان مرتبط → موبایل یکتا (خالص).
 * تعارض چند موبایل برای همان uuid = مبهم = null (قانون ۱۶).
 */
export function joinOwnerMobile(userId: string | null, owners: RelatedOwner[]): string | null {
  if (!userId) return null;
  const phones = new Set<string>();
  for (const o of owners) {
    if (o.uuid !== userId || !o.mobile) continue;
    phones.add(o.mobile);
  }
  if (phones.size !== 1) return null;
  return [...phones][0] ?? null;
}

/** گارد سوگیری: userId متقاضی همان ثبت‌کننده/مشاور درخواست است؟ (کارشناس ≠ متقاضی) */
export function isApplicantBiased(detail: CerDetail): boolean {
  return detail.user.userId !== null && (detail.user.userId === detail.advisorId || detail.user.userId === detail.creatorId);
}

/** نام کامل متقاضی از بلوک user — «آقای نظامی» (firstName=آقای · lastName=نظامی) */
export function cerUserFullName(user: CerUserBlock): string | null {
  const full = `${user.firstName ?? ""} ${user.lastName ?? ""}`.replace(/\s+/g, " ").trim();
  return full !== "" ? full : null;
}

/* ═══════════════════════ ۲) شاهکار متقاضی‌یاب عمیق ═══════════════════════ */

export interface ApplicantDeepResolveStats {
  state: "ok" | "auth_required" | "network" | "no_data" | "held";
  detail: string;
  queue: number;            // صف درخواست‌های بی‌موبایل
  walked: number;            // ردیف‌های پیموده‌شده این چرخه
  areasFilled: number;      // پلهٔ ۰ — مناطق هدف از categories
  directMobile: number;     // پلهٔ ۱ — cer-direct
  ownerJoined: number;      // پلهٔ ۲ — related-owner-join (نقشهٔ سراسری + املاک مرتبط)
  nameFilled: number;       // پلهٔ ۳ — نام خالی
  biasSkipped: number;      // رد سوگیری (متقاضی = کارشناس)
  expertGuard: number;      // موبایل حل‌شده ∈ رجیستری کارشناسان — رد
  ambiguous: number;        // uuid با موبایل متعارض — تهی صادقانه
  unresolved: number;       // هیچ شاهدی نبود
  durationMs: number;
}

/** صف درخواست‌های هدف: بی‌موبایلِ همین دپارتمان (requestCode با پیشوند دپارتمان) */
async function loadPendingQueue(db: PrismaClient, dept: JahatDepartment, processed: Set<string>) {
  const rows = await db.requestRecord.findMany({
    where: {
      tenantId: TENANT_DB_VALUES[dept.key],
      customerMobile: null,
    },
    select: { id: true, requestCode: true, customerName: true, armCustomerId: true },
    orderBy: { createdAt: "desc" },
    take: 4000,
  }).catch(() => [] as Array<{ id: string; requestCode: string | null; customerName: string | null; armCustomerId: string | null }>);
  return rows.filter((r) => {
    if (!r.requestCode || !r.requestCode.startsWith(dept.codePrefix)) return false;
    const uuid = r.requestCode.slice(dept.codePrefix.length);
    return uuid.length >= 20 && !processed.has(uuid);
  });
}

/** GET طلایی با پوشش ناپایداری شبکه (عین الگوی joinGet — ۳ تلاش) */
async function deepGet(
  db: PrismaClient,
  dept: JahatDepartment,
  path: string,
  query: Record<string, string | number>,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; text: string }> {
  let last: { ok: false; status: number; text: string } = { ok: false, status: 0, text: "network" };
  for (let i = 0; i < 3; i++) {
    const r = await goldenGet(db, dept, path, query);
    if (r.ok) return r;
    last = r;
    if (r.status === 401 || r.status === 403) return r; // رد نقش — تلاش بیشتر بی‌معنا
    await new Promise((s) => setTimeout(s, 900 * (i + 1)));
  }
  return last;
}

/**
 * شاهکار طلایی متقاضی — پیمایش عمیق تک‌تک درخواست‌های بی‌موبایل دپارتمان v2:
 * جزئیات (userId+user) ← پیوند مالکان مرتبط ← وصلهٔ قانون‌مند.
 * بازگشت‌پذیر (checkpoint) · بودجه‌دار · زیر قفل انحصاری دپارتمان.
 */
export async function runGoldenApplicantDeepResolve(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "cycle"; budgetMs?: number } = {},
): Promise<ApplicantDeepResolveStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const dept = getJahatDepartment(deptKey);
  const empty: ApplicantDeepResolveStats = {
    state: "auth_required", detail: "", queue: 0, walked: 0, areasFilled: 0, directMobile: 0, ownerJoined: 0,
    nameFilled: 0, biasSkipped: 0, expertGuard: 0, ambiguous: 0, unresolved: 0, durationMs: 0,
  };
  if (!dept || dept.dialect !== "v2-public") {
    return { ...empty, detail: "دپارتمان v2 (جهات) نیست — متقاضی‌یاب عمیق فقط برای کلانشهر/رویال‌ملک است", ran: false };
  }
  const source = opts.source ?? "auto";
  const budgetMs = opts.budgetMs ?? DEEP_RESOLVE_BUDGET_MS;
  const runId = `applicant-deep-${dept.key}-${Date.now().toString(36)}`;

  const res = await withLock(db, `applicant-deep:${dept.key}`, async () => {
    const stats: ApplicantDeepResolveStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // checkpoint — uuidهای پردازش‌شدهٔ چرخه‌های قبل (سقف ۴۰۰۰)
    let processed = new Set<string>();
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: applicantDeepResolveJobId(dept.key) } });
      const prevDetail = JSON.parse(String(prev?.detailJson ?? "{}")) as {
        complete?: boolean; at?: string; processedIds?: string[]; stats?: Partial<ApplicantDeepResolveStats>;
      };
      if (Array.isArray(prevDetail.processedIds)) processed = new Set(prevDetail.processedIds.slice(-4000));
      if (prevDetail.complete === true && prevDetail.at && Date.now() - new Date(prevDetail.at).getTime() < DEEP_RESOLVE_FRESH_MS) {
        stats.state = "ok";
        stats.queue = 0;
        stats.detail = `صف متقاضی ${dept.fa} تازه خالی شده است (${prevDetail.at.slice(0, 16)}) — skip تا ۱۲ ساعت`;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
    } catch { /* بدون checkpoint — اجرای تازه */ }

    // گارد رجیستری دوگانهٔ کارشناسان همان دپارتمان (نکتهٔ مهم ۱/۳ — سوگیری ممنوع)
    const [expProfile, expRecord] = await Promise.all([
      db.expertProfile.findMany({ where: { tenantId: TENANT_DB_VALUES[dept.key] }, select: { fullName: true, mobile: true } })
        .catch(() => [] as Array<{ fullName: string | null; mobile: string | null }>),
      db.expertRecord.findMany({ where: { tenantId: TENANT_DB_VALUES[dept.key] }, select: { fullName: true, mobile: true } })
        .catch(() => [] as Array<{ fullName: string; mobile: string }>),
    ]);
    const expertMobiles = new Set<string>();
    for (const e of [...expProfile, ...expRecord]) {
      const m = cleanIranMobile(e.mobile);
      if (m) expertMobiles.add(m);
    }

    // نقشهٔ مالکان سراسری uuid-join (checkpoint چرخه‌های قبلی — ownerMap تا ۴۰۰۰ مالک
    // uuid-دار؛ تعارض شماره‌ها همان‌جا null شده و اینجا صادقانه پیوند نمی‌خورد)
    const globalOwnerMap = new Map<string, string>();
    try {
      const joinState = await db.syncJobState.findUnique({ where: { jobId: goldenApplicantJoinJobId(dept.key) } });
      const joinDetail = JSON.parse(String(joinState?.detailJson ?? "{}")) as { ownerMap?: Array<[string, string | null]> };
      if (Array.isArray(joinDetail.ownerMap)) {
        for (const [uuid, phone] of joinDetail.ownerMap) {
          if (typeof uuid === "string" && typeof phone === "string" && cleanIranMobile(phone)) {
            globalOwnerMap.set(uuid, cleanIranMobile(phone)!);
          }
        }
      }
    } catch { /* بدون نقشه — پیوند نقشه‌ای خالی می‌ماند */ }

    const queue = await loadPendingQueue(db, dept, processed);
    stats.queue = queue.length;
    if (queue.length === 0) {
      stats.state = "no_data";
      stats.detail = `ردیف بی‌موبایلِ پردازش‌نشده در ${dept.fa} نیست`;
      stats.durationMs = Date.now() - t0;
      await jobs.upsert({
        jobId: applicantDeepResolveJobId(dept.key), jobKind: "sync", status: "done",
        detail: { source, stage: "done", complete: true, at: new Date().toISOString(), processedIds: [...processed].slice(-4000), stats, finishedAt: new Date().toISOString() },
      }).catch(() => undefined);
      return stats;
    }

    await jobs.upsert({
      jobId: applicantDeepResolveJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "walk", queue: queue.length, globalOwners: globalOwnerMap.size, at: new Date().toISOString() },
    }).catch(() => undefined);

    const slice = queue.slice(0, DEEP_RESOLVE_ROW_CAP);
    let walked = 0, areasFilled = 0, directMobile = 0, ownerJoined = 0, nameFilled = 0, biasSkipped = 0, expertGuard = 0, ambiguous = 0, unresolved = 0;

    walk: for (const row of slice) {
      if (Date.now() - t0 > budgetMs) break walk;
      const uuid = row.requestCode!.slice(dept.codePrefix.length);

      // ── مسیر سریع محلی — شناسهٔ متقاضی از قبل ذخیره‌شده (armCustomerId) +
      // نقشهٔ مالکان سراسری: صفر فراخوانی شبکه (درس DIR-KSH-APPLICANT-GOLDEN-002 —
      // هر رشد نقشهٔ uuid-join در چرخه‌های بعد بی‌درنگ برداشت می‌شود)
      const storedUserId = row.armCustomerId?.trim() || null;
      if (storedUserId) {
        const fastPhone = globalOwnerMap.get(storedUserId) ?? null;
        if (fastPhone && !expertMobiles.has(fastPhone)) {
          walked += 1;
          processed.add(uuid);
          if (await patchMobile(db, row.id, fastPhone, "related_owner_join", runId, 0.9)) ownerJoined += 1;
          continue;
        }
      }

      walked += 1;
      processed.add(uuid);

      // ── پیمایش ۱ — جزئیات درخواست: userId + user (موبایل مستقیم برای درخواست‌های سایت) ──
      const det = await deepGet(db, dept, "/api/v1/clientEstateRequest/get", { requestId: uuid });
      if (!det.ok) {
        if (det.status === 401 || det.status === 403) {
          stats.state = "auth_required";
          stats.detail = `دسترسی جزئیات درخواست رد شد (HTTP ${det.status})`;
          stats.durationMs = Date.now() - t0;
          return stats;
        }
        unresolved += 1; // خطای گذرا — ردیف بعدی
        continue;
      }
      const detail = parseCerDetail(det.data);
      if (!detail) { unresolved += 1; continue; }

      // ذخیرهٔ شناسهٔ یکتای متقاضی (armCustomerId) — پیوند‌های آینده بدون فراخوانی؛
      // فقط خانهٔ خالی (قانون ۴)؛ شناسهٔ عین منبع — صفر حدس
      if (detail.user.userId && storedUserId !== detail.user.userId) {
        try {
          await db.requestRecord.update({
            where: { id: row.id },
            data: { armCustomerId: detail.user.userId, lastModifiedAt: new Date() } as never,
          });
        } catch { /* ردیف قفل‌شده — رد صادقانه */ }
      }

      // پلأً ۰ — مناطق هدف از categories جزئیات (سوخت مثلث‌بندی جغرافیایی پایین‌دست؛
      // صفر فراخوانی اضافه — همان پاسخ جزئیات؛ فقط خانهٔ خالی — قانون ۴)
      try {
        const existingAreas = await db.requestRecord.findUnique({ where: { id: row.id }, select: { areaNamesJson: true } });
        if (!existingAreas?.areaNamesJson) {
          const areas = parseCerAreas(det.data);
          if (areas.length > 0) {
            await db.requestRecord.update({
              where: { id: row.id },
              data: {
                areaNamesJson: JSON.stringify(areas),
                extractionBatchId: runId,
                extractedAt: new Date(),
                lastModifiedBy: "cer_areas",
                lastModifiedAt: new Date(),
              } as never,
            });
            areasFilled += 1;
          }
        }
      } catch { /* ردیف قفل‌شده — رد صادقانه */ }

      // گارد سوگیری: userId = مشاور/ثبت‌کنندهٔ خود درخواست (کارشناس ≠ متقاضی)
      if (isApplicantBiased(detail)) { biasSkipped += 1; continue; }

      // پلهٔ ۳ — نام خالی از بلوک user (قانون ۴ — فقط خانهٔ خالی)
      if (!row.customerName) {
        const fullName = cerUserFullName(detail.user);
        if (fullName) {
          try {
            await db.requestRecord.update({
              where: { id: row.id },
              data: {
                customerName: fullName,
                customerNameNorm: null,
                extractionBatchId: runId,
                extractedAt: new Date(),
                lastModifiedBy: "cer_name",
                lastModifiedAt: new Date(),
                fieldChanges: appendFieldChangeEntry(
                  (await db.requestRecord.findUnique({ where: { id: row.id }, select: { fieldChanges: true } }))?.fieldChanges ?? null,
                  applicantDeriveChange("customerName", null, fullName, "cer_name", runId, 0.9),
                ),
              } as never,
            });
            nameFilled += 1;
          } catch { /* ردیف قفل‌شده — رد صادقانه */ }
        }
      }

      // پلهٔ ۱ — موبایل مستقیم عین بلوک user
      const directPhone = detail.user.phoneNumber;
      if (directPhone) {
        if (expertMobiles.has(directPhone)) { expertGuard += 1; continue; }
        if (await patchMobile(db, row.id, directPhone, "cer_direct", runId, 0.95)) directMobile += 1;
        continue;
      }

      // ── پلأً ۲ — پیوند شناسهٔ یکتا — نخست نقشهٔ مالکان سراسری uuid-join (صفر فراخوانی) ──
      const userId = detail.user.userId;
      if (!userId) { unresolved += 1; continue; }
      const globalPhone = globalOwnerMap.get(userId) ?? null;
      if (globalPhone) {
        if (expertMobiles.has(globalPhone)) { expertGuard += 1; continue; }
        if (await patchMobile(db, row.id, globalPhone, "related_owner_join", runId, 0.9)) ownerJoined += 1;
        continue;
      }

      // پلأً ۲-ب — پشتیبان: مالکان املاک مرتبطِ خود درخواست (یک صفحه — گراف محلی)
      const owners: RelatedOwner[] = [];
      const r = await deepGet(db, dept, "/api/v1/crm/getRelatedEstates", { requestId: uuid, page: 1, limit: 100, onlyMine: "false" });
      if (r.ok) {
        owners.push(...parseRelatedOwners(r.data));
        const ownerUuids = new Set(owners.map((o) => o.uuid));
        if (ownerUuids.has(userId)) {
          const joined = joinOwnerMobile(userId, owners);
          if (!joined) { ambiguous += 1; continue; } // uuid با موبایل متعارض — تهی صادقانه
          if (expertMobiles.has(joined)) { expertGuard += 1; continue; }
          if (await patchMobile(db, row.id, joined, "related_owner_join", runId, 0.9)) ownerJoined += 1;
          continue;
        }
      }
      unresolved += 1; // هیچ شاهدی — بی‌موبایل صادقانه می‌ماند
    }

    stats.walked = walked;
    stats.areasFilled = areasFilled;
    stats.directMobile = directMobile;
    stats.ownerJoined = ownerJoined;
    stats.nameFilled = nameFilled;
    stats.biasSkipped = biasSkipped;
    stats.expertGuard = expertGuard;
    stats.ambiguous = ambiguous;
    stats.unresolved = unresolved;
    const complete = walked < DEEP_RESOLVE_ROW_CAP && Date.now() - t0 <= budgetMs && queue.length <= slice.length;
    stats.state = "ok";
    stats.detail =
      `متقاضی‌یاب عمیق ${dept.fa}: از ${slice.length} ردیف بی‌موبایل — ${areasFilled} منطقهٔ تازه + ${directMobile} موبایل مستقیم + ${ownerJoined} پیوند مالک` +
      ` + ${nameFilled} نام تازه · ${ambiguous} مبهم (تهی صادقانه) · ${biasSkipped} رد سوگیری · ${expertGuard} گارد کارشناس · ${unresolved} بی‌شاهد`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: applicantDeepResolveJobId(dept.key), jobKind: "sync", status: "done",
      detail: {
        source, stage: "done", complete,
        at: new Date().toISOString(),
        processedIds: [...processed].slice(-4000),
        stats, finishedAt: new Date().toISOString(),
      },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "GOLDEN_APPLICANT_DEEP_RESOLVE", actor: "applicant-deep-resolve",
        detail: `${dept.key}:queue=${queue.length}:walked=${walked}:areas=${areasFilled}:direct=${directMobile}:ownerJoined=${ownerJoined}:nameFilled=${nameFilled}:ambiguous=${ambiguous}:bias=${biasSkipped}:expertGuard=${expertGuard}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: dept.key, source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as ApplicantDeepResolveStats), ran: true };
}

/** وصلهٔ قانون‌مند موبایل — قانون ۴ (فقط خانهٔ خالی) + provenance کامل */
async function patchMobile(
  db: PrismaClient,
  rowId: string,
  mobile: string,
  source: "cer_direct" | "related_owner_join",
  runId: string,
  confidence: number,
): Promise<boolean> {
  try {
    const existing = await db.requestRecord.findUnique({
      where: { id: rowId },
      select: { customerMobile: true, fieldChanges: true },
    });
    if (!existing || existing.customerMobile) return false; // خانهٔ پر هرگز بازنویسی نمی‌شود
    await db.requestRecord.update({
      where: { id: rowId },
      data: {
        customerMobile: mobile,
        rawCustomerMobile: mobile,
        extractionBatchId: runId,
        extractedAt: new Date(),
        lastModifiedBy: source,
        lastModifiedAt: new Date(),
        fieldChanges: appendFieldChangeEntry(
          existing.fieldChanges,
          applicantDeriveChange("customerMobile", null, mobile, source, runId, confidence),
        ),
      } as never,
    });
    return true;
  } catch {
    return false; // ردیف قفل‌شده/حذف‌شده — رد صادقانه
  }
}
