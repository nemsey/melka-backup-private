/**
 * applicant-area-triangulation.ts — DIR-MKT-KSH-GOLDEN200-20261227 (ثانیاً · شاهکار KSH و MKT)
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۷): «ثانیاً: کشفیات طلایی در جهت تکمیل تمام داده‌های
 * ستون متقاضی M2 به عنوان شاهکار KSH و MKT … فقط با تکیه بر توانمندی و خلاقیت
 * فنی خودت از طریق راهکارهای نوین».
 *
 * کشف طلایی — مثلث‌بندی جغرافیایی نام متقاضی:
 *   حل‌گر بین‌دپارتمانی قبلی (xdb) فقط «نام یکتا» را حل می‌کرد؛ نام‌های مشترک
 *   (۹۵۷ نام مبهم در KSH) تهی ماندند. اما ساکن تبریز ملک می‌خرد همان‌جایی که
 *   زندگی/دارایی دارد: هر متقاضی نامدار، اگر در اکوسیستم مالکِ ملک باشد، ردپای
 *   منطقه‌ای مالکیتش (مناطقی که در M1 با نام+موبایل ثبت است) با مناطق هدفِ
 *   درخواستش تقاطع دارد → مثلث نام × منطقهٔ هدف × ردپای مالک = موبایل یکتا.
 *
 * نردبان حل (فراژرف — هر پله فقط خانهٔ خالی · قانون ۴):
 *   ۱) نام یکتا در دفترچهٔ متقاضیان اکوسیستم (xdb کتابچه — بدون تماس شبکه)
 *   ۲) نام یکتا در ردپای مالکان M1 (همان قانون یکتایی با شاهدهای تازه)
 *   ۳) مثلث‌بندی: کاندیدان هم‌نام که ردپایشان با «مناطق هدف درخواست» (سقف ۸
 *      منطقه = جست‌وجوی متمرکز) تقاطع دارد → اگر دقیقاً یک ماند = حل
 *      (provenance=area_triangulation · confidence ۰٫۸۵)
 *
 * گاردها (نکتهٔ مهم ۱/۳ مالک):
 *   · موبایل حل‌شده هرگز ∈ رجیستری دوگانهٔ کارشناسان همان دپارتمان نیست
 *   · تعارض = مبهم = تهی صادقانه (قانون ۱۶)
 *   · قانون ۴: خانهٔ متقاضی پر هرگز بازنویسی نمی‌شود
 *   · fieldChanges با kind=derive + source قابل تفکیک و بازپس‌گیری
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import {
  applicantNameKey,
  cleanIranMobile,
  pickUniquePhone,
  appendFieldChangeEntry,
  applicantDeriveChange,
} from "./applicant-resolver";

/** حداکثر مناطق هدف برای مثلث‌بندی معنادار (بیش از این = جست‌وجوی شهری = سقف صادقانه) */
const TARGET_AREA_CAP = 8;
/** تازگی: اجرای موفق → skip تا ۲۴ ساعت */
const TRIANGULATE_FRESH_MS = 24 * 3600 * 1000;
/** منابع M2 دفترچهٔ متقاضیان — عین xdb */
const INDEX_REQUEST_SOURCES: readonly string[] = [
  "arm", "azarmelk", "royalmelk", "melketun", "melketun-website-public",
  "kalanshahr", "ashyaneh",
];

export function applicantTriangulateJobId(source: string): string {
  return `applicant-area-triangulation-${source}`;
}

/* ═══════════════════════ شاخص‌های اکوسیستم ═══════════════════════ */

/** دفترچهٔ متقاضیان: nameKey → موبایل‌ها (از M2 نام+موبایل) */
async function buildRequestBook(db: PrismaClient): Promise<Map<string, Set<string>>> {
  const book = new Map<string, Set<string>>();
  const rows = await db.requestRecord.findMany({
    where: { source: { in: [...INDEX_REQUEST_SOURCES] } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => [] as Array<{ customerName: string | null; customerMobile: string | null }>);
  for (const r of rows) {
    const mob = cleanIranMobile(r.customerMobile);
    const key = applicantNameKey(r.customerName ?? "");
    if (!mob || !key || key.length < 5) continue;
    if (!book.has(key)) book.set(key, new Set());
    book.get(key)!.add(mob);
  }
  return book;
}

/** نرمال‌سازی منطقه (عین ash-area-key) */
function areaKeyOf(area: string | null | undefined): string | null {
  if (!area) return null;
  const k = area
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ۀ/g, "ه").replace(/ة/g, "ه")
    .replace(/[\u200c\u200f]/g, "").replace(/\s+/g, "").trim().toLowerCase();
  return k.length >= 2 ? k : null;
}

/** ردپای مالکان: nameKey → (موبایل → مجموعهٔ مناطق M1) */
async function buildOwnerFootprint(db: PrismaClient): Promise<Map<string, Map<string, Set<string>>>> {
  const fp = new Map<string, Map<string, Set<string>>>();
  const rows = await db.propertyRecord.findMany({
    where: { rawOwnerName: { not: null } },
    select: { rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, areaName: true },
  }).catch(() => [] as Array<{ rawOwnerName: string | null; rawOwnerMobile: string | null; ownerMobile: string | null; areaName: string | null }>);
  for (const r of rows) {
    const mob = cleanIranMobile(r.rawOwnerMobile ?? r.ownerMobile ?? "");
    const key = applicantNameKey(r.rawOwnerName ?? "");
    const area = areaKeyOf(r.areaName);
    if (!mob || !key || key.length < 5 || !area) continue;
    if (!fp.has(key)) fp.set(key, new Map());
    if (!fp.get(key)!.has(mob)) fp.get(key)!.set(mob, new Set());
    fp.get(key)!.get(mob)!.add(area);
  }
  return fp;
}

/* ═══════════════════════ شاهکار مثلث‌بندی ═══════════════════════ */

export interface ApplicantTriangulationStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;
  bookResolved: number;
  footprintUnique: number;
  triangulated: number;
  ambiguous: number;
  unresolved: number;
  expertGuard: number;
  bookKeys: number;
  footprintKeys: number;
  durationMs: number;
  ran: boolean;
}

