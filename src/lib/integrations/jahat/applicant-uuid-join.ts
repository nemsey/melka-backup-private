/**
 * applicant-uuid-join.ts — DIR-M2-APPLICANT-100-20261226 (شاهکار KSH/RLM)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم»
 *
 * کشف طلایی (شواهد زندهٔ پروب ۱۰ — ۲۰۲۶-۱۲-۲۶):
 *   API جهات برای درخواست‌های ثبت‌شده در پنل (source=PANEL)، شمارهٔ موبایل
 *   متقاضی را در نقش USER پنهان می‌کند (user.phoneNumber = null)؛ اما:
 *     · هر درخواست «userId» یکتای متقاضی دارد (clientEstateRequest/get و
 *       ردیف‌های getRelatedCustomers).
 *     · شبکهٔ تطبیق CRM همان userId را در «relations.owners» املاکِ مرتبط با
 *       «id + phoneNumber» برمی‌گرداند (UserBaseDto کامل).
 *   ⟵ پیوند UUID: متقاضی‌ای که خودش مالکِ املاکِ ثبت‌شده در همان پلتفرم است،
 *      موبایلش دقیقاً (بدون هیچ حدس نامی) حل می‌شود.
 *
 * گاردها:
 *   · سوگیری ممنوع (درس DIR-AZM-REGISTRAR-CLEANUP): اگر userId متقاضی همان
 *     creatorId/advisorId همان درخواست باشد → رد (کارشناس ثبت‌کننده ≠ متقاضی).
 *   · تعارض موبایل برای یک uuid مالک → مبهم → رد صادقانه (قانون ۱۶).
 *   · قانون ۴: فقط خانهٔ خالی (customerMobile = null) وصله می‌شود.
 *   · provenance: fieldChanges (kind=derive · source=uuid_join · ۰٫۹۵) +
 *     lastModifiedBy + extractionBatchId — قابل تفکیک و بازپس‌گیری.
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, type JahatDepartment } from "./departments";
import { goldenGet, goldenRows, loadGoldenEstateTargets } from "./golden-extractor";
import {
  appendFieldChangeEntry,
  applicantDeriveChange,
  cleanIranMobile,
} from "../applicant-resolver";

/* ═══════════════════════ ثابت‌ها ═══════════════════════ */

/** حداکثر املاک فاز الف (جمع‌آوری متقاضیان)
 *  DIR-MKT-KSH-GOLDEN200-20261227 (ثانیاً · شاهکار KSH) — دوبرابر شد:
 *  پوشش کامل ۷۹۵ ملک KSH نیازمند پیمایش سریع‌تر است (۲۴تازگی + بودجه حاکم). */
const JOIN_ESTATE_CAP = 280;
/** حداکثر بذرهای درخواست فاز ب (جمع‌آوری مالکان uuid-دار) — همان دوبرابر شدن */
const JOIN_REQUEST_SEED_CAP = 280;
/** توقف هوشمند: چند بذر پی‌درپی بدون سود */
const JOIN_DRY_RUN_LIMIT = 6;
/** بودجهٔ زمانی هر چرخه — DIR-MKT-KSH-GOLDEN200: همراه سقف دوبرابر، +۲ دقیقه */
const JOIN_BUDGET_MS = 10 * 60 * 1000;
/** تازگی: اجرای کامل موفق → skip تا ۲۴ ساعت */
const JOIN_FRESH_MS = 24 * 3600 * 1000;

export function goldenApplicantJoinJobId(key: string): string { return `golden-applicant-join-${key}`; }

/* ═══════════════════════ مدل‌های داخلی ═══════════════════════ */

interface ApplicantRecord {
  requestId: string;
  userUuid: string | null;
  userName: string | null;
  userPhone: string | null;
  creatorUuid: string | null;
  advisorUuid: string | null;
}

/** نقشهٔ مالکان: uuid → موبایل (تعارض = null — قانون ۱۶) */
type OwnerPhoneMap = Map<string, string | null>;

