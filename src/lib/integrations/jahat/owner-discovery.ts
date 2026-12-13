/**
 * دروازهٔ یکپارچه‌سازی هوشمند — DIR-SYNERGY-MASTER (حکم شورا ۱۴۰۵/۰۹/۳۱)
 * + DIR-MASTER-TOUCH (گام نهایی یکپارچه‌سازی — ۱۴۰۵/۱۰/۰۱)
 * ---------------------------------------------------------------------------
 * «پل ارتباطی هوشمند و استاندارد» (Smart Integration Gateway) میان سامانه‌های
 * دپارتمانی جهات و ملکا. سه فاز حکم DIR-SYNERGY-MASTER + ارتقای DIR-MASTER-TOUCH:
 *
 * فاز اول — ارتقای موتور اتصال (API Client Engine):
 *   ۱. مدیریت چرخه حیات سشن (Session Lifecycle Management):
 *      پاسخ ۴۰۱/۴۰۰ = قطع نشدن کار؛ ورود خودکار با اعتبارنامهٔ امن خزانه →
 *      accessToken تازه → یک تلاش مجدد (Refresh Token منطق).
 *   ۲. استانداردهای HTTP عین مستندات Swagger: Bearer در هدر Authorization
 *      (v2 JWT) · authorization خام (v1 آذرملک) · X-Site-Token (account/* v2) ·
 *      Cookie (وقتی خزانه کوکی بدهد).
 *   ۳. «Playwright Everywhere» (DIR-MASTER-TOUCH): موتور مرورگری ایزوله
 *      برای «هر سه دپارتمان» (نه فقط آذرملک) — headless-jahat.ts — با شکار داده
 *      مالک/متقاضی از Network Interception و DOM پنل؛ کاندید رسمی رجیستری مالک
 *      /api/v1/user/owner/getList نیز پروب می‌شود.
 *
 * فاز دوم/سوم — استخراج خاموش پس‌زمینه + ثبت داده:
 *   · Worker خودمختار (departmentsCycle → runJahatOwnerDiscovery) در پس‌زمینه
 *   · اطلاعات مالک (M1 · rawOwnerName/rawOwnerMobile) و متقاضی (M2 ·
 *     customerName/customerMobile) با برچسب دپارتمان (tenantId + source) ثبت می‌شوند
 *   · دادهٔ شکار‌شدهٔ مرورگر (captured) همان خط لولهٔ ثبت را تغذیه می‌کند
 *
 * صداقت (قانون ۱۶): اعتبارنامه‌ها فقط از خزانهٔ env امن سرور — کلید ورود به
 * سامانه‌های دپارتمانی، اعتبارنامهٔ ثبت‌شدهٔ مالک در همان سامانه است (موبایل/رمز
 * یا توکن پنل)؛ «کد مدیر ملکا» (MASTER_ACCESS_CODE) کلید سامانه‌های دپارتمانی
 * نیست و هرگز به‌عنوان اعتبارنامه آن‌ها استفاده نمی‌شود. بی‌اعتبارنامه =
 * auth_required صادقانه — هیچ عددی جعل نمی‌شود. هیچ Worker متوقف نمی‌شود (قانون ۱۸).
 *
 * خزانهٔ اعتبارنامه: متغیرهای محیطی امن سرور (منبع رسمی پلتفرم — قانون راز-در-گیت-ممنوع):
 *   MELK_DEPT_KSH_PHONE / MELK_DEPT_KSH_PASSWORD / MELK_DEPT_KSH_TOKEN
 *   MELK_DEPT_RML_PHONE / MELK_DEPT_RML_PASSWORD / MELK_DEPT_RML_TOKEN
 *   MELK_DEPT_AZM_PHONE / MELK_DEPT_AZM_PASSWORD / MELK_DEPT_AZM_TOKEN
 * پس از ثبت اعتبارنامه در env سرور، همان چرخهٔ پس‌زمینه به‌صورت خودکار
 * ورود/کشف/ثبت را ادامه می‌دهد — بدون هیچ فرم UI (عین فراکامل Frictionless).
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { getRequestRepository } from "@/core/repositories";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import type { HeadlessCapture } from "./headless-jahat";

/* ═══════════════════════════ ۱) خزانهٔ اعتبارنامه (Vault) ═══════════════════════════ */

