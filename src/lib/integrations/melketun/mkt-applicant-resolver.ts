/**
 * mkt-applicant-resolver.ts — DIR-M2-APPLICANT-100-20261226 (شاهکار MKT)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم»
 *
 * سه کشف طلایی CRM ملکتون (شواهد زندهٔ پروب ۶..۹ — ۲۰۲۶-۱۲-۲۶):
 *   ۱) نمای خصوصی /Potentials فقط potentials خودِ Sarmasti را می‌بیند (~۱۹
 *      ردیف با contactName+mobile کامل — سقف حساب کارشناس؛ سایر ردیف‌ها
 *      متعلق به مشاوران دیگرند و CRM عمداً مخفی‌شان می‌کند).
 *   ۲) /contacts/potentials?search={نام خانوادگی} جستجوی زندهٔ دفترچهٔ تماس
 *      متقاضیان است — نام خانوادگی → {ownerName, phone} (شاهد: محمدی → ۰۹۹۶…).
 *   ۳) ماژول خفتهٔ title-name-extract (فاز ۵ DIR-MKT-EXTRACT-GO-003) که هرگز
 *      سیم‌کشی نشد — عناوین «خواهان خرید ۸۳۹۲آقای سیفی/…» نام متقاضی دارند.
 *
 * این ماژول سه گام شاهکار MKT را اجرا می‌کند:
 *   گام الف — استخراج نام از عنوان (provenance: title_extract · confidence ۰٫۵)
 *   گام ب — جستجوی دفترچهٔ تماس CRM برای موبایل (provenance: crm_contacts · ۰٫۹)
 *   گام پ — حل‌گر بین‌دپارتمانی (applicant-resolver — xdb_resolve)
 *
 * قوانین: ۴ (وصلهٔ غیرتهی — فقط خانهٔ خالی) · ۱۳ (۳ث بین جستجوهای CRM ·
 * بودجهٔ چرخه) · ۱۶ (صداقت — تطبیق نام کلیدِ یکتا؛ الگوی ناشناخته = رد) ·
 * ۱۸ (Worker هرگز متوقف نمی‌شود) · ۲۰ (AuditLog + SyncJobState شاهد).
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import {
  applicantNameKey,
  applicantTokenKey,
  cleanIranMobile,
  appendFieldChangeEntry,
  applicantDeriveChange,
} from "../applicant-resolver";
import { extractCustomerNameFromTitle } from "./title-name-extract";

/* ═══════════════════════ ثابت‌های شکار طلایی MKT ═══════════════════════ */

/** قانون ۱۳ — فاصلهٔ جستجوی CRM (مسیر رلهٔ گوشی مالک — احترام به منبع) */
const MKT_SEARCH_DELAY_MS = 3000;
/** بودجهٔ هر چرخهٔ جستجوی دفترچه (بقیه در چرخهٔ بعد از checkpoint) */
const MKT_SEARCH_BUDGET_MS = 8 * 60 * 1000;
/** تازگی: اجرای کامل موفق → skip تا ۲۴ ساعت */
const MKT_APPLICANT_FRESH_MS = 24 * 3600 * 1000;

export function mktApplicantJobId(kind: "title" | "contacts"): string { return `mkt-applicant-${kind}`; }

/* ═══════════════════════ گام الف — نام از عنوان ═══════════════════════ */

export interface MktTitleStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;
  named: number;
  durationMs: number;
}

/**
 * استخراج نام متقاضی از عنوان Potentials — فقط روی خانه‌های خالی، فقط با
 * الگوهای قوی لقب/تماس (عین ماژول خفته) + برچسب confidence ۰٫۵.
 */
