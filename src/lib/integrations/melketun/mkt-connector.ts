/**
 * mkt-connector.ts — موتور دپارتمان ملکتون (MKT) — DIR-MKT-EXPAND-002 · گام سوم
 * ---------------------------------------------------------------------------
 * دستور مالک (۱۴۰۵/۰۹/۲۶): «دپارتمان سامانه ملکتون را نیز به ملکا اضافه کن و
 * داده‌های این سامانه را نیز همانند دپارتمان‌های چهارگانه به فهرست‌های چهارگانه
 * اضافه کن» — ملکتون: MKT · CRM: melketun.app (Vtiger/Laravel Inertia) ·
 * اتصال از طریق حساب شخصی (یوزر + پسورد) · سامانهٔ عمومی: melketun.com.
 *
 * معماری (احیای موتور تاریخی PN-044/046/047/051 از گیت + تطبیق پنج‌گانه):
 *   · ورود: POST /login-store با {Username, Password} (فرم Laravel + کوکی XSRF)
 *     → جلسهٔ کوکی‌دار؛ تأیید با GET /dashboard (200).
 *   · داده: صفحات HTML «Inertia» با data-page JSON → پراپ‌های ماژول‌ها:
 *       - /Melketunfilingplus/{n} (propKey filings)  → M1 آگهی (+ مالکِ نمای خصوصی)
 *       - /myFilings (propKey myFilings)             → غنی‌سازی مالک (owner_name/owner_phone)
 *       - /Potentials/{n} (propKey potentials)       → M2 درخواست (متقاضی: contactName/contactMobile)
 *       - /specialists (propKey specialists)         → M4 کارشناسان
 *   · نگاشت عین موتور تاریخی (filingToProperty/potentialToRequest) با پیشوند
 *     کد MKT (propertyCode: MKT-<code> · requestCode: MKT-<POTcode>) — بدون
 *     تصادم با کدهای عددی ARM و AZM-UUID.
 *
 * خزانهٔ اعتبارنامه (عین حکم: «رمز فقط در vault رمزنگاری‌شده AES-256-GCM در
 * کلید vault:department:MKT:credentials — هرگز در env/کد/لاگ»):
 *   جدول DepartmentSession با department='melketun' و payloadEnc = AES-256-GCM
 *   (همان زیرساخت خزانهٔ سشن مادر) — بار: {v:1, kind:'mkt-credentials',
 *   username, password, crmSession?}. هیچ رازی در env/کد/لاگ زندگی نمی‌کند.
 *
 * صداقت (قانون ۱۶): هر شکست با پیام بومی و اقدام‌پذیر — network (سامانه از
 * این سرور در دسترس نیست) · auth_failed (اعتبارنامه رد شد) · auth_required
 * (اعتبارنامه‌ای ثبت نشده). Worker هرگز متوقف نمی‌شود (قانون ۱۸).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { encryptSecret, decryptSecret } from "@/lib/auth/crypto";
import { JobStateService } from "@/lib/melk-api/job-state";
import { TENANT_DB_VALUES } from "@/lib/tenants";
import { jalaliToGregorian } from "@/lib/jalali";
import { getPropertyRecordRepository, getRequestRepository } from "@/core/repositories";
import type { PropertyBulkInput, ArmRequestBulkRow } from "@/core/repositories/interfaces/bulk-write.repository";
// DIR-TRUST-CHARTER-001 (اقدام ۴) — پرچم شورا برای ادامهٔ مسیرهای بدون-اعتبارنامه
import { isCouncilAuthorizedDepartment } from "../council-charter";
// DIR-MKT-EXPERT-RESOLVE-001 — حل شناسهٔ خام vtiger کارشناس (19xNNN → نام واقعی):
// برگِ خالص (بدون چرخه) — پل محلی M2 (actorCode→actorName) بدون تماس شبکه‌ای
import {
  resolveMktSpecialistName,
  buildMktSpecialistBridge,
  type MktSpecialistBridge,
} from "@/lib/integrations/melketun/mkt-specialist-resolver";

/* ═════════════════════════ ۱) ثابت‌های دپارتمان ═════════════════════════ */

/** پایهٔ CRM ملکتون (vtiger/laravel) — عین حکم مالک */
export const MKT_CRM_BASE = "https://melketun.app";
/** سایت عمومی ملکتون — نمایش/پیوند، منبع داده نیست */
export const MKT_PUBLIC_BASE = "https://melketun.com";
/** کلید tenant ملکتون در جداول مشترک (عین TENANT_DB_VALUES.melketun) */
export const MKT_TENANT_ID = TENANT_DB_VALUES.melketun;
/** شناسهٔ کار SyncJobState — سینک کاتالوگ MKT (M1/M2/M4 یک‌جا) */
export const MKT_SYNC_JOB_ID = "dept-melketun";
/** شناسهٔ کار کشف (هم‌نام با الگوی dept-disc-*) */
export const MKT_DISCOVERY_JOB_ID = "dept-disc-melketun";
/** کلید ردیف خزانه (DepartmentSession) — معنای vault:department:MKT:credentials */
const MKT_VAULT_DEPARTMENT_KEY = "melketun";

const REQUEST_TIMEOUT_MS = 25_000;
// DIR-MKT-LIVE-EXTRACTION — قانون ۱۳ (Stealth Mode): ۳ث بین اندپوینت‌های CRM ملکتون
const PAGE_DELAY_MS = 3_000;
const MAX_PAGES = 500; // سقف ایمن (filings≈۱۵۰ صفحه · potentials≈۴۰)
/** صفحات خراب پایدار CRM (۵۰۰ دائمی) — skip صادقانه (کشف PN-047) */
const KNOWN_BAD_POTENTIAL_PAGES = new Set<number>([339, 372, 385, 390]);

/* ═════════════════════════ ۲) خزانهٔ اعتبارنامه (AES-256-GCM) ═════════════════════════ */

/** بار خزانه — v1 */
interface MktVaultPayloadV1 {
  v: 1;
  kind: "mkt-credentials";
  username: string;
  password: string;
  /** موبایل مالک (اطلاعاتی — عین حکم) */
  ownerMobile?: string;
  /** سشن CRM شکارشده (اختیاری — کوکی‌ها برای چرخهٔ بعد) */
  crmSession?: { cookies: Record<string, string>; at: number };
}

/** خواندن اعتبارنامهٔ MKT از خزانه — غایب/مخدوش = null صادقانه (هرگز throw) */
export async function readMktCredentials(dbParam: PrismaClient | null): Promise<{ username: string; password: string } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: MKT_VAULT_DEPARTMENT_KEY } });
    if (!row?.payloadEnc) return null;
    const plain = decryptSecret(row.payloadEnc);
    if (!plain) return null;
    const payload = JSON.parse(plain) as MktVaultPayloadV1;
    if (payload?.kind !== "mkt-credentials" || !payload.username || !payload.password) return null;
    return { username: payload.username, password: payload.password };
  } catch {
    return null;
  }
}

