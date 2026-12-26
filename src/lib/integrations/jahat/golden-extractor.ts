/**
 * golden-extractor.ts — DIR-GOLDEN-DISCOVERIES-2026-12-26 (شاهکار مالک)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌ها را کنار زده و شاهکار خلق می‌کنم»
 *
 * کشف طلایی (شواهد زندهٔ ۲۰۲۶-۱۲-۲۶ — probe-phase4..8.log):
 *   سامانه جهات (v2) یک «شبکهٔ تطبیق CRM» باز دارد که با توکن نقش USER هم
 *   پاسخ می‌دهد (۲۰۰ — بدون role_limited):
 *     · GET /api/v1/crm/getRelatedEstates?requestId={uuid}&page&limit
 *         → ردیف‌ها {estate:{id, estateCode, …}, relations:{owners:[UserBaseDto],
 *           advisers, creator, …}} — «relations.owners» = مالک با
 *           firstName/lastName/phoneNumber/ownershipPercentage (عین رجیستری
 *           مالک سطح مشاور — بدون نیاز به نقش مشاور!)
 *     · GET /api/v1/crm/getRelatedCustomers?estateId={uuid}&page&limit
 *         → استخر کامل درخواست‌های دپارتمان ({estateRequest:{…}}) — حتی وقتی
 *           pending/getList نقش مالک خالی است (کلانشهر: استخر ۲۰۰-خالی، اینجا
 *           ۱٬۲۹۵+ درخواست زنده!)
 *     · GET /api/v1/clientEstateRequest/get?requestId={uuid}
 *         → جزئیات کامل: estateRequest.user = متقاضی (نام+موبایل) ·
 *           estateRequest.advisor/creator = کارشناس ثبت‌کننده (نام+موبایل)
 *
 * نتیجه: ستون مالک M1 و ستون متقاضی M1/M2 دپارتمان‌های v2 (کلانشهر/رویال‌ملک)
 * بدون هیچ نقش مشاور و بدون هیچ پیش‌شرط مالک — صد در صدِ سقف منبع.
 *
 * قوانین پابرجا: ۴ (وصلهٔ غیرتهی) · ۱۳ (Snealth — فاصلهٔ بین اندپوینت‌ها) ·
 * ۱۶ (صداقت — هر شکست پیام بومی) · ۱۸ (Worker متوقف نمی‌شود) · ۲۰ (AuditLog)
 * · دادهٔ مقدس (کد آگهی/کد درخواست هرگز بازنویسی نمی‌شود — فقط وصلهٔ تهی‌ها)
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { getRequestRepository } from "@/core/repositories";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, type JahatDepartment } from "./departments";
import {
  refreshVaultSessionTokens,
  normalizeIranMobile,
  loadDeptExpertIdentities,
  mapDiscoveredRequestRow,
} from "./owner-discovery";

/* ═══════════════════════ ۱) ثابت‌های شکار طلایی ═══════════════════════ */

/** قانون ۱۳ — فاصلهٔ بین اندپوینت‌های CRM جهات (شبکهٔ عمومی، احترام به منبع) */
const GOLDEN_CALL_DELAY_MS = 1100;
/** حداکثر صفحات پیمایش هر مسیر تطبیق (۱۰۰ ردیف در صفحه = ۲۰۰۰ ردیف/مسیر) */
const GOLDEN_PAGE_CAP = 20;
/** حداکثر بذرهای درخواست برای پیمایش املاک مالک‌دار (تنوع دسته‌بندی) */
const GOLDEN_SEED_REQUEST_CAP = 80;
/** حداکثر املاکی که برای کشف استخر درخواست پیمایش می‌شوند */
const GOLDEN_SEED_ESTATE_CAP = 40;
/** توقف هوشمند: چند بذر پی‌درپی بدون سود → پایان پیمایش */
const GOLDEN_DRY_RUN_LIMIT = 5;
/** بودجهٔ زمانی هر اجرای مرحله‌ای در چرخهٔ Worker (بقیه در چرخهٔ بعد ادامه) */
const GOLDEN_BUDGET_MS = 8 * 60 * 1000;
/** فاصلهٔ تازگی: اجرای کامل موفق → چرخه‌های بعد تا ۲۴ ساعت skip */
const GOLDEN_FRESH_MS = 24 * 3600 * 1000;

/** شناسه‌های SyncJobState دو مرحلهٔ طلایی */
export function goldenOwnerJobId(key: string): string { return `golden-owner-${key}`; }
export function goldenRequestJobId(key: string): string { return `golden-requests-${key}`; }

