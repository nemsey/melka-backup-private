/**
 * موتور استخراج اطلاعات مالک از دپارتمان‌های سه‌گانه — PN-084 (DIR-OWNER-EXTRACTION-SUPREME)
 * ---------------------------------------------------------------------------
 * حکم شورا (دستور مالک ۱۴۰۵/۰۹/۲۳ · «دستور ۲»):
 * «ای GLM، شما مجاز هستید و باید همین حالا اقدامات زیر را انجام دهید»:
 *   ۱) ورود خودکار (Auto-Login):
 *      · کلانشهر/رویال‌ملک (v2): POST /api/v1/user/login {phoneNumber, password} → accessToken (JWT Bearer)
 *      · آذرملک (v1): هدر authorization خام (توکن از پنل پلتفرم — خزانه/env)
 *   ۲) پیمایش رجیستری (Registry Crawl): صفحه‌بندی‌شده GET /api/v1/user/owner/getList (v2)
 *      و GET /api/v1/admin/owner/getList (v1) + املاک متصل هر مالک.
 *   ۳) نگاشت و ذخیره (Map & Persist): rawOwnerName + ownerMobile روی PropertyRecord؛
 *      تغییرات در fieldChanges با kind="owner_sync_from_department" و confidence=1.0
 *      (رعایت قانون ۴ — برتری کارشناس: مقدار تهی هرگز مقدار پر را بازنویسی نمی‌کند).
 *
 * حل اعتبارنامه (منبع حقیقت یگانه): بدنهٔ درخواست > خزانهٔ DepartmentCredential
 * (AES-256-GCM — دستور ۱) > متغیرهای محیطی MELK_DEPT_* (پشتیبان).
 *
 * قوانین حاکم (بدون استثنا):
 *   · قانون ۱۳ (حالت مخفی‌کاری): هر درخواست API با تأخیر ۱ تا ۳ ثانیهٔ تصادفی
 *     (رفتار انسانی) ارسال می‌شود — humanDelay() پیش از هر صفحهٔ رجیستری.
 *   · قانون ۱۸ (انسان‌محوری): 401/403 → مارک auth_failed روی خزانه + هشدار پنل
 *     تنظیمات + ادامهٔ بقیهٔ دپارتمان‌ها — هرگز توقف کل خط.
 *   · قانون ۹ (صفر-قطعی): اجرا در Worker جداگانه (اسکریپت مستقل
 *     scripts/run-department-extraction.ts · Bun.spawn detached از روت API) —
 *     سرور اصلی ملکا هرگز مسدود نمی‌شود.
 *   · قانون ۱۶ (صادقانه): بی‌اعتبارنامه = وضعیت صریح «auth_required» — عدد جعل نمی‌شود.
 *
 * معماری روی لایهٔ مشترک رجیستری مالکین (owner-registry.ts: ورود/پیمایش/تجزیه) می‌نشیند —
 * این‌جا لایهٔ خزانه + تأخیر انسانی + kind متمایز owner_sync_from_department + کتاب‌حساب Worker.
 */

import type { PrismaClient } from "@prisma/client";
import { JobStateService } from "@/lib/melk-api/job-state";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { getJahatDepartment, JAHAT_DEPARTMENT_KEYS, type JahatDepartment } from "./departments";
import { JahatApiError } from "./client";
import {
  fetchOwnerRegistryV2,
  fetchOwnerRegistryV1,
  loginJahatV2,
  parseOwnerRegistryItem,
  resolveJahatCredentials,
  appendFieldChanges,
  type FieldChangeEntryLike,
  type JahatCredentials,
  type JahatOwnerRegistryItem,
} from "./owner-registry";
import { readDepartmentSecret, markDepartmentCredentialStatus } from "./department-vault";

/* ═══════════════════════════ تنظیمات موتور (قانون ۱۳/۹) ═══════════════════════════ */

/** تأخیر انسانی ۱ تا ۳ ثانیه — قانون ۱۳: حساسیت ایجاد نشود */
const HUMAN_DELAY_MIN_MS = 1_000;
const HUMAN_DELAY_MAX_MS = 3_000;