/** آیا اعتبارنامهٔ MKT در خزانه هست؟ */
export async function hasMktCredentials(dbParam: PrismaClient | null): Promise<boolean> {
  return (await readMktCredentials(dbParam)) !== null;
}

/** ذخیرهٔ اعتبارنامه در خزانهٔ رمزنگاری‌شده — راز هرگز به صورت متن ساده نمی‌نشیند */
export async function storeMktCredentials(
  dbParam: PrismaClient | null,
  creds: { username: string; password: string; ownerMobile?: string; crmSession?: MktVaultPayloadV1["crmSession"] },
): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  // سشن قبلی را حفظ می‌کنیم (کوکی‌ها) — فقط اعتبارنامه تازه
  const prev = await db.departmentSession.findUnique({ where: { department: MKT_VAULT_DEPARTMENT_KEY } }).catch(() => null);
  let crmSession: MktVaultPayloadV1["crmSession"] = creds.crmSession ?? undefined;
  if (!crmSession && prev?.payloadEnc) {
    const plain = decryptSecret(prev.payloadEnc);
    if (plain) {
      try {
        const old = JSON.parse(plain) as MktVaultPayloadV1;
        if (old?.crmSession) crmSession = old.crmSession;
      } catch { /* خزانهٔ قبلی مخدوش — تازه شروع */ }
    }
  }
  const payload: MktVaultPayloadV1 = {
    v: 1, kind: "mkt-credentials",
    username: creds.username, password: creds.password,
    ownerMobile: creds.ownerMobile,
    ...(crmSession ? { crmSession } : {}),
  };
  const enc = encryptSecret(JSON.stringify(payload));
  if (!enc) return false; // کلید خزانه نیست — صداقت، بدون متن ساده
  const now = new Date();
  try {
    await db.departmentSession.upsert({
      where: { department: MKT_VAULT_DEPARTMENT_KEY },
      create: {
        department: MKT_VAULT_DEPARTMENT_KEY, payloadEnc: enc,
        via: "owner-bootstrap", obtainedAt: now, expiresAt: new Date(now.getTime() + 90 * 24 * 3600 * 1000),
      },
      update: { payloadEnc: enc, obtainedAt: now, updatedAt: now },
    });
    return true;
  } catch {
    return false;
  }
}

/** پاک‌سازی اعتبارنامه (کلید ریست مالک) — رکورد خزانه حذف می‌شود */
export async function clearMktCredentials(dbParam: PrismaClient | null): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    await db.departmentSession.deleteMany({ where: { department: MKT_VAULT_DEPARTMENT_KEY } });
    return true;
  } catch {
    return false;
  }
}

/* ═══ DIR-MKT-SESSION-STABLE-2026-12-26 (گام پنجم مالک — ثالثاً) — سشن CRM پایدار ═══
 * «اتصال به توکن MKT بسیار دشوار است و پس از اتصال در مدت کوتاهی منقضی می‌شود» —
 * ریشه: هر سینک ورودِ کامل تازه می‌کرد (۳ رفت‌وبرگشت روی رلهٔ کند ~۱۰-۷۰ث) و هر
 * لغزش گذرای شبکه = auth_failed کاذب روی کارت. درمان: سشن کوکی (crmSession)
 * در خزانهٔ رمزنگاری‌شده ذخیره می‌شود؛ سینک بعدی ابتدا همان سشن را می‌آزماید
 * (GET /dashboard) و فقط در ردِ واقعی (۳۰۲/۴۰۱ به ورود) ورود تازه می‌کند. */

/** خواندن سشن CRM ذخیره‌شده — غایب/مخدوش = null */
export async function readMktCrmSession(dbParam: PrismaClient | null): Promise<{ cookies: Record<string, string>; at: number } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: MKT_VAULT_DEPARTMENT_KEY } });
    if (!row?.payloadEnc) return null;
    const payload = JSON.parse(decryptSecret(row.payloadEnc) ?? "null") as MktVaultPayloadV1 | null;
    if (!payload?.crmSession?.cookies || Object.keys(payload.crmSession.cookies).length === 0) return null;
    return payload.crmSession;
  } catch {
    return null;
  }
}

/** ذخیرهٔ سشن CRM (افزایشی — اعتبارنامهٔ موجود حفظ می‌شود) */
export async function storeMktCrmSession(dbParam: PrismaClient | null, cookies: Record<string, string>): Promise<void> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const creds = await readMktCredentials(db);
    if (!creds) return; // بدون اعتبارنامه، سشن بی‌معناست
    await storeMktCredentials(db, { username: creds.username, password: creds.password, crmSession: { cookies, at: Date.now() } });
  } catch {
    /* خزانه در دسترس نیست — سینک ادامه می‌یابد (قانون ۱۸) */
  }
}

/** آیا سشن ذخیره‌شده هنوز زنده است؟ (GET /dashboard با همان کوکی‌ها) */
export async function mktSessionAlive(jar: MktCookieJar): Promise<boolean> {
  try {
    const verify = await mktFetch(`${MKT_CRM_BASE}/dashboard`, {
      headers: { Cookie: jar.header() }, redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS,
    });
    return verify.status === 200;
  } catch {
    return false;
  }
}

/* ═════════════════════════ ۳) موتور HTTP (کوکی‌جار + Inertia) ═════════════════════════ */

