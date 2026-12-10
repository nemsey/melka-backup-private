/**
 * موتور کشف و استخراج زندهٔ درخواست‌های دپارتمان‌های سه‌گانه — DIR-M2-REQ-EXTRACT-001
 * (رابعاً · «شاهکار هوش مصنوعی» · دستور مالک «تغییرات کاشی‌ها/گام دوم»)
 * ---------------------------------------------------------------------------
 * مأموریت: «کشف زنده درخواست‌های ثبت‌شده توسط کارشناسان دپارتمان‌های کلانشهر و
 * رویال ملک و آذرملک مخصوصاً ستون متقاضی (نام و شماره تماس متقاضی یا درخواست‌دهنده)
 * — سامانه دپارتمان‌های فوق تجزیه و تحلیل و بررسی و با نهایت دقت استخراج شود.»
 *
 * کشف فراکامل اندپوینت‌ها (شواهد زندهٔ ۲۰۲۶-۱۲-۱۰ — قانون ۱۶):
 *   · آذرملک (v1): GET /api/v1/admin/estate/getRequestList?page&limit — مسیر EXISTS:
 *     بدون هدر authorization پاسخ ۴۰۰ «headers must have required property
 *     'authorization'» می‌دهد (خطای اعتبارسنجی روت ثبت‌شده — نه ۴۰۴).
 *   · کلانشهر/رویال‌ملک (v2): اندپوینت عمومی درخواست یافت نشد (۲۰+ مسیر کاندید همگی
 *     ۴۰۴ — «Cannot GET» NestJS). رجیستری درخواست پشت پنل/احراز است؛ پس از ورود JWT،
 *     فهرست کاندیدها با Bearer زنده پروب می‌شود و نخستین مسیر پاسخ‌گو استفاده می‌گردد؛
 *     یافت نشد = گزارش صادقانهٔ endpoint_not_found (هیچ شماره‌ای جعل نمی‌شود).
 *
 * معماری (عین الگوی owner-extractor.ts — PN-084):
 *   · ورود خودکار: autoLoginDepartment (خزانهٔ AES-256 → env) — Bearer v2 / authorization خام v1.
 *   · پیمایش صفحه‌بندی‌شده (۵۰/صفحه) + تأخیر انسانی ۱-۳ث (قانون ۱۳).
 *   · نگاشت دفاعی هر قلم → ArmRequestBulkRow (source = کلید دپارتمان،
 *     requestCode پیشونددار KSH-/RML-/AZM-، ستون متقاضی: customerName+customerMobile).
 *   · نوشتن انبوه از upsertArmBulk با دروازهٔ قانون ۱۹ (armUpdatedAt = updatedAt مبدا)
 *     و merge non-null (قانون ۴ — داده مقدس).
 *   · قانون ۱۸: 401/403 → مارک auth_failed روی خزانه + ادامهٔ بقیهٔ دپارتمان‌ها.
 *   · قانون ۹: اجرا در Worker مستقل (scripts/run-department-request-extraction.ts
 *     · spawn جدا از روت API) — سرور اصلی هرگز مسدود نمی‌شود.
 *   · قانون ۱۶: بی‌اعتبارنامه = وضعیت صریح «auth_required» — عدد جعل نمی‌شود.
 */

import type { PrismaClient } from "@prisma/client";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import type { ArmRequestBulkRow } from "@/core/repositories";
import { getRequestRepository } from "@/core/repositories";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import { JahatApiError } from "./client";
import { toNum } from "./mappers";
import { normalizeOwnerMobile, type JahatCredentials } from "./owner-registry";
import { autoLoginDepartment } from "./owner-extractor";

/* ═══════════════════════════ تنظیمات موتور (قانون ۱۳/۹) ═══════════════════════════ */

/** تأخیر انسانی ۱ تا ۳ ثانیه — قانون ۱۳: حساسیت ایجاد نشود */
const HUMAN_DELAY_MIN_MS = 1_000;
const HUMAN_DELAY_MAX_MS = 3_000;

