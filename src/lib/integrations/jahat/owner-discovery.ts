/**
 * موتور کشف زندهٔ موبایل مالک دپارتمان‌های جهات — DIR-OWNER-MOBILE-001 (گام دوم · شاهکار)
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۲: «کشف زندهٔ موبایل مالک دپارتمان‌های کلانشهر و رویال‌ملک و
 * آذرملک … به صورت فراکامل و فراجامع و فراعمیق و چندوجهی و حرفه‌ای و فراژرف سامانه‌های
 * فوق را تجزیه و تحلیل کن و به صورت فوق پیشرفته و با نهایت دقت اطلاعات مالک را استخراج کن».
 *
 * شواهد زندهٔ کشف (۱۴۰۵/۰۹/۲۲ — download/DIR-OWNER-MOBILE-001/):
 *   · نقشهٔ کامل API هر سه سامانه از Swagger زنده: api.{kalanshahr,royalmelk}.com/api/docs
 *     (swagger-ui-init.js — ۲۴۷ اندپوینت · هر دو همکدبیس؛ آذرملک v1 فاقد Swagger).
 *   · «موبایل مالک» در رکورد آگهیِ احرازشده دقیقاً همین‌جاست:
 *       v2: GET /api/v1/estate/get?estateId={uuid} (Bearer) → data.estate.relations.owners[]
 *           → UserBaseDto { firstName, lastName, phoneNumber, ownershipPercentage, userCode }
 *       v2: GET /api/v1/user/owner/getList?page&limit (Bearer) → data[].{user: UserProfileDto
 *           (phoneNumber), estates} — رجیستری مالکین (مسیر سریع انبوه)
 *       v1: GET /api/v1/admin/owner/getList + /api/v1/admin/estate/get?id= (هدر authorization)
 *   · API عمومی (public/estate/*) عمداً مالک را منتشر نمی‌کند (PublicEstateDto بدون
 *     هیچ فیلد مالک — شواهد زندهٔ curl + اسکیمای Swagger) → ورود با حساب مدیر دپارتمان.
 *   · ورود v2: POST /api/v1/user/login {phoneNumber, code?, password?, token?}
 *     → AuthTokenResponseDto {accessToken, refreshToken} (Bearer JWT).
 *   · آذرملک v1: مسیر REST ورود ندارد (پنل پلتفرم app.jahatcrm.ir با Server Action) →
 *     توکن authorization از پنل به صورت مستقیم (env/فرم) داده می‌شود.
 *
 * معماری (فراقانون ۱۶ — صادقانه، صفر جعل):
 *   · اعتبارنامه: از بدنهٔ درخواست (تنظیمات) یا env (MELK_DEPT_<KSH|RML|AZM>_*)؛
 *     بدون اعتبارنامه = وضعیت صادقانه «نیازمند اعتبارنامه» — هرگز عدد جعل نمی‌شود.
 *   · نوشتن: rawOwnerName + ownerMobile + ownerSearchNorm (عین آینهٔ محلی executor)
 *     با provenance کامل (fieldChanges مدخل kind/source=owner_discovery + مهرها).
 *   · قانون ۴ (دادهٔ مقدس): مقادیر غیرتهی نوشته می‌شوند؛ تهی هرگز مقدار پر را بازنویسی
 *     نمی‌کند؛ موبایل کارشناس هرگز به‌جای مالک جا زده نمی‌شود (عین مپرها).
 */

import type { PrismaClient } from "@prisma/client";
import { JobStateService } from "@/lib/melk-api/job-state";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import { JahatApiError } from "./client";

/* ═══════════════════════════ اعتبارنامه (ورود حساب مدیر دپارتمان) ═══════════════════════════ */

/** اعتبارنامهٔ یک دپارتمان — از فرم تنظیمات یا env */
export interface JahatCredentials {
  /** موبایل حساب مدیر دپارتمان (۰۹…) */
  phoneNumber: string;
  /** رمز حساب (مسیر password) */
  password?: string;
  /** کد یک‌بارمصرف پیامکی (مسیر OTP) */
  code?: string;
  /** توکن آمادهٔ authorization (ویژهٔ آذرملک v1 — از پنل پلتفرم) */
  token?: string;
}