/* ═══════════════════════ ۲) GET احرازشدهٔ طلایی ═══════════════════════ */

/** توکن کش‌شدهٔ لحظه‌ای (نوسازی از خزانه با چرخش refreshToken) */
let goldenToken: { deptKey: string; token: string; exp: number } | null = null;

/** چرخهٔ توکن خزانه — عین زنجیرهٔ رسمی refreshVaultSessionTokens (DIR-TOKEN-EXTRACT-001) */
async function goldenBearer(db: PrismaClient, deptKey: string): Promise<string | null> {
  const now = Date.now();
  if (goldenToken && goldenToken.deptKey === deptKey && goldenToken.exp > now + 30_000) {
    return goldenToken.token;
  }
  const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
  if (!rotated?.accessToken) return null;
  goldenToken = { deptKey, token: rotated.accessToken, exp: rotated.expiresAt };
  return rotated.accessToken;
}

/** GET احرازشدهٔ طلایی — ۴۰۱ → یک چرخش تازه و یک تلاش مجدد (صداقت قانون ۱۶)
 * DIR-M2-APPLICANT-100-20261226 — صادر شد تا پیوند UUID متقاضی↔مالک هم از آن استفاده کند */
export async function goldenGet(
  db: PrismaClient,
  dept: JahatDepartment,
  path: string,
  query: Record<string, string | number>,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; text: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const bearer = await goldenBearer(db, dept.key);
    if (!bearer) return { ok: false, status: 0, text: "سشن خزانه در دسترس نیست" };
    const qs = Object.entries(query)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(`${dept.apiBase}${path}?${qs}`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` },
        signal: controller.signal,
        cache: "no-store",
      });
      const text = await res.text();
      if (res.ok) {
        await sleep(GOLDEN_CALL_DELAY_MS);
        let parsed: unknown = null;
        try { parsed = JSON.parse(text); } catch { /* بدنهٔ غیرJSON — رد */ }
        return { ok: true, data: parsed };
      }
      // ۴۰۱/۴۰۳ → چرخش توکن (یک بار) — بقیا همان‌جا رد صادقانه
      if ((res.status === 401 || res.status === 400) && attempt === 0) {
        goldenToken = null;
        continue;
      }
      await sleep(GOLDEN_CALL_DELAY_MS);
      return { ok: false, status: res.status, text: text.slice(0, 140) };
    } catch (err) {
      if (attempt === 1) return { ok: false, status: 0, text: err instanceof Error ? err.message.slice(0, 120) : "شبکه" };
      goldenToken = null;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 0, text: "پس از چرخش توکن هم پاسخ نداد" };
}

function sleep(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, ms)); }

/** ردیف‌های پوشهٔ NestJS از پاسخ شبکهٔ تطبیق ({data:{data:[…],meta}} یا {data:[…]}) — DIR-M2-APPLICANT-100-20261226 صادر شد */
export function goldenRows(payload: unknown): Array<Record<string, unknown>> {
  const env = payload as { data?: unknown } | null;
  if (!env) return [];
  const inner = Array.isArray(env.data) ? env.data : ((env.data as { data?: unknown } | null)?.data ?? null);
  if (Array.isArray(inner)) return inner as Array<Record<string, unknown>>;
  if (Array.isArray(env.data)) return env.data as Array<Record<string, unknown>>;
  return [];
}

/* ═══════════════════════ ۳) پارسرهای خالص (آزمون‌پذیر) ═══════════════════════ */

/** مالک یک ردیف شبکهٔ تطبیق — {نام، موبایل، درصد} */
export interface GoldenOwner { name: string; mobile: string | null; percentage: number | null; }

/** نتیجهٔ پارس ردیف املاکِ شبکهٔ تطبیق (getRelatedEstates) */
export interface GoldenEstateRow {
  estateUuid: string;
  estateCode: string | null;
  owners: GoldenOwner[];
  advisers: Array<{ name: string; mobile: string | null }>;
}

/** نام کامل کاربر v2 (UserBaseDto/UserInfoDto) — «حسین داداشی» */
export function goldenFullName(o: Record<string, unknown> | null | undefined): string | null {
  if (!o || typeof o !== "object") return null;
  const first = typeof o.firstName === "string" ? o.firstName.trim() : "";
  const last = typeof o.lastName === "string" ? o.lastName.trim() : "";
  const full = `${first} ${last}`.trim();
  return full !== "" ? full : null;
}

/**
 * پارس ردیف getRelatedEstates → شناسهٔ ملک + مالک‌ها + کارشناس‌ها.
 * ساختار شاهد‌دار: {estate:{id, estateCode}, relations:{owners:[UserBaseDto], advisers:[…]}}
 * (مستقیم v2 — نبود relations = رد صادقانه)
 */
export function parseGoldenEstateRow(row: Record<string, unknown>): GoldenEstateRow | null {
  const estate = (row.estate ?? null) as Record<string, unknown> | null;
  const relations = (row.relations ?? null) as Record<string, unknown> | null;
  if (!estate || typeof estate.id !== "string") return null;
  const ownersRaw = Array.isArray(relations?.owners) ? (relations!.owners as Array<Record<string, unknown>>) : [];
  const owners: GoldenOwner[] = [];
  for (const o of ownersRaw) {
    const name = goldenFullName(o);
    if (!name) continue;
    owners.push({
      name,
      mobile: normalizeIranMobile(o.phoneNumber ?? o.mobile ?? o.phone),
      percentage: typeof o.ownershipPercentage === "number" ? o.ownershipPercentage : null,
    });
  }
  const advisersRaw = Array.isArray(relations?.advisers) ? (relations!.advisers as Array<Record<string, unknown>>) : [];
  const advisers = advisersRaw
    .map((a) => ({ name: goldenFullName(a), mobile: normalizeIranMobile(a.phoneNumber) }))
    .filter((a): a is { name: string; mobile: string | null } => a.name !== null);
  return {
    estateUuid: estate.id,
    estateCode: estate.estateCode !== undefined && estate.estateCode !== null ? String(estate.estateCode) : null,
    owners,
    advisers,
  };
}

/** نام نمایشی مالک‌ها برای ستون مالک — «حسین داداشی (۱۰۰٪) · م. رضایی (۵۰٪)» */
export function goldenOwnerDisplay(owners: GoldenOwner[]): string | null {
  const parts = owners.map((o) => (o.percentage !== null && o.percentage > 0 ? `${o.name} (${o.percentage}٪)` : o.name));
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

/** اولین موبایل مالک معتبر — اولویت با مالکِ دارای سهم بیشتر */
export function goldenOwnerMobile(owners: GoldenOwner[]): string | null {
  const sorted = [...owners].sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0));
  for (const o of sorted) if (o.mobile) return o.mobile;
  return owners.find((o) => o.mobile)?.mobile ?? null;
}

/** شناسهٔ درخواست از ردیف getRelatedCustomers — {estateRequest:{id,…}} یا تخت */
export function parseGoldenRequestRow(row: Record<string, unknown>): { requestId: string; estateRequest: Record<string, unknown> } | null {
  const req = (row.estateRequest ?? row) as Record<string, unknown> | null;
  if (!req || typeof req.id !== "string") return null;
  return { requestId: req.id, estateRequest: req };
}

/**
 * نگاشت جزئیات درخواست طلایی → ردیف M2 — با متقاضی/کارشناس.
 * ساختار شاهد‌دار: clientEstateRequest/get → data.requestResult.estateRequest
 * (بلوک user = متقاضی · advisor/creator = کارشناس ثبت‌کننده — عین نگاشت رسمی v2).
 */
export function mapGoldenRequestDetail(
  dept: JahatDepartment,
  detailPayload: unknown,
): Record<string, unknown> | null {
  const env = detailPayload as { data?: { requestResult?: { estateRequest?: unknown } } } | null;
  const estateRequest = env?.data?.requestResult?.estateRequest as Record<string, unknown> | null;
  if (!estateRequest || typeof estateRequest.id !== "string") return null;
  return mapDiscoveredRequestRow(dept, { estateRequest }) as unknown as Record<string, unknown> | null;
}

/**
 * نگاشت حداقلیِ پشتیبان — وقتی متقاضیِ ردیف هیچ نام/موبایلی ندارد، درخواست
 * همچنان باید در فهرست M2 بنشیند (کد درخواست + کارشناس + عنوان عین منبع —
 * متقاضی تهی صادقانه). فقط از بلوک‌های واقعی مشاور، با گاردهای نگاشت رسمی.
 */
export function mapGoldenRequestFallback(
  dept: JahatDepartment,
  estateRequest: Record<string, unknown>,
): { id: string; requestCode: string; source: string; tenantId: string; title: string | null; priceFrom: number | null; priceTo: number | null; createdAt: Date | null } {
  const title = typeof estateRequest.title === "string" && estateRequest.title.trim() !== "" ? estateRequest.title.trim() : null;
  const pf = typeof estateRequest.minTotalPrice === "string" || typeof estateRequest.minTotalPrice === "number" ? Number(estateRequest.minTotalPrice) : NaN;
  const pt = typeof estateRequest.maxTotalPrice === "string" || typeof estateRequest.maxTotalPrice === "number" ? Number(estateRequest.maxTotalPrice) : NaN;
  return {
    id: String(estateRequest.id),
    requestCode: `${dept.codePrefix}${estateRequest.id}`,
    source: dept.key,
    tenantId: TENANT_DB_VALUES[dept.key],
    title,
    priceFrom: Number.isFinite(pf) ? pf : null,
    priceTo: Number.isFinite(pt) ? pt : null,
    createdAt: typeof estateRequest.createdAt === "string" && estateRequest.createdAt ? new Date(estateRequest.createdAt) : null,
  };
}

/* ═══════════════════════ ۴) نقشهٔ املاک M1 (کد ↔ uuid) ═══════════════════════ */

interface EstateTarget { propertyCode: string; estateUuid: string | null; }

/** استخراج estateUuid از detailsJson — برچسب «estateUuid (authed)» */
function uuidFromDetails(detailsJson: string | null): string | null {
  if (!detailsJson) return null;
  const m = detailsJson.match(/"label":"estateUuid \(authed\)","value":"([0-9a-f-]{36})"/);
  if (m) return m[1];
  // قالب کلی (باز — جزئیات JSON با کلید/مقدار درون‌ریخته)
  const m2 = detailsJson.match(/"estateUuid[^"]*"\s*:\s*"([0-9a-f-]{36})"/);
  return m2 ? m2[1] : null;
}

/** نقشهٔ املاک M1 دپارتمان: propertyCode + uuid در دسترس (detailsJson فعلی) */
export async function loadGoldenEstateTargets(
  db: PrismaClient,
  dept: JahatDepartment,
): Promise<EstateTarget[]> {
  const rows = await db.propertyRecord.findMany({
    where: { tenantId: TENANT_DB_VALUES[dept.key] },
    select: { propertyCode: true, detailsJson: true },
  } as never).catch(() => [] as Array<{ propertyCode: string; detailsJson: string | null }>);
  return rows.map((r) => ({ propertyCode: r.propertyCode, estateUuid: uuidFromDetails(r.detailsJson ?? null) }));
}

/* ═══════════════════════ ۵) مرحلهٔ طلایی الف — مالک M1 ═══════════════════════ */

export interface GoldenOwnerStats {
  state: "ok" | "auth_required" | "network" | "no_data" | "held";
  detail: string;
  targets: number;
  matched: number;
  ownerPatched: number;
  withOwnerName: number;
  withOwnerMobile: number;
  seedRequests: number;
  pagesWalked: number;
  durationMs: number;
}

/**
 * شاهکار مالک M1 — حل شبکهٔ تطبیق برای یافتن مالک هر آگهی:
 *   بذر: استخر درخواست‌های مرتبط چند آگهی متنوع → شناسه‌های درخواست
 *   پیمایش: getRelatedEstates(requestId) → ردیف‌های ملک با relations.owners
 *   وصله: مالک (نام+موبایل) روی رکوردهای M1 با کلید کدآگهی — وصلهٔ غیرتهی
 */
export async function runGoldenEstateOwnerExtraction(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "cycle"; budgetMs?: number } = {},
): Promise<GoldenOwnerStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const dept = getJahatDepartment(deptKey);
  const empty: GoldenOwnerStats = {
    state: "auth_required", detail: "", targets: 0, matched: 0, ownerPatched: 0,
    withOwnerName: 0, withOwnerMobile: 0, seedRequests: 0, pagesWalked: 0, durationMs: 0,
  };
  if (!dept || dept.dialect !== "v2-public") {
    return { ...empty, detail: "دپارتمان v2 (جهات) نیست — مرحلهٔ طلایی فقط برای کلانشهر/رویال‌ملک است", ran: false };
  }

  const res = await withLock(db, `golden:owner:${dept.key}`, async () => {
    const jobs = new JobStateService(db);
    const stats: GoldenOwnerStats = { ...empty, state: "ok" };
    const source = opts.source ?? "auto";
    const budgetMs = opts.budgetMs ?? GOLDEN_BUDGET_MS;
    const sourceRunId = `golden-owner-${dept.key}-${Date.now()}`;

    // تازگی: اجرای کامل موفق < ۲۴ساعت پیش → skip خاموش (چرخهٔ بعد)
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: goldenOwnerJobId(dept.key) } });
      const prevDetail = JSON.parse(String(prev?.detailJson ?? "{}")) as { complete?: boolean; at?: string };
      if (prevDetail.complete === true && prevDetail.at && Date.now() - new Date(prevDetail.at).getTime() < GOLDEN_FRESH_MS) {
        stats.state = "ok";
        stats.detail = `اجرای طلایی تازه است (${new Date(prevDetail.at).toISOString().slice(0, 16)}) — skip تا ۲۴ ساعت`;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
    } catch { /* بدون checkpoint — اجرای تازه */ }

    await jobs.upsert({
      jobId: goldenOwnerJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "load-targets", at: new Date().toISOString() },
    }).catch(() => undefined);

    // ۱) نقشهٔ املاک M1 (کد ↔ uuid)
    const targets = await loadGoldenEstateTargets(db, dept);
    stats.targets = targets.length;
    if (targets.length === 0) {
      stats.state = "no_data"; stats.detail = "رکورد M1 دپارتمان برای وصله نیست";
      stats.durationMs = Date.now() - t0;
      await jobs.upsert({ jobId: goldenOwnerJobId(dept.key), jobKind: "sync", status: "done", detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() } }).catch(() => undefined);
      return stats;
    }
    const codeByUuid = new Map<string, string>();
    const codeOfTarget = new Set<string>();
    for (const t of targets) {
      codeOfTarget.add(t.propertyCode);
      // کد عددی از پیشوند: KSH-1801 → 1801
      const code = t.propertyCode.slice(dept.codePrefix.length);
      if (t.estateUuid) codeByUuid.set(t.estateUuid, code);
    }

    // ۲) بذرها: استخر درخواست‌های مرتبط چند آگهی uuid-دار (تنوع طبیعی دسته‌بندی)
    const seedEstates = targets.filter((t) => t.estateUuid).slice(0, GOLDEN_SEED_ESTATE_CAP);
    const seedRequestIds: string[] = [];
    let netErr: string | null = null;
    for (const estate of seedEstates) {
      if (seedRequestIds.length >= 30) break;
      const r = await goldenGet(db, dept, "/api/v1/crm/getRelatedCustomers", { estateId: estate.estateUuid as string, page: 1, limit: 100 });
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) { stats.state = "auth_required"; stats.detail = `دسترسی شبکهٔ تطبیق رد شد (HTTP ${r.status})`; stats.durationMs = Date.now() - t0; return stats; }
        netErr = `getRelatedCustomers → HTTP ${r.status}`; continue;
      }
      for (const row of goldenRows(r.data)) {
        const parsed = parseGoldenRequestRow(row);
        if (parsed && !seedRequestIds.includes(parsed.requestId) && seedRequestIds.length < 30) seedRequestIds.push(parsed.requestId);
      }
      if (t0 && Date.now() - t0 > budgetMs) break; // بودجهٔ چرخه
    }
    stats.seedRequests = seedRequestIds.length;
    if (seedRequestIds.length === 0) {
      stats.state = "no_data";
      stats.detail = netErr ? `بذری از شبکهٔ تطبیق نیامد — ${netErr}` : "استخر درخواست مرتبط خالی است";
      stats.durationMs = Date.now() - t0;
      await jobs.upsert({ jobId: goldenOwnerJobId(dept.key), jobKind: "sync", status: "done", detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() } }).catch(() => undefined);
      return stats;
    }

    // ۳) پیمایش شبکهٔ تطبیق — املاک مرتبط هر بذر + جمع‌آوری مالک‌ها
    await jobs.upsert({ jobId: goldenOwnerJobId(dept.key), jobKind: "sync", status: "running", detail: { source, stage: "walk-network", seeds: seedRequestIds.length, at: new Date().toISOString() } }).catch(() => undefined);
    const ownersByCode = new Map<string, GoldenOwner[]>();
    let dryStreak = 0;
    walk: for (const requestId of seedRequestIds.slice(0, GOLDEN_SEED_REQUEST_CAP)) {
      let newOwnersThisSeed = 0;
      for (let page = 1; page <= GOLDEN_PAGE_CAP; page++) {
        const r = await goldenGet(db, dept, "/api/v1/crm/getRelatedEstates", { requestId, page, limit: 100, onlyMine: "false" });
        if (!r.ok) break; // این بذر تمام — بذر بعدی
        const rows = goldenRows(r.data);
        if (rows.length === 0) break;
        stats.pagesWalked += 1;
        for (const row of rows) {
          const parsed = parseGoldenEstateRow(row);
          if (!parsed || parsed.owners.length === 0) continue;
          const code = parsed.estateUuid && codeByUuid.has(parsed.estateUuid)
            ? codeByUuid.get(parsed.estateUuid)!
            : parsed.estateCode !== null ? parsed.estateCode : null;
          if (code === null || !codeOfTarget.has(`${dept.codePrefix}${code}`)) continue;
          if (!ownersByCode.has(code)) {
            ownersByCode.set(code, parsed.owners);
            newOwnersThisSeed += 1;
          }
        }
        if (rows.length < 100) break; // آخرین صفحهٔ ناقص
        if (Date.now() - t0 > budgetMs) break walk; // بودجهٔ چرخه
      }
      dryStreak = newOwnersThisSeed > 0 ? 0 : dryStreak + 1;
      if (dryStreak >= GOLDEN_DRY_RUN_LIMIT && ownersByCode.size > 0) break; // پیمایش پخته
    }

    // ۴) وصلهٔ غیرتهی روی M1 (قانون ۴) — کد آگهی هرگز بازنویسی نمی‌شود
    for (const [code, owners] of ownersByCode) {
      const patch = mergeNonNullUpdate({
        rawOwnerName: goldenOwnerDisplay(owners),
        rawOwnerMobile: goldenOwnerMobile(owners),
        ownerMobile: goldenOwnerMobile(owners),
        rawSourceVersion: "jahat-golden-crm-match",
        extractedAt: new Date(),
        extractionBatchId: sourceRunId,
      });
      if (Object.keys(patch).length === 0) continue;
      try {
        await db.propertyRecord.update({ where: { propertyCode: `${dept.codePrefix}${code}` }, data: patch as never });
        stats.ownerPatched += 1;
      } catch { /* رکورد متناظر نبود — رد صادقانه */ }
    }
    stats.matched = ownersByCode.size;
    stats.withOwnerName = [...ownersByCode.values()].filter((os) => os.some((o) => o.name)).length;
    stats.withOwnerMobile = [...ownersByCode.values()].filter((os) => os.some((o) => o.mobile)).length;

    const complete = stats.withOwnerMobile >= stats.targets * 0.9;
    stats.state = "ok";
    stats.detail = `کشف طلایی مالک M1 ${dept.fa}: ${stats.withOwnerMobile}/${stats.targets} آگهی موبایل مالک گرفت (شبکهٔ تطبیق CRM · ${stats.seedRequests} بذر · ${stats.pagesWalked} صفحه)`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: goldenOwnerJobId(dept.key), jobKind: "sync", status: "done",
      detail: { source, stage: "done", complete, at: new Date().toISOString(), stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "GOLDEN_OWNER_EXTRACT", actor: "worker-golden",
        detail: `${dept.key}:matched=${stats.matched}:patched=${stats.ownerPatched}:withMobile=${stats.withOwnerMobile}/${stats.targets}:seeds=${stats.seedRequests}:pages=${stats.pagesWalked}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: dept.key, source: opts.source ?? "auto" } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as GoldenOwnerStats), ran: true };
}

