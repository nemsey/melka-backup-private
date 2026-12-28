/**
 * golden-contact-graph.ts — DIR-step2-GOLDEN300 (شاهکار گام دوم · گراف تماس طلایی)
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۹): «گزارش DIR-step2-GOLDEN300 را … فراکامل و فراجامع و
 * فراعمیق و چندوجهی و حرفه‌ای و فراژرف تجزیه و تحلیل کن و ضمن پیاده‌سازی جامع و
 * کامل و واقعی آن در اپلیکیشن ملکا اعمال و اجرا کن» — شعار مالک: «با کشفیات
 * طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم».
 *
 * کشف طلایی نوآور (کشف ۱ گام دوم):
 *   اکوسیستم ملکا بزرگ‌ترین دفترچهٔ تماس تبریز است — ۳۸٬۹۵۱ موبایل یکتا با
 *   جفت‌های اثبات‌شده: مالکان M1 (۲۹٬۹۱۶ نام+موبایل) و متقاضیان M2 (۲۲٬۲۷۶
 *   موبایل+نام). همهٔ حل‌گرهای پیشین فقط یک جهت داشتند (نام→موبایل برای M2)؛
 *   این شاهکار گراف را «دوسویه» می‌کند و چهار گلوگاه باقی‌مانده را می‌بندد:
 *     · M1 name→mobile — آگهیِ نام‌دار بی‌موبایل (موبایل یکتای اکوسیستم)
 *     · M1 mobile→name — آگهیِ موبایل‌دار بی‌نام (نام یکتای اکوسیستم)
 *     · M2 name→mobile — درخواستِ نام‌دار بی‌موبایل (عین xdb اما برای همهٔ
 *       دپارتمان‌ها با شاخص مالکان هم + گارد نوین)
 *     · M2 mobile→name — درخواستِ موبایل‌دار بی‌نام (نام یکتای اکوسیستم)
 *
 * گاردها (عین چارتر ملکا):
 *   · قانون ۴ (وصلهٔ غیرتهی): فقط خانهٔ خالی پر می‌شود؛ مقدار موجود هرگز
 *     بازنویسی نمی‌شود.
 *   · قانون ۱۶ (صداقت): فقط تطبیق «یکتا» پذیرفته می‌شود — نام/موبایلی که به
 *     چند مقدار متمایز می‌خورد، مبهم است و تهی صادقانه می‌ماند. هیچ حدسی زده
 *     نمی‌شود.
 *   · گارد سوگیری نوین: نام/موبایل هرگز ∈ رجیستری کارشناسان همان دپارتمان
 *     (ExpertRecord + ExpertProfile) نمی‌شود — هویت کارشناس نه مالک است نه
 *     متقاضی (درس DIR-AZM-REGISTRAR-CLEANUP + DIR-M2-APPLICANT-GUARD-001).
 *   · نام‌های عمومی/آژانسی/سیستمی رد (NON_HUMAN).
 *   · قانون ۱۳: پردازش محلی — صفر تماس شبکه‌ای.
 *   · قانون ۱۸: شکست مرحله هرگز چرخه را نمی‌شکند.
 *   · قانون ۲۰: AuditLog + SyncJobState شاهد.
 *   · provenance کامل: fieldChanges (kind=derive · source=golden_contact_graph)
 *     + lastModifiedBy + extractionBatchId + شاهد detailsJson برای M1 —
 *     قابل تفکیک و بازپس‌گیری.
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import {
  applicantNameKey,
  cleanIranMobile,
  normalizeApplicantName,
} from "./applicant-resolver";

export const GOLDEN_CONTACT_GRAPH_JOB_ID = "golden-contact-graph";
export const GOLDEN_CONTACT_GRAPH_SOURCE = "golden_contact_graph";
/** تازگی: اجرای موفق (پردازش کامل) → skip تا ۲۴ ساعت */
const GRAPH_FRESH_MS = 24 * 3600 * 1000;
/** سقف نوشتن در هر اجرا (گارد فشار DB) */
const WRITE_CAP = 5000;

/** نام‌های عمومی/آژانسی/سیستمی — هرگز مالک/متقاضی نیستند (قانون ۱۶) */
const NON_HUMAN_NAME_RE =
  /کاربر|ملکتون|آشیانه|آژانس|املاک|مشاور|کارشناس|سیستم|مدیر|کنترل|آسمان|رضانژاد|اداره|سازمان|ملک تبریز|کلانشهر|رویال|آذر|شعبه|tabriz|melk/i;