/** اندازهٔ صفحهٔ رجیستری و سقف صفحات (گارد ایمنی) */
const REGISTRY_PAGE_LIMIT = 50;
const REGISTRY_MAX_PAGES_DEFAULT = 60;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** تأخیر تصادفی انسانی [۱٫۰ ، ۳٫۰] ثانیه — پیش از هر فراخوانی API دپارتمان */
function humanDelay(): Promise<void> {
  const ms = HUMAN_DELAY_MIN_MS + Math.floor(Math.random() * (HUMAN_DELAY_MAX_MS - HUMAN_DELAY_MIN_MS));
  return sleep(ms);
}

/* ═══════════════════════════ شکل گزارش استخراج ═══════════════════════════ */

/** یک مالک استخراج‌شده — عین خروجی گزارش نهایی (نام · موبایل · دپارتمان) */
export interface ExtractedOwnerRow {
  department: string;
  departmentFa: string;
  ownerName: string | null;
  ownerMobile: string;
  /** کد آگهی‌های منطبق این مالک در کاتالوگ ملکا */
  propertyCodes: string[];
  /** آگهی‌های منبعِ این مالک که در کاتالوگ ما نبودند */
  estatesAtSourceOnly: number;
}

/** مرحلهٔ استخراج یک دپارتمان — عین الگوی OwnerDiscoveryStage با کتاب‌حساب Worker */
export interface OwnerExtractionStage {
  department: string;
  departmentFa: string;
  dialect: string;
  /** اجرای زنده انجام شد (احراز + پیمایش) */
  ran: boolean;
  /** auth_required | auth_failed | ran | unknown-department | partial */
  reason?: string;
  /** منبع اعتبارنامه: request | vault | env */
  credentialSource: string | null;
  loginMode: string | null;
  /** خطای احراز (401/403) — برای هشدار پنل (قانون ۱۸) */
  loginError: string | null;
  /** true = مالک خزانه مارک auth_failed شد و مالک باید دوباره وارد کند */
  authWarning: boolean;
  ownersAtSource: number;
  ownersWithMobile: number;
  distinctOwners: number;
  estatesMatched: number;
  recordsUpdated: number;
  recordsNewlyFilled: number;
  recordsUnchanged: number;
  estateIdsMissing: number;
  pagesCrawled: number;
  errors: string[];
  owners: ExtractedOwnerRow[];
  durationMs: number;
}

/* ═══════════════════════════ ۱) ورود خودکار (Auto-Login) ═══════════════════════════ */

export interface AutoLoginResult {
  ok: boolean;
  token: string | null;
  loginMode: string | null;
  credentialSource: string | null;
  error: string | null;
  authWarning: boolean;
}

/**
 * ورود خودکار حساب مدیر دپارتمان (دستور ۲ · بند ۱):
 *  · v2 (کلانشهر/رویال‌ملک): POST /api/v1/user/login → accessToken (JWT Bearer)
 *  · v1 (آذرملک): توکن authorization خام مستقیم (خزانه/env)
 * اعتبارنامه: بدنهٔ درخواست > خزانهٔ AES-256 > env (MELK_DEPT_*).
 * 401/403 → مارک auth_failed (قانون ۱۸) — توقف کل خط هرگز.
 */