/** پیشوند env هر دپارتمان — منبع یگانهٔ نامگذاری */
const ENV_PREFIX: Record<JahatDepartment["key"], string> = {
  kalanshahr: "MELK_DEPT_KSH",
  royalmelk: "MELK_DEPT_RML",
  azarmelk: "MELK_DEPT_AZM",
};

/** حل اعتبارنامه: بدنهٔ درخواست > env — هیچ‌کدام = null (صادقانه) */
export function resolveJahatCredentials(
  dept: JahatDepartment,
  fromRequest?: Partial<JahatCredentials> | null,
): JahatCredentials | null {
  const src = fromRequest && typeof fromRequest === "object" ? fromRequest : null;
  const phone =
    (src?.phoneNumber && String(src.phoneNumber).trim()) ||
    (process.env[`${ENV_PREFIX[dept.key]}_PHONE`] ?? "").trim() ||
    "";
  const password = (src?.password && String(src.password).trim()) || (process.env[`${ENV_PREFIX[dept.key]}_PASSWORD`] ?? "").trim() || undefined;
  const code = (src?.code && String(src.code).trim()) || (process.env[`${ENV_PREFIX[dept.key]}_CODE`] ?? "").trim() || undefined;
  const token = (src?.token && String(src.token).trim()) || (process.env[`${ENV_PREFIX[dept.key]}_TOKEN`] ?? "").trim() || undefined;
  if (token) return { phoneNumber: phone || "-", token };
  if (phone && (password || code)) return { phoneNumber: phone, password, code };
  return null;
}

/** نرمال‌سازی موبایل به قالب محلی ۰۹xxxxxxxxx — هر چیز غیرمعتبر = null (صفر جعل)
 *  قالب‌های پذیرفته‌شده: ۰۹… · ۹۸۹… (بین‌مللی) · ۹… · ارقام فارسی/عربی */
export function normalizeOwnerMobile(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let digits = String(raw)
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1); // ۰۹… → ۹…
  if (digits.startsWith("98")) digits = digits.slice(2); // ۹۸۹… (بین‌مللی) → ۹…
  return /^9\d{9}$/.test(digits) ? `0${digits}` : null;
}

/* ═══════════════════════════ فراخوانی احرازشده (Bearer / authorization) ═══════════════════════════ */

async function jahatAuthedCall<T>(
  dept: JahatDepartment,
  path: string,
  token: string,
  opts: { timeoutMs?: number; query?: Record<string, string | number | undefined>; body?: unknown; method?: "GET" | "POST" } = {},
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const qs = opts.query
    ? "?" +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const url = `${dept.apiBase}${path}${qs}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        // v2 = Bearer JWT · v1 (آذرملک) = هدر authorization خام
        Authorization: dept.dialect === "v2-public" ? `Bearer ${token}` : token,
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
    if (!res.ok) {
      throw new JahatApiError(res.status, path, dept.key, `پاسخ ${res.status} از ${dept.fa} (${path})`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/* ═══════════════════════════ ورود v2 (کلانشهر/رویال‌ملک) ═══════════════════════════ */

/** ورود حساب مدیر دپارتمان — POST /api/v1/user/login → accessToken (شاهد زندهٔ Swagger) */
export async function loginJahatV2(
  dept: JahatDepartment,
  creds: JahatCredentials,
  timeoutMs = 20_000,
): Promise<{ accessToken: string; refreshToken?: string }> {
  const body: Record<string, string> = { phoneNumber: creds.phoneNumber };
  if (creds.password) body.password = creds.password;
  if (creds.code) body.code = creds.code;
  if (creds.token) body.token = creds.token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${dept.apiBase}/api/v1/user/login`, {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await res.json().catch(() => null)) as
      | { accessToken?: string; refreshToken?: string; data?: { accessToken?: string; refreshToken?: string }; message?: string }
      | null;
    const accessToken = payload?.accessToken ?? payload?.data?.accessToken ?? "";
    if (!res.ok || !accessToken) {
      throw new JahatApiError(
        res.status,
        "/api/v1/user/login",
        dept.key,
        `ورود ${dept.fa} ناموفق${payload?.message ? ` — ${payload.message}` : ""}`,
      );
    }
    return { accessToken, refreshToken: payload?.refreshToken ?? payload?.data?.refreshToken };
  } finally {
    clearTimeout(timer);
  }
}

