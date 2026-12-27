/**
 * applicant-resolver.ts — DIR-M2-APPLICANT-100-20261226 (شاهکار متقاضی M2)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم»
 *
 * کشف طلایی بین‌دپارتمانی: ستون متقاضی M2 (نام+موبایل) برای دپارتمان‌هایی که
 * منبعشان موبایل متقاضی را در نقش فعلی پنهان می‌کند، از «کل اکوسیستم دادهٔ
 * ملکا» حل می‌شود:
 *   · M2 تبریز (۲۶k+ متقاضی با نام+موبایل) — بزرگ‌ترین دفترچهٔ مشتریان شهر
 *   · M2 آذرملک/رویال‌ملک/ملکتون (متقاضیان با نام+موبایل)
 *   · مالکان M1 همهٔ دپارتمان‌ها (نام+موبایل از رجیستری/شبکهٔ تطبیق)
 *
 * اصول (عین چارتر):
 *   · قانون ۴ (وصلهٔ غیرتهی): فقط خانهٔ خالی (customerMobile = null) پر می‌شود؛
 *     مقدار موجود هرگز بازنویسی نمی‌شود.
 *   · قانون ۱۶ (صداقت): فقط تطبیق «یکتا» پذیرفته می‌شود — نامی که به چند
 *     موبایل متفاوت می‌خورد، مبهم است و تهی صادقانه می‌ماند. هیچ رأی اکثریتی
 *     یا حدسی زده نمی‌شود.
 *   · گارد سوگیری: دفترچهٔ کارشناسان (M4) عمداً از منابع ایندکس خارج است —
 *     هویت کارشناس هرگز متقاضی نیست (درس DIR-AZM-REGISTRAR-CLEANUP).
 *   · قانون ۲۰: هر اجرا AuditLog + SyncJobState شاهد می‌گیرد.
 *   · provenance: هر وصله fieldChanges (kind=derive · source=xdb_resolve) +
 *     lastModifiedBy + extractionBatchId می‌گیرد — قابل تفکیک و بازپس‌گیری.
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";

/* ═══════════════════════ ۱) پارسرهای خالص (آزمون‌پذیر) ═══════════════════════ */

/** لقب‌هایی که از ابتدای نام متقاضی کنار می‌روند (نرمال‌شده) */
const APPLICANT_HONORIFICS: readonly string[] = [
  "آقای", "اقای", "آقا", "خانم", "خانوم", "خانومه", "دکتر", "دکتور", "مهندس",
];