/**
 * اجرای شاهکار KSH/MKT — حل موبایل متقاضی با مثلث‌بندی جغرافیایی.
 * order: باید پس از پیوند طلایی مالک M1 اجرا شود (مالکان تازهٔ MKT ردپای
 * تازه می‌دهند) — سیم‌کسی چرخهٔ Worker همین ترتیب را تضمین می‌کند.
 */
export async function runApplicantAreaTriangulation(
  dbParam: PrismaClient | null,
  source: string,
  opts: { sourceRun?: string } = {},
): Promise<ApplicantTriangulationStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const runId = opts.sourceRun ?? `applicant-tri-${source}-${Date.now()}`;
  const empty: ApplicantTriangulationStats = {
    state: "no_data", detail: "", candidates: 0, bookResolved: 0, footprintUnique: 0,
    triangulated: 0, ambiguous: 0, unresolved: 0, expertGuard: 0,
    bookKeys: 0, footprintKeys: 0, durationMs: 0, ran: false,
  };

  const res = await withLock(db, `applicant-triangulate:${source}`, async () => {
    const stats: ApplicantTriangulationStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // تازگی ۲۴ ساعت — مثل‌های قبلی بدون اجرای مجدد گزارش می‌شوند
    const prev = await jobs.get(applicantTriangulateJobId(source)).catch(() => null);
    const prevDetail = prev && prev.detail && typeof prev.detail === "object"
      ? (prev.detail as Record<string, unknown>)
      : null;
    const prevAt = prevDetail && typeof prevDetail.finishedAt === "string"
      ? new Date(prevDetail.finishedAt)
      : null;
    if (prevAt && Date.now() - prevAt.getTime() < TRIANGULATE_FRESH_MS) {
      const p = (prevDetail as { stats?: Partial<ApplicantTriangulationStats> } | null)?.stats ?? {};
      return {
        ...stats,
        state: "ok",
        triangulated: p.triangulated ?? 0,
        bookResolved: p.bookResolved ?? 0,
        detail: `مثلث‌بندی ${source} تازه است (کمتر از ۲۴س) — نتیجهٔ قبلی: ${p.triangulated ?? 0} مثلث‌شده`,
        durationMs: Date.now() - t0,
      } as ApplicantTriangulationStats;
    }

    // گارد نکتهٔ مهم ۱/۳ — رجیستری دوگانهٔ کارشناسان دپارتمان هدف
    const [expProfile, expRecord] = await Promise.all([
      db.expertProfile.findMany({
        where: { tenantId: source },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string | null; mobile: string | null }>),
      db.expertRecord.findMany({
        where: { tenantId: source },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string; mobile: string }>),
    ]);
    const expertMobiles = new Set<string>();
    const expertNames = new Set<string>();
    for (const e of [...expProfile, ...expRecord]) {
      const m = cleanIranMobile(e.mobile);
      if (m) expertMobiles.add(m);
      const k = applicantNameKey(e.fullName ?? "");
      if (k) expertNames.add(k);
    }

    // ردیف‌های هدف: نام‌دارِ بی‌موبایل
    const rows = await db.requestRecord.findMany({
      where: { source, customerName: { not: null }, customerMobile: null },
      select: { id: true, customerName: true, areaNamesJson: true, fieldChanges: true },
    }).catch(() => [] as Array<{ id: string; customerName: string | null; areaNamesJson: string | null; fieldChanges: string | null }>);
    stats.candidates = rows.length;
    if (rows.length === 0) {
      stats.state = "no_data";
      stats.detail = "ردیف نام‌دارِ بدون موبایل نیست";
      stats.durationMs = Date.now() - t0;
      return stats;
    }

    const book = await buildRequestBook(db);
    const footprint = await buildOwnerFootprint(db);
    stats.bookKeys = book.size;
    stats.footprintKeys = footprint.size;

    const patch = async (row: { id: string; fieldChanges: string | null }, mobile: string, via: "book" | "footprint" | "triangulation", witness: Record<string, unknown>) => {
      try {
        await db.requestRecord.update({
          where: { id: row.id },
          data: {
            customerMobile: mobile,
            rawCustomerMobile: mobile,
            extractionBatchId: runId,
            extractedAt: new Date(),
            lastModifiedBy: `applicant_${via}`,
            lastModifiedAt: new Date(),
            fieldChanges: appendFieldChangeEntry(
              row.fieldChanges,
              applicantDeriveChange("customerMobile", null, mobile, via === "triangulation" ? "area_triangulation" : via === "book" ? "xdb_book" : "owner_footprint", runId, via === "triangulation" ? 0.85 : 0.7),
            ),
          } as never,
        });
        return true;
      } catch {
        return false;
      }
    };

    let bookResolved = 0, footprintUnique = 0, triangulated = 0, ambiguous = 0, unresolved = 0, expertGuard = 0;

    for (const row of rows) {
      const key = applicantNameKey(row.customerName ?? "");
      if (!key || key.length < 5) { unresolved += 1; continue; }

      // پلهٔ ۱ — دفترچهٔ متقاضیان: نام یکتا
      const bookPhones = book.get(key);
      if (bookPhones && bookPhones.size > 0) {
        const u = pickUniquePhone(bookPhones);
        if (u) {
          if (expertMobiles.has(u) || expertNames.has(key)) { expertGuard += 1; continue; }
          if (await patch(row, u, "book", { key, phones: bookPhones.size })) bookResolved += 1;
          continue;
        }
      }

      // پلهٔ ۲ و ۳ — ردپای مالکان
      const fp = footprint.get(key);
      if (!fp || fp.size === 0) { unresolved += 1; continue; }

      // مناطق هدف درخواست (سقف TARGET_AREA_CAP = جست‌وجوی متمرکز)
      let targets = new Set<string>();
      try {
        const arr = JSON.parse(row.areaNamesJson ?? "[]") as unknown[];
        for (const a of arr.slice(0, TARGET_AREA_CAP)) {
          const k2 = areaKeyOf(String(a));
          if (k2) targets.add(k2);
        }
      } catch { /* بدون هدف */ }
      const focused = targets.size > 0 && targets.size <= TARGET_AREA_CAP;

      let candidates = [...fp.keys()];
      if (focused) {
        // پلهٔ ۳ — مثلث‌بندی: کاندیدانی که ردپایشان با مناطق هدف تقاطع دارد
        const intersected = candidates.filter((mob) => {
          const areas = fp.get(mob)!;
          for (const t of targets) if (areas.has(t)) return true;
          return false;
        });
        if (intersected.length > 0) candidates = intersected;
      }

      if (candidates.length === 1) {
        const mob = candidates[0]!;
        if (expertMobiles.has(mob) || expertNames.has(key)) { expertGuard += 1; continue; }
        const via = focused ? "triangulation" : "footprint";
        if (await patch(row, mob, via, focused ? { key, targets: [...targets], areas: [...fp.get(mob)!] } : { key, footprintMobiles: fp.size })) {
          if (focused) triangulated += 1; else footprintUnique += 1;
        }
      } else if (candidates.length > 1) {
        ambiguous += 1; // چند مالک هم‌نام حتی پس از مثلث‌بندی — تهی صادقانه
      } else {
        unresolved += 1;
      }
    }

    stats.bookResolved = bookResolved;
    stats.footprintUnique = footprintUnique;
    stats.triangulated = triangulated;
    stats.ambiguous = ambiguous;
    stats.unresolved = unresolved;
    stats.expertGuard = expertGuard;
    stats.state = "ok";
    stats.detail =
      `مثلث‌بندی جغرافیایی متقاضی ${source}: از ${stats.candidates} نام‌دارِ بی‌موبایل — ` +
      `${bookResolved} دفترچه + ${footprintUnique} ردپای یکتا + ${triangulated} مثلث‌بندی (نام × منطقهٔ هدف × ردپای مالک) · ` +
      `${ambiguous} مبهم (تهی صادقانه) · ${unresolved} بی‌کلید · ${expertGuard} گارد کارشناس`;
    stats.durationMs = Date.now() - t0;

    await jobs.upsert({
      jobId: applicantTriangulateJobId(source), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "APPLICANT_AREA_TRIANGULATION", actor: "applicant-area-triangulation",
        detail: `${source}:candidates=${stats.candidates}:book=${bookResolved}:footprint=${footprintUnique}` +
          `:triangulated=${triangulated}:ambiguous=${ambiguous}:unresolved=${unresolved}:expertGuard=${expertGuard}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: source, source: "applicant-area-triangulation" } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as ApplicantTriangulationStats), ran: true };
}