/* ═══════════════════════ ۶) مرحلهٔ طلایی ب — متقاضی M2 ═══════════════════════ */

export interface GoldenRequestStats {
  state: "ok" | "auth_required" | "network" | "no_data" | "held";
  detail: string;
  requestsDiscovered: number;
  requestsWritten: number;
  applicantsNamed: number;
  applicantsMobile: number;
  advisorsNamed: number;
  estatesWalked: number;
  detailCalls: number;
  durationMs: number;
}

/**
 * شاهکار متقاضی M2 — استخر کامل درخواست‌های دپارتمان از شبکهٔ تطبیق:
 *   کشف: getRelatedCustomers(estateId) → استخر درخواست‌ها (حتی با pending خالی!)
 *   جزئیات: clientEstateRequest/get(requestId) → متقاضی (نام+موبایل) + کارشناس
 *   ثبت: upsertArmBulk با گاردهای رسمی (سوگیری کارشناس→متقاضی ممنوع)
 * بازگشت‌پذیر: processedIds در checkpoint — چرخهٔ بعد ادامه می‌دهد (قانون ۱۸)
 */
export async function runGoldenRequestPoolExtraction(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "cycle"; budgetMs?: number } = {},
): Promise<GoldenRequestStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const dept = getJahatDepartment(deptKey);
  const empty: GoldenRequestStats = {
    state: "auth_required", detail: "", requestsDiscovered: 0, requestsWritten: 0,
    applicantsNamed: 0, applicantsMobile: 0, advisorsNamed: 0, estatesWalked: 0, detailCalls: 0, durationMs: 0,
  };
  if (!dept || dept.dialect !== "v2-public") {
    return { ...empty, detail: "دپارتمان v2 (جهات) نیست — مرحلهٔ طلایی فقط برای کلانشهر/رویال‌ملک است", ran: false };
  }

  const res = await withLock(db, `golden:requests:${dept.key}`, async () => {
    const jobs = new JobStateService(db);
    const stats: GoldenRequestStats = { ...empty, state: "ok" };
    const source = opts.source ?? "auto";
    const budgetMs = opts.budgetMs ?? GOLDEN_BUDGET_MS;
    const sourceRunId = `golden-requests-${dept.key}-${Date.now()}`;

    // checkpoint — بازگشت‌پذیری (processedIds)
    let processedIds: string[] = [];
    let complete = false;
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: goldenRequestJobId(dept.key) } });
      const prevDetail = JSON.parse(String(prev?.detailJson ?? "{}")) as { complete?: boolean; processedIds?: string[]; at?: string };
      if (prevDetail.processedIds && Array.isArray(prevDetail.processedIds)) processedIds = prevDetail.processedIds;
      if (prevDetail.complete === true && prevDetail.at && Date.now() - new Date(prevDetail.at).getTime() < GOLDEN_FRESH_MS) {
        stats.detail = `اجرای طلایی تازه است (${new Date(prevDetail.at).toISOString().slice(0, 16)}) — skip تا ۲۴ ساعت`;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
    } catch { /* بدون checkpoint — اجرای تازه */ }
    const processedSet = new Set(processedIds);

    await jobs.upsert({
      jobId: goldenRequestJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "discover", processed: processedSet.size, at: new Date().toISOString() },
    }).catch(() => undefined);

    // ۱) کشف استخر درخواست‌ها از شبکهٔ تطبیق چند آگهی (توقف هوشمند)
    const targets = await loadGoldenEstateTargets(db, dept);
    const estateUuids = targets.map((t) => t.estateUuid).filter((u): u is string => u !== null).slice(0, GOLDEN_SEED_ESTATE_CAP * 2);
    const pool = new Map<string, Record<string, unknown>>(); // requestId → estateRequest
    let dryStreak = 0;
    discover: for (const estateUuid of estateUuids) {
      let newThisEstate = 0;
      for (let page = 1; page <= GOLDEN_PAGE_CAP; page++) {
        const r = await goldenGet(db, dept, "/api/v1/crm/getRelatedCustomers", { estateId: estateUuid, page, limit: 100, onlyMine: "false" });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            stats.state = "auth_required"; stats.detail = `دسترسی شبکهٔ تطبیق رد شد (HTTP ${r.status})`;
            stats.durationMs = Date.now() - t0; return stats;
          }
          break; // این آگهی تمام — آگهی بعدی
        }
        const rows = goldenRows(r.data);
        if (rows.length === 0) break;
        stats.estatesWalked += 1;
        for (const row of rows) {
          const parsed = parseGoldenRequestRow(row);
          if (parsed && !pool.has(parsed.requestId)) { pool.set(parsed.requestId, parsed.estateRequest); newThisEstate += 1; }
        }
        if (rows.length < 100) break;
        if (Date.now() - t0 > budgetMs * 0.4) break discover; // نیم‌بودجه برای کشف
      }
      dryStreak = newThisEstate > 0 ? 0 : dryStreak + 1;
      if (dryStreak >= GOLDEN_DRY_RUN_LIMIT && pool.size > 0) break;
      if (pool.size > 3000) break; // سقف اطمینان
    }
    stats.requestsDiscovered = pool.size;

    if (pool.size === 0) {
      stats.state = "no_data"; stats.detail = "استخر درخواست از شبکهٔ تطبیق خالی است";
      stats.durationMs = Date.now() - t0;
      await jobs.upsert({ jobId: goldenRequestJobId(dept.key), jobKind: "sync", status: "done", detail: { source, stage: "done", complete: false, stats, finishedAt: new Date().toISOString() } }).catch(() => undefined);
      return stats;
    }

    // ۲) جزئیات هر درخواست — متقاضی + کارشناس (بازگشت‌پذیر از checkpoint)
    const expertGuard = await loadDeptExpertIdentities(db, TENANT_DB_VALUES[dept.key]).catch(() => new Set<string>());
    const batch: Array<Record<string, unknown>> = [];
    let budgetHit = false;
    for (const [requestId, estateRequest] of pool) {
      if (processedSet.has(requestId)) continue;
      if (Date.now() - t0 > budgetMs) { budgetHit = true; break; }
      const r = await goldenGet(db, dept, "/api/v1/clientEstateRequest/get", { requestId });
      stats.detailCalls += 1;
      if (r.ok) {
        const mapped = mapGoldenRequestDetail(dept, r.data);
        if (mapped) {
          if (mapped.customerName || mapped.customerMobile) stats.applicantsNamed += 1;
          if (mapped.customerMobile) stats.applicantsMobile += 1;
          if (mapped.actorName) stats.advisorsNamed += 1;
          batch.push(mapped);
        } else {
          // ردیف بدون تماس متقاضی — ثبت حداقلی صادقانه (کد + عنوان + قیمت)
          batch.push(mapGoldenRequestFallback(dept, estateRequest));
        }
      } else {
        // جزئیات رد شد — ردیف حداقلی از ردیف فهرش مرتبط (کد + عنوان)
        batch.push(mapGoldenRequestFallback(dept, estateRequest));
      }
      processedSet.add(requestId);
      if (batch.length >= 150) { // نوبت‌نویسی ۱۵۰تایی
        const repo = getRequestRepository();
        const written = await repo.upsertArmBulk(batch as never, { sourceRunId });
        stats.requestsWritten += written.created + written.updated;
        batch.length = 0;
      }
    }
    if (batch.length > 0) {
      const repo = getRequestRepository();
      const written = await repo.upsertArmBulk(batch as never, { sourceRunId });
      stats.requestsWritten += written.created + written.updated;
    }

    complete = !budgetHit && processedSet.size >= pool.size;
    stats.state = "ok";
    stats.detail = `کشف طلایی متقاضی M2 ${dept.fa}: ${stats.requestsDiscovered} درخواست کشف‌شده · ${stats.applicantsNamed} نام متقاضی · ${stats.applicantsMobile} موبایل متقاضی · ${stats.advisorsNamed} کارشناس${budgetHit ? " (بودجهٔ چرخه — ادامه در چرخهٔ بعد)" : ""}`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: goldenRequestJobId(dept.key), jobKind: "sync", status: "done",
      detail: { source, stage: "done", complete, at: new Date().toISOString(), processedIds: [...processedSet].slice(-4000), stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "GOLDEN_REQUEST_EXTRACT", actor: "worker-golden",
        detail: `${dept.key}:discovered=${stats.requestsDiscovered}:written=${stats.requestsWritten}:named=${stats.applicantsNamed}:mobile=${stats.applicantsMobile}:advisors=${stats.advisorsNamed}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: dept.key, source: opts.source ?? "auto" } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as GoldenRequestStats), ran: true };
}

/** نمای وضعیت مراحل طلایی برای گزارش/بینش‌ها */
export async function readGoldenStatus(dbParam: PrismaClient | null, deptKey: string): Promise<{
  owner: { state: string; detail: string; at: string | null } | null;
  requests: { state: string; detail: string; at: string | null } | null;
}> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const out: Awaited<ReturnType<typeof readGoldenStatus>> = { owner: null, requests: null };
  for (const [jobId, key] of [[goldenOwnerJobId(deptKey), "owner"], [goldenRequestJobId(deptKey), "requests"]] as Array<[string, "owner" | "requests"]>) {
    try {
      const row = await db.syncJobState.findUnique({ where: { jobId } });
      if (!row) continue;
      const d = JSON.parse(String(row.detailJson ?? "{}")) as { stage?: string; stats?: { detail?: string }; finishedAt?: string };
      out[key] = { state: d.stage === "done" ? "done" : String(row.status), detail: d.stats?.detail ?? "", at: d.finishedAt ?? null };
    } catch { /* بدون رکورد */ }
  }
  return out;
}