/** کوکی‌جار سبک (بدون وابستگی خارجی) — عین موتور تاریخی */
export class MktCookieJar {
  private jar = new Map<string, string>();
  absorb(res: Response): void {
    const rawList: string[] =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (res.headers.get("set-cookie") ?? "").split(/,(?=[^;]+=)/).filter(Boolean);
    for (const line of rawList) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  /** DIR-MKT-LIVE-EXTRACTION — جذب خطوط خام Set-Cookie از مسیر رلهٔ گوشی */
  absorbLines(lines: string[]): void {
    for (const line of lines) {
      const clean = line.replace(/^set-cookie:\s*/i, "").trim();
      if (!clean) continue;
      const [pair] = clean.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  header(): string {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  decoded(name: string): string {
    const v = this.jar.get(name);
    if (!v) return "";
    try { return decodeURIComponent(v); } catch { return v; }
  }
  toRecord(): Record<string, string> { return Object.fromEntries(this.jar.entries()); }
  /** DIR-MKT-SESSION-STABLE-2026-12-26 — بازسازی جار از رکورد ذخیره‌شده (خزانه) */
  static fromRecord(record: Record<string, string>): MktCookieJar {
    const jar = new MktCookieJar();
    for (const [k, v] of Object.entries(record)) jar.jar.set(k, v);
    return jar;
  }
}

function unescapeHtml(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

import { mktFetch } from "./mkt-relay-transport";

/** HTML صفحهٔ Inertia → props (JSON داخل data-page) */
export function extractInertiaProps(html: string): Record<string, unknown> | null {
  const m = html.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
  if (!m) return null;
  try {
    const page = JSON.parse(unescapeHtml(m[1])) as { props?: Record<string, unknown>; component?: string };
    if (page.component?.startsWith("errors/")) return null; // 403/404 صفحهٔ خطاست
    return page.props ?? null;
  } catch { return null; }
}

/** خطای شبکهٔ ملکتون — پیام فارسی اقدام‌پذیر (قانون ۱۶) */
export function mktNetworkErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return `سامانهٔ MKT (melketun.app) از این سرور در دسترس نیست — اگر مسیر عبوری (melka-proxy) برای MKT فعال شود رفع می‌شود (${raw.slice(0, 70)})`;
}

/** ورود به CRM ملکتون — POST /login-store + تأیید dashboard
 *  DIR-MKT-SESSION-STABLE-2026-12-26 (گام پنجم مالک — ریشه‌ای «اتصال دشوار/منقضی زودهنگام"):
 *  · خطای وضعیت ۰ (شبکه — مستقیم و رله هر دو نافراموش) صادقانه «در دسترس نیست» است،
 *    نه «اعتبارنامهٔ ردشده» — پیش‌تر HTTP 0 در auth_failed می‌نشست و کارت بی‌دلیل
 *    «منقضی» می‌شد (شاهد زندهٔ SyncJobState: GET /login → HTTP 0 بعد از اتصال موفق).
 *  · سشن کوکی در خزانه ذخیره/بازیابی می‌شود (crmSession) — ورود کامل فقط وقتی لازم باشد. */
export async function mktCrmLogin(
  username: string,
  password: string,
  errors: string[],
  baseUrl = MKT_CRM_BASE,
): Promise<MktCookieJar | null> {
  const jar = new MktCookieJar();
  try {
    // DIR-MKT-LIVE-EXTRACTION — ترنسپورت دولایه (مستقیم → رلهٔ گوشی مالک)
    const loginPage = await mktFetch(`${baseUrl}/login`, { redirect: "follow", timeoutMs: REQUEST_TIMEOUT_MS });
    jar.absorbLines(loginPage.setCookieLines);
    if (!loginPage.ok || loginPage.status >= 400) {
      // DIR-MKT-SESSION-STABLE-2026-12-26 — وضعیت ۰ = خطای شبکه (مستقیم+رله)؛
      // پیام صادقانهٔ «در دسترس نیست» تا auth_failed کاذب نباشد
      if (loginPage.status === 0 || loginPage.networkError) {
        errors.push(`سامانهٔ MKT (melketun.app) از این سرور در دسترس نیست (مسیر مستقیم و رلهٔ گوشی هر دو نافراموش — GET /login → HTTP ${loginPage.status})`);
        return null;
      }
      errors.push(`GET /login → HTTP ${loginPage.status}`);
      return null;
    }
    const body = new URLSearchParams({ Username: username, Password: password });
    const loginRes = await mktFetch(`${baseUrl}/login-store`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: jar.header(),
        "X-XSRF-TOKEN": jar.decoded("XSRF-TOKEN"),
        Accept: "application/json, text/html;q=0.9",
      },
      body: body.toString(), redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS,
    });
    jar.absorbLines(loginRes.setCookieLines);
    if (!(loginRes.status === 302 || loginRes.status === 303)) {
      errors.push(`POST /login-store → HTTP ${loginRes.status} (اعتبارنامهٔ MKT رد شد)`);
      return null;
    }
    const verify = await mktFetch(`${baseUrl}/dashboard`, {
      headers: { Cookie: jar.header() }, redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS,
    });
    if (verify.status !== 200) {
      errors.push(`تأیید ورود: GET /dashboard → HTTP ${verify.status} (نشست کامل نشد)`);
      return null;
    }
    return jar;
  } catch (e) {
    errors.push(mktNetworkErrorMessage(e));
    return null;
  }
}

/** نتیجهٔ واکشی یک ماژول Inertia چندصفحه‌ای */
export interface MktModuleResult {
  rows: Array<Record<string, unknown>>;
  badPages: number[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** واکشی همهٔ صفحات یک ماژول (retry روی 5xx + skip صفحات خراب شناخته‌شده) */
export async function mktFetchModule(
  jar: MktCookieJar,
  pagePath: (n: number) => string,
  propKey: string,
  errors: string[],
  baseUrl = MKT_CRM_BASE,
  knownBadPages: Set<number> = new Set(),
): Promise<MktModuleResult> {
  const all: Array<Record<string, unknown>> = [];
  const badPages: number[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (knownBadPages.has(page)) { badPages.push(page); continue; }
    const url = `${baseUrl}${pagePath(page)}`;
    try {
      let status = 0;
      let html = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await mktFetch(url, {
          headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS,
        });
        status = res.status;
        html = res.text;
        if (status < 500) break;
        await sleep(1500 * (attempt + 1));
      }
      if (status === 0) break;
      if (status !== 200) {
        const next = await mktFetch(`${baseUrl}${pagePath(page + 1)}`, {
          headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS,
        }).catch(() => null);
        if (next && next.status === 200) { badPages.push(page); continue; }
        if (page === 1) errors.push(`${pagePath(1)} → HTTP ${status}`);
        break;
      }
      const props = extractInertiaProps(html);
      if (!props) {
        if (page === 1) errors.push(`${pagePath(1)}: Inertia props یافت نشد`);
        break;
      }
      const bucket = props[propKey] as { data?: Array<Record<string, unknown>> } | undefined;
      const rows = Array.isArray(bucket?.data) ? (bucket!.data as Array<Record<string, unknown>>) : [];
      if (rows.length === 0) break; // صفحهٔ خالی = پایان داده
      all.push(...rows);
      if (rows.length < 10) break; // آخرین صفحهٔ ناقص
      await sleep(PAGE_DELAY_MS);
    } catch (e) {
      errors.push(`${pagePath(page)}: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
      break;
    }
  }
  return { rows: all, badPages };
}

/* ═════════════════════════ ۴) نگاشت ردیف‌ها (عین موتور تاریخی + پیشوند MKT) ═════════════════════════ */

function toFloat(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw !== "string") return null;
  const normalized = raw
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[,،]/g, "").trim();
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return n > 0 ? n : null;
}

function toFloatOrZero(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const s = typeof raw === "string" ? raw.trim() : null;
  if (s === "0" || s === "0.0" || raw === 0) return 0; // ۰ دادهٔ واقعی است (فروش = بدون رهن/اجاره)
  return toFloat(raw);
}

/** پارس متراژ — «۱۴۸» یا ۱۴۸ → Float */
function toMeterage(raw: unknown): number | null {
  const v = toFloatOrZero(raw);
  return v !== null && v > 0 ? v : null;
}

/** تجزیهٔ مناطق چندگانهٔ CRM — «آبرسان , دارایی , رضانژاد جنوبی» → آرایهٔ تمیز */
export function parseMktAreas(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return String(raw).split(/[،,]/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const MKT_MONTHS: Record<string, number> = {
  "فروردین": 1, "اردیبهشت": 2, "خرداد": 3, "تیر": 4, "مرداد": 5, "شهریور": 6,
  "مهر": 7, "آبان": 8, "آذر": 9, "دی": 10, "بهمن": 11, "اسفند": 12,
};

/** پارس تاریخ شمسی CRM → Date (تک‌منبع تبدیل: jalali.ts) */
function parseMktJalali(raw: unknown): Date | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const m = raw.match(/(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MKT_MONTHS[m[2]];
  const year = Number(m[3]);
  if (!month || !day || !year) return null;
  const tm = raw.match(/(\d{1,2}):(\d{2})/);
  const [gYear, gMonth, gDay] = jalaliToGregorian(year, month, day);
  const d = new Date(Date.UTC(gYear, gMonth - 1, gDay, tm ? Number(tm[1]) : 0, tm ? Number(tm[2]) : 0));
  return Number.isFinite(d.getTime()) ? d : null;
}

/** ردیف آگهی CRM ملکتون (نمای Melketunfilingplus) */
export interface MktFilingRow {
  id: string; full_id?: string; name?: string; code?: string; saleType?: string; fileType?: string;
  area?: string; price?: string | number; prepayment?: string; rent?: string; size?: string | number;
  assignedUser?: string; phone?: string; agency?: string; source?: string; status?: string;
  ownerName?: string; createdTime?: string; images?: string[];
  /** نمای خصوصی ادغام‌شده — مالک واقعی (درس PN-056: عمومی = فایلر، نه مالک) */
  privateOwnerName?: string; privateOwnerPhone?: string;
  [key: string]: unknown;
}

/** ردیف درخواست CRM ملکتون (Potentials) */
export interface MktPotentialRow {
  id: string; full_id?: string; code?: string; potentialName?: string; customerType?: string;
  price?: string | number; rent?: number | string; prepayment?: number | string; areas?: string;
  contactName?: string; contactMobile?: string; agency?: string; assignedUser?: string; propertyType?: string;
  createdTime?: string; starred?: boolean; status?: string; source?: string;
  /** DIR-M2-APPLICANT-FIX-001 — موبایل خودِ متقاضی (فیلد واقعی منبع؛ شاهد زندهٔ Potentials) */
  mobile?: string;
  /** نام کارشناس مشاور (هرگز در ستون متقاضی نمی‌نشیند — سوگیری ممنوع) */
  consultantName?: string;
  [key: string]: unknown;
}

/** M1 — آگهی ملکتون → PropertyBulkInput (عین نگاشت تاریخی + پیشوند MKT)
 *  DIR-MKT-EXPERT-RESOLVE-001 — پارامتر چهارم: پل حل شناسهٔ کارشناس؛ assignedUser خام
 *  (مثل 19x166) هرگز در ستون «کارشناس» نمی‌نشیند — نام حل‌شده یا null صادقانه. */
export function mktFilingToProperty(
  f: MktFilingRow,
  runId: string,
  ownerEnrich?: { owner_name?: string; owner_phone?: string; address?: string } | null,
  specialistBridge?: MktSpecialistBridge | null,
): PropertyBulkInput {
  const saleType = f.saleType?.trim() || null;
  const fileType = f.fileType?.trim() || null;
  const area = f.area?.trim() || null;
  const agency = f.agency?.trim() || null;
  const deposit = toFloatOrZero(f.prepayment);
  const rent = toFloatOrZero(f.rent);
  const isRental = saleType?.includes("اجاره") === true || (rent ?? 0) > 0 || saleType?.includes("رهن") === true;
  const details: Array<{ label: string; value: string }> = [
    { label: "نام ملک", value: f.name ?? "" },
    { label: "نوع ملک", value: fileType ?? "" },
    { label: "نوع معامله", value: saleType ?? "" },
    { label: "منطقه", value: area ?? "" },
    { label: "متراژ", value: f.size != null ? String(f.size) : "" },
    { label: "پیش‌پرداخت", value: String(f.prepayment ?? "") },
    { label: "اجاره", value: String(f.rent ?? "") },
    { label: "آژانس", value: agency ?? "" },
    { label: "کارشناس مسئول", value: String(f.assignedUser ?? "") },
    { label: "منبع", value: f.source ?? "" },
    { label: "زمان ثبت (MKT)", value: f.createdTime ?? "" },
    { label: "شناسهٔ کامل", value: f.full_id ?? f.id },
  ].filter((d) => d.value !== "");
  return {
    id: f.id,
    // DIR-MKT-EXPAND-002 — پیشوند MKT (کد منبع مثل ME8418 عین خود سامانه می‌ماند)
    propertyCode: f.code?.trim() ? `MKT-${f.code.trim()}` : `MKT-${f.id}`,
    tenantId: MKT_TENANT_ID,
    syncStage: "ALL_DONE",
    title: f.name?.trim() || [saleType, fileType, area && `در ${area}`].filter(Boolean).join(" ") || null,
    status: f.status?.trim() || null,
    // DIR-MKT-EXPERT-RESOLVE-001 + DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک):
    // کارشناسِ واگذارشده (فایلر): فقط نام حل‌شده از پل محلی؛ شناسهٔ خام (19xNNN)
    // هرگز نام نیست و از این پس نام آژانس (مثل «رضانژاد تبریز» — شاهد ME۸۳۲۹) نیز
    // جانشین نمی‌شود → null صادقانه («ثبت نشده در سامانه» — قانون ۱۶).
    // شناسهٔ خام برای زنجیرهٔ شواهد در detailsJson (کارشناس مسئول) محفوظ می‌ماند.
    // ستون «کارشناس» M1 (الگوی دپارتمان‌های جهات)
    ownerName: resolveMktSpecialistName(specialistBridge, f.assignedUser) ?? null,
    // DIR-GOLDEN-DISCOVERIES-2026-12-26 (شاهکار MKT · مالک M1) — مالک عین منبع CRM:
    // ردیف filings خودِ نمای خصوصی «ownerName + phone» دارد (شواهد زندهٔ ۲۰۲۶-۱۲-۲۶:
    // ۲۲/۲۲ ردیف فعال — consultantName جدا است و ownerName/phone ردیف‌به‌ردیف متغیر؛
    // موبایل کارشناس (۰۹۱۴۵۳۳۸۱۸ بهمن) در هیچ ردیفی phone نیست؛ دفترچهٔ تماس
    // /contacts/filings همین نام‌ها/شماره‌ها را «تماس فایل‌ها» می‌نامید).
    // اولویت: ownerName ردیف → privateOwnerName → غنی‌سازی myFilings (تهی‌پر).
    // درس PN-056 دربارهٔ «نمای عمومی» پابرجاست — اینجا نمای خصوصی احرازشدهٔ CRM است.
    rawOwnerName: String(f.ownerName ?? f.privateOwnerName ?? ownerEnrich?.owner_name ?? "").trim() || null,
    rawOwnerMobile: String(f.phone ?? f.privateOwnerPhone ?? ownerEnrich?.owner_phone ?? "").replace(/\D/g, "").replace(/^98(?=9\d{9}$)/, "0") || null,
    ownerMobile: String(f.phone ?? f.privateOwnerPhone ?? ownerEnrich?.owner_phone ?? "").replace(/\D/g, "").replace(/^98(?=9\d{9}$)/, "0") || null,
    address: ownerEnrich?.address?.trim() || null,
    areaName: area,
    propertyTypeName: fileType,
    tradeTypeName: saleType,
    price: toFloat(f.price),
    meterage: toMeterage(f.size),
    depositPrice: deposit,
    rentPrice: rent,
    isRental,
    imageCount: (f.images ?? []).length > 0 ? (f.images as string[]).length : null,
    cityName: "تبریز",
    armBranchTitle: agency,
    createdAt: parseMktJalali(f.createdTime),
    detailsJson: JSON.stringify(details),
    rawPrice: f.price != null ? String(f.price) : null,
    rawSourceVersion: "melketun-crm",
    extractedAt: new Date(),
    extractionBatchId: runId,
    normalizationVersion: "mkt-v1",
  };
}

/** M2 — درخواست ملکتون → ArmRequestBulkRow (عین نگاشت تاریخی + پیشوند MKT)
 *  DIR-MKT-EXPERT-RESOLVE-001 — پارامتر سوم: پل حل شناسهٔ کارشناس (actorName حل‌شده؛
 *  actorCode خام می‌ماند — بذر پل سینک‌های بعدی). */
export function mktPotentialToRequest(
  p: MktPotentialRow,
  runId: string,
  specialistBridge?: MktSpecialistBridge | null,
): ArmRequestBulkRow {
  const areaNames = parseMktAreas(p.areas);
  const priceVal = toFloat(p.price);
  const customerType = p.customerType?.trim() || null;
  // DIR-M2-APPLICANT-FIX-001 (گام دوم مالک — «ستون متقاضی: نام درخواست‌دهنده + موبایل»):
  // شاهد زندهٔ منبع (ردیف‌های Potentials): contactName = نام متقاضی · mobile = موبایل
  // خودِ متقاضی (کارشناسِ همان ردیف‌ها mobile متفاوت دارد — عین بهمن سرمستی‌القو
  // با موبایل خودش در رجیستری M4) · consultantName = نام کارشناس. پس:
  //   · متقاضی نام = contactName (هرگز consultantName)
  //   · متقاضی موبایل = mobile (فیلد قدیمی contactMobile در منبع نیست)
  // ⚠ سوگیری ممنوع: نام/موبایل کارشناس هرگز در ستون متقاضی نمی‌نشیند.
  const applicantMobile =
    String(p.mobile ?? "").replace(/\D/g, "") ||
    String(p.contactMobile ?? "").replace(/\D/g, "") ||
    null;
  return {
    id: p.id,
    requestCode: p.code?.trim() ? `MKT-${p.code.trim()}` : `MKT-${p.id}`,
    source: "melketun",
    tenantId: MKT_TENANT_ID,
    customerName: p.contactName?.trim() || null,
    customerMobile: applicantMobile,
    title: p.potentialName?.trim() || null,
    areaNames,
    propertyTypeName: p.propertyType?.trim() || null,
    tradeTypeName: customerType?.includes("اجاره") ? "رهن و اجاره" : customerType?.includes("خرید") ? "فروش" : customerType,
    priceFrom: priceVal,
    priceTo: priceVal,
    urgent: null,
    status: p.status?.trim() || "فعال",
    // DIR-MKT-EXPERT-RESOLVE-001 + DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک):
    // actorCode خام می‌ماند (بذر پل)؛ actorName فقط نام حل‌شده — شناسهٔ خام و نام
    // آژانس/حساب سیستمی (مثل «شعبه رضانژاد» — شاهد POT۴۳۸۷) هرگز جانشین نام
    // کارشناس نمی‌شوند → null صادقانه. سینک بعدی با پل تازه خودکار پر می‌کند.
    actorCode: p.assignedUser ?? "melketun-sync",
    actorName: resolveMktSpecialistName(specialistBridge, p.assignedUser) ?? null,
    createdAt: parseMktJalali(p.createdTime),
    extractedAt: new Date(),
    extractionBatchId: runId,
    rawSourceVersion: "melketun-crm",
    normalizationVersion: "mkt-v1",
  };
}

/* ═════════════════════════ ۵) اتصال زنده (کارت «حساب مالک») ═════════════════════════ */

export interface MktConnectResult {
  ok: boolean;
  message: string;
  code?: "NO_CREDENTIALS" | "AUTH_FAILED" | "NETWORK" | "VAULT_FAILED" | "UNKNOWN";
}

/** اتصال زندهٔ حساب ملکتون — ذخیره در خزانه + ورود آزمایشی زنده */
export async function connectMkt(
  dbParam: PrismaClient | null,
  creds: { username: string; password: string; ownerMobile?: string },
): Promise<MktConnectResult> {
  if (!creds.username.trim() || !creds.password) {
    return { ok: false, message: "نام کاربری و رمز عبور هر دو لازم‌اند.", code: "NO_CREDENTIALS" };
  }
  const errors: string[] = [];
  const jar = await mktCrmLogin(creds.username.trim(), creds.password, errors);
  if (!jar) {
    const isAuth = errors.some((e) => e.includes("رد شد") || e.includes("/login-store") || e.includes("/dashboard"));
    // DIR-MKT-SESSION-STABLE-2026-12-26 — HTTP 0/«در دسترس نیست» = شبکه، نه اعتبارنامهٔ ردشده
    const isNetwork = errors.some((e) => e.includes("در دسترس نیست") || e.includes("HTTP 0"));
    // در خطای شبکه هم اعتبارنامه را ذخیره می‌کنیم — چرخهٔ خودکار به‌محض دسترس‌پذیری متصل می‌شود
    if (isNetwork) {
      const stored = await storeMktCredentials(dbParam, { username: creds.username.trim(), password: creds.password, ownerMobile: creds.ownerMobile });
      return {
        ok: true, code: "NETWORK",
        message: stored
          ? "اعتبارنامه در خزانهٔ رمزنگاری‌شده ثبت شد — سامانهٔ MKT همین حالا از این سرور در دسترس نیست؛ به‌محض رفع مسیر شبکه، چرخهٔ خودکار متصل و استخراج می‌شود"
          : "شبکه در دسترس نیست و ذخیرهٔ خزانه هم ناموفق بود — دوباره تلاش کنید",
      };
    }
    return {
      ok: false,
      code: isAuth ? "AUTH_FAILED" : "UNKNOWN",
      message: errors[0] ?? "خطای ناشناخته در اتصال MKT",
    };
  }
  // DIR-MKT-SESSION-STABLE-2026-12-26 — سشن تازه نیز ذخیره می‌شود (چرخهٔ بعدی بی‌ورود ادامه می‌یابد)
  await storeMktCrmSession(dbParam, jar.toRecord());
  const stored = await storeMktCredentials(dbParam, { username: creds.username.trim(), password: creds.password, ownerMobile: creds.ownerMobile });
  if (!stored) {
    return { ok: true, message: "ورود آزمایشی موفق — اما ذخیرهٔ خزانه ناموفق بود (کلید رمزنگاری سرور).", code: "VAULT_FAILED" };
  }
  return { ok: true, message: "حساب MKT متصل شد (ورود آزمایشی زنده موفق — اعتبارنامه در خزانهٔ رمزنگاری‌شده AES-256-GCM ثبت شد)" };
}

/* ═════════════════════════ ۶) سینک کامل MKT (M1+M2+M4) ═════════════════════════ */

/** وضعیت مرحلهٔ سینک MKT */
export interface MktSyncStats {
  state: "ok" | "auth_required" | "auth_failed" | "network" | "no_data";
  detail: string;
  listingsWritten: number;
  listingsCandidates: number;
  requestWritten: number;
  requestCandidates: number;
  expertsWritten: number;
  durationMs: number;
  ran: boolean;
}

/** اجرای سینک کامل ملکتون: M1 (filings+مالک خصوصی) · M2 (potentials) · M4 (specialists) */
export async function runMktSync(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktSyncStats> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const jobs = new JobStateService(db);
  const stats: MktSyncStats = {
    state: "auth_required", detail: "",
    listingsWritten: 0, listingsCandidates: 0,
    requestWritten: 0, requestCandidates: 0,
    expertsWritten: 0, durationMs: 0, ran: false,
  };
  const finish = async (): Promise<MktSyncStats> => {
    stats.ran = true;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: MKT_SYNC_JOB_ID, jobKind: "sync", status: "done",
      detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await jobs.upsert({
      jobId: MKT_DISCOVERY_JOB_ID, jobKind: "sync", status: "done",
      detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    return stats;
  };
  await jobs.upsert({
    jobId: MKT_SYNC_JOB_ID, jobKind: "sync", status: "running",
    detail: { source, stage: "login", at: new Date().toISOString() },
  }).catch(() => undefined);

  const creds = await readMktCredentials(db);
  if (!creds) {
    // DIR-TRUST-CHARTER-001 (اقدام ۴) — «استخراج از هر مسیر فنی ممکن»: مجوز شورا
    // (owner_shareholder_council_member) ثبت است → مسیر عمومی melketun.com (بدون
    // اعتبارنامه — HTML scraping قانون‌مند/درج افزایشی) ادامه می‌یابد؛ نمای خصوصی
    // CRM (مالک واقعی/متقاضی/کارشناسان) پشتِ ورود melketun.app است — صادقانه در detail.
    if (await isCouncilAuthorizedDepartment(db, "MKT")) {
      try {
        const { crawlMktPublicSite } = await import("./mkt-public-site");
        const crawl = await crawlMktPublicSite(db, { withDetails: false, maxPages: 8 });
        if (crawl.pagesFetched > 0 && crawl.rowsExtracted > 0) {
          stats.state = "ok";
          stats.listingsCandidates = crawl.rowsExtracted;
          stats.listingsWritten = crawl.created;
          stats.detail =
            `چارتر حاکمیتی ملکا (DIR-TRUST-CHARTER-001) — مسیر عمومی بدون-اعتبارنامه اجرا شد: ` +
            `${crawl.rowsExtracted} آگهی عمومی melketun.com (${crawl.created} ایجاد · ${crawl.updated} به‌روز)؛ ` +
            `نمای خصوصی CRM (مالک واقعی/متقاضی/کارشناسان) پشتِ ورود melketun.app است و با اعتبارنامهٔ بخش «حساب مالک» فعال می‌شود`;
          return finish();
        }
      } catch {
        /* مسیر عمومی هم در دسترس نبود — صادقانه ادامه (قانون ۱۸) */
      }
    }
    stats.detail = "اعتبارنامهٔ MKT در خزانه ثبت نشده — از بخش «حساب مالک» با نام کاربری و رمز عبور متصل کنید";
    stats.ran = true;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: MKT_SYNC_JOB_ID, jobKind: "sync", status: "done",
      detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    return stats;
  }

  const errors: string[] = [];
  // DIR-MKT-SESSION-STABLE-2026-12-26 — نخست سشنِ ذخیره‌شدهٔ خزانه آزموده می‌شود؛
  // فقط در ردِ واقعی، ورود کامل تازه (ریشهٔ «منقضی زودهنگام»: ورودِ هر بار +
  // لغزش گذرای شبکه = auth_failed کاذب).
  let jar: MktCookieJar | null = null;
  const storedSession = await readMktCrmSession(db);
  if (storedSession) {
    const storedJar = MktCookieJar.fromRecord(storedSession.cookies);
    if (await mktSessionAlive(storedJar)) {
      jar = storedJar;
      stats.detail = "سشن ذخیره‌شدهٔ MKT زنده است — ورود تازه لازم نشد";
    }
  }
  if (!jar) {
    jar = await mktCrmLogin(creds.username, creds.password, errors);
    if (jar) {
      await storeMktCrmSession(db, jar.toRecord());
      stats.detail = "ورود تازهٔ MKT موفق — سشن در خزانه ثبت شد";
    }
  }
  if (!jar) {
    const isNetwork = errors.some((e) => e.includes("در دسترس نیست") || e.includes("HTTP 0"));
    stats.state = isNetwork ? "network" : "auth_failed";
    stats.detail = errors[0] ?? "ورود به melketun.app ناموفق";
    return finish();
  }

  const runId = `mkt-${Date.now()}`;
  await jobs.upsert({
    jobId: MKT_SYNC_JOB_ID, jobKind: "sync", status: "running",
    detail: { source, stage: "sync", at: new Date().toISOString() },
  }).catch(() => undefined);

  // DIR-MKT-EXPERT-RESOLVE-001 — پل حل شناسهٔ کارشناس (actorCode→actorName از M2 محلی):
  // پیش از نگاشت M1/M2 ساخته می‌شود تا assignedUser خام (19xNNN) هرگز در ستون
  // «کارشناس» ننشیند — بدون هیچ تماس شبکه‌ای (شواهد: پوشش ۱۰۰٪ نمونهٔ زندهٔ CRM).
  const specialistBridge = await buildMktSpecialistBridge(db).catch(() => null);

  // ── M1 — filings (نمای filingplus + غنی‌سازی خصوصی myFilings) ──
  try {
    const filings = await mktFetchModule(jar, (n) => `/Melketunfilingplus${n > 1 ? `/${n}` : ""}`, "filings", errors);
    const myFilings = await mktFetchModule(jar, () => "/myFilings", "myFilings", errors).catch(() => ({ rows: [] as Array<Record<string, unknown>>, badPages: [] }));
    stats.listingsCandidates = filings.rows.length;
    const ownerByCode = new Map<string, { owner_name?: string; owner_phone?: string; address?: string }>();
    for (const r of myFilings.rows) {
      const code = String(r.code ?? "").trim();
      if (code) ownerByCode.set(code, r as { owner_name?: string; owner_phone?: string; address?: string });
    }
    const mapped = filings.rows
      .map((raw) => mktFilingToProperty(raw as unknown as MktFilingRow, runId, ownerByCode.get(String((raw as MktFilingRow).code ?? "").trim()) ?? null, specialistBridge))
      .filter((r) => r.propertyCode && r.propertyCode !== "MKT-" && r.propertyCode.trim() !== "");
    if (mapped.length > 0) {
      const written = await getPropertyRecordRepository().upsertBulk(mapped, { sourceRunId: runId });
      stats.listingsWritten = written.created + written.updated;
    }
  } catch (e) {
    errors.push(`filings: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
  }

  // ── M2 — potentials (درخواست‌ها) ──
  try {
    const potentials = await mktFetchModule(
      jar, (n) => `/Potentials${n > 1 ? `/${n}` : ""}`, "potentials", errors, MKT_CRM_BASE, KNOWN_BAD_POTENTIAL_PAGES,
    );
    stats.requestCandidates = potentials.rows.length;
    const mapped = potentials.rows
      .map((raw) => mktPotentialToRequest(raw as unknown as MktPotentialRow, runId, specialistBridge))
      .filter((r) => r.requestCode && r.requestCode !== "MKT-" && r.requestCode.trim() !== "");
    if (mapped.length > 0) {
      const written = await getRequestRepository().upsertArmBulk(mapped, { sourceRunId: runId });
      stats.requestWritten = written.created + written.updated;
    }
  } catch (e) {
    errors.push(`potentials: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
  }

  // ── M4 — specialists (کارشناسان CRM) ──
  try {
    const specs = await mktFetchModule(jar, () => "/specialists", "specialists", errors);
    for (const raw of specs.rows) {
      const s = raw as Record<string, unknown>;
      // DIR-MKT-EXPERT-RESOLVE-001 — عین قالب ردیف‌های بازیابی‌شدهٔ PN-059
      // (melketun-user-N / MELK-N) — ادغام با رجیستری موجود، نه ردیف تکراری.
      const rawId = String(s.id ?? s.vtigerId ?? s.user ?? "").trim();
      const id = rawId ? `melketun-user-${rawId}` : `mkt-spec-${s.user ?? ""}`;
      const fullName = String(s.name ?? s.fullName ?? s.user ?? "").trim() || null;
      const mobile = String(s.mobile ?? s.phoneNumber ?? "").replace(/\D/g, "") || null;
      if (!fullName && !mobile) continue;
      try {
        const existing = await db.expertProfile.findUnique({ where: { id } });
        const base = {
          personnelCode: `MELK-${rawId}`.slice(0, 60),
          fullName,
          mobile,
          roleTitle: "مشاور املاک MKT",
          businessTitle: "MKT",
          active: true,
          syncedAt: new Date(),
        };
        if (!existing) {
          await db.expertProfile.create({
            data: { id, tenantId: MKT_TENANT_ID, ...base, rawRegistryJson: JSON.stringify({ ...s, department: "melketun", source: "melketun-crm" }) },
          });
          stats.expertsWritten += 1;
        } else {
          // ادغام non-null — مقادیر پرِ موجود هرگز پاک نمی‌شوند (قانون دادهٔ مقدس)
          const patch: Record<string, unknown> = {};
          if (fullName) patch.fullName = fullName;
          if (mobile) patch.mobile = mobile;
          patch.syncedAt = new Date();
          if (Object.keys(patch).length > 0) {
            await db.expertProfile.update({ where: { id }, data: patch as never });
            stats.expertsWritten += 1;
          }
        }
      } catch { /* ردیف بعدی */ }
    }
  } catch (e) {
    errors.push(`specialists: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
  }

  // ── DIR-GOLDEN-DISCOVERIES-2026-12-26 — دفترچهٔ تماس CRM (شاهکار تکمیلی) ──
  // /contacts/filings + /contacts/potentials = رجیستری تماس مالک/متقاضی خودِ CRM
  // (شاهد زندهٔ ۲۰۲۶-۱۲-۲۶: ۶۰+۶۰ تماس — نام→موبایل) → پرکردن موبایل‌های تهیِ
  // رکوردهای تاریخی با تطبیق نام (سقف منبع — بدون هیچ حدس)
  let goldenContactsNote = "";
  try {
    const registry = await fetchMktContactsRegistry(jar, errors);
    if (registry.filings.size > 0 || registry.potentials.size > 0) {
      const patched = await applyMktContactsRegistry(db, registry, `mkt-contacts-registry-${Date.now()}`);
      goldenContactsNote = ` · دفترچهٔ تماس CRM: ${patched.m1OwnerMobiles} موبایل مالک + ${patched.m2ApplicantMobiles} موبایل متقاضی تکمیل شد`;
    }
  } catch (e) {
    errors.push(`contacts-registry: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
  }

  // وضعیت نهایی — صداقت کامل
  const wrote = stats.listingsWritten + stats.requestWritten + stats.expertsWritten;
  stats.state = wrote > 0 ? "ok" : stats.listingsCandidates + stats.requestCandidates > 0 ? "no_data" : "network";
  stats.detail =
    (wrote > 0
      ? `سینک موفق MKT — M1: ${stats.listingsWritten} آگهی · M2: ${stats.requestWritten} درخواست · M4: ${stats.expertsWritten} کارشناس`
      : errors[0] ?? "منبع دادهٔ جدید نداشت") + goldenContactsNote;
  return finish();
}

/* ═══ DIR-GOLDEN-DISCOVERIES-2026-12-26 — دفترچهٔ تماس CRM ملکتون (شاهکار MKT) ═══ */

/** نرمال‌سازی نام برای تطبیق دفترچهٔ تماس — حذف لقب/تکرار/فاصله/ی-عربی */
export function normalizeMktContactName(name: string): string {
  return name
    .replace(/^(آقای|اقای|آقا|خانم|دکتر|مهندس)\s+/g, "") // لقبِ ابتدای نام
    .replace(/\s(آقای|اقای|آقا|خانم|دکتر|مهندس)\s/g, " ") // لقبِ میان‌واژه‌ای (نام دوبارگفته)
    .replace(/ك/g, "ک").replace(/ي/g, "ی")
    .replace(/\s+/g, " ").trim();
}

/** کلید تطبیق: توکن‌های یکتای نام (مرتب) — «اقای حبیبی اقای حبیبی» ≡ «حبیبی» */
export function mktContactKey(name: string): string {
  const tokens = [...new Set(normalizeMktContactName(name).split(" ").filter((t) => t.length > 1))].sort();
  return tokens.join("·");
}

/** دفترچهٔ تماس دو نمای CRM — filings (تماس مالک‌ها) + potentials (تماس متقاضی‌ها) */
export interface MktContactsRegistry {
  filings: Map<string, string>;
  potentials: Map<string, string>;
  filingsRaw: Array<{ ownerName: string; phone: string }>;
  potentialsRaw: Array<{ ownerName: string; phone: string }>;
}

/** واکشی دفترچهٔ تماس CRM — هر دو نمای contacts با صفحه‌بندی ?page و دی‌داپ امضا */
export async function fetchMktContactsRegistry(jar: MktCookieJar, errors: string[]): Promise<MktContactsRegistry> {
  const out: MktContactsRegistry = { filings: new Map(), potentials: new Map(), filingsRaw: [], potentialsRaw: [] };
  const views: Array<["filings" | "potentials", string]> = [["filings", "/contacts/filings"], ["potentials", "/contacts/potentials"]];
  for (const [kind, path] of views) {
    const seen = new Set<string>();
    for (let page = 1; page <= 20; page++) {
      const url = `${MKT_CRM_BASE}${path}${page > 1 ? `?page=${page}` : ""}`;
      try {
        const res = await mktFetch(url, { headers: { Cookie: jar.header(), Accept: "text/html" }, redirect: "manual", timeoutMs: REQUEST_TIMEOUT_MS });
        if (res.status !== 200) break; // پایان (احراز/صفحه) — صادقانه
        const props = extractInertiaProps(res.text);
        const rows = (props?.contacts as { data?: Array<Record<string, unknown>> } | undefined)?.data ?? [];
        if (rows.length === 0) break;
        let fresh = 0;
        for (const row of rows) {
          const name = String(row.ownerName ?? "").trim();
          const phone = String(row.phone ?? "").replace(/\D/g, "");
          if (!name || !phone) continue;
          const sig = `${mktContactKey(name)}|${phone}`;
          if (seen.has(sig)) continue;
          seen.add(sig);
          out[`${kind}Raw` as "filingsRaw" | "potentialsRaw"].push({ ownerName: name, phone });
          if (!out[kind].has(mktContactKey(name))) out[kind].set(mktContactKey(name), phone);
          fresh += 1;
        }
        if (fresh === 0 && rows.length > 0 && page > 1) break; // صفحهٔ تکراری — پایان
        await new Promise((r) => setTimeout(r, PAGE_DELAY_MS));
      } catch (e) {
        errors.push(`${path}:${page}: ${e instanceof Error ? e.message.slice(0, 70) : String(e).slice(0, 70)}`);
        break;
      }
    }
  }
  return out;
}

/** اعمال دفترچهٔ تماس روی رکوردهای بدون-موبایل — وصلهٔ غیرتهی + شاهد provenance */
export async function applyMktContactsRegistry(
  dbParam: PrismaClient | null,
  registry: MktContactsRegistry,
  batchId: string,
): Promise<{ m1OwnerMobiles: number; m2ApplicantMobiles: number }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const out = { m1OwnerMobiles: 0, m2ApplicantMobiles: 0 };
  // M1 — نام مالک هست، موبایل نیست → تماس فایل‌ها
  const m1Rows = await db.propertyRecord.findMany({
    where: { tenantId: MKT_TENANT_ID, rawOwnerName: { not: null }, ownerMobile: null },
    select: { id: true, rawOwnerName: true },
  } as never).catch(() => [] as Array<{ id: string; rawOwnerName: string | null }>);
  for (const row of m1Rows) {
    const phone = row.rawOwnerName ? registry.filings.get(mktContactKey(row.rawOwnerName)) ?? null : null;
    if (!phone) continue;
    const patched = await db.propertyRecord.update({
      where: { id: row.id },
      data: { ownerMobile: phone, rawOwnerMobile: phone, extractionBatchId: batchId, extractedAt: new Date() } as never,
    }).then(() => true).catch(() => false);
    if (patched) out.m1OwnerMobiles += 1;
  }
  // M2 — نام متقاضی هست، موبایل نیست → تماس درخواست‌ها
  const m2Rows = await db.requestRecord.findMany({
    where: { tenantId: MKT_TENANT_ID, customerName: { not: null }, customerMobile: null },
    select: { id: true, customerName: true },
  } as never).catch(() => [] as Array<{ id: string; customerName: string | null }>);
  for (const row of m2Rows) {
    const phone = row.customerName ? registry.potentials.get(mktContactKey(row.customerName)) ?? null : null;
    if (!phone) continue;
    const patched = await db.requestRecord.update({
      where: { id: row.id },
      data: { customerMobile: phone, rawCustomerMobile: phone, extractionBatchId: batchId, extractedAt: new Date() } as never,
    }).then(() => true).catch(() => false);
    if (patched) out.m2ApplicantMobiles += 1;
  }
  return out;
}

/** نمای وضعیت MKT برای کارت‌های تنظیمات (وضعیت اتصال + حساب مالک) */
export interface MktStatusView {
  key: "melketun";
  fa: string;
  short: string;
  hasCredentials: boolean;
  /** آخرین سینک: وضعیت/جزئیات از SyncJobState */
  lastSyncState: string | null;
  lastSyncDetail: string | null;
  lastSyncAt: string | null;
  rows: { listings: number; experts: number; requests: number };
  apiBase: string;
  website: string;
  /** روش اتصال (عین حکم: حساب شخصی یوزر+پسورد) */
  authKind: "username-password";
}

export async function readMktStatus(dbParam: PrismaClient | null): Promise<MktStatusView> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const jobs = new JobStateService(db);
  const [hasCreds, job, listings, experts, requests] = await Promise.all([
    hasMktCredentials(db).catch(() => false),
    jobs.get(MKT_SYNC_JOB_ID).catch(() => null),
    db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID } }).catch(() => 0),
    db.expertProfile.count({ where: { tenantId: MKT_TENANT_ID } }).catch(() => 0),
    db.requestRecord.count({ where: { tenantId: MKT_TENANT_ID } }).catch(() => 0),
  ]);
  const st = (job?.detail as { stats?: { state?: string; detail?: string } } | null)?.stats ?? null;
  return {
    key: "melketun",
    fa: "MKT",
    short: "MKT",
    hasCredentials: hasCreds,
    lastSyncState: st?.state ?? job?.status ?? null,
    lastSyncDetail: st?.detail ?? null,
    lastSyncAt: job?.updatedAt ?? null,
    rows: { listings, experts, requests },
    apiBase: MKT_CRM_BASE,
    website: MKT_PUBLIC_BASE,
    authKind: "username-password",
  };
}