/** اندازهٔ صفحهٔ فهرست درخواست‌ها و سقف صفحات (گارد ایمنی) */
const REQUEST_PAGE_LIMIT = 50;
const REQUEST_MAX_PAGES_DEFAULT = 60;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** تأخیر تصادفی انسانی [۱٫۰ ، ۳٫۰] ثانیه — پیش از هر فراخوانی API دپارتمان */
function humanDelay(): Promise<void> {
  const ms = HUMAN_DELAY_MIN_MS + Math.floor(Math.random() * (HUMAN_DELAY_MAX_MS - HUMAN_DELAY_MIN_MS));
  return sleep(ms);
}

/* ═══════════════════════════ اندپوینت‌های کشف‌شده (شواهد زنده) ═══════════════════════════ */

/** اندپوینت درخواست‌های هر لهجه — منبع یگانهٔ مسیرها */
export const JAHAT_REQUEST_ENDPOINTS = {
  /** v1 (آذرملک) — مسیر موجود (شاهد زنده: ۴۰۰ بدون authorization — نه ۴۰۴) */
  v1: "/api/v1/admin/estate/getRequestList",
} as const;

/** کاندیدهای مسیر رجیستری درخواست v2 — پس از ورود JWT زنده پروب می‌شوند
 *  (شاهد زندهٔ ۲۰۲۶-۱۲-۱۰: همه بدون احراز ۴۰۴ — پنل‌محور؛ نخستین پاسخ‌گو برنده) */
const V2_REQUEST_PATH_CANDIDATES: readonly string[] = [
  "/api/v1/user/request/getList",
  "/api/v1/user/requests/getList",
  "/api/v1/user/estate/getRequestList",
  "/api/v1/user/request/getAll",
  "/api/v1/user/requester/getList",
  "/api/v1/user/request/list",
  "/api/v1/user/requests/list",
  "/api/v1/admin/estate/getRequestList",
  "/api/v1/admin/request/getList",
  "/api/v1/user/customer/getList",
];

/* ═══════════════════════════ فراخوانی احرازشده (Bearer / authorization) ═══════════════════════════ */

/** پوشهٔ پاسخ NestJS {message, data, meta} */
interface JahatRequestEnvelope {
  message?: string;
  data?: unknown;
  meta?: { total?: number; page?: number; limit?: number; totalPages?: number };
}