export async function autoLoginDepartment(
  dbParam: PrismaClient | null,
  deptKey: string,
  inlineCredentials?: Partial<JahatCredentials> | null,
): Promise<AutoLoginResult> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  if (!dept) {
    return { ok: false, token: null, loginMode: null, credentialSource: null, error: `دپارتمان نامعتبر: ${deptKey}`, authWarning: false };
  }

  // ── حل اعتبارنامه: بدنه > خزانه (AES-256) > env ──
  let creds: JahatCredentials | null = null;
  let credentialSource: string | null = null;
  if (inlineCredentials && (inlineCredentials.phoneNumber || inlineCredentials.token)) {
    creds = resolveJahatCredentials(dept, inlineCredentials);
    credentialSource = "request";
  }
  if (!creds) {
    const vault = await readDepartmentSecret(db, dept.key);
    if (vault) {
      const asCreds: Partial<JahatCredentials> =
        vault.secretKind === "token"
          ? { phoneNumber: vault.username, token: vault.secret }
          : vault.secretKind === "otp"
            ? { phoneNumber: vault.username, code: vault.secret }
            : { phoneNumber: vault.username, password: vault.secret };
      creds = resolveJahatCredentials(dept, asCreds);
      credentialSource = "vault";
    }
  }
  if (!creds) {
    creds = resolveJahatCredentials(dept, null);
    credentialSource = creds ? "env" : null;
  }
  if (!creds) {
    return {
      ok: false,
      token: null,
      loginMode: null,
      credentialSource: null,
      error: "اعتبارنامه در دسترس نیست — از فرم «تنظیمات → دپارتمان‌ها → اعتبارنامهٔ دپارتمان‌ها» ذخیره شود (خزانهٔ AES-256) یا در env (MELK_DEPT_*) قرار گیرد.",
      authWarning: false,
    };
  }

  // ── ورود v2 (JWT) یا توکن مستقیم v1 ──
  try {
    if (dept.dialect === "v2-public") {
      if (creds.token) {
        await markDepartmentCredentialStatus(db, dept.key, "ok", null, "token-direct").catch(() => undefined);
        return { ok: true, token: creds.token, loginMode: "token-direct", credentialSource, error: null, authWarning: false };
      }
      await humanDelay(); // قانون ۱۳ — پیش از فراخوانی ورود
      const session = await loginJahatV2(dept, creds);
      await markDepartmentCredentialStatus(db, dept.key, "ok", null, creds.password ? "password" : "otp").catch(() => undefined);
      return { ok: true, token: session.accessToken, loginMode: creds.password ? "password" : "otp", credentialSource, error: null, authWarning: false };
    }
    // آذرملک v1 — مسیر REST ورود ندارد؛ توکن authorization خام
    if (!creds.token) {
      return {
        ok: false,
        token: null,
        loginMode: null,
        credentialSource,
        error: "لهجهٔ v1 (آذرملک) مسیر REST ورود ندارد — «توکن authorization» از پنل پلتفرم (app.jahatcrm.ir) لازم است.",
        authWarning: false,
      };
    }
    await markDepartmentCredentialStatus(db, dept.key, "ok", null, "token-direct").catch(() => undefined);
    return { ok: true, token: creds.token, loginMode: "token-direct", credentialSource, error: null, authWarning: false };
  } catch (err) {
    const status = err instanceof JahatApiError ? err.status : 0;
    const msg = err instanceof Error ? err.message : "خطای نامشخص ورود";
    const authWarning = status === 401 || status === 403;
    if (authWarning) {
      // قانون ۱۸: هشدار پنل + مارک خزانه — نه توقف
      await markDepartmentCredentialStatus(db, dept.key, "auth_failed", msg, null).catch(() => undefined);
    }
    return { ok: false, token: null, loginMode: null, credentialSource, error: msg, authWarning };
  }
}

/* ═══════════════════════════ ۲) پیمایش رجیستری (Registry Crawl) ═══════════════════════════ */

/** یک قلم رجیستری + پیمایش با تأخیر انسانی — دستور ۲ بند ۲ (صفحه‌بندی‌شده) */
export async function crawlOwnerRegistry(
  dept: JahatDepartment,
  token: string,
  opts: {
    maxPages?: number;
    onPage?: (page: number, items: JahatOwnerRegistryItem[], totalPages: number) => void | Promise<void>;
  } = {},
): Promise<{ items: JahatOwnerRegistryItem[]; pagesCrawled: number; totalPages: number; errors: string[] }> {
  const maxPages = opts.maxPages ?? REGISTRY_MAX_PAGES_DEFAULT;
  const errors: string[] = [];
  const all: JahatOwnerRegistryItem[] = [];
  const fetchPage = dept.dialect === "v2-public" ? fetchOwnerRegistryV2 : fetchOwnerRegistryV1;
  let page = 1;
  let totalPages = 1;
  let pagesCrawled = 0;
  do {
    try {
      await humanDelay(); // قانون ۱۳: تأخیر ۱-۳ ثانیهٔ انسانی پیش از هر صفحه
      const res = await fetchPage(dept, token, page, REGISTRY_PAGE_LIMIT);
      if (page === 1) totalPages = Math.max(1, Math.min(res.totalPages, maxPages));
      all.push(...res.items);
      pagesCrawled += 1;
      if (opts.onPage) await opts.onPage(page, res.items, totalPages);
    } catch (err) {
      errors.push(`صفحهٔ ${page} رجیستری: ${err instanceof Error ? err.message : "خطای نامشخص"}`);
      break;
    }
    page += 1;
  } while (page <= totalPages);
  return { items: all, pagesCrawled, totalPages, errors };
}