/** نرمال‌سازی نام فارسی — ی/ک عربی، الف‌های همزه‌دار، نیم‌فاصله، فاصله‌های تکراری */
export function normalizeApplicantName(name: string): string {
  return name
    .replace(/[\u200c\u200e\u200f]/g, " ")
    .replace(/[ي]/g, "ی").replace(/[ك]/g, "ک")
    .replace(/[أإآ]/g, "ا").replace(/[ؤ]/g, "و").replace(/[ة]/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** کلید تطبیق نام متقاضی — نرمال + حذف لقب (نمونه: «آقای مجتبی سیفی» → «مجتبی سیفی») */
export function applicantNameKey(name: string): string {
  let out = normalizeApplicantName(name);
  for (const h of APPLICANT_HONORIFICS) {
    const hn = normalizeApplicantName(h);
    if (out.startsWith(hn + " ")) { out = out.slice(hn.length + 1); break; }
  }
  return out.trim();
}

/**
 * کلید مجموعه‌واژه‌ای نام — نرمال + حذف لقب‌ها «در هر جای نام» + ددوپ واژه‌ها
 * + مرتب‌سازی. برای تطبیق با منابعی که نام را تکرار/با ترتیب متفاوت می‌نویسند
 * (شاهد زندهٔ CRM ملکتون: ownerName = «خانم محمدی خانم محمدی»).
 * دقت: از کلید کاملِ applicantNameKey گسترده‌تر است — فقط برای تطبیق با
 * دفترچهٔ تماس منبع، نه ایندکس بین‌دپارتمانی (قانون ۱۶ — تفکیک دامنه).
 */
export function applicantTokenKey(name: string): string {
  const honorifics = new Set(APPLICANT_HONORIFICS.map((h) => normalizeApplicantName(h)));
  const tokens = normalizeApplicantName(name)
    .split(" ")
    .filter((t) => t.length > 1 && !honorifics.has(t));
  return [...new Set(tokens)].sort().join(" ");
}

/** پاک‌سازی موبایل ایران — ارقام فارسی/عربی + پیش‌شمارهٔ ۹۸ → «09xxxxxxxxx» یا null */
export function cleanIranMobile(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = String(v)
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/\D/g, "")
    .replace(/^98(?=9\d{9}$)/, "0")
    .replace(/^0*(?=9\d{9}$)/, "0");
  return /^09\d{9}$/.test(d) ? d : null;
}

/** فقط وقتی دقیقاً یک موبایل متمایز هست، همان برمی‌گردد — وگرنه null (قانون ۱۶) */
export function pickUniquePhone(phones: Iterable<string>): string | null {
  const set = new Set<string>();
  for (const p of phones) set.add(p);
  if (set.size !== 1) return null;
  return [...set][0] ?? null;
}

/** مدخل fieldChanges — عین قرارداد PN-050 با kind=derive (تفکیک‌پذیر از سینک) */
export function applicantDeriveChange(
  field: "customerName" | "customerMobile",
  from: unknown,
  to: string,
  source: string,
  runId: string,
  confidence = 0.7,
  at = new Date().toISOString(),
): { field: string; from: unknown; to: unknown; kind: string; source: string; confidence: number; at: string; runId: string } {
  return { field, from, to, kind: "derive", source, confidence, at, runId };
}

/** الحاق مدخل به fieldChanges موجود (سقف ۱۰۰ — آخرین‌ها می‌مانند) */
export function appendFieldChangeEntry(existingJson: unknown, entry: ReturnType<typeof applicantDeriveChange>): string {
  let list: unknown[] = [];
  try {
    if (typeof existingJson === "string" && existingJson.trim().startsWith("[")) {
      const parsed = JSON.parse(existingJson) as unknown[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch { list = []; }
  return JSON.stringify([...list, entry].slice(-100));
}

/* ═══════════════════════ ۲) نمای نام → موبایل (کل اکوسیستم) ═══════════════════════ */

/** منابع مجاز دفترچه — متقاضیان و مالکان (کارشناسان M4 عمداً نیستند: گارد سوگیری) */
const INDEX_REQUEST_SOURCES: readonly string[] = [
  "arm", "azarmelk", "royalmelk", "melketun", "melketun-website-public",
  // DIR-ASH-GOLDEN100-20261227 (گام دوم) — کلانشهر (v2 جهات) و آشیانه هم به دفترچهٔ
  // اکوسیستم تغذیه می‌شوند؛ حل‌گر بین‌دپارتمانی متقاضی M2 از این پس برای هر شش دپارتمان است
  "kalanshahr", "ashyaneh",
];

/** نمای نام‌کلید → مجموعهٔ موبایل‌ها — ساخت از کل دادهٔ زندهٔ ملکا */
export async function buildApplicantPhoneIndex(dbParam: PrismaClient | null): Promise<Map<string, Set<string>>> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const index = new Map<string, Set<string>>();
  const add = (name: unknown, mobile: unknown): void => {
    const mob = cleanIranMobile(mobile);
    if (!mob || typeof name !== "string") return;
    const nm = name.trim();
    if (nm.length < 3) return;
    const key = applicantNameKey(nm);
    if (!key) return;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key)!.add(mob);
  };

  // متقاضیان M2 منابع مشتری‌محور
  const reqRows = await db.requestRecord.findMany({
    where: { source: { in: [...INDEX_REQUEST_SOURCES] } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => [] as Array<{ customerName: string | null; customerMobile: string | null }>);
  for (const r of reqRows) add(r.customerName, r.customerMobile);

  // مالکان M1 همهٔ دپارتمان‌ها (رجیستری مالک + شبکهٔ تطبیق طلایی)
  const ownerRows = await db.propertyRecord.findMany({
    where: { rawOwnerName: { not: null } },
    select: { rawOwnerName: true, rawOwnerMobile: true },
  }).catch(() => [] as Array<{ rawOwnerName: string | null; rawOwnerMobile: string | null }>);
  for (const r of ownerRows) add(r.rawOwnerName, r.rawOwnerMobile);

  return index;
}

/* ═══════════════════════ ۳) حل‌گر بین‌دپارتمانی M2 ═══════════════════════ */

export interface XdbResolveStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;      // ردیف‌های نام‌دارِ بدون موبایل
  resolved: number;        // تیزحل‌شده با موبایل یکتا
  ambiguous: number;       // نام مشترک بین چند نفر — تهی ماند (صداقت)
  unresolved: number;      // کلید در هیچ دفترچه‌ای نبود
  indexKeys: number;       // اندازهٔ دفترچهٔ اکوسیستم
  durationMs: number;
}

export function xdbResolveJobId(source: string): string { return `applicant-xdb-${source}`; }

/**
 * شاهکار حل‌گر: برای هر ردیف M2 دپارتمان که نام متقاضی دارد و موبایل ندارد،
 * موبایل «یکتای» اکوسیستم را وصله می‌کند (قانون ۴ + provenance کامل).
 * فقط دادهٔ موجود ملکا — صفر تماس شبکه‌ای، صفر حدس.
 */
export async function resolveApplicantPhonesViaXdb(
  dbParam: PrismaClient | null,
  source: string,
  opts: { sourceRun?: string } = {},
): Promise<XdbResolveStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: XdbResolveStats = {
    state: "no_data", detail: "", candidates: 0, resolved: 0,
    ambiguous: 0, unresolved: 0, indexKeys: 0, durationMs: 0,
  };
  const runId = opts.sourceRun ?? `applicant-xdb-${source}-${Date.now()}`;

  const res = await withLock(db, `applicant-xdb:${source}`, async () => {
    const stats: XdbResolveStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    const rows = await db.requestRecord.findMany({
      where: { source, customerName: { not: null }, customerMobile: null },
      select: { id: true, customerName: true, fieldChanges: true },
    }).catch(() => [] as Array<{ id: string; customerName: string | null; fieldChanges: string | null }>);
    stats.candidates = rows.length;
    if (rows.length === 0) {
      stats.state = "no_data";
      stats.detail = "ردیف نام‌دارِ بدون موبایل نیست — حل‌گری لازم نیست";
      stats.durationMs = Date.now() - t0;
      return stats;
    }

    const index = await buildApplicantPhoneIndex(db);
    stats.indexKeys = index.size;

    let resolved = 0, ambiguous = 0, unresolved = 0;
    for (const row of rows) {
      const name = row.customerName ?? "";
      const key = applicantNameKey(name);
      const phones = index.get(key);
      const unique = phones ? pickUniquePhone(phones) : null;
      if (!phones || phones.size === 0) { unresolved += 1; continue; }
      if (!unique) { ambiguous += 1; continue; }
      try {
        await db.requestRecord.update({
          where: { id: row.id },
          data: {
            customerMobile: unique,
            rawCustomerMobile: unique,
            extractionBatchId: runId,
            extractedAt: new Date(),
            lastModifiedBy: "xdb_resolve",
            lastModifiedAt: new Date(),
            fieldChanges: appendFieldChangeEntry(
              row.fieldChanges,
              applicantDeriveChange("customerMobile", null, unique, "xdb_resolve", runId),
            ),
          } as never,
        });
        resolved += 1;
      } catch { /* ردیف قفل‌شده/حذف‌شده — رد صادقانه */ }
    }
    stats.resolved = resolved;
    stats.ambiguous = ambiguous;
    stats.unresolved = unresolved;
    stats.state = "ok";
    stats.detail = `حل‌گر بین‌دپارتمانی ${source}: ${resolved}/${stats.candidates} موبایل یکتا حل شد · ${ambiguous} مبهم (تهی صادقانه) · ${unresolved} بی‌کلید · دفترچه ${index.size} نام`;
    stats.durationMs = Date.now() - t0;

    await jobs.upsert({
      jobId: xdbResolveJobId(source), jobKind: "sync", status: "done",
      detail: { stage: "done", source: "applicant-resolver", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "APPLICANT_XDB_RESOLVE", actor: "applicant-resolver",
        detail: `${source}:candidates=${stats.candidates}:resolved=${resolved}:ambiguous=${ambiguous}:unresolved=${unresolved}:index=${index.size}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: source, source: "applicant-resolver" } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as XdbResolveStats), ran: true };
}