export interface DeptCredentials {
  phone: string | null;
  password: string | null;
  /** توکن آماده (آذرملک: authorization از پنل jahatcrm · v2: JWT) */
  token: string | null;
}

/** کلیدهای حروف اختصاری دپارتمان در نام متغیر محیطی (KSH/RML/AZM عین رجیستری) */
const ENV_ABBR: Record<string, string> = {
  kalanshahr: "KSH",
  royalmelk: "RML",
  azarmelk: "AZM",
};

/** خواندن اعتبارنامهٔ یک دپارتمان از خزانهٔ env — بدون هیچ fallback سورس‌نشسته (قانون راز) */
export function readDeptCredentials(key: string): DeptCredentials {
  const abbr = ENV_ABBR[key] ?? key.toUpperCase();
  const read = (suffix: string): string | null => {
    const v = process.env[`MELK_DEPT_${abbr}_${suffix}`];
    return v && v.trim() !== "" ? v.trim() : null;
  };
  return { phone: read("PHONE"), password: read("PASSWORD"), token: read("TOKEN") };
}

/** آیا دپارتمان اعتبارنامه‌ای در خزانه دارد؟ */
export function hasDeptCredentials(key: string): boolean {
  const c = readDeptCredentials(key);
  return Boolean(c.token || (c.phone && c.password));
}

/* ═══════════════════════════ ۲) چرخه حیات سشن (Session Lifecycle) ═══════════════════════════ */

/** یک نشست احرازشدهٔ دپارتمان */
export interface JahatSession {
  /** توکن دسترسی (JWT v2 · خام v1) */
  accessToken: string;
  /** نوع هدر استاندارد HTTP */
  authKind: "bearer" | "x-site-token" | "raw-authorization" | "cookie";
  /** کوکی نشست (وقتی منبع به Cookie نیاز دارد) */
  cookie?: string | null;
  obtainedAt: number;
  /** مهلت سشن (ms) — پیش‌فرض ۵۰ دقیقه؛ منقضی = ورود مجدد خودکار */
  expiresAt: number;
  /** منبع نشست (لاگ REST یا مرورگر headless) */
  via: "login" | "headless" | "env-token";
}

/** TTL پیش‌فرض نشست (ms) — محافظتی؛ ۴۰۱/۴۰۳ قبل از آن هم ورود مجدد می‌آورد */
const SESSION_TTL_MS = 50 * 60 * 1000;

/** حافظهٔ درون-فرایندی نشست‌ها (per process) */
const sessionCache = new Map<string, JahatSession>();

/** نقشهٔ اندپوینت‌های ورود (عین Swagger کشف‌شده) */
const LOGIN_ROUTES = {
  /** v2 (کلانشهر/رویال‌ملک) — POST با JSON { phoneNumber, password } */
  v2: "/api/v1/user/login",
} as const;

/** پاک‌سازی نشست منقضی/ردشده */
export function clearJahatSession(key: string): void {
  sessionCache.delete(key);
  headlessCaptureCache.delete(key);
}

/** دادهٔ شکارشدهٔ موتور مرورگری هر دپارتمان (Network Interception/DOM) —
 *  DIR-MASTER-TOUCH: با نشست headless ذخیره و در همان چرخهٔ کشف ثبت می‌شود */
const headlessCaptureCache = new Map<string, HeadlessCapture>();

/** ورود خودکار یک دپارتمان — REST (v2) یا توکن/مرورگر (v1 آذرملک) */
async function loginJahatDepartment(dept: JahatDepartment): Promise<
  { ok: true; session: JahatSession } | { ok: false; state: "auth_required" | "auth_failed" | "headless_unavailable"; detail: string }