/* ═══════════════════════════ شکل دادهٔ مالک (دفاعی — دو لهجه) ═══════════════════════════ */

/** هویت مالک استخراج‌شده — عین UserBaseDto/UserProfileDto (شمارهٔ موبایل مالک) */
export interface JahatOwnerIdentity {
  userId: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  mobile: string | null;
  userCode: number | null;
  ownershipPercentage: number | null;
}

/** یک قلم رجیستری مالک: هویت + آگهی‌های او (هر شکلی که منبع بفرستد) */
export interface JahatOwnerRegistryItem {
  identity: JahatOwnerIdentity;
  estateIds: string[];
}

/** استخراج هویت مالک از هر شکل UserBaseDto/UserProfileDto/نمای v1 */
export function parseOwnerIdentity(user: unknown): JahatOwnerIdentity {
  if (!user || typeof user !== "object") return { userId: null, firstName: null, lastName: null, fullName: null, mobile: null, userCode: null, ownershipPercentage: null };
  const u = user as Record<string, unknown>;
  const firstName = typeof u.firstName === "string" ? u.firstName.trim() : null;
  const lastName = typeof u.lastName === "string" ? u.lastName.trim() : null;
  const fullName = typeof u.fullName === "string" && u.fullName.trim() ? u.fullName.trim() : [firstName, lastName].filter(Boolean).join(" ") || null;
  return {
    userId: typeof u.id === "string" ? u.id : typeof u._id === "string" ? u._id : null,
    firstName,
    lastName,
    fullName,
    mobile: normalizeOwnerMobile(u.phoneNumber ?? u.mobileNumber ?? u.mobile ?? u.phone),
    userCode: typeof u.userCode === "number" ? u.userCode : null,
    ownershipPercentage: typeof u.ownershipPercentage === "number" ? u.ownershipPercentage : null,
  };
}

/** استخراج شناسه‌های آگهی از فیلد estates (شکل نامدار در Swagger = object — دفاعی) */
export function parseEstateIds(estates: unknown): string[] {
  const ids: string[] = [];
  const push = (v: unknown): void => {
    if (typeof v === "string" && v.trim()) ids.push(v.trim());
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const id = (typeof o.id === "string" && o.id) || (typeof o.estateId === "string" && o.estateId) || (typeof o._id === "string" && o._id) || null;
      const nested = o.estate && typeof o.estate === "object" ? (o.estate as Record<string, unknown>).id : null;
      const picked = id ?? (typeof nested === "string" ? nested : null);
      if (picked) ids.push(picked);
    }
  };
  if (Array.isArray(estates)) {
    for (const e of estates) push(e);
  } else if (estates && typeof estates === "object") {
    const o = estates as Record<string, unknown>;
    for (const key of ["items", "list", "rows", "data", "estates"]) {
      if (Array.isArray(o[key])) {
        for (const e of o[key] as unknown[]) push(e);
        return ids;
      }
    }
    if (typeof o.total === "number") return ids; // فقط شمارش — شناسه‌ای نیست
  }
  return ids;
}

/** تجزیهٔ یک قلم از رجیستری مالکین (v2: {user, estates} · v1: هر شکل نزدیک)
 *  قلم بدون موبایل = null (صادقانه — هدف رجیستری، کشف موبایل مالک است) */
export function parseOwnerRegistryItem(item: unknown): JahatOwnerRegistryItem | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  // نمای استاندارد: {user: {...}, estates: [...]}
  if (o.user && typeof o.user === "object") {
    const identity = parseOwnerIdentity(o.user);
    if (identity.mobile) {
      return { identity, estateIds: parseEstateIds(o.estates ?? o.files ?? o.ownerEstates) };
    }
  }
  // نمای تخت: رکورد خود مالک با شماره و آگهی‌ها
  const identity = parseOwnerIdentity(o);
  if (identity.mobile) {
    return { identity, estateIds: parseEstateIds(o.estates ?? o.files ?? o.ownerEstates) };
  }
  return null;
}