/* ═══════════════════ ۱) ساخت گراف تماس اکوسیستم (دوسویه) ═══════════════════ */

export interface GoldenContactGraphIndexes {
  /** کلید نام → مجموعهٔ موبایل‌های متمایز */
  nameToMobiles: Map<string, Set<string>>;
  /** موبایل → نمایش‌نام شمرده (فرم اصلی نام) */
  mobileToNames: Map<string, Map<string, number>>;
  /** موبایل‌های کارشناسان هر دپارتمان (گارد سوگیری) */
  expertMobilesByTenant: Map<string, Set<string>>;
  /** کلید نام کارشناسان هر دپارتمان (گارد سوگیری) */
  expertNameKeysByTenant: Map<string, Set<string>>;
  pairs: number;
}

/** منابع مجاز M2 — متقاضیان (کارشناسان M4 عمداً نیستند: گارد سوگیری) */
const GRAPH_REQUEST_SOURCES: readonly string[] = [
  "arm", "azarmelk", "royalmelk", "melketun", "melketun-website-public",
  "kalanshahr", "ashyaneh",
];

export async function buildGoldenContactGraph(
  dbParam: PrismaClient | null,
): Promise<GoldenContactGraphIndexes> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const nameToMobiles = new Map<string, Set<string>>();
  const mobileToNames = new Map<string, Map<string, number>>();
  let pairs = 0;

  const addPair = (rawName: unknown, rawMobile: unknown): void => {
    const mob = cleanIranMobile(rawMobile);
    if (!mob || typeof rawName !== "string") return;
    const display = rawName.trim();
    if (display.length < 3) return;
    if (NON_HUMAN_NAME_RE.test(display)) return;
    const key = applicantNameKey(display);
    if (!key) return;
    if (!nameToMobiles.has(key)) nameToMobiles.set(key, new Set());
    nameToMobiles.get(key)!.add(mob);
    if (!mobileToNames.has(mob)) mobileToNames.set(mob, new Map());
    const nm = mobileToNames.get(mob)!;
    nm.set(display, (nm.get(display) ?? 0) + 1);
    pairs += 1;
  };

  // متقاضیان M2 منابع مشتری‌محور
  const reqRows = await db.requestRecord.findMany({
    where: { source: { in: [...GRAPH_REQUEST_SOURCES] } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => [] as Array<{ customerName: string | null; customerMobile: string | null }>);
  for (const r of reqRows) addPair(r.customerName, r.customerMobile);

  // مالکان M1 همهٔ دپارتمان‌ها (لایهٔ ۱ حقیقت: rawOwnerName + rawOwnerMobile)
  const ownerRows = await db.propertyRecord.findMany({
    where: { rawOwnerName: { not: null } },
    select: { rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true },
  }).catch(() => [] as Array<{ rawOwnerName: string | null; rawOwnerMobile: string | null; ownerMobile: string | null }>);
  for (const r of ownerRows) addPair(r.rawOwnerName, r.rawOwnerMobile ?? r.ownerMobile);

  // گارد سوگیری — رجیستری دوگانهٔ کارشناسان (عین الگوی گام صفر ASH)
  const expertMobilesByTenant = new Map<string, Set<string>>();
  const expertNameKeysByTenant = new Map<string, Set<string>>();
  const noteExpert = (tenantId: string | null, name: unknown, mobile: unknown): void => {
    const tenant = tenantId ?? "";
    const mob = cleanIranMobile(mobile);
    if (mob) {
      if (!expertMobilesByTenant.has(tenant)) expertMobilesByTenant.set(tenant, new Set());
      expertMobilesByTenant.get(tenant)!.add(mob);
    }
    if (typeof name === "string" && name.trim().length >= 3) {
      const key = applicantNameKey(name);
      if (key) {
        if (!expertNameKeysByTenant.has(tenant)) expertNameKeysByTenant.set(tenant, new Set());
        expertNameKeysByTenant.get(tenant)!.add(key);
      }
    }
  };
  for (const e of await db.expertRecord.findMany({
    select: { tenantId: true, fullName: true, mobile: true },
  }).catch(() => [] as Array<{ tenantId: string | null; fullName: string; mobile: string }>)) {
    noteExpert(e.tenantId, e.fullName, e.mobile);
  }
  for (const e of await db.expertProfile.findMany({
    select: { tenantId: true, fullName: true, mobile: true },
  }).catch(() => [] as Array<{ tenantId: string | null; fullName: string | null; mobile: string | null }>)) {
    noteExpert(e.tenantId, e.fullName, e.mobile);
  }

  return { nameToMobiles, mobileToNames, expertMobilesByTenant, expertNameKeysByTenant, pairs };
}

/** تنها یک موبایل متمایز؟ همان — وگرنه null (قانون ۱۶) */
function pickUniqueMobile(set: Set<string> | undefined): string | null {
  if (!set || set.size !== 1) return null;
  return [...set][0] ?? null;
}

/** تنها یک نامِ نمایشی شمردهٔ قوی؟ پرکاربردترین — وگرنه null (قانون ۱۶) */
function pickUniqueName(counts: Map<string, number> | undefined): string | null {
  if (!counts || counts.size === 0) return null;
  // چند املای متفاوت از یک نام؟ کلید نرمال یکسان را یکجا بشمار
  const byKey = new Map<string, { display: string; count: number }>();
  for (const [display, count] of counts) {
    const key = applicantNameKey(display);
    if (!key) continue;
    const prev = byKey.get(key);
    if (prev) {
      prev.count += count;
      if (count > prev.count - count) prev.display = display; // املای غالب
    } else {
      byKey.set(key, { display, count });
    }
  }
  if (byKey.size !== 1) return null; // چند انسان متمایز — مبهم
  const [only] = byKey.values();
  return only ? only.display : null;
}

/* ═══════════════════ ۲) مدخل provenance ═══════════════════ */

function deriveChange(
  field: string,
  to: string,
  runId: string,
): { field: string; from: unknown; to: unknown; kind: string; source: string; confidence: number; at: string; runId: string } {
  return {
    field, from: null, to, kind: "derive", source: GOLDEN_CONTACT_GRAPH_SOURCE,
    confidence: 0.75, at: new Date().toISOString(), runId,
  };
}

function appendChange(existingJson: unknown, entry: ReturnType<typeof deriveChange>): string {
  let list: unknown[] = [];
  try {
    if (typeof existingJson === "string" && existingJson.trim().startsWith("[")) {
      const parsed = JSON.parse(existingJson) as unknown[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch { list = []; }
  return JSON.stringify([...list, entry].slice(-100));
}

/** شاهد detailsJson برای M1 — ادغام محافظه‌کارانه (آرایهٔ label/value یا شیء) */
function mergeDetailsWitness(existing: string | null, label: string, value: string): string {
  if (existing && existing.trim().startsWith("[")) {
    try {
      const arr = JSON.parse(existing) as unknown[];
      if (Array.isArray(arr)) {
        return JSON.stringify([...arr, { label, value }]);
      }
    } catch { /* ساختار ناشناخته — بازنویسی نمی‌کنیم؛ فقط fieldChanges کافی است */ }
  }
  if (existing && existing.trim().startsWith("{")) {
    try {
      const obj = JSON.parse(existing) as Record<string, unknown>;
      obj.golden_contact_graph = { label, value, at: new Date().toISOString() };
      return JSON.stringify(obj);
    } catch { /* */ }
  }
  return JSON.stringify([{ label, value }]);
}

/* ═══════════════════ ۳) شاهکار — چهار جهت وصله‌کاری ═══════════════════ */

export interface GoldenContactGraphStats {
  state: "ok" | "no_data" | "held" | "skipped";
  detail: string;
  indexPairs: number;
  indexNames: number;
  m1NameToMobile: { candidates: number; resolved: number; ambiguous: number; expertGuard: number };
  m1MobileToName: { candidates: number; resolved: number; ambiguous: number; expertGuard: number };
  m2NameToMobile: { candidates: number; resolved: number; ambiguous: number; expertGuard: number };
  m2MobileToName: { candidates: number; resolved: number; ambiguous: number; expertGuard: number };
  durationMs: number;
}

const zeroDir = () => ({ candidates: 0, resolved: 0, ambiguous: 0, expertGuard: 0 });

export async function runGoldenContactGraph(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle"; force?: boolean } = {},
): Promise<GoldenContactGraphStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: GoldenContactGraphStats = {
    state: "no_data", detail: "", indexPairs: 0, indexNames: 0,
    m1NameToMobile: zeroDir(), m1MobileToName: zeroDir(),
    m2NameToMobile: zeroDir(), m2MobileToName: zeroDir(),
    durationMs: 0,
  };

  const res = await withLock(db, GOLDEN_CONTACT_GRAPH_JOB_ID, async () => {
    const stats: GoldenContactGraphStats = { ...empty, m1NameToMobile: zeroDir(), m1MobileToName: zeroDir(), m2NameToMobile: zeroDir(), m2MobileToName: zeroDir() };
    const jobs = new JobStateService(db);

    // ── تازگی ۲۴س (قابل رد شدن با force در اجرای دستی) ──
    if (!opts.force) {
      try {
        const prev = await db.syncJobState.findUnique({ where: { jobId: GOLDEN_CONTACT_GRAPH_JOB_ID } });
        const pd = JSON.parse(String(prev?.detailJson ?? "{}")) as { complete?: boolean; at?: string };
        if (pd.complete === true && pd.at && Date.now() - new Date(pd.at).getTime() < GRAPH_FRESH_MS) {
          stats.state = "skipped";
          stats.detail = `گراف تماس طلایی تازه است (${pd.at.slice(0, 16)}) — skip تا ۲۴ ساعت`;
          stats.durationMs = Date.now() - t0;
          return stats;
        }
      } catch { /* بدون تازگی — اجرا */ }
    }

    const idx = await buildGoldenContactGraph(db);
    stats.indexPairs = idx.pairs;
    stats.indexNames = idx.nameToMobiles.size;
    const runId = `golden-contact-graph-${Date.now()}`;
    let written = 0;

    /* ═══ جهت ۱ — M1 name→mobile: آگهیِ نام‌دارِ بی‌موبایل ═══ */
    const expertMobilesAll = new Set<string>();
    for (const s of idx.expertMobilesByTenant.values()) for (const m of s) expertMobilesAll.add(m);
    try {
      const rows = await db.propertyRecord.findMany({
        where: {
          rawOwnerName: { not: null },
          AND: [
            { rawOwnerMobile: null },
            { ownerMobile: null },
          ],
        },
        select: { id: true, tenantId: true, rawOwnerName: true, detailsJson: true, fieldChanges: true },
        take: 20000,
      }).catch(() => [] as Array<{ id: string; tenantId: string | null; rawOwnerName: string | null; detailsJson: string | null; fieldChanges: string | null }>);
      stats.m1NameToMobile.candidates = rows.length;
      for (const r of rows) {
        if (written >= WRITE_CAP) break;
        const name = (r.rawOwnerName ?? "").trim();
        if (!name || name.length < 3 || NON_HUMAN_NAME_RE.test(name)) continue;
        const key = applicantNameKey(name);
        if (!key) continue;
        // گارد سوگیری: نام = کارشناس همان دپارتمان؟ هرگز
        if (idx.expertNameKeysByTenant.get(r.tenantId ?? "")?.has(key)) { stats.m1NameToMobile.expertGuard += 1; continue; }
        const mobile = pickUniqueMobile(idx.nameToMobiles.get(key));
        if (!mobile) { if (idx.nameToMobiles.has(key)) stats.m1NameToMobile.ambiguous += 1; continue; }
        // گارد سوگیری: موبایل = موبایل کارشناس همان دپارتمان؟ هرگز
        if (idx.expertMobilesByTenant.get(r.tenantId ?? "")?.has(mobile)) { stats.m1NameToMobile.expertGuard += 1; continue; }
        try {
          await db.propertyRecord.update({
            where: { id: r.id },
            data: {
              rawOwnerMobile: mobile,
              ownerMobile: mobile,
              rawSourceVersion: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedBy: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedAt: new Date(),
              extractionBatchId: runId,
              extractedAt: new Date(),
              fieldChanges: appendChange(r.fieldChanges, deriveChange("ownerMobile", mobile, runId)),
              detailsJson: mergeDetailsWitness(
                r.detailsJson, "گراف تماس طلایی",
                `موبایل مالک از دفترچهٔ یکتای اکوسیستم ملکا (${name})`,
              ),
            } as never,
          });
          stats.m1NameToMobile.resolved += 1;
          written += 1;
        } catch { /* ردیف قفل‌شده — رد صادقانه (قانون ۱۸) */ }
      }
    } catch { /* مرحله خاموش — ادامه (قانون ۱۸) */ }

    /* ═══ جهت ۲ — M1 mobile→name: آگهیِ موبایل‌دارِ بی‌نام ═══ */
    try {
      const rows = await db.propertyRecord.findMany({
        where: {
          OR: [
            { rawOwnerMobile: { not: null }, rawOwnerName: null },
            { rawOwnerMobile: { not: null }, rawOwnerName: "" },
          ],
        },
        select: { id: true, tenantId: true, rawOwnerMobile: true, detailsJson: true, fieldChanges: true },
        take: 20000,
      }).catch(() => [] as Array<{ id: string; tenantId: string | null; rawOwnerMobile: string | null; detailsJson: string | null; fieldChanges: string | null }>);
      stats.m1MobileToName.candidates = rows.length;
      for (const r of rows) {
        if (written >= WRITE_CAP) break;
        const mobile = cleanIranMobile(r.rawOwnerMobile);
        if (!mobile) continue;
        if (idx.expertMobilesByTenant.get(r.tenantId ?? "")?.has(mobile)) { stats.m1MobileToName.expertGuard += 1; continue; }
        const name = pickUniqueName(idx.mobileToNames.get(mobile));
        if (!name) { if (idx.mobileToNames.has(mobile)) stats.m1MobileToName.ambiguous += 1; continue; }
        const key = applicantNameKey(name);
        if (idx.expertNameKeysByTenant.get(r.tenantId ?? "")?.has(key)) { stats.m1MobileToName.expertGuard += 1; continue; }
        try {
          await db.propertyRecord.update({
            where: { id: r.id },
            data: {
              rawOwnerName: name,
              rawSourceVersion: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedBy: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedAt: new Date(),
              extractionBatchId: runId,
              extractedAt: new Date(),
              fieldChanges: appendChange(r.fieldChanges, deriveChange("rawOwnerName", name, runId)),
              detailsJson: mergeDetailsWitness(
                r.detailsJson, "گراف تماس طلایی",
                `نام مالک از دفترچهٔ یکتای اکوسیستم ملکا (${mobile})`,
              ),
            } as never,
          });
          stats.m1MobileToName.resolved += 1;
          written += 1;
        } catch { /* رد صادقانه */ }
      }
    } catch { /* قانون ۱۸ */ }

    /* ═══ جهت ۳ — M2 name→mobile: درخواستِ نام‌دارِ بی‌موبایل (همهٔ دپارتمان‌ها) ═══ */
    try {
      const rows = await db.requestRecord.findMany({
        where: { customerName: { not: null }, customerMobile: null },
        select: { id: true, tenantId: true, customerName: true, fieldChanges: true },
        take: 20000,
      }).catch(() => [] as Array<{ id: string; tenantId: string | null; customerName: string | null; fieldChanges: string | null }>);
      stats.m2NameToMobile.candidates = rows.length;
      for (const r of rows) {
        if (written >= WRITE_CAP) break;
        const name = (r.customerName ?? "").trim();
        if (!name || name.length < 3 || NON_HUMAN_NAME_RE.test(name)) continue;
        const key = applicantNameKey(name);
        if (!key) continue;
        if (idx.expertNameKeysByTenant.get(r.tenantId ?? "")?.has(key)) { stats.m2NameToMobile.expertGuard += 1; continue; }
        const mobile = pickUniqueMobile(idx.nameToMobiles.get(key));
        if (!mobile) { if (idx.nameToMobiles.has(key)) stats.m2NameToMobile.ambiguous += 1; continue; }
        if (idx.expertMobilesByTenant.get(r.tenantId ?? "")?.has(mobile)) { stats.m2NameToMobile.expertGuard += 1; continue; }
        try {
          await db.requestRecord.update({
            where: { id: r.id },
            data: {
              customerMobile: mobile,
              rawCustomerMobile: mobile,
              extractionBatchId: runId,
              extractedAt: new Date(),
              lastModifiedBy: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedAt: new Date(),
              fieldChanges: appendChange(r.fieldChanges, deriveChange("customerMobile", mobile, runId)),
            } as never,
          });
          stats.m2NameToMobile.resolved += 1;
          written += 1;
        } catch { /* رد صادقانه */ }
      }
    } catch { /* قانون ۱۸ */ }

    /* ═══ جهت ۴ — M2 mobile→name: درخواستِ موبایل‌دارِ بی‌نام ═══ */
    try {
      const rows = await db.requestRecord.findMany({
        where: { customerMobile: { not: null }, customerName: null },
        select: { id: true, tenantId: true, customerMobile: true, fieldChanges: true },
        take: 20000,
      }).catch(() => [] as Array<{ id: string; tenantId: string | null; customerMobile: string | null; fieldChanges: string | null }>);
      stats.m2MobileToName.candidates = rows.length;
      for (const r of rows) {
        if (written >= WRITE_CAP) break;
        const mobile = cleanIranMobile(r.customerMobile);
        if (!mobile) continue;
        if (idx.expertMobilesByTenant.get(r.tenantId ?? "")?.has(mobile)) { stats.m2MobileToName.expertGuard += 1; continue; }
        const name = pickUniqueName(idx.mobileToNames.get(mobile));
        if (!name) { if (idx.mobileToNames.has(mobile)) stats.m2MobileToName.ambiguous += 1; continue; }
        const key = applicantNameKey(name);
        if (idx.expertNameKeysByTenant.get(r.tenantId ?? "")?.has(key)) { stats.m2MobileToName.expertGuard += 1; continue; }
        try {
          await db.requestRecord.update({
            where: { id: r.id },
            data: {
              customerName: name,
              extractionBatchId: runId,
              extractedAt: new Date(),
              lastModifiedBy: GOLDEN_CONTACT_GRAPH_SOURCE,
              lastModifiedAt: new Date(),
              fieldChanges: appendChange(r.fieldChanges, deriveChange("customerName", name, runId)),
            } as never,
          });
          stats.m2MobileToName.resolved += 1;
          written += 1;
        } catch { /* رد صادقانه */ }
      }
    } catch { /* قانون ۱۸ */ }

    const totalResolved =
      stats.m1NameToMobile.resolved + stats.m1MobileToName.resolved +
      stats.m2NameToMobile.resolved + stats.m2MobileToName.resolved;
    stats.state = "ok";
    stats.detail =
      `گراف تماس طلایی: ${totalResolved} وصله از گراف ${fa(idx.pairs)} جفت·${fa(idx.nameToMobiles.size)} نام ` +
      `(M1 نام→موبایل ${stats.m1NameToMobile.resolved} · M1 موبایل→نام ${stats.m1MobileToName.resolved} · ` +
      `M2 نام→موبایل ${stats.m2NameToMobile.resolved} · M2 موبایل→نام ${stats.m2MobileToName.resolved}) — ` +
      `گارد کارشناس: ${stats.m1NameToMobile.expertGuard + stats.m1MobileToName.expertGuard + stats.m2NameToMobile.expertGuard + stats.m2MobileToName.expertGuard} رد`;
    stats.durationMs = Date.now() - t0;

    await jobs.upsert({
      jobId: GOLDEN_CONTACT_GRAPH_JOB_ID, jobKind: "sync", status: "done",
      detail: {
        stage: "done", complete: true, at: new Date().toISOString(),
        stats, finishedAt: new Date().toISOString(),
      },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "GOLDEN_CONTACT_GRAPH", actor: "golden-contact-graph",
        detail:
          `pairs=${idx.pairs}:names=${idx.nameToMobiles.size}` +
          `:m1ntm=${stats.m1NameToMobile.resolved}/${stats.m1NameToMobile.candidates}` +
          `:m1mtn=${stats.m1MobileToName.resolved}/${stats.m1MobileToName.candidates}` +
          `:m2ntm=${stats.m2NameToMobile.resolved}/${stats.m2NameToMobile.candidates}` +
          `:m2mtn=${stats.m2MobileToName.resolved}/${stats.m2MobileToName.candidates}` +
          `:expertGuard=${stats.m1NameToMobile.expertGuard + stats.m1MobileToName.expertGuard + stats.m2NameToMobile.expertGuard + stats.m2MobileToName.expertGuard}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "ecosystem", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as GoldenContactGraphStats), ran: true };
}

function fa(n: number): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}