> {
  const cred = readDeptCredentials(dept.key);

  // ── الف) توکن آمادهٔ خزانه → نشست بی‌ورود (سریع‌ترین مسیر) ──
  if (cred.token) {
    const session: JahatSession = {
      accessToken: cred.token,
      authKind: dept.dialect === "v2-public" ? "bearer" : "raw-authorization",
      cookie: null,
      obtainedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
      via: "env-token",
    };
    return { ok: true, session };
  }

  // ── ب) بدون اعتبارنامه = صادقانه auth_required (قانون ۱۶ — صفر جعل) ──
  if (!cred.phone || !cred.password) {
    return {
      ok: false,
      state: "auth_required",
      detail:
        "اعتبارنامهٔ دپارتمان در خزانه (env) ثبت نشده است — کلید ورود به سامانه‌های دپارتمانی، اعتبارنامهٔ همان سامانه است (موبایل/رمز یا توکن پنل: MELK_DEPT_*). پس از ثبت، همان چرخهٔ پس‌زمینه ورود/کشف/ثبت را خودکار ادامه می‌دهد",
    };
  }

  // ── ج) v2 (کلانشهر/رویال‌ملک) — ورود REST استاندارد؛ اگر رد شد،
  //        «مرورگر خودکار مجهز به سشن مالک» (Playwright Everywhere) می‌آید ──
  if (dept.dialect === "v2-public") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(`${dept.apiBase}${LOGIN_ROUTES.v2}`, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ phoneNumber: cred.phone, password: cred.password }),
      });
      if (res.ok) {
        const env = (await res.json()) as { data?: { accessToken?: string | null; token?: string | null } & Record<string, unknown>; accessToken?: string | null; token?: string | null };
        const token = env?.data?.accessToken ?? env?.data?.token ?? env?.accessToken ?? env?.token ?? null;
        if (token) {
          const session: JahatSession = {
            accessToken: String(token),
            authKind: "bearer",
            cookie: res.headers.get("set-cookie"),
            obtainedAt: Date.now(),
            expiresAt: Date.now() + SESSION_TTL_MS,
            via: "login",
          };
          return { ok: true, session };
        }
      }
      // ورود REST رد شد → مسیر مرورگری ایزوله ادامه می‌دهد (Worker متوقف نمی‌شود)
    } catch {
      // خطای شبکهٔ REST → همان مسیر مرورگری را می‌آزماییم
    } finally {
      clearTimeout(timer);
    }
  }

  // ── د) موتور مرورگری ایزوله — برای «هر سه دپارتمان» (DIR-MASTER-TOUCH):
  //        کلانشهر · رویال‌ملک (مسیر دوم پس از REST) · آذرملک (مسیر نخست) ──
  const { jahatHeadlessLogin } = await import("./headless-jahat");
  const headless = await jahatHeadlessLogin(dept, cred.phone, cred.password);
  if (headless.ok) {
    const session: JahatSession = {
      accessToken: headless.token,
      authKind: dept.dialect === "v2-public" ? "bearer" : "raw-authorization",
      cookie: headless.cookie ?? null,
      obtainedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
      via: "headless",
    };
    if (headless.captured.ownerRows.length > 0 || headless.captured.requestRows.length > 0) {
      headlessCaptureCache.set(dept.key, headless.captured);
    }
    return { ok: true, session };
  }
  return { ok: false, state: headless.state, detail: headless.detail };
}

/** نشست معتبر دپارتمان (کش‌شده) — منقضی/غایب = ورود مجدد */
async function getSession(dept: JahatDepartment): Promise<
  { ok: true; session: JahatSession } | { ok: false; state: string; detail: string }
> {
  const cached = sessionCache.get(dept.key);
  if (cached && cached.expiresAt > Date.now()) return { ok: true, session: cached };
  const login = await loginJahatDepartment(dept);
  if (login.ok) sessionCache.set(dept.key, login.session);
  return login;
}

/** هدرهای استاندارد HTTP عین Swagger — Authorization/X-Site-Token/Cookie */
function authHeaders(session: JahatSession, kind: "api" | "account"): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json" };
  switch (session.authKind) {
    case "bearer":
      h.Authorization = `Bearer ${session.accessToken}`;
      if (kind === "account") h["X-Site-Token"] = session.accessToken;
      break;
    case "x-site-token":
      h["X-Site-Token"] = session.accessToken;
      break;
    case "raw-authorization":
      h.authorization = session.accessToken;
      break;
    case "cookie":
      if (session.cookie) h.Cookie = session.cookie;
      break;
  }
  if (session.cookie && session.authKind !== "cookie" && kind === "api") {
    // کوکی نشست (وقتی منبع لازم دارد) همراه توکن
    h.Cookie = session.cookie;
  }
  return h;
}

/* ═══════════════════════════ ۳) GET احرازشده + Refresh Token ═══════════════════════════ */

export class DiscoveryApiError extends Error {
  constructor(
    readonly status: number,
    readonly state: "auth_required" | "auth_failed" | "http" | "network",
    message: string,
  ) {
    super(message);
    this.name = "DiscoveryApiError";
  }
}