/** تجزیهٔ مالکین از جزئیات آگهی (v2 estate/get → relations.owners[] · v1 admin هر شکلی) */
export function parseOwnersFromEstateDetail(detail: unknown): JahatOwnerIdentity[] {
  if (!detail || typeof detail !== "object") return [];
  const d = detail as Record<string, unknown>;
  const candidates: unknown[] = [];
  // v2: GetEstateResponseDto → data.estate.relations.owners (یا data.relations.owners)
  for (const holder of [d.relations, (d.estate as Record<string, unknown> | undefined)?.relations]) {
    if (holder && typeof holder === "object") {
      const rel = holder as Record<string, unknown>;
      if (Array.isArray(rel.owners)) candidates.push(...rel.owners);
    }
  }
  // v2 مدل تخت / v1: owners[] · owner{} · ownerUser{}
  if (Array.isArray(d.owners)) candidates.push(...d.owners);
  if (d.owner && typeof d.owner === "object") candidates.push(d.owner);
  if (d.ownerUser && typeof d.ownerUser === "object") candidates.push(d.ownerUser);
  return candidates.map(parseOwnerIdentity).filter((i) => i.mobile !== null || i.fullName !== null);
}

/* ═══════════════════════════ واکشی رجیستری مالکین (دو لهجه) ═══════════════════════════ */

/** v2 — GET /api/v1/user/owner/getList (Bearer) — رجیستری مالکین با آگهی‌هایشان */
export async function fetchOwnerRegistryV2(
  dept: JahatDepartment,
  token: string,
  page: number,
  limit: number,
): Promise<{ items: JahatOwnerRegistryItem[]; total: number; totalPages: number }> {
  const env = await jahatAuthedCall<{ data?: unknown[]; meta?: { total?: number; totalPages?: number } }>(
    dept,
    "/api/v1/user/owner/getList",
    token,
    { query: { page, limit } },
  );
  const rows = Array.isArray(env.data) ? env.data : [];
  const items = rows.map(parseOwnerRegistryItem).filter((x): x is JahatOwnerRegistryItem => x !== null);
  return {
    items,
    total: env.meta?.total ?? items.length,
    totalPages: env.meta?.totalPages ?? 1,
  };
}

/** v1 (آذرملک) — GET /api/v1/admin/owner/getList (هدر authorization خام) */
export async function fetchOwnerRegistryV1(
  dept: JahatDepartment,
  token: string,
  page: number,
  limit: number,
): Promise<{ items: JahatOwnerRegistryItem[]; total: number; totalPages: number }> {
  const env = await jahatAuthedCall<{ data?: unknown[]; meta?: { total?: number; totalPages?: number } }>(
    dept,
    "/api/v1/admin/owner/getList",
    token,
    { query: { page, limit } },
  );
  const rows = Array.isArray(env.data) ? env.data : [];
  const items = rows.map(parseOwnerRegistryItem).filter((x): x is JahatOwnerRegistryItem => x !== null);
  return {
    items,
    total: env.meta?.total ?? items.length,
    totalPages: env.meta?.totalPages ?? 1,
  };
}

/** v2 — GET /api/v1/estate/get?estateId= (Bearer) → مالکینِ رابطه‌ای یک آگهی */
export async function fetchEstateOwnersV2(
  dept: JahatDepartment,
  token: string,
  estateId: string,
): Promise<JahatOwnerIdentity[]> {
  const env = await jahatAuthedCall<{ data?: unknown }>(dept, "/api/v1/estate/get", token, {
    query: { estateId },
    timeoutMs: 45_000, // اندپوینت سنگین (شاهد زنده: ~۲۱ث)
  });
  return parseOwnersFromEstateDetail(env.data);
}

