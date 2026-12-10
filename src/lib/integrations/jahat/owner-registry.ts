/**
 * لایهٔ مشترک «رجیستری مالکین» دپارتمان‌های جهات — PN-084 (Worker استخراج مالک)
 * ---------------------------------------------------------------------------
 * این ماژول لایهٔ زیرین موتور استخراج اطلاعات مالک است (`owner-extractor.ts` +
 * خزانهٔ `department-vault.ts` + Worker `scripts/run-department-extraction.ts`):
 *   · اعتبارنامه: حل از بدنهٔ درخواست یا env (MELK_DEPT_<KSH|RML|AZM>_*) — خزانهٔ
 *     AES-256 در `department-vault.ts` لایهٔ بالاتر است.
 *   · ورود v2 (کلانشهر/رویال‌ملک): POST /api/v1/user/login {phoneNumber, code?,
 *     password?, token?} → AuthTokenResponseDto {accessToken} (Bearer JWT).
 *   · آذرملک v1: مسیر REST ورود ندارد (پنل app.jahatcrm.ir) → توکن authorization خام.
 *   · رجیستری مالکین: v2 GET /api/v1/user/owner/getList · v1 GET /api/v1/admin/owner/getList
 *     (صفحه‌بندی‌شده — این لایه فقط صفحه‌ٔ واحد می‌گیرد؛ پیمایش و تأخیر انسانی در extractor).
 *   · پوشش «اطلاعات مالک» هر دپارتمان از ستون‌های واقعی رکورد (قانون ۲/۱۶).
 *
 * صداقت (قانون ۱۶): بی‌اعتبارنامه = null — عدد جعل نمی‌شود؛ موبایل کارشناس
 * هرگز به‌جای مالک جا زده نمی‌شود.
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import { JahatApiError } from "./client";

/* ═══════════════════════════ اعتبارنامه (ورود حساب مدیر دپارتمان) ═══════════════════════════ */

/** اعتبارنامهٔ یک دپارتمان — از خزانه، بدنهٔ درخواست یا env */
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

/** ورود حساب مدیر دپارتمان — POST /api/v1/user/login → accessToken (JWT Bearer) */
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
function parseEstateIds(estates: unknown): string[] {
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
 *  قلم بدون موبایل = null (صادقانه — هدف رجیستری، شمارهٔ موبایل مالک است) */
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

/* ═══════════════════════════ واکشی رجیستری مالکین (دو لهجه — صفحهٔ واحد) ═══════════════════════════ */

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

/* ═══════════════════════════ مدخل provenance (عین قرارداد PN-050 · kind متمایز) ═══════════════════════════ */

export interface FieldChangeEntryLike {
  field: string;
  from: unknown;
  to: unknown;
  kind: string;
  source: string;
  confidence: number;
  at: string;
  runId: string;
}

/** افزودن مدخل‌های provenance به آرشیو fieldChanges (سقف ۱۰۰) — مشترک extractor */
export function appendFieldChanges(existingRaw: unknown, entries: FieldChangeEntryLike[]): string {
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