/**
 * GET احرازشده با مدیریت چرخه حیات سشن (فاز ۱/۱ حکم):
 * پاسخ ۴۰۱/۴۰۰ → نشست ریست → ورود مجدد خودکار از خزانه → «یک» تلاش مجدد.
 * خطای پس از تلاش مجدد = DiscoveryApiError — Worker متوقف نمی‌شود (قانون ۱۸).
 */
async function authedGet(
  dept: JahatDepartment,
  path: string,
  opts: { query?: Record<string, string | number>; kind?: "api" | "account"; timeoutMs?: number } = {},
): Promise<unknown> {
  const attempt = async (): Promise<unknown> => {
    const sess = await getSession(dept);
    if (!sess.ok) throw new DiscoveryApiError(0, sess.state === "auth_required" ? "auth_required" : "auth_failed", sess.detail);
    const qs = opts.query
      ? "?" + Object.entries(opts.query).filter(([, v]) => v !== undefined && v !== null && v !== "")
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")
      : "";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000);
    try {
      const res = await fetch(`${dept.apiBase}${path}${qs}`, {
        signal: controller.signal,
        cache: "no-store",
        headers: authHeaders(sess.session, opts.kind ?? "api"),
      });
      if (res.ok) return (await res.json()) as unknown;
      throw new DiscoveryApiError(res.status, "http", `${dept.key} ${path}: HTTP ${res.status}`);
    } catch (err) {
      if (err instanceof DiscoveryApiError) throw err;
      throw new DiscoveryApiError(0, "network", `${dept.key} ${path}: ${err instanceof Error ? err.message : "شبکه"}`);
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt();
  } catch (err) {
    // ── Refresh Token منطق: ۴۰۱/۴۰۳/۴۰۰ = نشست کهنه/نامعتبر → ورود مجدد → یک تلاش دیگر ──
    if (err instanceof DiscoveryApiError && (err.status === 401 || err.status === 400 || err.status === 403)) {
      clearJahatSession(dept.key);
      try {
        return await attempt();
      } catch (retryErr) {
        // صداقت تخصصی (قانون ۱۶): توکن خزانه رد شد و اعتبارنامهٔ ورود (موبایل/رمز)
        // در خزانه نیست → auth_requiredِ دقیق، نه auth_failed مبهم
        if (retryErr instanceof DiscoveryApiError && (retryErr.status === 401 || retryErr.status === 400 || retryErr.status === 403)) {
          const cred = readDeptCredentials(dept.key);
          if (!cred.phone || !cred.password) {
            throw new DiscoveryApiError(
              0,
              "auth_required",
              `توکن خزانهٔ ${dept.fa} رد شد (HTTP ${retryErr.status}) و اعتبارنامهٔ ورود (موبایل/رمز) در خزانه نیست — توکن تازه یا اعتبارنامهٔ MELK_DEPT_* ثبت کنید`,
            );
          }
        }
        throw retryErr;
      }
    }
    throw err;
  }
}

/* ═══════════════════════════ ۴) کشف اندپوینت (probe صادقانه) ═══════════════════════════ */

/** کاندیدهای رجیستری مالک (v2 · account/*) — پس از ورود زنده پروب می‌شوند
 *  DIR-MASTER-TOUCH: مسیر رسمی حکم /api/v1/user/owner/getList نیز کاندید است */
const OWNER_ENDPOINT_CANDIDATES_V2 = [
  "/api/v1/user/owner/getList",
  "/api/v1/account/estate/list",
  "/api/v1/account/estate/registry",
  "/api/v1/account/owner/list",
  "/api/v1/account/file/list",
  "/api/v1/account/estates",
] as const;

/** کاندیدهای فهرست درخواست — v1 آذرملک مسیر شاهد-دار؛ v2 پس از ورود پروب زنده */
const REQUEST_ENDPOINT_CANDIDATES_V2 = [
  "/api/v1/account/request/list",
  "/api/v1/account/requests",
  "/api/v1/account/request/getList",
  "/api/v1/public/request/list",
] as const;

const REQUEST_ENDPOINT_V1 = "/api/v1/admin/estate/getRequestList" as const;