/** v1 (آذرملک) — GET /api/v1/admin/estate/get?id= (authorization) → مالکینِ یک آگهی */
export async function fetchEstateOwnersV1(
  dept: JahatDepartment,
  token: string,
  estateId: string,
): Promise<JahatOwnerIdentity[]> {
  const env = await jahatAuthedCall<{ data?: unknown }>(dept, "/api/v1/admin/estate/get", token, {
    query: { id: estateId },
  });
  return parseOwnersFromEstateDetail(env.data);
}

/* ═══════════════════════════ شکل گزارش کشف ═══════════════════════════ */

export interface OwnerDiscoverySample {
  propertyCode: string;
  estateId: string;
  ownerName: string | null;
  ownerMobile: string | null;
  filled: boolean;
}

export interface OwnerDiscoveryStage {
  department: string;
  departmentFa: string;
  dialect: string;
  ran: boolean;
  reason?: string;
  loginMode: string | null;
  loginError: string | null;
  ownersAtSource: number;
  ownersWithMobile: number;
  estatesMatched: number;
  recordsUpdated: number;
  recordsNewlyFilled: number;
  recordsUnchanged: number;
  estateIdsMissing: number;
  errors: string[];
  sample: OwnerDiscoverySample[];
  durationMs: number;
}

/* ═══════════════════════════ مدخل provenance (عین قرارداد PN-050 · kind متمایز) ═══════════════════════════ */

interface FieldChangeEntryLike {
  field: string;
  from: unknown;
  to: unknown;
  kind: string;
  source: string;
  confidence: number;
  at: string;
  runId: string;
}