async function jahatRequestGet(
  dept: JahatDepartment,
  path: string,
  token: string,
  query: Record<string, string | number>,
): Promise<JahatRequestEnvelope> {
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  const url = `${dept.apiBase}${path}?${qs}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        // v2 = Bearer JWT · v1 (آذرملک) = هدر authorization خام
        Authorization: dept.dialect === "v2-public" ? `Bearer ${token}` : token,
      },
    });
    if (!res.ok) {
      throw new JahatApiError(res.status, path, dept.key, `پاسخ ${res.status} از ${dept.fa} (${path})`);
    }
    return (await res.json()) as JahatRequestEnvelope;
  } finally {
    clearTimeout(timer);
  }
}

/* ═══════════════════════════ تجزیهٔ دفاعی یک قلم درخواست (هر شکل منبع) ═══════════════════════════ */

/** هویت متقاضی/درخواست‌دهنده استخراج‌شده — ستون متقاضی (نام + شماره تماس) */
export interface JahatRequesterIdentity {
  fullName: string | null;
  mobile: string | null;
}

/** تجزیهٔ هویت متقاضی از هر شکلی که منبع بفرستد (user/requester/customer/client/…) */
function parseRequesterIdentity(item: Record<string, unknown>): JahatRequesterIdentity {
  // نمای تو در تو: requester/user/customer/client/person
  for (const key of ["requester", "user", "customer", "client", "person", "applicant"]) {
    const nested = item[key];
    if (nested && typeof nested === "object") {
      const o = nested as Record<string, unknown>;
      const firstName = typeof o.firstName === "string" ? o.firstName.trim() : "";
      const lastName = typeof o.lastName === "string" ? o.lastName.trim() : "";
      const fullName = typeof o.fullName === "string" && o.fullName.trim()
        ? o.fullName.trim()
        : [firstName, lastName].filter(Boolean).join(" ") || null;
      const mobile = normalizeOwnerMobile(o.phoneNumber ?? o.mobileNumber ?? o.mobile ?? o.phone);
      if (fullName || mobile) return { fullName: fullName ?? null, mobile };
    }
  }
  // نمای تخت: requestName/customerName + requesterPhone/customerPhone/phoneNumber
  const flatName =
    (typeof item.requesterName === "string" && item.requesterName.trim()) ||
    (typeof item.customerName === "string" && item.customerName.trim()) ||
    (typeof item.clientName === "string" && item.clientName.trim()) ||
    null;
  const flatMobile = normalizeOwnerMobile(
    item.requesterPhone ?? item.customerPhone ?? item.customerMobile ?? item.phoneNumber ?? item.mobile,
  );
  return { fullName: flatName ? String(flatName) : null, mobile: flatMobile };
}

/** تجزیهٔ نام‌های منطقه از هر شکلی (categoryTree[3..] · areas[] · location[]) */
function parseRequestAreas(item: Record<string, unknown>): string[] {
  const out: string[] = [];
  const push = (v: unknown): void => {
    if (typeof v === "string" && v.trim()) out.push(v.trim());
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const n = typeof o.name === "string" ? o.name.trim() : "";
      if (n) out.push(n);
    }
  };
  // زنجیرهٔ دسته v1 (عین estate: [دسته، اصلی، نوع ملک، منطقه، محله])
  const tree = Array.isArray(item.categoryTree) ? (item.categoryTree as Array<Record<string, unknown> | null>) : null;
  if (tree) for (const node of tree.slice(3)) push(node);
  // آرایهٔ مناطق مستقیم
  for (const key of ["areas", "area", "regions", "locations"]) {
    const arr = item[key];
    if (Array.isArray(arr)) for (const a of arr) push(a);
  }
  return [...new Set(out)].slice(0, 12);
}

/** یک قلم درخواست تجزیه‌شده — همهٔ فیلدهای قابل نگاشت (صادقانه — تهی یعنی منبع ندارد) */
export interface JahatRequestItem {
  id: string;
  requestCode: string;
  title: string | null;
  status: string | null;
  requester: JahatRequesterIdentity;
  /** کارشناس ثبت‌کننده (adviser خود ردیف — عین سامانه) */
  actorName: string | null;
  actorMobile: string | null;
  tradeTypeName: string | null;
  propertyTypeName: string | null;
  areaNames: string[];
  priceFrom: number | null;
  priceTo: number | null;
  spaceFrom: number | null;
  spaceTo: number | null;
  urgent: boolean | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

/** تجزیهٔ دفاعی یک قلم خام → JahatRequestItem — null یعنی بدون شناسه (قانون ۱۶) */
export function parseJahatRequestItem(dept: JahatDepartment, raw: unknown): JahatRequestItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  // شناسه — id یا _id (بدون آن رکورد قابل نگاشت نیست)
  const id = typeof item.id === "string" && item.id ? item.id : typeof item._id === "string" && item._id ? item._id : null;
  if (!id) return null;
  // کد درخواست — requestCode/estateCode/code؛ نبود = خود id
  const codeRaw = item.requestCode ?? item.estateCode ?? item.code ?? item.requestNumber;
  const requestCode = codeRaw !== undefined && codeRaw !== null && String(codeRaw).trim() !== "" ? String(codeRaw).trim() : id;
  const requester = parseRequesterIdentity(item);
  const adviser = (item.adviser ?? (Array.isArray(item.advisers) ? item.advisers[0] : undefined)) as Record<string, unknown> | null | undefined;
  const actorName = adviser
    ? [typeof adviser.firstName === "string" ? adviser.firstName.trim() : "", typeof adviser.lastName === "string" ? adviser.lastName.trim() : ""].filter(Boolean).join(" ") || null
    : null;
  const actorMobile = adviser ? normalizeOwnerMobile(adviser.phoneNumber) : null;
  // زنجیرهٔ دسته — [دسته‌بندی، دستهٔ اصلی، نوع ملک، منطقه، محله]
  const treeNames = Array.isArray(item.categoryTree)
    ? (item.categoryTree as Array<Record<string, unknown> | null>).map((n) => (n && typeof n.name === "string" ? n.name.trim() : "")).filter(Boolean)
    : null;
  const category = item.category && typeof item.category === "object" ? (item.category as Record<string, unknown>) : null;
  const catNames = category
    ? [typeof category.name === "string" ? category.name.trim() : ""].filter(Boolean)
    : null;
  const tradeTypeName = treeNames?.[0] ?? catNames?.[0] ?? (typeof item.dealTypeName === "string" ? item.dealTypeName : null) ?? null;
  const propertyTypeName = treeNames?.[2] ?? (category && typeof category.propertyType === "string" ? category.propertyType : null) ?? null;
  const inputs = item.inputs && typeof item.inputs === "object" ? (item.inputs as Record<string, unknown>) : null;
  const priceFrom = toNum(item.priceFrom ?? inputs?.price_from ?? inputs?.minPrice ?? item.minPrice) ?? null;
  const priceTo = toNum(item.priceTo ?? inputs?.price_to ?? inputs?.maxPrice ?? item.maxPrice ?? item.budget) ?? null;
  const spaceFrom = toNum(inputs?.space_from ?? item.spaceFrom) ?? null;
  const spaceTo = toNum(inputs?.space_to ?? item.spaceTo) ?? null;
  const urgent = typeof item.urgent === "boolean" ? item.urgent : item.isUrgent === true ? true : null;
  return {
    id,
    requestCode: `${dept.codePrefix}${requestCode}`,
    title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : null,
    status: typeof item.status === "string" && item.status.trim() ? item.status.trim() : null,
    requester,
    actorName,
    actorMobile,
    tradeTypeName,
    propertyTypeName,
    areaNames: parseRequestAreas(item),
    priceFrom,
    priceTo,
    spaceFrom,
    spaceTo,
    urgent,
    createdAt: item.createdAt ? new Date(String(item.createdAt)) : null,
    updatedAt: item.updatedAt ? new Date(String(item.updatedAt)) : null,
  };
}

/* ═══════════════════════════ کشف زندهٔ مسیر رجیستری (v2) ═══════════════════════════ */

/** v2 — کشف زندهٔ مسیر رجیستری درخواست با Bearer: نخستین کاندید پاسخ‌گو برنده */
async function discoverV2RequestPath(
  dept: JahatDepartment,
  token: string,
): Promise<{ path: string | null; probed: string[] }> {
  const probed: string[] = [];
  for (const path of V2_REQUEST_PATH_CANDIDATES) {
    try {
      await humanDelay(); // قانون ۱۳ — پروب هم مؤدب است
      await jahatRequestGet(dept, path, token, { page: 1, limit: 1 });
      return { path, probed: [...probed, path] };
    } catch (err) {
      probed.push(path);
      // 401/403 = مسیر هست اما اعتبارنامه رد شد — نشانهٔ هست بودن مسیر؛ اما رجیستری قابل
      // پیمایش نیست → ادامهٔ کاندیدها بی‌فایده؛ همان را نتیجهٔ auth_failed بگیریم.
      if (err instanceof JahatApiError && (err.status === 401 || err.status === 403)) {
        return { path: null, probed };
      }
      // ۴۰۴/سایر = کاندید بعدی
    }
  }
  return { path: null, probed };
}

/** واکشی یک صفحهٔ فهرست درخواست‌ها — هر لهجه */
async function fetchRequestPage(
  dept: JahatDepartment,
  token: string,
  path: string,
  page: number,
  limit: number,
): Promise<{ items: JahatRequestItem[]; total: number; totalPages: number }> {
  const env = await jahatRequestGet(dept, path, token, { page, limit });
  const rows = Array.isArray(env.data) ? env.data : [];
  const items = rows
    .map((r) => parseJahatRequestItem(dept, r))
    .filter((x): x is JahatRequestItem => x !== null);
  return {
    items,
    total: env.meta?.total ?? items.length,
    totalPages: env.meta?.totalPages ?? 1,
  };
}

/* ═══════════════════════════ شکل گزارش استخراج ═══════════════════════════ */

/** متقاضی استخراج‌شده — عین خروجی گزارش (نام · موبایل · دپارتمان) */
export interface ExtractedRequesterRow {
  department: string;
  departmentFa: string;
  requestCode: string;
  requesterName: string | null;
  requesterMobile: string | null;
  actorName: string | null;
}

/** مرحلهٔ استخراج یک دپارتمان — عین الگوی OwnerExtractionStage با کتاب‌حساب Worker */
export interface RequestExtractionStage {
  department: string;
  departmentFa: string;
  dialect: string;
  /** اجرای زنده انجام شد (احراز + پیمایش + نوشتن) */
  ran: boolean;
  /** auth_required | auth_failed | endpoint_not_found | ran | unknown-department | partial */
  reason?: string;
  credentialSource: string | null;
  loginMode: string | null;
  loginError: string | null;
  authWarning: boolean;
  /** مسیر رجیستری کشف‌شده (آذرملک: admin/estate/getRequestList · v2: کاندید برنده) */
  discoveredPath: string | null;
  probedPaths: string[];
  requestsAtSource: number;
  requestsWithRequester: number;
  distinctRequesters: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsUnchanged: number;
  pagesCrawled: number;
  totalPages: number;
  errors: string[];
  requesters: ExtractedRequesterRow[];
  durationMs: number;
}

/** شناسهٔ SyncJobState هر دپارتمان — منبع یگانه (jobId) */
export function deptRequestJobId(key: string): string {
  return `dept-req-${key}`;
}

/* ═══════════════════════════ نگاشت → ArmRequestBulkRow (نوشتار انبوه مقدس) ═══════════════════════════ */

/** نگاشت یک قلم استخراج‌شده → ردیف انبوه درخواست (source = کلید دپارتمان) */
export function mapJahatRequestToBulkRow(
  dept: JahatDepartment,
  it: JahatRequestItem,
): ArmRequestBulkRow {
  return {
    id: it.id,
    requestCode: it.requestCode,
    source: dept.key,
    tenantId: TENANT_DB_VALUES[dept.key],
    // قانون ۱۹ — دروازهٔ برنده در تصادم: updatedAt مبدا
    armUpdatedAt: it.updatedAt && Number.isFinite(it.updatedAt.getTime()) ? it.updatedAt : null,
    customerName: it.requester.fullName,
    customerMobile: it.requester.mobile,
    status: it.status,
    areaNames: it.areaNames.length > 0 ? it.areaNames : undefined,
    tradeTypeName: it.tradeTypeName,
    propertyTypeName: it.propertyTypeName,
    priceFrom: it.priceFrom,
    priceTo: it.priceTo,
    spaceFrom: it.spaceFrom,
    spaceTo: it.spaceTo,
    urgent: it.urgent,
    actorCode: it.actorMobile ? `${dept.codePrefix}adv-${it.actorMobile}` : dept.key,
    actorName: it.actorName,
    title: it.title,
    createdAt: it.createdAt && Number.isFinite(it.createdAt.getTime()) ? it.createdAt : null,
    rawCustomerName: it.requester.fullName,
    rawCustomerMobile: it.requester.mobile,
    armBranchTitle: dept.fa,
    cityName: "تبریز",
    platform: "jahat",
  };
}

/* ═══════════════════════════ اجرای کامل یک دپارتمان ═══════════════════════════ */

/** اجرای کامل استخراج درخواست‌های یک دپارتمان — ورود + کشف + پیمایش + نگاشت + ذخیره */
export async function runDepartmentRequestExtraction(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: {
    inlineCredentials?: Partial<JahatCredentials> | null;
    maxPages?: number;
    requestersSampleLimit?: number;
  } = {},
): Promise<RequestExtractionStage> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  const t0 = Date.now();
  const base: RequestExtractionStage = {
    department: deptKey,
    departmentFa: dept?.fa ?? deptKey,
    dialect: dept?.dialect ?? "-",
    ran: false,
    credentialSource: null,
    loginMode: null,
    loginError: null,
    authWarning: false,
    discoveredPath: null,
    probedPaths: [],
    requestsAtSource: 0,
    requestsWithRequester: 0,
    distinctRequesters: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsUnchanged: 0,
    pagesCrawled: 0,
    totalPages: 0,
    errors: [],
    requesters: [],
    durationMs: 0,
  };
  if (!dept) return { ...base, reason: "unknown-department" };

  const jobs = new JobStateService(db);
  const jobId = deptRequestJobId(dept.key);
  const maxPages = opts.maxPages ?? REQUEST_MAX_PAGES_DEFAULT;
  const requestersLimit = opts.requestersSampleLimit ?? 400;

  // ── ۱) ورود خودکار (خزانهٔ AES-256 → env — قانون ۱۶/۱۸) ──
  await jobs.upsert({ jobId, jobKind: "request-extraction", status: "running", detail: { stage: "login", at: new Date().toISOString() } }).catch(() => undefined);
  const login = await autoLoginDepartment(db, dept.key, opts.inlineCredentials);
  if (!login.ok) {
    await jobs
      .upsert({
        jobId,
        jobKind: "request-extraction",
        status: login.authWarning ? "failed" : "idle",
        detail: { stage: "login", error: login.error, authWarning: login.authWarning, credentialSource: login.credentialSource, at: new Date().toISOString() },
      })
      .catch(() => undefined);
    return {
      ...base,
      reason: login.authWarning ? "auth_failed" : "auth_required",
      credentialSource: login.credentialSource,
      loginError: login.error,
      authWarning: login.authWarning,
      durationMs: Date.now() - t0,
    };
  }
  const token = login.token!;

  // ── ۲) کشف زندهٔ مسیر رجیستری درخواست‌ها ──
  //   v1 (آذرملک): مسیر شاخص موجود (شاهد زندهٔ ۴۰۰-authorization) — کشف لازم ندارد.
  //   v2: پروب کاندیدها با Bearer؛ نخستین پاسخ‌گو برنده.
  let registryPath: string;
  if (dept.dialect === "v1-client") {
    registryPath = JAHAT_REQUEST_ENDPOINTS.v1;
  } else {
    const discovered = await discoverV2RequestPath(dept, token);
    if (!discovered.path) {
      await jobs
        .upsert({
          jobId,
          jobKind: "request-extraction",
          status: "idle",
          detail: {
            stage: "endpoint-discovery",
            probed: discovered.probed,
            conclusion:
              "اندپوینت عمومی رجیستری درخواست در لهجهٔ v2 یافت نشد — درخواست‌ها پشت پنل کاربری/ادمین پلتفرم‌اند (شواهد زندهٔ ۲۰۲۶-۱۲-۱۰: ۲۰+ مسیر کاندید همگی ۴۰۴).",
            at: new Date().toISOString(),
          },
        })
        .catch(() => undefined);
      return {
        ...base,
        ran: true,
        reason: "endpoint_not_found",
        credentialSource: login.credentialSource,
        loginMode: login.loginMode,
        probedPaths: discovered.probed,
        durationMs: Date.now() - t0,
      };
    }
    registryPath = discovered.path;
  }

  // ── ۳) پیمایش صفحه‌بندی‌شده + نگاشت و ذخیره (تأخیر انسانی قانون ۱۳) ──
  const runId = `req-extraction-${dept.key}-${Date.now()}`;
  const requestersOut: ExtractedRequesterRow[] = [];
  const errors: string[] = [];
  const distinctMobiles = new Set<string>();
  let requestsAtSource = 0;
  let requestsWithRequester = 0;
  let pagesCrawled = 0;
  let totalPages = 1;

  const repo = getRequestRepository();
  const bulkBuffer: ArmRequestBulkRow[] = [];

  try {
    let page = 1;
    do {
      await humanDelay(); // قانون ۱۳ — تأخیر ۱-۳ث انسانی پیش از هر صفحه
      const res = await fetchRequestPage(dept, token, registryPath, page, REQUEST_PAGE_LIMIT);
      if (page === 1) totalPages = Math.max(1, Math.min(res.totalPages, maxPages));
      pagesCrawled += 1;
      for (const it of res.items) {
        requestsAtSource += 1;
        if (it.requester.fullName || it.requester.mobile) requestsWithRequester += 1;
        if (it.requester.mobile) distinctMobiles.add(it.requester.mobile);
        bulkBuffer.push(mapJahatRequestToBulkRow(dept, it));
        if (requestersOut.length < requestersLimit) {
          requestersOut.push({
            department: dept.key,
            departmentFa: dept.fa,
            requestCode: it.requestCode,
            requesterName: it.requester.fullName,
            requesterMobile: it.requester.mobile,
            actorName: it.actorName,
          });
        }
      }
      page += 1;
    } while (page <= totalPages);
  } catch (err) {
    // قانون ۱۸ — خطای احراز = هشدار؛ خطای شبکه = گزارش صادقانه؛ هیچ توقف کل خط نیست
    const status = err instanceof JahatApiError ? err.status : 0;
    errors.push(`پیمایش رجیستری درخواست‌ها: ${err instanceof Error ? err.message : "خطای نامشخص"}`);
    const authWarning = status === 401 || status === 403;
    await jobs
      .upsert({
        jobId,
        jobKind: "request-extraction",
        status: authWarning ? "failed" : "idle",
        detail: { stage: "crawl", error: String(err instanceof Error ? err.message : err).slice(0, 200), pagesCrawled, at: new Date().toISOString() },
      })
      .catch(() => undefined);
    return {
      ...base,
      ran: pagesCrawled > 0,
      reason: authWarning ? "auth_failed" : "partial",
      credentialSource: login.credentialSource,
      loginMode: login.loginMode,
      authWarning,
      discoveredPath: registryPath,
      requestsAtSource,
      requestsWithRequester,
      distinctRequesters: distinctMobiles.size,
      pagesCrawled,
      totalPages,
      errors,
      requesters: requestersOut,
      durationMs: Date.now() - t0,
    };
  }

  // ── ۴) نوشتن انبوه (دروازهٔ قانون ۱۹ + merge non-null قانون ۴) ──
  let recordsCreated = 0;
  let recordsUpdated = 0;
  let recordsUnchanged = 0;
  if (bulkBuffer.length > 0) {
    // نوشتن دسته‌ای — دروازهٔ برنده در تصادم + provenance extractionBatchId
    const written = await repo.upsertArmBulk(
      bulkBuffer.map((r) => ({ ...r, extractedAt: new Date(), extractionBatchId: runId })),
      { sourceRunId: runId },
    );
    recordsCreated = written.created;
    recordsUpdated = written.updated;
    recordsUnchanged = written.duplicates;
  }

  const stage: RequestExtractionStage = {
    ...base,
    ran: true,
    reason: errors.length > 0 ? "partial" : undefined,
    credentialSource: login.credentialSource,
    loginMode: login.loginMode,
    discoveredPath: registryPath,
    requestsAtSource,
    requestsWithRequester,
    distinctRequesters: distinctMobiles.size,
    recordsCreated,
    recordsUpdated,
    recordsUnchanged,
    pagesCrawled,
    totalPages,
    errors,
    requesters: requestersOut,
    durationMs: Date.now() - t0,
  };
  await jobs
    .upsert({
      jobId,
      jobKind: "request-extraction",
      status: errors.length > 0 && recordsCreated + recordsUpdated === 0 ? "failed" : "done",
      totalPages,
      lastCompletedPage: pagesCrawled,
      detail: {
        ran: stage.ran,
        loginMode: stage.loginMode,
        credentialSource: stage.credentialSource,
        discoveredPath: registryPath,
        requestsAtSource,
        requestsWithRequester,
        distinctRequesters: distinctMobiles.size,
        recordsCreated,
        recordsUpdated,
        recordsUnchanged,
        pagesCrawled,
        totalPages,
        errorsCount: errors.length,
        at: new Date().toISOString(),
      },
    })
    .catch(() => undefined);
  return stage;
}

/** اجرای هر سه دپارتمان — ترتیبی؛ شکست یکی بقیه را نمی‌شکند (قانون ۱۸/۹) */
export async function runAllDepartmentsRequestExtraction(
  dbParam: PrismaClient | null,
  opts: {
    inlineCredentials?: Partial<Record<JahatDepartment["key"], Partial<JahatCredentials>>>;
    maxPages?: number;
  } = {},
): Promise<RequestExtractionStage[]> {
  const out: RequestExtractionStage[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    out.push(
      await runDepartmentRequestExtraction(dbParam, key, {
        inlineCredentials: opts.inlineCredentials?.[key],
        maxPages: opts.maxPages,
      }),
    );
  }
  return out;
}

/* ═══════════════════════════ پوشش زندهٔ متقاضی (وضعیت/گزارش — قانون ۱۶) ═══════════════════════════ */

/** پوشش «اطلاعات متقاضی و مناطق» هر دپارتمان از ستون‌های واقعی رکورد (ستون متقاضی) */
export async function readRequesterCoverage(dbParam: PrismaClient | null): Promise<
  Array<{ key: string; fa: string; total: number; requesterComplete: number; areasComplete: number }>
> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const deptTenants = JAHAT_DEPARTMENT_KEYS.map((k) => TENANT_DB_VALUES[k]);
  const [grouped, withCustomer, withAreas] = await Promise.all([
    db.requestRecord.groupBy({ by: ["tenantId"], where: { tenantId: { in: deptTenants } }, _count: { _all: true } }),
    db.requestRecord.groupBy({
      by: ["tenantId"],
      where: { tenantId: { in: deptTenants }, customerName: { not: null }, customerMobile: { not: null } },
      _count: { _all: true },
    }),
    db.requestRecord.findMany({
      where: { tenantId: { in: deptTenants } },
      select: { tenantId: true, areaNamesJson: true },
    }),
  ]);
  const totalBy = new Map(grouped.map((g) => [g.tenantId ?? "", g._count._all]));
  const customerBy = new Map(withCustomer.map((g) => [g.tenantId ?? "", g._count._all]));
  const areasBy = new Map<string, number>();
  for (const r of withAreas) {
    if (r.tenantId === null) continue;
    if (typeof r.areaNamesJson === "string" && r.areaNamesJson.trim().startsWith("[")) {
      areasBy.set(r.tenantId, (areasBy.get(r.tenantId) ?? 0) + 1);
    }
  }
  return JAHAT_DEPARTMENT_KEYS.map((k) => {
    const dept = getJahatDepartment(k)!;
    return {
      key: k,
      fa: dept.fa,
      total: totalBy.get(TENANT_DB_VALUES[k]) ?? 0,
      requesterComplete: customerBy.get(TENANT_DB_VALUES[k]) ?? 0,
      areasComplete: areasBy.get(TENANT_DB_VALUES[k]) ?? 0,
    };
  });
}