/** پروب زندهٔ یک مسیر: نخستین پاسخ‌گو (۲۰۰/۲۰۱) برگردانده می‌شود؛ ۴۰۴ = رد */
async function probeFirstResponding(
  dept: JahatDepartment,
  paths: readonly string[],
  opts: { query?: Record<string, string | number>; kind?: "api" | "account" } = {},
): Promise<{ path: string; data: unknown } | null> {
  for (const p of paths) {
    try {
      const data = await authedGet(dept, p, { ...opts, timeoutMs: 15_000 });
      if (data !== null && data !== undefined) return { path: p, data };
    } catch (err) {
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed")) throw err;
      // ۴۰۴/۴۰۰ این کاندید = ادامه با کاندید بعدی (کشف زنده)
    }
  }
  return null;
}

/* ═══════════════════════════ ۵) تجزیهٔ دفاعی داده (فاز سوم/۳) ═══════════════════════════ */

/** استخراج دفاعی فهرست ردیف‌ها از پوشهٔ NestJS (data آرایه یا خودش آرایه) */
function envelopeRows<T = Record<string, unknown>>(payload: unknown): { rows: T[]; total: number } {
  if (Array.isArray(payload)) return { rows: payload as T[], total: payload.length };
  const env = payload as { data?: unknown; meta?: { total?: number } } | null;
  if (env && Array.isArray(env.data)) return { rows: env.data as T[], total: env.meta?.total ?? (env.data as T[]).length };
  return { rows: [], total: 0 };
}

/** شمارهٔ موبایل معتبر ایران؟ (نرمال‌سازی ارقام فارسی + فقط ۰۹…) */
export function normalizeIranMobile(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const fa = String(v).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s-]/g, "").trim();
  const m = fa.match(/(\+98|0098|98|0)?(9\d{9})$/);
  if (!m) return null;
  return `0${m[2]}`;
}

/** نام کامل متقاضی/مالک از هر ستون کاندید (requester/user/customer/client/…) — دفاعی */
function pickFullName(row: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "string" && v.trim() !== "") return v.trim();
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const full = [o.firstName ?? o.name ?? o.fullName ?? "", o.lastName ?? ""].join(" ").trim();
      if (full !== "") return full;
      const single = o.name ?? o.fullName ?? o.username;
      if (typeof single === "string" && single.trim() !== "") return single.trim();
    }
  }
  return null;
}

/** موبایل متقاضی/مالک از هر ستون کاندید — دفاعی با normalizeIranMobile */
function pickMobile(row: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const k of keys) {
    const direct = normalizeIranMobile(row[k]);
    if (direct) return direct;
    const o = row[k];
    if (o && typeof o === "object") {
      const nested = normalizeIranMobile((o as Record<string, unknown>).phoneNumber ?? (o as Record<string, unknown>).mobile ?? (o as Record<string, unknown>).phone);
      if (nested) return nested;
    }
  }
  return null;
}

/* ═══════════════════════════ ۶) نگاشت ردیف‌های کشف‌شده → رکوردهای ملکا ═══════════════════════════ */

/** نام/موبایل مالک کشف‌شده برای یک آگهی (کلید = کد estateCode منبع) */
export interface DiscoveredOwnerInfo {
  estateCode: string;
  ownerName: string | null;
  ownerMobile: string | null;
}

/** تجزیهٔ دفاعی رجیستری مالک (v2 account/*) → جفت‌های کد/نام/موبایل */
export function parseOwnerRegistryRows(rows: Record<string, unknown>[]): DiscoveredOwnerInfo[] {
  const out: DiscoveredOwnerInfo[] = [];
  for (const row of rows) {
    const code = row.estateCode ?? row.code ?? row.id ?? null;
    if (code === null || code === undefined) continue;
    // کلیدهای شیء-دار (owner/customer/requester/client/user) هر دو شاخهٔ نام و موبایل
    // را از دل خود شیء برمی‌دارند (firstName+lastName / phoneNumber) — دفاعی.
    const NAME_KEYS = ["ownerName", "customerName", "requesterName", "clientName", "owner", "customer", "requester", "client", "user"];
    const MOBILE_KEYS = ["ownerMobile", "customerMobile", "ownerPhone", "phoneNumber", "mobile", "phone", "owner", "customer", "requester", "client", "user"];
    const ownerName = pickFullName(row, NAME_KEYS);
    const ownerMobile = pickMobile(row, MOBILE_KEYS);
    if (!ownerName && !ownerMobile) continue;
    out.push({ estateCode: String(code), ownerName, ownerMobile });
  }
  return out;
}