function appendFieldChanges(existingRaw: unknown, entries: FieldChangeEntryLike[]): string {
  let list: unknown[] = [];
  try {
    if (typeof existingRaw === "string" && existingRaw.trim().startsWith("[")) {
      const parsed = JSON.parse(existingRaw) as unknown[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {
    list = []; // JSON خراب — صادقانه از نو
  }
  return JSON.stringify([...list, ...entries].slice(-100));
}

/* ═══════════════════════════ اجرای کشف یک دپارتمان ═══════════════════════════ */

/** بیشینهٔ صفحات رجیستری مالکین (گارد ایمنی) و اندازهٔ صفحه */
const REGISTRY_PAGE_LIMIT_DEFAULT = 50;
const REGISTRY_MAX_PAGES_DEFAULT = 40;

export async function discoverJahatDepartmentOwners(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: {
    credentials?: Partial<JahatCredentials> | null;
    maxPages?: number;
    sampleSize?: number;
  } = {},
): Promise<OwnerDiscoveryStage> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  const t0 = Date.now();
  const base: OwnerDiscoveryStage = {
    department: deptKey,
    departmentFa: dept?.fa ?? deptKey,
    dialect: dept?.dialect ?? "-",
    ran: false,
    loginMode: null,
    loginError: null,
    ownersAtSource: 0,
    ownersWithMobile: 0,
    estatesMatched: 0,
    recordsUpdated: 0,
    recordsNewlyFilled: 0,
    recordsUnchanged: 0,
    estateIdsMissing: 0,
    errors: [],
    sample: [],
    durationMs: 0,
  };
  if (!dept) return { ...base, reason: "unknown-department" };

  const creds = resolveJahatCredentials(dept, opts.credentials);
  if (!creds) {
    return {
      ...base,
      reason: "credentials-missing",
      loginError: "اعتبارنامهٔ حساب مدیر دپارتمان در دسترس نیست (فرم تنظیمات یا env MELK_DEPT_*) — کشف زنده بی‌اعتبارنامه اجرا نمی‌شود تا عدد جعل نشود.",
    };
  }

  const jobs = new JobStateService(db);
  await jobs
    .upsert({
      jobId: `dept-owner-${dept.key}`,
      jobKind: "owner-discovery",
      status: "running",
      detail: { stage: "login", at: new Date().toISOString() },
    })
    .catch(() => undefined);

  // ── ۱) نشست احراز ──
  let token: string;
  let loginMode: string;
  if (dept.dialect === "v2-public") {
    if (creds.token) {
      token = creds.token;
      loginMode = "token-direct";
    } else {
      try {
        const session = await loginJahatV2(dept, creds);
        token = session.accessToken;
        loginMode = creds.password ? "password" : "otp";
      } catch (err) {
        const msg = err instanceof Error ? err.message : "خطای نامشخص ورود";
        await jobs
          .upsert({ jobId: `dept-owner-${dept.key}`, jobKind: "owner-discovery", status: "failed", detail: { stage: "login", error: msg, at: new Date().toISOString() } })
          .catch(() => undefined);
        return { ...base, loginError: msg, durationMs: Date.now() - t0 };
      }
    }
  } else {
    // آذرملک v1 — مسیر REST ورود ندارد (پنل پلتفرم)؛ توکن مستقیم لازم است
    if (!creds.token) {
      await jobs
        .upsert({ jobId: `dept-owner-${dept.key}`, jobKind: "owner-discovery", status: "failed", detail: { stage: "login", error: "توکن authorization آذرملک لازم است", at: new Date().toISOString() } })
        .catch(() => undefined);
      return {
        ...base,
        reason: "token-missing",
        loginError: "لهجهٔ v1 (آذرملک) مسیر REST ورود ندارد — توکن authorization از پنل پلتفرم (app.jahatcrm.ir) در فرم یا env MELK_DEPT_AZM_TOKEN داده شود.",
      };
    }
    token = creds.token;
    loginMode = "token-direct";
  }

  // ── ۲) پیمایش رجیستری مالکین ──
  const maxPages = opts.maxPages ?? REGISTRY_MAX_PAGES_DEFAULT;
  const errors: string[] = [];
  const sample: OwnerDiscoverySample[] = [];
  const sampleSize = opts.sampleSize ?? 25;
  let ownersAtSource = 0;
  let ownersWithMobile = 0;
  let estatesMatched = 0;
  let recordsUpdated = 0;
  let recordsNewlyFilled = 0;
  let recordsUnchanged = 0;
  let estateIdsMissing = 0;
  const runId = `owner-discovery-${dept.key}-${Date.now()}`;
  const at = new Date().toISOString();

  const fetchPage = dept.dialect === "v2-public" ? fetchOwnerRegistryV2 : fetchOwnerRegistryV1;
  let page = 1;
  let totalPages = 1;
  do {
    let items: JahatOwnerRegistryItem[] = [];
    try {
      const res = await fetchPage(dept, token, page, REGISTRY_PAGE_LIMIT_DEFAULT);
      items = res.items;
      if (page === 1) totalPages = Math.max(1, Math.min(res.totalPages, maxPages));
    } catch (err) {
      errors.push(`صفحهٔ ${page} رجیستری: ${err instanceof Error ? err.message : "خطای نامشخص"}`);
      break;
    }
    for (const item of items) {
      ownersAtSource += 1;
      if (!item.identity.mobile) continue; // مالک بدون موبایل — صادقانه رد
      ownersWithMobile += 1;
      const ownerName = item.identity.fullName;
      const ownerMobile = item.identity.mobile;
      const norm = ownerName ? `${ownerName} ␟ ${ownerMobile}` : ownerMobile;
      for (const estateId of item.estateIds) {
        const existing = await db.propertyRecord
          .findUnique({ where: { id: estateId } })
          .catch(() => null);
        if (!existing || existing.tenantId !== TENANT_DB_VALUES[dept.key]) {
          estateIdsMissing += 1; // آگهی از کاتالوگ ما نیست (حذف/بایگانی/سایر tenant)
          continue;
        }
        estatesMatched += 1;
        const newlyFilled = existing.ownerMobile === null || existing.ownerMobile === "";
        const nameChanged = ownerName !== null && ownerName !== existing.rawOwnerName;
        const mobileChanged = ownerMobile !== existing.ownerMobile;
        if (!nameChanged && !mobileChanged) {
          recordsUnchanged += 1;
        } else {
          const entries: FieldChangeEntryLike[] = [];
          if (mobileChanged) entries.push({ field: "ownerMobile", from: existing.ownerMobile, to: ownerMobile, kind: "owner_discovery", source: "owner_discovery", confidence: 1, at, runId });
          if (nameChanged) entries.push({ field: "rawOwnerName", from: existing.rawOwnerName, to: ownerName, kind: "owner_discovery", source: "owner_discovery", confidence: 1, at, runId });
          // وصلهٔ غیرتهی (قانون ۴) + provenance کامل (عین آینهٔ محلی executor + کتاب‌حساب)
          const patch = mergeNonNullUpdate({
            rawOwnerName: ownerName,
            ownerMobile,
            ownerSearchNorm: norm,
          }) as Record<string, unknown>;
          patch.fieldChanges = appendFieldChanges(existing.fieldChanges, entries);
          patch.lastModifiedBy = "owner_discovery";
          patch.lastModifiedAt = new Date();
          patch.lastSyncedAt = new Date();
          try {
            await db.propertyRecord.update({ where: { id: estateId }, data: patch as never });
            recordsUpdated += 1;
            if (newlyFilled) recordsNewlyFilled += 1;
          } catch {
            errors.push(`نوشتن ${existing.propertyCode}: خطای رکورد`);
          }
        }
        if (sample.length < sampleSize) {
          sample.push({
            propertyCode: existing.propertyCode,
            estateId,
            ownerName,
            ownerMobile,
            filled: true,
          });
        }
      }
    }
    page += 1;
  } while (page <= totalPages);

  const stage: OwnerDiscoveryStage = {
    ...base,
    ran: true,
    loginMode,
    loginError: null,
    ownersAtSource,
    ownersWithMobile,
    estatesMatched,
    recordsUpdated,
    recordsNewlyFilled,
    recordsUnchanged,
    estateIdsMissing,
    errors,
    sample,
    durationMs: Date.now() - t0,
  };
  await jobs
    .upsert({
      jobId: `dept-owner-${dept.key}`,
      jobKind: "owner-discovery",
      status: errors.length > 0 && estatesMatched === 0 ? "failed" : "done",
      detail: { ...stage, at: new Date().toISOString(), loginMode },
    })
    .catch(() => undefined);
  return stage;
}

/** کشف هر سه دپارتمان — ترتیبی؛ شکست یکی بقیه را نمی‌شکند */
export async function discoverAllJahatDepartmentOwners(
  dbParam: PrismaClient | null,
  opts: { credentials?: Partial<Record<JahatDepartment["key"], Partial<JahatCredentials>>>; maxPages?: number } = {},
): Promise<OwnerDiscoveryStage[]> {
  const out: OwnerDiscoveryStage[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    out.push(await discoverJahatDepartmentOwners(dbParam, key, { credentials: opts.credentials?.[key], maxPages: opts.maxPages }));
  }
  return out;
}

/* ═══════════════════════════ پوشش زندهٔ مالک (برای وضعیت/گزارش) ═══════════════════════════ */

/** پوشش «اطلاعات مالک» هر دپارتمان از ستون‌های واقعی رکورد — DIR-OWNER-INSIGHT-SPLIT-001 */
export async function readOwnerCoverage(dbParam: PrismaClient | null): Promise<
  Array<{ key: string; fa: string; total: number; ownerComplete: number; ownerMobileOnly: number }>
> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const grouped = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]) } },
    _count: { _all: true },
  });
  const withOwner = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]) }, rawOwnerName: { not: null }, ownerMobile: { not: null } },
    _count: { _all: true },
  });
  const mobileOnly = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]) }, ownerMobile: { not: null } },
    _count: { _all: true },
  });
  const totalBy = new Map(grouped.map((g) => [g.tenantId ?? "", g._count._all]));
  const ownerBy = new Map(withOwner.map((g) => [g.tenantId ?? "", g._count._all]));
  const mobileBy = new Map(mobileOnly.map((g) => [g.tenantId ?? "", g._count._all]));
  return JAHAT_DEPARTMENT_KEYS.map((k) => {
    const dept = getJahatDepartment(k)!;
    const tenant = TENANT_DB_VALUES[k];
    return {
      key: k,
      fa: dept.fa,
      total: totalBy.get(tenant) ?? 0,
      ownerComplete: ownerBy.get(tenant) ?? 0,
      ownerMobileOnly: mobileBy.get(tenant) ?? 0,
    };
  });
}