/** ادغام مالک تازه در نقشه — تعارض شماره‌ها = مبهم */
function mergeOwnerPhone(map: OwnerPhoneMap, uuid: string, phone: string | null): void {
  if (!phone) return;
  const prev = map.get(uuid);
  if (prev === undefined) { map.set(uuid, phone); return; }
  if (prev === null) return; // قبلاً مبهم — مبهم می‌ماند
  if (prev !== phone) map.set(uuid, null); // تعارض → مبهم
}

/** GET طلایی با پوشش شبکهٔ ناپایدار (۴ تلاش با پشتیبانی backoff) */
async function joinGet(
  db: PrismaClient,
  dept: JahatDepartment,
  path: string,
  query: Record<string, string | number>,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; text: string }> {
  let last: { ok: false; status: number; text: string } = { ok: false, status: 0, text: "network" };
  for (let i = 0; i < 4; i++) {
    const r = await goldenGet(db, dept, path, query);
    if (r.ok) return r;
    last = r;
    if (r.status === 401 || r.status === 403) return r; // رد نقش — تلاش بیشتر بی‌معنا
    await new Promise((s) => setTimeout(s, 1200 * (i + 1)));
  }
  return last;
}

/* ═══════════════════════ شاهکار پیوند UUID ═══════════════════════ */

export interface GoldenApplicantJoinStats {
  state: "ok" | "auth_required" | "network" | "no_data" | "held";
  detail: string;
  applicantsSeen: number;      // متقاضیان یکتای دیده‌شده در فاز الف
  directPhones: number;       // موبایل عین خودِ user (درخواست‌های ساید/سایت)
  ownersIndexed: number;      // مالکان uuid-دار فاز ب
  uuidJoined: number;        // حل‌شده از پیوند uuid ↔ مالک
  mobilePatched: number;     // وصلهٔ واقعی روی M2
  biasSkipped: number;       // رد سوگیری (متقاضی = ثبت‌کننده)
  ambiguousOwners: number;   // uuid مالک با موبایل متعارض — رد
  estatesWalked: number;
  seedsWalked: number;
  durationMs: number;
}

/**
 * شاهکار KSH/RLM — پیوند UUID متقاضی↔مالک از شبکهٔ تطبیق CRM:
 *   فاز الف: getRelatedCustomers(estateId) → {requestId, userId, user.phone}
 *   فاز ب: getRelatedEstates(requestId) → relations.owners[{id, phoneNumber}]
 *   پیوند: userId متقاضی ∈ مالکان → موبایل دقیق (سهم ۰٪ حدس، ۱۰۰٪ شناسهٔ یکتا)
 */