/** ردیف درخواست کشف‌شده → ArmRequestBulkRow (برچسب دپارتمان: tenantId + source) */
export function mapDiscoveredRequestRow(dept: JahatDepartment, row: Record<string, unknown>): ArmRequestBulkRowLite | null {
  const code = row.requestCode ?? row.code ?? row.id ?? row.number ?? null;
  if (code === null || code === undefined) return null;
  const customerName = pickFullName(row, ["customerName", "requesterName", "clientName", "userName", "fullName", "name"]);
  const customerMobile = pickMobile(row, ["customerMobile", "customerPhone", "requesterPhone", "phoneNumber", "mobile", "phone"]);
  if (!customerName && !customerMobile) return null;
  const actorObj = (row.adviser ?? row.realtor ?? row.relatedRealtor ?? row.user ?? row.agent) as Record<string, unknown> | null;
  const actorName = pickFullName(row, ["actorName", "adviserName", "realtorName"]) ?? (actorObj ? pickFullName(actorObj, ["firstName", "name"]) : null);
  const tradeObj = (row.category ?? row.categoryTree?.[0]) as Record<string, unknown> | undefined;
  return {
    id: String(row.id ?? row._id ?? code),
    requestCode: `${dept.codePrefix}${code}`,
    source: dept.key,
    tenantId: TENANT_DB_VALUES[dept.key],
    customerName,
    customerMobile,
    actorName,
    tradeTypeName: typeof tradeObj?.name === "string" ? (tradeObj.name as string) : null,
    armUpdatedAt: typeof row.updatedAt === "string" && row.updatedAt ? new Date(row.updatedAt) : null,
    createdAt: typeof row.createdAt === "string" && row.createdAt ? new Date(row.createdAt) : null,
  };
}

/** نمای سبک ردیف درخواست برای نگاشت (عین ArmRequestBulkRow اما فقط فیلدهای کشف) */
interface ArmRequestBulkRowLite {
  id: string;
  requestCode: string;
  source: string;
  tenantId: string;
  customerName: string | null;
  customerMobile: string | null;
  actorName: string | null;
  tradeTypeName: string | null;
  armUpdatedAt: Date | null;
  createdAt: Date | null;
}

/* ═══════════════════════════ ۷) اجرای کشف یک دپارتمان (قفل + وضعیت) ═══════════════════════════ */

export interface DiscoveryStageStats {
  state: "ok" | "auth_required" | "auth_failed" | "endpoint_not_found" | "no_data" | "headless_unavailable";
  detail: string;
  /** مسیر کشف‌شدهٔ پاسخ‌گو (وقتی ok) */
  endpoint: string | null;
  ownerPatched: number;
  ownerCandidates: number;
  requestWritten: number;
  requestCandidates: number;
  durationMs: number;
}

/** شناسهٔ SyncJobState کشف هر دپارتمان */
export function discoveryJobId(key: string): string {
  return `dept-disc-${key}`;
}

/**
 * کشف و ثبت اطلاعات مالک (M1) و متقاضی (M2) یک دپارتمان —
 * زیر قفل discovery:dept:<key> (صفر اجرای موازی) و با وضعیت SyncJobState.
 */