/* ═══════════════════════════ ۳) نگاشت و ذخیره (Map & Persist) ═══════════════════════════ */

/** اجرای کامل استخراج یک دپارتمان — ورود + پیمایش + نگاشت (دستور ۲ کامل) */
export async function runDepartmentOwnerExtraction(
  dbParam: PrismaClient | null,
  deptKey: string,
  opts: {
    inlineCredentials?: Partial<JahatCredentials> | null;
    maxPages?: number;
    ownersSampleLimit?: number;
  } = {},
): Promise<OwnerExtractionStage> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  const t0 = Date.now();
  const base: OwnerExtractionStage = {
    department: deptKey,
    departmentFa: dept?.fa ?? deptKey,
    dialect: dept?.dialect ?? "-",
    ran: false,
    credentialSource: null,
    loginMode: null,
    loginError: null,
    authWarning: false,
    ownersAtSource: 0,
    ownersWithMobile: 0,
    distinctOwners: 0,
    estatesMatched: 0,
    recordsUpdated: 0,
    recordsNewlyFilled: 0,
    recordsUnchanged: 0,
    estateIdsMissing: 0,
    pagesCrawled: 0,
    errors: [],
    owners: [],
    durationMs: 0,
  };
  if (!dept) return { ...base, reason: "unknown-department" };

  const jobs = new JobStateService(db);
  const jobId = `dept-extract-${dept.key}`;

  // ── ۱) ورود خودکار ──
  await jobs.upsert({ jobId, jobKind: "owner-extraction", status: "running", detail: { stage: "login", at: new Date().toISOString() } }).catch(() => undefined);
  const login = await autoLoginDepartment(db, dept.key, opts.inlineCredentials);
  if (!login.ok) {
    await jobs
      .upsert({ jobId, jobKind: "owner-extraction", status: login.authWarning ? "failed" : "idle", detail: { stage: "login", error: login.error, authWarning: login.authWarning, credentialSource: login.credentialSource, at: new Date().toISOString() } })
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

  // ── ۲) پیمایش رجیستری + ۳) نگاشت و ذخیره (هم‌زمان با هر صفحه) ──
  const runId = `owner-extraction-${dept.key}-${Date.now()}`;
  const at = new Date().toISOString();
  const ownersLimit = opts.ownersSampleLimit ?? 400;
  const ownersOut: ExtractedOwnerRow[] = [];
  const errors: string[] = [];
  let ownersAtSource = 0;
  let ownersWithMobile = 0;
  let estatesMatched = 0;
  let recordsUpdated = 0;
  let recordsNewlyFilled = 0;
  let recordsUnchanged = 0;
  let estateIdsMissing = 0;
  const distinctMobiles = new Set<string>();

  const crawl = await crawlOwnerRegistry(dept, token, {
    maxPages: opts.maxPages,
    onPage: async (_page, items) => {
      for (const item of items) {
        ownersAtSource += 1;
        if (!item.identity.mobile) continue; // مالک بدون موبایل — صادقانه رد
        ownersWithMobile += 1;
        distinctMobiles.add(item.identity.mobile);
        const ownerName = item.identity.fullName;
        const ownerMobile = item.identity.mobile;
        const norm = ownerName ? `${ownerName} ␟ ${ownerMobile}` : ownerMobile;
        const matchedCodes: string[] = [];
        let missingForOwner = 0;
        for (const estateId of item.estateIds) {
          const existing = await db.propertyRecord
            .findUnique({ where: { id: estateId } })
            .catch(() => null);
          if (!existing || existing.tenantId !== TENANT_DB_VALUES[dept.key]) {
            estateIdsMissing += 1; // آگهی از کاتالوگ ما نیست (حذف/بایگانی/سایر tenant)
            missingForOwner += 1;
            continue;
          }
          estatesMatched += 1;
          matchedCodes.push(existing.propertyCode);
          const newlyFilled = existing.ownerMobile === null || existing.ownerMobile === "";
          const nameChanged = ownerName !== null && ownerName !== existing.rawOwnerName;
          const mobileChanged = ownerMobile !== existing.ownerMobile;
          if (!nameChanged && !mobileChanged) {
            recordsUnchanged += 1;
          } else {
            // provenance: kind متمایز دستور ۲ — owner_sync_from_department · confidence 1.0
            const entries: FieldChangeEntryLike[] = [];
            if (mobileChanged)
              entries.push({ field: "ownerMobile", from: existing.ownerMobile, to: ownerMobile, kind: "owner_sync_from_department", source: "department_extraction", confidence: 1.0, at, runId });
            if (nameChanged)
              entries.push({ field: "rawOwnerName", from: existing.rawOwnerName, to: ownerName, kind: "owner_sync_from_department", source: "department_extraction", confidence: 1.0, at, runId });
            // وصلهٔ غیرتهی (قانون ۴: برتری کارشناس — تهی مقدار پر را بازنویسی نمی‌کند)
            const patch = mergeNonNullUpdate({
              rawOwnerName: ownerName,
              ownerMobile,
              ownerSearchNorm: norm,
            }) as Record<string, unknown>;
            patch.fieldChanges = appendFieldChanges(existing.fieldChanges, entries);
            patch.lastModifiedBy = "department_extraction";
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
        }
        if (ownersOut.length < ownersLimit) {
          ownersOut.push({
            department: dept.key,
            departmentFa: dept.fa,
            ownerName,
            ownerMobile,
            propertyCodes: matchedCodes,
            estatesAtSourceOnly: missingForOwner,
          });
        }
      }
    },
  });
  errors.push(...crawl.errors);

  const stage: OwnerExtractionStage = {
    ...base,
    ran: true,
    reason: crawl.errors.length > 0 ? "partial" : undefined,
    credentialSource: login.credentialSource,
    loginMode: login.loginMode,
    loginError: null,
    authWarning: false,
    ownersAtSource,
    ownersWithMobile,
    distinctOwners: distinctMobiles.size,
    estatesMatched,
    recordsUpdated,
    recordsNewlyFilled,
    recordsUnchanged,
    estateIdsMissing,
    pagesCrawled: crawl.pagesCrawled,
    errors,
    owners: ownersOut,
    durationMs: Date.now() - t0,
  };
  await jobs
    .upsert({
      jobId,
      jobKind: "owner-extraction",
      status: crawl.errors.length > 0 && estatesMatched === 0 ? "failed" : "done",
      totalPages: crawl.totalPages,
      lastCompletedPage: crawl.pagesCrawled,
      detail: {
        ran: stage.ran,
        loginMode: stage.loginMode,
        credentialSource: stage.credentialSource,
        ownersAtSource,
        ownersWithMobile,
        distinctOwners: distinctMobiles.size,
        estatesMatched,
        recordsUpdated,
        recordsNewlyFilled,
        recordsUnchanged,
        estateIdsMissing,
        pagesCrawled: crawl.pagesCrawled,
        errorsCount: errors.length,
        at: new Date().toISOString(),
      },
    })
    .catch(() => undefined);
  return stage;
}

/** اجرای هر سه دپارتمان — ترتیبی؛ شکست یکی بقیه را نمی‌شکند (Worker مستقل) */
export async function runAllDepartmentsOwnerExtraction(
  dbParam: PrismaClient | null,
  opts: {
    inlineCredentials?: Partial<Record<JahatDepartment["key"], Partial<JahatCredentials>>>;
    maxPages?: number;
  } = {},
): Promise<OwnerExtractionStage[]> {
  const out: OwnerExtractionStage[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    out.push(
      await runDepartmentOwnerExtraction(dbParam, key, {
        inlineCredentials: opts.inlineCredentials?.[key],
        maxPages: opts.maxPages,
      }),
    );
  }
  return out;
}