export async function runGoldenApplicantUuidJoin(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "cycle"; budgetMs?: number } = {},
): Promise<GoldenApplicantJoinStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const dept = getJahatDepartment(deptKey);
  const empty: GoldenApplicantJoinStats = {
    state: "auth_required", detail: "", applicantsSeen: 0, directPhones: 0, ownersIndexed: 0,
    uuidJoined: 0, mobilePatched: 0, biasSkipped: 0, ambiguousOwners: 0, estatesWalked: 0, seedsWalked: 0, durationMs: 0,
  };
  if (!dept || dept.dialect !== "v2-public") {
    return { ...empty, detail: "دپارتمان v2 (جهات) نیست — پیوند UUID فقط برای کلانشهر/رویال‌ملک است", ran: false };
  }
  const source = opts.source ?? "auto";
  const budgetMs = opts.budgetMs ?? JOIN_BUDGET_MS;
  const runId = `applicant-join-${dept.key}-${Date.now()}`;

  const res = await withLock(db, `golden:applicant-join:${dept.key}`, async () => {
    const stats: GoldenApplicantJoinStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // checkpoint — نقشهٔ مالکان انباشته + بذرهای پردازش‌شده
    let ownerMap: OwnerPhoneMap = new Map();
    let processedEstates = new Set<string>();
    let processedSeeds = new Set<string>();
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: goldenApplicantJoinJobId(dept.key) } });
      const prevDetail = JSON.parse(String(prev?.detailJson ?? "{}")) as {
        complete?: boolean; at?: string;
        ownerMap?: Array<[string, string | null]>;
        processedEstates?: string[]; processedSeeds?: string[];
      };
      if (prevDetail.complete === true && prevDetail.at && Date.now() - new Date(prevDetail.at).getTime() < JOIN_FRESH_MS) {
        stats.detail = `اجرای پیوند تازه است (${prevDetail.at.slice(0, 16)}) — skip تا ۲۴ ساعت`;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
      if (Array.isArray(prevDetail.ownerMap)) ownerMap = new Map(prevDetail.ownerMap);
      if (Array.isArray(prevDetail.processedEstates)) processedEstates = new Set(prevDetail.processedEstates.slice(-2000));
      if (Array.isArray(prevDetail.processedSeeds)) processedSeeds = new Set(prevDetail.processedSeeds.slice(-2000));
    } catch { /* بدون checkpoint */ }

    await jobs.upsert({
      jobId: goldenApplicantJoinJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "applicants", at: new Date().toISOString() },
    }).catch(() => undefined);

    /* ── فاز الف — متقاضیان (getRelatedCustomers بر املاک uuid-دار) ── */
    const applicants = new Map<string, ApplicantRecord>(); // requestId → رکورد
    const targets = await loadGoldenEstateTargets(db, dept);
    const estateUuids = targets
      .map((t) => t.estateUuid)
      .filter((u): u is string => u !== null && !processedEstates.has(u))
      .slice(0, JOIN_ESTATE_CAP);
    let dryStreak = 0;
    walkA: for (const estateUuid of estateUuids) {
      let fresh = 0;
      for (let page = 1; page <= 20; page++) {
        const r = await joinGet(db, dept, "/api/v1/crm/getRelatedCustomers", { estateId: estateUuid, page, limit: 100, onlyMine: "false" });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            stats.state = "auth_required";
            stats.detail = `دسترسی شبکهٔ تطبیق رد شد (HTTP ${r.status})`;
            stats.durationMs = Date.now() - t0;
            return stats;
          }
          break; // این ملک تمام — ملک بعدی
        }
        const rows = goldenRows(r.data);
        if (rows.length === 0) break;
        stats.estatesWalked += 1;
        for (const row of rows) {
          const er = (row.estateRequest ?? row) as Record<string, unknown> | null;
          if (!er || typeof er.id !== "string") continue;
          const user = er.user as Record<string, unknown> | undefined;
          const creator = er.creator as Record<string, unknown> | undefined;
          const advisor = er.advisor as Record<string, unknown> | undefined;
          const userUuid = user && typeof user.id === "string" ? user.id : null;
          const rec: ApplicantRecord = {
            requestId: er.id,
            userUuid,
            userName: user && typeof user.firstName === "string" ? `${user.firstName} ${user.lastName ?? ""}`.trim() : null,
            userPhone: user ? cleanIranMobile(user.phoneNumber) : null,
            creatorUuid: creator && typeof creator.id === "string" ? creator.id : null,
            advisorUuid: advisor && typeof advisor.id === "string" ? advisor.id : null,
          };
          if (!applicants.has(er.id)) { applicants.set(er.id, rec); fresh += 1; }
        }
        if (rows.length < 100) break;
        if (Date.now() - t0 > budgetMs * 0.5) break walkA; // نیم‌بودجه برای فاز الف
      }
      processedEstates.add(estateUuid);
      dryStreak = fresh > 0 ? 0 : dryStreak + 1;
      if (dryStreak >= JOIN_DRY_RUN_LIMIT && applicants.size > 0) break;
      if (Date.now() - t0 > budgetMs * 0.5) break;
    }
    stats.applicantsSeen = applicants.size;

    /* ── فاز ب — مالکان uuid-دار (getRelatedEstates بر بذرهای درخواست) ── */
    const seedIds = [...applicants.keys()]
      .filter((id) => !processedSeeds.has(id))
      .slice(0, JOIN_REQUEST_SEED_CAP);
    dryStreak = 0;
    walkB: for (const requestId of seedIds) {
      let freshOwners = 0;
      for (let page = 1; page <= 20; page++) {
        const r = await joinGet(db, dept, "/api/v1/crm/getRelatedEstates", { requestId, page, limit: 100, onlyMine: "false" });
        if (!r.ok) break; // این بذر تمام
        const rows = goldenRows(r.data);
        if (rows.length === 0) break;
        stats.seedsWalked += 1;
        for (const row of rows) {
          const relations = (row.relations ?? null) as Record<string, unknown> | null;
          const estate = (row.estate ?? null) as Record<string, unknown> | null;
          if (!estate || typeof estate.id !== "string") continue;
          const ownersRaw = Array.isArray(relations?.owners) ? (relations!.owners as Array<Record<string, unknown>>) : [];
          for (const o of ownersRaw) {
            const oUuid = typeof o.id === "string" ? o.id : null;
            if (!oUuid || ownerMap.has(oUuid)) continue;
            mergeOwnerPhone(ownerMap, oUuid, cleanIranMobile(o.phoneNumber));
            freshOwners += 1;
          }
        }
        if (rows.length < 100) break;
        if (Date.now() - t0 > budgetMs) break walkB;
      }
      processedSeeds.add(requestId);
      dryStreak = freshOwners > 0 ? 0 : dryStreak + 1;
      if (dryStreak >= JOIN_DRY_RUN_LIMIT && ownerMap.size > 0) break;
      if (Date.now() - t0 > budgetMs) break;
    }
    stats.ownersIndexed = [...ownerMap.entries()].filter(([, p]) => p !== null).length;
    stats.ambiguousOwners = ownerMap.size - stats.ownersIndexed;

    /* ── پیوند و وصله (قانون ۴ + provenance) ── */
    let directPhones = 0, uuidJoined = 0, patched = 0, biasSkipped = 0;
    for (const rec of applicants.values()) {
      if (!rec.userUuid) continue;
      // گارد سوگیری: متقاضی = ثبت‌کننده/مشاور همان درخواست
      if (rec.userUuid === rec.creatorUuid || rec.userUuid === rec.advisorUuid) { biasSkipped += 1; continue; }
      const phone = rec.userPhone ?? ownerMap.get(rec.userUuid) ?? null;
      if (!phone) continue;
      if (rec.userPhone) directPhones += 1;
      else uuidJoined += 1;
      try {
        const existing = await db.requestRecord.findUnique({
          where: { requestCode: `${dept.codePrefix}${rec.requestId}` },
          select: { id: true, customerMobile: true, fieldChanges: true },
        });
        if (!existing || existing.customerMobile) continue; // قانون ۴ — خانهٔ پر هرگز بازنویسی نمی‌شود
        await db.requestRecord.update({
          where: { id: existing.id },
          data: {
            customerMobile: phone,
            rawCustomerMobile: phone,
            extractionBatchId: runId,
            extractedAt: new Date(),
            lastModifiedBy: "uuid_join",
            lastModifiedAt: new Date(),
            fieldChanges: appendFieldChangeEntry(
              existing.fieldChanges,
              applicantDeriveChange("customerMobile", null, phone, "uuid_join", runId, 0.95),
            ),
          } as never,
        });
        patched += 1;
      } catch { /* رد */ }
    }
    stats.directPhones = directPhones;
    stats.uuidJoined = uuidJoined;
    stats.mobilePatched = patched;
    stats.biasSkipped = biasSkipped;
    const complete = Date.now() - t0 <= budgetMs;
    stats.state = "ok";
    stats.detail = `پیوند UUID متقاضی↔مالک ${dept.fa}: ${stats.applicantsSeen} متقاضی · ${stats.ownersIndexed} مالک uuid-دار · ${patched} موبایل وصله شد (مستقیم ${directPhones} · پیوند ${uuidJoined}) · رد سوگیری ${biasSkipped}`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: goldenApplicantJoinJobId(dept.key), jobKind: "sync", status: "done",
      detail: {
        source, stage: "done", complete,
        ownerMap: [...ownerMap.entries()].slice(-4000),
        processedEstates: [...processedEstates].slice(-2000),
        processedSeeds: [...processedSeeds].slice(-2000),
        stats, finishedAt: new Date().toISOString(),
      },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "GOLDEN_APPLICANT_JOIN", actor: "applicant-uuid-join",
        detail: `${dept.key}:applicants=${stats.applicantsSeen}:owners=${stats.ownersIndexed}:patched=${patched}:direct=${directPhones}:joined=${uuidJoined}:biasSkipped=${biasSkipped}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: dept.key, source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as GoldenApplicantJoinStats), ran: true };
}