export async function runJahatOwnerDiscovery(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<DiscoveryStageStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: DiscoveryStageStats & { ran: boolean } = {
    state: "auth_required", detail: "", endpoint: null, ownerPatched: 0, ownerCandidates: 0,
    requestWritten: 0, requestCandidates: 0, durationMs: 0, ran: false,
  };
  if (!dept) return { ...empty, detail: "دپارتمان شناخته نشد" };

  const res = await withLock(db, `discovery:dept:${dept.key}`, async () => {
    const jobs = new JobStateService(db);
    await jobs.upsert({
      jobId: discoveryJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "login", at: new Date().toISOString() },
    }).catch(() => undefined);
    const sourceRunId = `disc-${dept.key}-${Date.now()}`;
    const stats: DiscoveryStageStats = {
      state: "auth_required", detail: "", endpoint: null,
      ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0,
    };

    // ── نشست (ورود خودکار خزانه/مرورگر) ──
    const sess = await getSession(dept);
    if (!sess.ok) {
      stats.state = sess.state === "auth_required" ? "auth_required" : sess.state === "headless_unavailable" ? "headless_unavailable" : "auth_failed";
      stats.detail = sess.detail;
      await jobs.upsert({
        jobId: discoveryJobId(dept.key), jobKind: "sync", status: "done",
        detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
      }).catch(() => undefined);
      stats.durationMs = Date.now() - t0;
      return stats;
    }
    await jobs.upsert({
      jobId: discoveryJobId(dept.key), jobKind: "sync", status: "running",
      detail: { source, stage: "discover", via: sess.session.via, at: new Date().toISOString() },
    }).catch(() => undefined);

    // ── الف) کشف رجیستری مالک (M1 · اطلاعات مالک) ──
    // DIR-MASTER-TOUCH: ردیف‌های شکارشدهٔ «مرورگر مجهز به سشن» (Network
    // Interception/DOM پنل) نیز همان خط لولهٔ ثبت مالک را تغذیه می‌کنند.
    const captured = headlessCaptureCache.get(dept.key) ?? { ownerRows: [], requestRows: [] };
    try {
      const probe = await probeFirstResponding(dept, OWNER_ENDPOINT_CANDIDATES_V2, { query: { page: 1, limit: 50 }, kind: "account" });
      const probedRows = probe ? envelopeRows<Record<string, unknown>>(probe.data).rows : [];
      const rows = [...probedRows, ...captured.ownerRows];
      if (probe) {
        stats.endpoint = probe.path;
        const owners = parseOwnerRegistryRows(rows);
        stats.ownerCandidates = owners.length;
        // ثبت با برچسب دپارتمان — وصلهٔ غیرتهی (قانون ۴: merge non-null)
        for (const o of owners) {
          const patch = mergeNonNullUpdate({
            rawOwnerName: o.ownerName,
            rawOwnerMobile: o.ownerMobile,
            ownerMobile: o.ownerMobile,
            rawSourceVersion: "jahat-owner-discovery",
            extractedAt: new Date(),
            extractionBatchId: sourceRunId,
          });
          if (Object.keys(patch).length === 0) continue;
          const where = { propertyCode: `${dept.codePrefix}${o.estateCode}` };
          try {
            const updated = await db.propertyRecord.update({ where, data: patch as never });
            void updated;
            stats.ownerPatched += 1;
          } catch {
            // رکورد متناظر نبود — صادقانه رد می‌شود؛ ردیف بعدی
          }
        }
      } else if (captured.ownerRows.length > 0) {
        // اندپوینت REST پاسخ نداد اما مرورگر داده شکار کرده بود — همان ثبت صادقانه
        const owners = parseOwnerRegistryRows(captured.ownerRows);
        stats.ownerCandidates = owners.length;
        for (const o of owners) {
          const patch = mergeNonNullUpdate({
            rawOwnerName: o.ownerName,
            rawOwnerMobile: o.ownerMobile,
            ownerMobile: o.ownerMobile,
            rawSourceVersion: "jahat-owner-discovery",
            extractedAt: new Date(),
            extractionBatchId: sourceRunId,
          });
          if (Object.keys(patch).length === 0) continue;
          try {
            await db.propertyRecord.update({ where: { propertyCode: `${dept.codePrefix}${o.estateCode}` }, data: patch as never });
            stats.ownerPatched += 1;
          } catch {
            // رکورد متناظر نبود — ردیف بعدی
          }
        }
      } else {
        stats.detail = "اندپوینت رجیستری مالک یافت نشد";
      }
    } catch (err) {
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed")) {
        stats.state = err.state;
        stats.detail = err.message;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
    }

    // ── ب) کشف درخواست‌ها (M2 · اطلاعات متقاضی) ──
    // DIR-MASTER-TOUCH: ردیف‌های شکارشدهٔ مرورگر (پنل درخواست‌ها) نیز وارد همان upsert می‌شوند
    try {
      let payload: unknown = null;
      let endpoint: string | null = null;
      if (dept.dialect === "v1-client") {
        payload = await authedGet(dept, REQUEST_ENDPOINT_V1, { query: { page: 1, limit: 50 } });
        endpoint = REQUEST_ENDPOINT_V1;
      } else {
        const probe = await probeFirstResponding(dept, REQUEST_ENDPOINT_CANDIDATES_V2, { query: { page: 1, limit: 50 }, kind: "account" });
        if (probe) { payload = probe.data; endpoint = probe.path; }
      }
      const probedRows = payload !== null ? envelopeRows<Record<string, unknown>>(payload).rows : [];
      const rows = [...probedRows, ...captured.requestRows];
      if (payload !== null || captured.requestRows.length > 0) {
        stats.endpoint = stats.endpoint ?? endpoint ?? "browser-capture";
        const mapped = rows.map((r) => mapDiscoveredRequestRow(dept, r)).filter((r): r is NonNullable<typeof r> => r !== null);
        stats.requestCandidates = mapped.length;
        if (mapped.length > 0) {
          const repo = getRequestRepository();
          const written = await repo.upsertArmBulk(mapped as never, { sourceRunId });
          stats.requestWritten = written.created + written.updated;
        }
      } else if (!stats.detail) {
        stats.detail = "اندپوینت درخواست‌ها یافت نشد";
      }
    } catch (err) {
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed")) {
        stats.state = err.state;
        stats.detail = err.message;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
    }

    // دادهٔ شکارشدهٔ مرورگر مصرف شد — کش همان چرخه پاک می‌شود (تهی‌سازی صادقانه)
    headlessCaptureCache.delete(dept.key);

    stats.state = stats.ownerPatched + stats.requestWritten > 0 ? "ok" : stats.ownerCandidates + stats.requestCandidates > 0 ? "no_data" : "endpoint_not_found";
    if (stats.state === "ok") stats.detail = `کشف موفق (${sess.session.via})`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: discoveryJobId(dept.key), jobKind: "sync", status: "done",
      detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    return stats;
  }, { metadata: { department: dept.key, source } });

  if (!res.ran) return { ...empty, detail: res.reason ?? "held" };
  return { ...(res.result as DiscoveryStageStats), ran: true };
}