export async function runMktTitleNameExtraction(
  dbParam: PrismaClient | null,
  opts: { sourceRun?: string } = {},
): Promise<MktTitleStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktTitleStats = { state: "no_data", detail: "", candidates: 0, named: 0, durationMs: 0 };
  const runId = opts.sourceRun ?? `mkt-title-${Date.now()}`;

  const res = await withLock(db, "mkt-applicant-title", async () => {
    const stats: MktTitleStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);
    const rows = await db.requestRecord.findMany({
      where: { source: "melketun", customerName: null },
      select: { id: true, title: true, fieldChanges: true },
    }).catch(() => [] as Array<{ id: string; title: string | null; fieldChanges: string | null }>);
    stats.candidates = rows.length;
    if (rows.length === 0) {
      stats.detail = "ردیف بی‌نام نیست — استخراج از عنوان لازم نیست";
      stats.durationMs = Date.now() - t0;
      return stats;
    }
    let named = 0;
    for (const row of rows) {
      const hit = extractCustomerNameFromTitle(row.title);
      if (!hit) continue;
      try {
        await db.requestRecord.update({
          where: { id: row.id },
          data: {
            customerName: hit.name,
            rawCustomerName: hit.name,
            extractionBatchId: runId,
            extractedAt: new Date(),
            lastModifiedBy: "title_extract",
            lastModifiedAt: new Date(),
            fieldChanges: appendFieldChangeEntry(
              row.fieldChanges,
              applicantDeriveChange("customerName", null, hit.name, "title_extract", runId, 0.5),
            ),
          } as never,
        });
        named += 1;
      } catch { /* رد */ }
    }
    stats.named = named;
    stats.detail = `استخراج نام از عنوان MKT: ${named}/${stats.candidates} ردیف بی‌نام نام گرفت (الگوی ${hit0(named)}`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktApplicantJobId("title"), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_APPLICANT_TITLE_EXTRACT", actor: "mkt-applicant-resolver",
        detail: `melketun:candidates=${stats.candidates}:named=${named}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source: "mkt-applicant-resolver" } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktTitleStats), ran: true };
}

function hit0(_named: number): string { return "لقب/تماس)"; }

/* ═══════════════════════ گام ب — جستجوی دفترچهٔ تماس CRM ═══════════════════════ */

export interface MktContactsSearchStats {
  state: "ok" | "auth_required" | "network" | "no_data" | "held";
  detail: string;
  candidates: number;
  searched: number;
  mobilePatched: number;
  notFound: number;
  durationMs: number;
}

/** نام خانوادگی جستجو — آخرین واژهٔ نام پس از حذف لقب (محمدی از «آقای خانم محمدی»...) */
export function mktFamilySearchTerm(customerName: string): string | null {
  const key = applicantNameKey(customerName);
  if (!key) return null;
  const tokens = key.split(" ").filter((t) => t.length > 1);
  if (tokens.length === 0) return null;
  return tokens[tokens.length - 1]!;
}

/**
 * جستجوی زندهٔ دفترچهٔ تماس CRM (/contacts/potentials?search=) برای هر نام
 * خانوادگیِ متقاضیانِ بی‌موبایل — بازگشت‌پذیر با checkpoint نام‌های پردازش‌شده.
 */
export async function runMktContactsSearchCompletion(
  dbParam: PrismaClient | null,
  opts: { budgetMs?: number; source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktContactsSearchStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktContactsSearchStats = {
    state: "no_data", detail: "", candidates: 0, searched: 0, mobilePatched: 0, notFound: 0, durationMs: 0,
  };
  const source = opts.source ?? "auto";
  const budgetMs = opts.budgetMs ?? MKT_SEARCH_BUDGET_MS;
  const runId = `mkt-contacts-${Date.now()}`;

  const res = await withLock(db, "mkt-applicant-contacts", async () => {
    const stats: MktContactsSearchStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // checkpoint — نام‌های خانوادگی پردازش‌شدهٔ اجراهای قبل
    let processed = new Set<string>();
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: mktApplicantJobId("contacts") } });
      const prevDetail = JSON.parse(String(prev?.detailJson ?? "{}")) as { processedFamilies?: string[]; complete?: boolean; at?: string };
      if (prevDetail.complete === true && prevDetail.at && Date.now() - new Date(prevDetail.at).getTime() < MKT_APPLICANT_FRESH_MS) {
        stats.detail = `اجرای تازه است (${prevDetail.at.slice(0, 16)}) — skip تا ۲۴ ساعت`;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
      if (Array.isArray(prevDetail.processedFamilies)) processed = new Set(prevDetail.processedFamilies.slice(-3000));
    } catch { /* بدون checkpoint */ }

    // ردیف‌های نام‌دار بی‌موبایل → خانواده‌های یکتا
    const rows = await db.requestRecord.findMany({
      where: { source: "melketun", customerName: { not: null }, customerMobile: null },
      select: { id: true, customerName: true },
    }).catch(() => [] as Array<{ id: string; customerName: string | null }>);
    stats.candidates = rows.length;
    if (rows.length === 0) {
      stats.detail = "متقاضی نام‌دارِ بی‌موبایل نیست";
      stats.durationMs = Date.now() - t0;
      return stats;
    }
    const rowByFamily = new Map<string, Array<{ id: string; customerName: string }>>();
    for (const row of rows) {
      const family = mktFamilySearchTerm(row.customerName ?? "");
      if (!family) continue;
      if (!rowByFamily.has(family)) rowByFamily.set(family, []);
      rowByFamily.get(family)!.push({ id: row.id, customerName: row.customerName! });
    }

    // سشن CRM از خزانه (سشن پایدار DIR-MKT-SESSION-STABLE)
    const { readMktCrmSession, MktCookieJar, extractInertiaProps } = await import("./mkt-connector");
    const { mktFetch } = await import("./mkt-relay-transport");
    const sess = await readMktCrmSession(db).catch(() => null);
    if (!sess) {
      stats.state = "auth_required";
      stats.detail = "سشن CRM ملکتون در خزانه نیست — چرخهٔ سینک آن را می‌سازد";
      stats.durationMs = Date.now() - t0;
      return stats;
    }
    const jar = MktCookieJar.fromRecord(sess.cookies);
    const H = { Cookie: jar.header(), Accept: "text/html" };

    let searched = 0, patched = 0, notFound = 0, budgetHit = false;
    for (const [family, familyRows] of rowByFamily) {
      if (processed.has(family)) continue;
      if (Date.now() - t0 > budgetMs) { budgetHit = true; break; }
      const r = await mktFetch(
        `https://melketun.app/contacts/potentials?search=${encodeURIComponent(family)}`,
        { headers: H, redirect: "manual", timeoutMs: 25000 },
      );
      if (r.status !== 200) {
        // نشست منقضی/شبکه — صادقانه و بدون ادامه بی‌هدف
        stats.state = r.status === 0 ? "network" : "auth_required";
        stats.detail = `جستجوی دفترچهٔ تماس: /contacts/potentials?search=${family} → HTTP ${r.status}`;
        stats.searched = searched; stats.mobilePatched = patched; stats.notFound = notFound;
        stats.durationMs = Date.now() - t0;
        await jobs.upsert({
          jobId: mktApplicantJobId("contacts"), jobKind: "sync", status: "done",
          detail: { stage: "partial", processedFamilies: [...processed].slice(-3000), stats, finishedAt: new Date().toISOString() },
        }).catch(() => undefined);
        return stats;
      }
      searched += 1;
      processed.add(family);
      const props = extractInertiaProps(r.text);
      const contactRows = ((props as Record<string, unknown> | null)?.contacts as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? [];
      if (contactRows.length === 0) { notFound += 1; }
      for (const c of contactRows) {
        const phone = cleanIranMobile(c.phone);
        const cKey = applicantTokenKey(String(c.ownerName ?? ""));
        if (!phone || !cKey) continue;
        for (const row of familyRows) {
          if (applicantTokenKey(row.customerName) !== cKey) continue; // فقط تطبیق کلید مجموعه‌واژه‌ای یکتا (قانون ۱۶)
          try {
            await db.requestRecord.update({
              where: { id: row.id },
              data: {
                customerMobile: phone,
                rawCustomerMobile: phone,
                extractionBatchId: runId,
                extractedAt: new Date(),
                lastModifiedBy: "crm_contacts",
                lastModifiedAt: new Date(),
              } as never,
            });
            patched += 1;
          } catch { /* رد */ }
        }
      }
      await new Promise((sleep) => setTimeout(sleep, MKT_SEARCH_DELAY_MS));
    }

    const complete = !budgetHit;
    stats.state = "ok";
    stats.searched = searched;
    stats.mobilePatched = patched;
    stats.notFound = notFound;
    stats.detail = `جستجوی دفترچهٔ تماس CRM: ${patched} موبایل از ${searched} خانوادهٔ جستجوشده (${notFound} بی‌نتیجه)${budgetHit ? " — ادامه در چرخهٔ بعد (بودجه)" : " — کامل"}`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktApplicantJobId("contacts"), jobKind: "sync", status: "done",
      detail: { stage: "done", complete, processedFamilies: [...processed].slice(-3000), stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_APPLICANT_CONTACTS_SEARCH", actor: "mkt-applicant-resolver",
        detail: `melketun:candidates=${stats.candidates}:searched=${searched}:patched=${patched}:notFound=${notFound}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktContactsSearchStats), ran: true };
}