/** کشف هر سه دپارتمان — ترتیبی؛ شکست یکی بقیه را نمی‌شکند (سینک خاموش پس‌زمینه) */
export async function runJahatDiscoveryAll(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<Array<DiscoveryStageStats & { department: string }>> {
  const out: Array<DiscoveryStageStats & { department: string }> = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    const stage = await runJahatOwnerDiscovery(dbParam, key, opts);
    out.push({ ...stage, department: key });
  }
  return out;
}

/* ═══════════════════════════ ۸) نمای وضعیت کشف (داشبورد تنظیمات) ═══════════════════════════ */

export interface DiscoveryStatusView {
  key: string;
  /** وضعیت آخرین کشف (ok | auth_required | auth_failed | endpoint_not_found | no_data | headless_unavailable | idle) */
  state: string;
  detail: string | null;
  hasCredentials: boolean;
  ownerComplete: number;
  customerComplete: number;
  updatedAt: string | null;
}

/** وضعیت کشف هر دپارتمان — برای کارت «وضعیت همگام‌سازی دپارتمان‌ها» (فاز دوم/۲ حکم) */
export async function readJahatDiscoveryStatus(dbParam: PrismaClient | null): Promise<DiscoveryStatusView[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const jobs = new JobStateService(db);
  const [ownerCounts, customerCounts] = await Promise.all([
    db.propertyRecord.groupBy({
      by: ["tenantId"],
      where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]) }, rawOwnerName: { not: null } },
      _count: { _all: true },
    }),
    db.requestRecord.groupBy({
      by: ["tenantId"],
      where: { tenantId: { in: JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]) }, customerName: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const ownerByTenant = new Map(ownerCounts.map((g) => [g.tenantId ?? "", g._count._all]));
  const customerByTenant = new Map(customerCounts.map((g) => [g.tenantId ?? "", g._count._all]));

  const views: DiscoveryStatusView[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    const st = await jobs.get(discoveryJobId(key)).catch(() => null);
    const stats = (st?.detail as { stats?: DiscoveryStageStats } | null)?.stats ?? null;
    views.push({
      key,
      state: stats?.state ?? "idle",
      detail: stats?.detail ?? null,
      hasCredentials: hasDeptCredentials(key),
      ownerComplete: ownerByTenant.get(TENANT_DB_VALUES[key]) ?? 0,
      customerComplete: customerByTenant.get(TENANT_DB_VALUES[key]) ?? 0,
      updatedAt: st?.updatedAt ?? null,
    });
  }
  return views;
}
