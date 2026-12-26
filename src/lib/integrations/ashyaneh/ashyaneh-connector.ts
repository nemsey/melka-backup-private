/**
 * ashyaneh-connector.ts — DIR-ASH-SENSITIVE-EXTRACT-001 (شاهکار ASH · الگوی AZM)
 * ---------------------------------------------------------------------------
 * «همانطور که برای AZM داده‌های حساس M1 (ستون مالک و ستون آدرس) و داده‌های حساس M2
 * (کل داده‌های درخواست به‌خصوص ستون متقاضی) را استخراج کردی، برای ASH نیز تکرار کن»
 * (دستور مالک ۲۰۲۶-۱۲-۲۳ · گام سوم — عین سبک شاهکار DIR-USER-SCOPE-EXTRACTION آذرملک)
 *
 * معماری (عین زنجیرهٔ AZM — DIR-TOKEN-EXTRACT-001 + DIR-USER-SCOPE-EXTRACTION):
 *   · کارت ASH در «حساب مالک»: موبایل + رمز عبور (فرم رسمی سایت /Login)
 *   · راز فقط در خزانهٔ AES-256-GCM (DepartmentSession 'ashyaneh') — هرگز env/کد/لاگ
 *   · ورود کامل ASP.NET Core: GET /Login (توکن ضدجعل تازه) → POST فرم → کوکی سشن
 *   · M1: GET /Dashboard/Properties — ستون مالک (نام + موبایل) + ستون آدرس
 *   · M2: GET /Dashboard/VisitRequests — ستون متقاضی (نام + موبایل) + کد آگهی
 *   · کاندید API: /api/properties (۴۰۱ بی‌احراز — با سشن آزموده می‌شود)
 *
 * صداقت (قانون ۱۶): بی‌اعتبارنامه = auth_required صادقانه — صفر جعل؛ هیچ عددی
 * ساخته نمی‌شود. پارسرهای دفاعی: الگوی نشناخته = رد صادقانه (نه حدس).
 * قانون ۱۳: تأخیر ۱٫۵s بین صفحات · قانون ۲۰: هر فراخوانی AuditLog
 * (قالب endpoint:status:row_count:duration_ms) · قانون ۴: وصلهٔ غیرتهی (null روی پر نمی‌نشیند).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { encryptSecret, decryptSecret } from "@/lib/auth/crypto";
import { audit } from "@/lib/auth/session";
import { JobStateService } from "@/lib/melk-api/job-state";
import { getPropertyRecordRepository, getRequestRepository } from "@/core/repositories";
// DIR-TRUST-CHARTER-001 (اقدام ۴) — پرچم شورا برای ادامهٔ مسیرهای بدون-اعتبارنامه
import { isCouncilAuthorizedDepartment } from "../council-charter";

export const ASH_CONNECTOR_BASE = "https://ashyaneh.co";
export const ASH_VAULT_DEPARTMENT_KEY = "ashyaneh";
export const ASH_TENANT_ID = "ashyaneh";
export const ASH_SYNC_JOB_ID = "ash-sensitive-sync";
export const ASH_DISCOVERY_JOB_ID = "ash-sensitive-discovery";

const REQUEST_TIMEOUT_MS = 25_000;
/** قانون ۱۳ — تأخیر بین صفحات داشبورد (Stealth) */
const PAGE_DELAY_MS = 1_500;
/** سقف ایمن صفحات داشبورد (M1/M2 هرکدام) */
const MAX_DASHBOARD_PAGES = 60;

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ═════════════════════════ ۱) خزانهٔ اعتبارنامه (AES-256-GCM) ═════════════════════════ */

/** بار خزانه — v1 (عین الگوی MKT) */
interface AshVaultPayloadV1 {
  v: 1;
  kind: "ashyaneh-credentials";
  phone: string;
  password: string;
  /** موبایل مالک (اطلاعاتی) */
  ownerMobile?: string;
}

/**
 * بار خزانه — v2 (گام سوم مالک — توکن ASH با «موبایل مالک + کدپیامکی»):
 * سشن کوکی‌دار جفت‌شده از ورود کد یکبار مصرف سایت (فرم رسمی /Login)،
 * به‌همراه اعتبارنامهٔ رمز عبور اگر قبلاً ثبت شده باشد (پشتیبانِ درون‌خزانه).
 */
interface AshVaultPayloadV2 {
  v: 2;
  kind: "ashyaneh-session";
  phone: string;
  /** کوکی‌های سشن داشبورد (خروجی verifyAshOtp — احیاگر استخراج بدون ورود مجدد) */
  session?: { cookies: Record<string, string>; obtainedAt: number };
  /** رمز عبور (پشتیبان — اگر مالک قبلاً با رمز وصل کرده بود) */
  password?: string;
  ownerMobile?: string;
}

/** کل موبایل‌های خزانه ASH — v1 و v2 */
export interface AshVault {
  phone: string;
  password: string | null;
  session: { cookies: Record<string, string>; obtainedAt: number } | null;
}

/** خواندن کل خزانهٔ ASH (v2 یکپارچه؛ v1 قدیمی هم خوانده می‌شود) — غایب/مخدوش = null صادقانه */
export async function readAshVault(dbParam: PrismaClient | null): Promise<AshVault | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: ASH_VAULT_DEPARTMENT_KEY } });
    if (!row?.payloadEnc) return null;
    const plain = decryptSecret(row.payloadEnc);
    if (!plain) return null;
    const payload = JSON.parse(plain) as Record<string, unknown>;
    const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
    if (payload?.v === 2 && str(payload.phone)) {
      const session = payload.session as { cookies?: Record<string, string>; obtainedAt?: number } | undefined;
      const cookies = session?.cookies && typeof session.cookies === "object" ? session.cookies : null;
      return {
        phone: str(payload.phone)!,
        password: str(payload.password),
        session: cookies && Object.keys(cookies).length > 0 ? { cookies, obtainedAt: session?.obtainedAt ?? 0 } : null,
      };
    }
    if (str(payload?.phone as string) && str(payload?.password as string)) {
      return { phone: str(payload.phone as string)!, password: str(payload.password as string), session: null };
    }
    return null;
  } catch {
    return null;
  }
}

/** خواندن اعتبارنامهٔ ASH از خزانه — غایب/مخدوش = null صادقانه (هرگز throw) */
export async function readAshCredentials(
  dbParam: PrismaClient | null,
): Promise<{ phone: string; password: string } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: ASH_VAULT_DEPARTMENT_KEY } });
    if (!row?.payloadEnc) return null;
    const plain = decryptSecret(row.payloadEnc);
    if (!plain) return null;
    const payload = JSON.parse(plain) as AshVaultPayloadV1;
    if (payload?.kind !== "ashyaneh-credentials" || !payload.phone || !payload.password) return null;
    return { phone: payload.phone, password: payload.password };
  } catch {
    return null;
  }
}

export async function hasAshCredentials(dbParam: PrismaClient | null): Promise<boolean> {
  return (await readAshCredentials(dbParam)) !== null;
}

/** ذخیرهٔ اعتبارنامه در خزانهٔ رمزنگاری‌شده — راز هرگز به‌صورت متن ساده نمی‌نشیند */
export async function storeAshCredentials(
  dbParam: PrismaClient | null,
  creds: { phone: string; password: string; ownerMobile?: string },
): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const payload: AshVaultPayloadV1 = {
    v: 1,
    kind: "ashyaneh-credentials",
    phone: creds.phone.trim(),
    password: creds.password,
    ownerMobile: creds.ownerMobile,
  };
  const enc = encryptSecret(JSON.stringify(payload));
  if (!enc) return false; // کلید خزانه نیست — صداقت، بدون متن ساده
  const now = new Date();
  try {
    await db.departmentSession.upsert({
      where: { department: ASH_VAULT_DEPARTMENT_KEY },
      create: {
        department: ASH_VAULT_DEPARTMENT_KEY,
        payloadEnc: enc,
        via: "owner-bootstrap",
        obtainedAt: now,
        expiresAt: new Date(now.getTime() + 90 * 24 * 3600 * 1000),
      },
      update: { payloadEnc: enc, via: "owner-bootstrap", obtainedAt: now, updatedAt: now },
    });
    return true;
  } catch {
    return false;
  }
}

/** پاک‌سازی اعتبارنامه (کلید ریست مالک) */
export async function clearAshCredentials(dbParam: PrismaClient | null): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    await db.departmentSession.deleteMany({ where: { department: ASH_VAULT_DEPARTMENT_KEY } });
    return true;
  } catch {
    return false;
  }
}

/**
 * ذخیرهٔ سشن ورود کد یکبار مصرف (گام سوم مالک — «موبایل مالک + کدپیامکی»):
 * سشن کوکی‌دار در همان ردیف خزانه (بار v2) می‌نشیند؛ رمز عبور پیشین (اگر
 * بود) محفوظ می‌ماند (پشتیبان احیا) — هرگز دادهٔ خزینه از بین نمی‌رود.
 */
export async function storeAshOtpSession(
  dbParam: PrismaClient | null,
  session: { phone: string; cookies: Record<string, string>; ownerMobile?: string },
): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const existing = await readAshVault(db);
  const payload: AshVaultPayloadV2 = {
    v: 2,
    kind: "ashyaneh-session",
    phone: session.phone.trim(),
    session: { cookies: session.cookies, obtainedAt: Date.now() },
    ...(existing?.password ? { password: existing.password } : {}),
    ...(session.ownerMobile ? { ownerMobile: session.ownerMobile } : existing?.phone ? { ownerMobile: session.phone } : {}),
  };
  const enc = encryptSecret(JSON.stringify(payload));
  if (!enc) return false;
  const now = new Date();
  try {
    await db.departmentSession.upsert({
      where: { department: ASH_VAULT_DEPARTMENT_KEY },
      create: {
        department: ASH_VAULT_DEPARTMENT_KEY,
        payloadEnc: enc,
        via: "owner-otp",
        obtainedAt: now,
        expiresAt: new Date(now.getTime() + 90 * 24 * 3600 * 1000),
      },
      update: { payloadEnc: enc, via: "owner-otp", obtainedAt: now, updatedAt: now },
    });
    return true;
  } catch {
    return false;
  }
}

/* ═════════════════ ۲-ب) ورود کد یکبار مصرف (گام سوم مالک — توکن ASH با موبایل مالک + کدپیامکی) ═════════════════ */

/**
 * کش درون‌فرایندی دست‌دادن OTP — جار + توکن ضدجعلِ فرم تأیید را بین
 * «دریافت کد» و «تأیید کد» زنده نگه می‌دارد (عین جریان واقعی مرورگر؛
 * بدون آن باید کد دوم ارسال می‌شد). TTL = ۵ دقیقه (عمر معمول کد پیامکی).
 */
const ashOtpHandshakeCache = new Map<string, { jar: AshCookieJar; token: string; at: number }>();
const ASH_OTP_TTL_MS = 5 * 60 * 1000;

function pruneAshOtpCache(): void {
  const now = Date.now();
  for (const [k, v] of ashOtpHandshakeCache) if (now - v.at > ASH_OTP_TTL_MS) ashOtpHandshakeCache.delete(k);
}

export interface AshOtpRequestResult {
  ok: boolean;
  message: string;
  code?: "INVALID_PHONE" | "NO_TOKEN" | "AUTH_FAILED" | "RATE_LIMITED" | "NETWORK" | "UNKNOWN";
}

/** گام ۱ ورود OTP — ارسال کد یکبار مصرف به موبایل (فرم رسمی سایت؛ بدون رمز عبور) */
export async function requestAshOtp(phoneRaw: string): Promise<AshOtpRequestResult> {
  const phone = phoneRaw.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  if (!/^09\d{9}$/.test(phone)) {
    return { ok: false, code: "INVALID_PHONE", message: "شماره موبایل معتبر نیست (۰۹XXXXXXXXX)." };
  }
  pruneAshOtpCache();
  const jar = new AshCookieJar();
  try {
    // ۱) صفحهٔ ورود (حالت پیش‌فرض سایت = کد یکبار مصرف) — توکن ضدجعل + کوکی‌های پایه
    const loginRes = await fetch(`${ASH_CONNECTOR_BASE}/Login`, {
      headers: { "User-Agent": UA, "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    jar.absorb(loginRes);
    const html = await loginRes.text();
    const token = parseAntiforgeryToken(html);
    if (!token) {
      return { ok: false, code: "NO_TOKEN", message: "فرم ورود آشیانه توکن ضدجعل ندارد — ساختار سایت تغییر کرده؛ کاوش مجدد لازم است." };
    }
    // ۲) ارسال فرم «ارسال کد یکبار مصرف» (فقط شماره — عین فرم رسمی سایت)
    const body = new URLSearchParams({
      RequestedUrl: "/Dashboard",
      PhoneNumber: phone,
      __RequestVerificationToken: token,
    });
    const postRes = await fetch(`${ASH_CONNECTOR_BASE}/Login`, {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept-Language": "fa,fa-IR;q=0.9",
        Cookie: jar.header(),
        Referer: `${ASH_CONNECTOR_BASE}/Login`,
      },
      body: body.toString(),
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    jar.absorb(postRes);
    const respHtml = postRes.status === 200 ? await postRes.text() : "";
    // موفقیت = فرم تأیید کد ۵ رقمی (VerificationCode[0..4]) برگشت
    const hasVerifyForm = respHtml.includes("VerificationCode[0]") || respHtml.includes("کد ارسال شده");
    if (postRes.status === 200 && hasVerifyForm) {
      const verifyToken = parseAntiforgeryToken(respHtml) ?? token;
      ashOtpHandshakeCache.set(phone, { jar, token: verifyToken, at: Date.now() });
      return { ok: true, message: `کد تایید ۵ رقمی آشیانه به موبایل ${phone} ارسال شد — کد را در همین کارت وارد کنید.` };
    }
    if (postRes.status === 200) {
      return { ok: false, code: "AUTH_FAILED", message: "آشیانه این شماره را نمی‌شناسد یا ارسال کد را رد کرد (فرم ورود بازگشت)." };
    }
    if (postRes.status === 429) {
      return { ok: false, code: "RATE_LIMITED", message: "سقف ارسال پیامک آشیانه پر شده — چند دقیقه بعد دوباره «دریافت کد» را بزنید." };
    }
    return { ok: false, code: "UNKNOWN", message: `ارسال کد ناموفق بود (HTTP ${postRes.status}).` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      code: "NETWORK",
      message: msg.includes("timeout") || msg.includes("abort") ? "سایت آشیانه در مهلت پاسخ نداد" : `خطای شبکه در ارسال کد آشیانه: ${msg.slice(0, 120)}`,
    };
  }
}

export interface AshOtpVerifyResult {
  ok: boolean;
  message: string;
  code?: "OTP_NOT_SENT" | "INVALID_OTP" | "AUTH_FAILED" | "NETWORK" | "VAULT_FAILED" | "UNKNOWN";
}

/** گام ۲ ورود OTP — تأیید کد ۵ رقمی → سشن داشبورد در خزانه (توکن ASH برقرار) */
export async function verifyAshOtp(
  dbParam: PrismaClient | null,
  phoneRaw: string,
  codeRaw: string,
): Promise<AshOtpVerifyResult> {
  const phone = phoneRaw.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  const code = codeRaw.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  if (!/^09\d{9}$/.test(phone)) return { ok: false, code: "INVALID_OTP", message: "شماره موبایل معتبر نیست." };
  if (code.length !== 5) return { ok: false, code: "INVALID_OTP", message: "کد تایید آشیانه ۵ رقم است." };
  pruneAshOtpCache();
  const cached = ashOtpHandshakeCache.get(phone);
  if (!cached || Date.now() - cached.at > ASH_OTP_TTL_MS) {
    return { ok: false, code: "OTP_NOT_SENT", message: "کد ارسال‌شده منقضی شده — دوباره «دریافت کد» را بزنید و کد تازه را وارد کنید." };
  }
  const jar = cached.jar;
  try {
    // فرم رسمی تأیید: کد در پنج فیلد تک‌رقمی + فیلد پنهان otp (عین خود سایت)
    const digits = code.split("");
    const body = new URLSearchParams({
      RequestedUrl: "/Dashboard",
      PhoneNumber: phone,
      "VerificationCode[0]": digits[0],
      "VerificationCode[1]": digits[1],
      "VerificationCode[2]": digits[2],
      "VerificationCode[3]": digits[3],
      "VerificationCode[4]": digits[4],
      otp: code,
      __RequestVerificationToken: cached.token,
    });
    const postRes = await fetch(`${ASH_CONNECTOR_BASE}/Login`, {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept-Language": "fa,fa-IR;q=0.9",
        Cookie: jar.header(),
        Referer: `${ASH_CONNECTOR_BASE}/Login`,
      },
      body: body.toString(),
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    jar.absorb(postRes);
    if (postRes.status === 200) {
      return { ok: false, code: "INVALID_OTP", message: "کد تایید آشیانه درست نیست یا منقضی شده — کد تازه بگیرید." };
    }
    if (postRes.status !== 302 && postRes.status !== 303) {
      return { ok: false, code: "UNKNOWN", message: `پاسخ غیرمنتظرهٔ تأیید کد آشیانه: HTTP ${postRes.status}` };
    }
    const loc = postRes.headers.get("location") ?? "";
    if (loc.includes("/Login")) {
      return { ok: false, code: "AUTH_FAILED", message: "آشیانه ورود را رد کرد (بازگشت به صفحهٔ ورود)." };
    }
    // راستی‌آزمایی سشن — GET /Dashboard باید ۲۰۰ باشد
    const check = await fetch(`${ASH_CONNECTOR_BASE}/Dashboard`, {
      headers: { "User-Agent": UA, Cookie: jar.header(), "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (check.status !== 200) {
      return { ok: false, code: "AUTH_FAILED", message: `کوکی سشن آشیانه پس از تأیید نپذیرفته شد (HTTP ${check.status}).` };
    }
    ashOtpHandshakeCache.delete(phone);
    const stored = await storeAshOtpSession(dbParam, { phone, cookies: jar.toRecord() });
    if (!stored) {
      return { ok: false, code: "VAULT_FAILED", message: "ورود با کد پیامکی موفق بود اما ذخیرهٔ خزانه ناموفق بود (کلید رمزنگاری سرور)." };
    }
    return { ok: true, message: "توکن سامانه ASH با موبایل مالک + کد پیامکی برقرار شد — سشن داشبورد در خزانهٔ رمزنگاری‌شده ثبت و استخراج M1/M2 در پس‌زمینه آغاز شد." };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      code: "NETWORK",
      message: msg.includes("timeout") || msg.includes("abort") ? "سایت آشیانه در مهلت پاسخ نداد" : `خطای شبکه در تأیید کد آشیانه: ${msg.slice(0, 120)}`,
    };
  }
}

/* ═════════════════════════ ۲) موتور HTTP (کوکی‌جار + ضدجعل ASP.NET) ═════════════════════════ */

/** کوکی‌جار سبک (بدون وابستگی خارجی — عین الگوی MKT) */
export class AshCookieJar {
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
  header(): string {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  /** خروجی جار به‌صورت رکورد (ذخیره در خزانه — گام سوم مالک) */
  toRecord(): Record<string, string> {
    return Object.fromEntries(this.jar.entries());
  }
  /** احیای جار از کوکی‌های خزانه (گام سوم مالک — سشن OTP ذخیره‌شده) */
  absorbCookies(record: Record<string, string>): void {
    for (const [k, v] of Object.entries(record)) this.jar.set(k, v);
  }
  get size(): number {
    return this.jar.size;
  }
}

/** برداشت توکن ضدجعل از صفحهٔ ورود (فرم رسمی سایت — تازه برای هر تلاش) */
export function parseAntiforgeryToken(html: string): string | null {
  const m = html.match(/name="__RequestVerificationToken"[^>]*value="([^"]+)"/);
  return m ? m[1] : null;
}

export interface AshLoginResult {
  ok: boolean;
  message: string;
  jar: AshCookieJar | null;
  code?: "NO_TOKEN" | "AUTH_FAILED" | "NETWORK" | "UNKNOWN";
}

/**
 * ورود کامل به آشیانه (ASP.NET Core MVC):
 *   ۱. GET /Login?PasswordLogin=true → توکن ضدجعل تازه + کوکی‌های پایه
 *   ۲. POST /Login (فرم رسمی: RequestedUrl + PasswordLogin + PhoneNumber + Password + توکن)
 *   ۳. موفقیت = ۳۰۲ به /Dashboard (جذب کوکی سشن) → راستی‌آزمایی GET /Dashboard = ۲۰۰
 * صداقت: پاسخ ۲۰۰ با فرم ورود = اعتبار رد (auth_failed صادقانه).
 */
export async function ashLogin(phone: string, password: string): Promise<AshLoginResult> {
  const jar = new AshCookieJar();
  try {
    // ۱) صفحهٔ ورود — توکن ضدجعل
    const loginRes = await fetch(`${ASH_CONNECTOR_BASE}/Login?PasswordLogin=true`, {
      headers: { "User-Agent": UA, "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    jar.absorb(loginRes);
    const html = await loginRes.text();
    const token = parseAntiforgeryToken(html);
    if (!token) {
      return { ok: false, message: "فرم ورود آشیانه توکن ضدجعل ندارد — ساختار سایت تغییر کرده؛ کاوش مجدد لازم است", jar: null, code: "NO_TOKEN" };
    }

    // ۲) ارسال فرم (عین فیلدهای رسمی سایت)
    const body = new URLSearchParams({
      RequestedUrl: "/Dashboard",
      PasswordLogin: "true",
      PhoneNumber: phone.trim(),
      Password: password,
      __RequestVerificationToken: token,
    });
    const postRes = await fetch(`${ASH_CONNECTOR_BASE}/Login`, {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept-Language": "fa,fa-IR;q=0.9",
        Cookie: jar.header(),
        Referer: `${ASH_CONNECTOR_BASE}/Login?PasswordLogin=true`,
      },
      body: body.toString(),
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    jar.absorb(postRes);

    if (postRes.status === 302 || postRes.status === 303) {
      const loc = postRes.headers.get("location") ?? "";
      if (loc.includes("/Login")) {
        return { ok: false, message: "آشیانه ورود را رد کرد (بازگشت به صفحهٔ ورود)", jar: null, code: "AUTH_FAILED" };
      }
      // ۳) راستی‌آزمایی سشن — GET /Dashboard باید ۲۰۰ باشد (نه ۳۰۲ به ورود)
      const check = await fetch(`${ASH_CONNECTOR_BASE}/Dashboard`, {
        headers: { "User-Agent": UA, Cookie: jar.header(), "Accept-Language": "fa,fa-IR;q=0.9" },
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (check.status === 200) {
        return { ok: true, message: "ورود به آشیانه موفق — سشن داشبورد برقرار", jar };
      }
      if (check.status === 302 || check.status === 303) {
        return { ok: false, message: "کوکی سشن آشیانه پس از ورود نپذیرفته شد (هندشد مجدد؟)", jar: null, code: "AUTH_FAILED" };
      }
      return { ok: false, message: `پاسخ غیرمنتظرهٔ داشبورد آشیانه: HTTP ${check.status}`, jar: null, code: "UNKNOWN" };
    }

    if (postRes.status === 200) {
      return { ok: false, message: "شماره تماس یا رمز عبور آشیانه نادرست است (فرم ورود بازگشت)", jar: null, code: "AUTH_FAILED" };
    }
    return { ok: false, message: `پاسخ غیرمنتظرهٔ ورود آشیانه: HTTP ${postRes.status}`, jar: null, code: "UNKNOWN" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      message: msg.includes("timeout") || msg.includes("abort") ? "سایت آشیانه در مهلت ۲۵ ثانیه پاسخ نداد" : `خطای شبکه در ورود به آشیانه: ${msg.slice(0, 120)}`,
      jar: null,
      code: "NETWORK",
    };
  }
}

/** GET احرازشده — ۳۰۲ به /Login یعنی سشن مرده (session_expired صادقانه) */
async function ashAuthedGet(
  jar: AshCookieJar,
  path: string,
): Promise<{ status: number; html: string; durationMs: number; sessionAlive: boolean; error?: string }> {
  const t0 = Date.now();
  try {
    const res = await fetch(`${ASH_CONNECTOR_BASE}${path}`, {
      headers: { "User-Agent": UA, Cookie: jar.header(), "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const html = res.status === 200 ? await res.text() : "";
    const sessionAlive = res.status === 200;
    return { status: res.status, html, durationMs: Date.now() - t0, sessionAlive };
  } catch (e) {
    return {
      status: 0,
      html: "",
      durationMs: Date.now() - t0,
      sessionAlive: false,
      error: e instanceof Error ? e.message.slice(0, 160) : String(e).slice(0, 160),
    };
  }
}

/* ═════════════════════════ ۳) پارسرهای دفاعی داشبورد (M1 مالک/آدرس · M2 متقاضی) ═════════════════════════ */

const MOBILE_RE = /(?:\+?98|0)?9\d{9}/;
const FA_DIGITS = /[۰-۹٠-٩]/;

/** تبدیل ارقام فارسی/عربی به لاتین (عین الگوی ماژول عمومی) */
function toEnDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** استخراج موبایل ایران از متن آزاد — نرمال‌شده به 09xxxxxxxxx
 * (اجرای متوالی ارقام یا شمارهٔ کامل با جداکنندهٔ فاصله/خط تیره — نه چسبیدهٔ دو شماره) */
export function extractAshMobile(text: string): string | null {
  if (!text) return null;
  const norm = toEnDigits(text);
  const normalize = (d: string): string | null => {
    let digits = d.replace(/\D/g, "");
    if (digits.startsWith("98")) digits = `0${digits.slice(2)}`;
    if (digits.length === 10 && digits.startsWith("9")) digits = `0${digits}`;
    return /^09\d{9}$/.test(digits) ? digits : null;
  };
  // مسیر ۱: اجرای متوالی ارقام (بدون جداکننده)
  const m = norm.match(MOBILE_RE);
  if (m) return normalize(m[0]);
  // مسیر ۲: کل رشته فقط یک شماره است اما جداکننده دارد (+98 914 111 2233)
  if (/^[\d\s+\-()]+$/.test(norm.trim()) && /(?:\+?98|0)?9[\d\s\-]{9,}$/.test(norm.trim())) {
    return normalize(norm);
  }
  return null;
}

/** ردیف M1 حساس داشبورد — عین هدف شاهکار: ستون مالک + ستون آدرس */
export interface AshDashboardListingRow {
  /** کد آگهی سایت (۲۰۴۶۳) — کلید تطبیق با PropertyRecord ASH-{code} */
  code: string | null;
  title: string | null;
  ownerName: string | null;
  ownerMobile: string | null;
  address: string | null;
  /** شناسهٔ URL جزئیات اگر در لینک ردیف بود (/Property/Detail/{id}) */
  propertyUrlId: string | null;
}

/** ردیف M2 حساس داشبورد — عین هدف شاهکار: ستون متقاضی */
export interface AshDashboardRequestRow {
  requestId: string | null;
  applicantName: string | null;
  applicantMobile: string | null;
  listingCode: string | null;
  listingTitle: string | null;
  dateRaw: string | null;
  note: string | null;
}

/** تفکیک سلول‌های <td>/<th> یک ردیف جدول HTML */
function rowCells(trHtml: string): string[] {
  return [...trHtml.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) =>
    m[1]
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

const OWNER_LABEL_RE = /مالک/;
const ADDRESS_LABEL_RE = /آدرس|نشانی/;
const APPLICANT_LABEL_RE = /متقاضی|درخواست[\s‌]*کننده|بازدید[\s‌]*کننده|مشتری|کاربر/;
const CODE_LABEL_RE = /کد[\s‌]*آگهی|^کد$/;

/**
 * پارسر دفاعی M1 داشبورد (فهرست املاک پنل):
 * هر ردیف جدول با دست‌کم یک سیگنال قوی (موبایل یا برچسب «مالک») پذیرفته می‌شود؛
 * ردیف بدون سیگنال = رد صادقانه (قانون ۱۶ — هیچ حدسی نوشته نمی‌شود).
 */
export function parseAshDashboardListings(html: string): AshDashboardListingRow[] {
  const rows: AshDashboardListingRow[] = [];
  const tableRe = /<table[\s\S]*?<\/table>/g;
  let tableM: RegExpExecArray | null;
  while ((tableM = tableRe.exec(html)) !== null) {
    const table = tableM[0];
    // سربرگ جدول — ستون‌های برچسب‌دار (اگر هست، نگاشت دقیق)
    const headerCells = (() => {
      const headM = table.match(/<thead[\s\S]*?<\/thead>/);
      if (!headM) return [];
      return rowCells(headM[0]);
    })();
    const ownerIdx = headerCells.findIndex((c) => OWNER_LABEL_RE.test(c));
    const addrIdx = headerCells.findIndex((c) => ADDRESS_LABEL_RE.test(c));
    const codeIdx = headerCells.findIndex((c) => CODE_LABEL_RE.test(c));

    const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
    let trM: RegExpExecArray | null;
    while ((trM = trRe.exec(table)) !== null) {
      if (trM[0].includes("<th")) continue;
      const cells = rowCells(trM[1]);
      if (cells.length < 2) continue;
      const row: AshDashboardListingRow = {
        code: null,
        title: null,
        ownerName: null,
        ownerMobile: null,
        address: null,
        propertyUrlId: null,
      };
      // لینک جزئیات ردیف (شناسهٔ URL)
      const hrefM = trM[0].match(/href="\/Property\/(?:Detail|Edit)\/(\d+)"/);
      if (hrefM) row.propertyUrlId = hrefM[1];
      // نگاشت سربرگ‌دار (اگر سربرگ شناخته شد)
      if (ownerIdx >= 0 && cells[ownerIdx]) {
        const ownerCell = cells[ownerIdx];
        row.ownerMobile = extractAshMobile(ownerCell);
        row.ownerName = ownerCell
          .replace(MOBILE_RE, "")
          .replace(/[\d۰-۹٠-٩+\-]/g, " ")
          .replace(/\s+/g, " ")
          .trim() || null;
      }
      if (addrIdx >= 0 && cells[addrIdx] && cells[addrIdx] !== "—") row.address = cells[addrIdx];
      if (codeIdx >= 0 && cells[codeIdx]) {
        const c = toEnDigits(cells[codeIdx]).replace(/\D/g, "");
        if (c) row.code = c;
      }
      // نگاشت بدون سربرگ — سیگنال‌های قوی (موبایل/برچسب)
      if (!row.ownerMobile && !row.ownerName) {
        const mobileCell = cells.find((c) => extractAshMobile(c));
        const labeledOwner = cells.find((c) => OWNER_LABEL_RE.test(c));
        if (mobileCell) row.ownerMobile = extractAshMobile(mobileCell);
        else if (labeledOwner) {
          const withoutLabel = labeledOwner.replace(/[^ء-ۿ\s]/g, " ").replace(/مالک/g, "").trim();
          if (withoutLabel) row.ownerName = withoutLabel;
        }
      }
      if (!row.ownerMobile) {
        const m = extractAshMobile(trM[0]);
        if (m) row.ownerMobile = m;
      }
      if (!row.code) {
        const cm = trM[0].match(/کد[\s‌]*آگهی[\s‌]*:[\s‌]*(\d+)/);
        if (cm) row.code = cm[1];
      }
      if (!row.title) {
        const tm = trM[0].match(/<a[^>]*href="\/Property\/[^"]*"[^>]*>\s*([^<]{6,120})\s*<\/a>/);
        if (tm) row.title = tm[1].trim();
      }
      // پذیرش ردیف فقط با سیگنال قوی (قانون ۱۶)
      if (row.ownerMobile || (row.ownerName && row.ownerName.length >= 3) || (row.address && row.address.length >= 5)) {
        if (!rows.some((r) => r.code && r.code === row.code)) rows.push(row);
      }
    }
  }
  return rows;
}

/**
 * پارسر دفاعی M2 داشبورد (درخواست‌های بازدید — /Dashboard/VisitRequests):
 * هر ردیف با دست‌کم نام یا موبایل متقاضی پذیرفته می‌شود.
 */
export function parseAshDashboardRequests(html: string): AshDashboardRequestRow[] {
  const rows: AshDashboardRequestRow[] = [];
  const tableRe = /<table[\s\S]*?<\/table>/g;
  let tableM: RegExpExecArray | null;
  while ((tableM = tableRe.exec(html)) !== null) {
    const table = tableM[0];
    const headerCells = (() => {
      const headM = table.match(/<thead[\s\S]*?<\/thead>/);
      if (!headM) return [];
      return rowCells(headM[0]);
    })();
    const applicantIdx = headerCells.findIndex((c) => APPLICANT_LABEL_RE.test(c));
    const mobileIdx = headerCells.findIndex((c) => /موبایل|تلفن|تماس|شماره/.test(c));
    const codeIdx = headerCells.findIndex((c) => CODE_LABEL_RE.test(c) || /ملک/.test(c));
    const dateIdx = headerCells.findIndex((c) => /تاریخ/.test(c));

    const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
    let trM: RegExpExecArray | null;
    while ((trM = trRe.exec(table)) !== null) {
      if (trM[0].includes("<th")) continue;
      const cells = rowCells(trM[1]);
      if (cells.length < 2) continue;
      const row: AshDashboardRequestRow = {
        requestId: null,
        applicantName: null,
        applicantMobile: null,
        listingCode: null,
        listingTitle: null,
        dateRaw: null,
        note: null,
      };
      const raw = trM[0];
      const rm = raw.match(/href="\/(?:Dashboard\/VisitRequests\/(?:Details?|Edit)\/|Property\/Detail\/)(\d+)/);
      if (rm) row.requestId = `ash-visit-${rm[1]}`;
      if (applicantIdx >= 0 && cells[applicantIdx] && cells[applicantIdx] !== "—") row.applicantName = cells[applicantIdx];
      if (mobileIdx >= 0 && cells[mobileIdx]) row.applicantMobile = extractAshMobile(cells[mobileIdx]);
      if (dateIdx >= 0 && cells[dateIdx]) row.dateRaw = cells[dateIdx];
      if (codeIdx >= 0 && cells[codeIdx]) {
        const c = toEnDigits(cells[codeIdx]).match(/\d{3,8}/);
        if (c) row.listingCode = c[0];
      }
      if (!row.applicantMobile) {
        const m = extractAshMobile(raw);
        if (m) row.applicantMobile = m;
      }
      if (!row.applicantName) {
        const nm = cells.find((c) => /^[ء-ۿ\s]{3,60}$/.test(c) && !OWNER_LABEL_RE.test(c) && !APPLICANT_LABEL_RE.test(c));
        if (nm) row.applicantName = nm;
      }
      if (!row.listingCode) {
        const cm = raw.match(/کد[\s‌]*آگهی[\s‌]*:[\s‌]*(\d+)/);
        if (cm) row.listingCode = cm[1];
      }
      if (!row.listingTitle) {
        const tm = raw.match(/<a[^>]*href="\/Property\/Detail\/\d+"[^>]*>\s*([^<]{6,120})\s*<\/a>/);
        if (tm) row.listingTitle = tm[1].trim();
      }
      // پذیرش فقط با سیگنال قوی (قانون ۱۶)
      if ((row.applicantName && row.applicantName.length >= 3) || row.applicantMobile) {
        if (!rows.some((r) => r.requestId && r.requestId === row.requestId)) rows.push(row);
      }
    }
  }
  return rows;
}

/** ساخت کلید درخواست پایدار از مواد ردیف (وقتی سایت شناسه نمی‌دهد) — هش SHA-1 سبک */
export function ashRequestFallbackCode(row: AshDashboardRequestRow): string {
  const material = [row.applicantMobile ?? "", row.applicantName ?? "", row.listingCode ?? "", row.listingTitle ?? ""].join("|");
  let h = 0;
  for (let i = 0; i < material.length; i++) {
    h = (Math.imul(31, h) + material.charCodeAt(i)) | 0;
  }
  return `ASH-REQ-V${Math.abs(h).toString(36)}`;
}

/* ═════════════════════════ ۴) اتصال زنده (کارت «حساب مالک») ═════════════════════════ */

export interface AshConnectResult {
  ok: boolean;
  message: string;
  code?: "NO_CREDENTIALS" | "NO_TOKEN" | "AUTH_FAILED" | "NETWORK" | "VAULT_FAILED" | "UNKNOWN";
}

/** اتصال زندهٔ حساب آشیانه — ذخیره در خزانه + ورود آزمایشی زنده (عین connectMkt) */
export async function connectAsh(
  dbParam: PrismaClient | null,
  creds: { phone: string; password: string; ownerMobile?: string },
): Promise<AshConnectResult> {
  if (!creds.phone.trim() || !creds.password) {
    return { ok: false, message: "شماره تماس و رمز عبور آشیانه هر دو لازم‌اند.", code: "NO_CREDENTIALS" };
  }
  const login = await ashLogin(creds.phone, creds.password);
  if (!login.ok && login.code === "NETWORK") {
    // در خطای شبکه هم اعتبارنامه را ذخیره می‌کنیم — چرخهٔ خودکار به‌محض دسترس‌پذیری متصل می‌شود
    const stored = await storeAshCredentials(dbParam, { phone: creds.phone.trim(), password: creds.password, ownerMobile: creds.ownerMobile });
    return {
      ok: true,
      code: "NETWORK",
      message: stored
        ? "اعتبارنامه در خزانهٔ رمزنگاری‌شده ثبت شد — سایت آشیانه همین حالا از این سرور در دسترس نیست؛ به‌محض رفع مسیر شبکه، چرخهٔ خودکار متصل و استخراج می‌شود"
        : "شبکه در دسترس نیست و ذخیرهٔ خزانه هم ناموفق بود — دوباره تلاش کنید",
    };
  }
  if (!login.ok) {
    return { ok: false, code: login.code ?? "UNKNOWN", message: login.message };
  }
  const stored = await storeAshCredentials(dbParam, { phone: creds.phone.trim(), password: creds.password, ownerMobile: creds.ownerMobile });
  if (!stored) {
    return { ok: true, message: "ورود آزمایشی موفق — اما ذخیرهٔ خزانه ناموفق بود (کلید رمزنگاری سرور).", code: "VAULT_FAILED" };
  }
  return { ok: true, message: "حساب ASH متصل شد (ورود آزمایشی زنده موفق — اعتبارنامه در خزانهٔ رمزنگاری‌شده AES-256-GCM ثبت شد)" };
}

/* ═════════════════════════ ۵) استخراج حساس M1 + M2 (شاهکار) ═════════════════════════ */

export interface AshSyncStats {
  state: "ok" | "auth_required" | "auth_failed" | "network" | "no_data";
  detail: string;
  /** M1 — ردیف‌های دارای مالک/آدرس که از داشبورد خوانده شد */
  ownerRowsSeen: number;
  /** M1 — ردیف‌هایی که وصلهٔ مالک/آدرس رویشان نشست */
  ownerPatched: number;
  ownerCreated: number;
  /** M2 — ردیف‌های متقاضی خوانده/ثبت‌شده */
  requestRowsSeen: number;
  requestWritten: number;
  apiProbe?: { path: string; status: number; note: string };
  durationMs: number;
  ran: boolean;
}

/** شاهد AuditLog (قانون ۲۰ — قالب endpoint:status:row_count:duration_ms) */
async function ashAudit(endpoint: string, status: number, rowCount: number, durationMs: number, error?: string): Promise<void> {
  try {
    await audit("ASH_SENSITIVE_EXTRACT", "system:ash-connector", `${endpoint}:${status}:${rowCount}:${durationMs}${error ? `:err=${error}` : ""}`);
  } catch {
    /* حسابرسی هرگز جریان استخراج را نمی‌شکند (قانون ۱۸) */
  }
}

/* ═══════════ DIR-M2-APPLICANT-100-20261226 (شاهکار ASH) — دیده‌بان مبدأ ═══════════ */

/** وضعیت مبدأ آشیانه — از دید سرور ملکا */
export interface AshOriginStatus {
  /** origin در دسترس است؟ (هر پاسخ HTTP غیر-503/0 = در دسترس) */
  up: boolean;
  /** کد وضعیت مبدأ (۰ = شبکه) */
  status: number;
  /** توضیح فارسی صادقانه */
  note: string;
  at: string;
}

/**
 * دیده‌بان مبدأ آشیانه — یک GET سبک برای تفکیک «خروج مبدا» از «غیبت اعتبارنامه»
 * (قانون ۱۶ — صداقت): CDN استون وقتی خروجی (origin) خاموش است ۵۰۳ می‌دهد؛ آنگاه
 * هیچ مسیر استخراجی (داشبورد یا عمومی) ممکن نیست و باید صادقانه «منبع قطع» گزارش
 * شود نه «اعتبارنامه وصل کنید» که گمراه‌کننده است. چرخهٔ Worker به‌محض بازگشت
 * مبدأ خودکار ادامه می‌دهد (قانون ۱۸).
 */
export async function probeAshOrigin(dbParam: PrismaClient | null): Promise<AshOriginStatus> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  let status = 0;
  try {
    const res = await fetch(`${ASH_CONNECTOR_BASE}/Home`, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
    });
    status = res.status;
  } catch {
    status = 0;
  }
  const up = status > 0 && status !== 503;
  const out: AshOriginStatus = {
    up,
    status,
    note: up
      ? `مبدأ آشیانه در دسترس است (HTTP ${status}) — خط لولهٔ استخراج خودکار فعال`
      : status === 503
        ? "خروج مبدا (origin) آشیانه قطع است — CDN استون ۵۰۳ می‌دهد؛ چرخهٔ Worker خودکار به‌محض بازگشت مبدأ ادامه می‌دهد (شاهد تاریخچه: ۲۰۲۶-۱۲-۲۳ زنده بود)"
        : "مسیر شبکهٔ سرور تا آشیانه بی‌پاسخ است — چرخهٔ Worker خودکار ادامه می‌دهد",
    at: new Date().toISOString(),
  };
  await ashAudit("ORIGIN-WATCH /Home", status, 0, Date.now() - t0);
  // شاهد وضعیت مبدأ در SyncJobState — برای کارت «حساب مالک» و پایش زنده
  try {
    const jobs = new JobStateService(db);
    await jobs.upsert({
      jobId: "ash-origin-watch", jobKind: "sync", status: "done",
      detail: { stage: "watch", origin: out, finishedAt: out.at },
    });
  } catch {
    /* شاهد بهترین-تلاش (قانون ۱۸) */
  }
  return out;
}

/**
 * DIR-TRUST-CHARTER-001 (اقدام ۴) — «استخراج از هر مسیر فنی ممکن»:
 * وقتی سشن/اعتبارنامهٔ داشبورد نیست و مجوز شورا (owner_shareholder_council_member)
 * ثبت است، مسیر عمومی سایت آشیانه (بدون ورود — HTML scraping قانون‌مند: قانون ۱۳
 * تأخیر · درج افزایشی قانون ۴) ادامه می‌یابد — M1 عمومی (آگهی‌ها) + M4 (مشاوران)
 * زنده می‌ماند. ستون‌های محرمانهٔ داشبورد (مالک/آدرس M1 و متقاضی M2) پشتِ ورود
 * سایت مبدأ است — واقعیت فنی مبدأ، صادقانه در detail (قانون ۱۶ — صفر جعل).
 * خروجی: true = مسیر عمومی اجرا و گزارش شد؛ false = مسیر عمومی هم در دسترس نبود.
 */
const ASH_CHARTER_FALLBACK_PAGES = 12;
async function runAshPublicSiteFallback(db: PrismaClient, stats: AshSyncStats): Promise<boolean> {
  try {
    const { crawlAshyanehListings, crawlAshyanehAdvisors } = await import("./ashyaneh-public-site");
    const listings = await crawlAshyanehListings(db, { maxPages: ASH_CHARTER_FALLBACK_PAGES });
    const advisors = await crawlAshyanehAdvisors(db, { fetchAdvisorDetails: false });
    if (listings.pagesOk > 0 || advisors.listOk) {
      stats.state = "ok";
      stats.detail =
        `چارتر حاکمیتی ملکا (DIR-TRUST-CHARTER-001) — مسیر عمومی بدون-اعتبارنامه اجرا شد: ` +
        `${listings.uniqueListings} آگهی عمومی (${listings.created} ایجاد · ${listings.updated} به‌روز) و ` +
        `${advisors.advisorsSeen} مشاور (${advisors.created} ایجاد · ${advisors.updated} به‌روز)؛ ` +
        `ستون‌های داشبورد (مالک/آدرس/متقاضی) پشتِ ورود ashyaneh.co است و با اتصال مالک (موبایل + کدپیامکی) فعال می‌شود`;
      await ashAudit("CHARTER public-site fallback", 200, listings.uniqueListings + advisors.advisorsSeen, 0);
      return true;
    }
    return false; // مسیر عمومی هم در دسترس نبود — فراخواننده پیام صادقانه را می‌نویسد
  } catch {
    return false; // شکست مسیر عمومی هرگز چرخه را نمی‌شکند (قانون ۱۸)
  }
}

/**
 * شاهکار ASH — استخراج دادهٔ حساس از داشبورد آشیانه:
 *   M1: /Dashboard/Properties (صفحه‌بندی ?page=1..N تا صفحهٔ خالی) → مالک + آدرس
 *   M2: /Dashboard/VisitRequests (همان الگو) → متقاضی (نام + موبایل) + کد آگهی
 *   کاندید API: /api/properties با کوکی سشن (۴۰۱ بی‌احراز — آزمون صادقانه)
 * وصلهٔ غیرتهی (قانون ۴): مالک/آدرس فقط روی خانهٔ خالی می‌نشیند.
 */
export async function runAshSensitiveExtraction(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<AshSyncStats> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const jobs = new JobStateService(db);
  const stats: AshSyncStats = {
    state: "auth_required",
    detail: "",
    ownerRowsSeen: 0,
    ownerPatched: 0,
    ownerCreated: 0,
    requestRowsSeen: 0,
    requestWritten: 0,
    durationMs: 0,
    ran: false,
  };
  const finish = async (): Promise<AshSyncStats> => {
    stats.ran = true;
    stats.durationMs = Date.now() - t0;
    await jobs
      .upsert({
        jobId: ASH_SYNC_JOB_ID,
        jobKind: "sync",
        status: "done",
        detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
      })
      .catch(() => undefined);
    return stats;
  };
  await jobs
    .upsert({ jobId: ASH_SYNC_JOB_ID, jobKind: "sync", status: "running", detail: { source, stage: "start", at: new Date().toISOString() } })
    .catch(() => undefined);

  // DIR-M2-APPLICANT-100-20261226 (شاهکار ASH) — نخست دیده‌بان مبدأ:
  // خروج مبدا (۵۰۳ استون) = هیچ مسیر استخراجی ممکن نیست — گزارش صادقانهٔ
  // «منبع قطع» (نه «اعتبارنامه وصل کنید» که گمراه‌کننده است)؛ چرخهٔ Worker
  // خودکار به‌محض بازگشت مبدأ ادامه می‌دهد (قانون ۱۶ + ۱۸).
  const vault = await readAshVault(db);
  const origin = await probeAshOrigin(db);
  if (!origin.up) {
    stats.state = "network";
    stats.detail = `${origin.note}${vault ? " (سشن خزانه موجود است — به‌محض بازگشت مبدأ استخراج متقاضی M2 خودکار اجرا می‌شود)" : " (توکن ASH نیز در خزانه ثبت نشده — پس از بازگشت مبدأ، اتصال از «حساب مالک» لازم است)"}`;
    await ashAudit("ORIGIN-WATCH gate", origin.status, 0, 0);
    return finish();
  }

  // صداقت (قانون ۱۶): بی‌اعتبارنامه = auth_required با راهنمای دقیق
  // گام سوم مالک (توکن ASH = موبایل مالک + کدپیامکی): نخست سشن OTP خزانه؛
  // اگر مرده بود و رمز عبور در خزانه بود، ورود رمزی؛ وگرنه اتصال مجدد صادقانه.
  // DIR-TRUST-CHARTER-001 (اقدام ۴): مجوز شورا ثبت است → مسیر عمومی سایت
  // (بدون-اعتبارنامه) پیش از گزارش ادامه می‌یابد — توقف فقط وقتی هیچ مسیری نماند.
  if (!vault) {
    if (await isCouncilAuthorizedDepartment(db, "ASH")) {
      if (await runAshPublicSiteFallback(db, stats)) return finish();
    }
    stats.detail = "توکن سامانه ASH در خزانه ثبت نشده — از بخش «حساب مالک» با شماره موبایل مالک + کد پیامکی متصل کنید";
    return finish();
  }
  let jar: AshCookieJar | null = null;
  if (vault.session?.cookies) {
    // احیای جار از کوکی‌های خزانه + راستی‌آزمایی زندهٔ سشن (GET /Dashboard = 200)
    const revived = new AshCookieJar();
    revived.absorbCookies(vault.session.cookies);
    const check = await fetch(`${ASH_CONNECTOR_BASE}/Dashboard`, {
      headers: { "User-Agent": UA, Cookie: revived.header(), "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch(() => null);
    if (check?.status === 200) {
      jar = revived;
      await ashAudit("GET /Dashboard (otp-session)", 200, 0, Date.now() - t0);
    }
  }
  if (!jar && vault.password) {
    const login = await ashLogin(vault.phone, vault.password);
    await ashAudit("POST /Login", login.ok ? 200 : 401, 0, Date.now() - t0);
    if (login.ok) jar = login.jar;
    else if (!vault.session) {
      const isNetwork = login.code === "NETWORK";
      stats.state = isNetwork ? "network" : "auth_failed";
      stats.detail = login.message;
      return finish();
    }
  }
  if (!jar) {
    stats.state = "auth_required";
    // DIR-TRUST-CHARTER-001 (اقدام ۴) — سشن مرده: مسیر عمومی ادامه می‌یابد
    if (await isCouncilAuthorizedDepartment(db, "ASH")) {
      if (await runAshPublicSiteFallback(db, stats)) return finish();
    }
    stats.detail = "سشن ASH منقضی شده — از بخش «حساب مالک» با شماره موبایل مالک + کد پیامکی تازه اتصال برقرار کنید";
    return finish();
  }

  const runId = `ash-sensitive-${Date.now()}`;

  // ── کاندید API: /api/properties با سشن (۴۰۱ بی‌احراز → شاهد صادقانه با سشن) ──
  {
    const probe = await ashAuthedGet(jar, "/api/properties");
    stats.apiProbe = {
      path: "/api/properties",
      status: probe.status,
      note: probe.status === 200 ? "با سشن پاسخ داد — خط JSON بررسی شد" : probe.status === 401 ? "حتی با سشن هم ۴۰۱ (احراز API مستقل از کوکی وب)" : `پاسخ ${probe.status}`,
    };
    await ashAudit("GET /api/properties", probe.status, 0, probe.durationMs, probe.error);
  }

  // ── M1 — /Dashboard/Properties (صفحه‌بندی؛ توقف در صفحهٔ خالی/رد نشناخته) ──
  const seenM1 = new Map<string, AshDashboardListingRow>();
  for (let page = 1; page <= MAX_DASHBOARD_PAGES; page++) {
    const path = page === 1 ? "/Dashboard/Properties" : `/Dashboard/Properties?page=${page}`;
    const res = await ashAuthedGet(jar, path);
    await ashAudit(`GET ${path}`, res.status, 0, res.durationMs, res.error);
    if (!res.sessionAlive) break; // ۳۰۲ به ورود — سشن مرده (صادقانه پایان)
    const rows = parseAshDashboardListings(res.html);
    if (rows.length === 0) break; // صفحهٔ خالی/الگوی ناشناخته — پایان صادقانه
    for (const r of rows) {
      const key = r.code ?? r.propertyUrlId ?? r.title ?? `${seenM1.size}`;
      if (!seenM1.has(key)) seenM1.set(key, r);
    }
    await sleep(PAGE_DELAY_MS); // قانون ۱۳
  }
  stats.ownerRowsSeen = seenM1.size;

  // وصلهٔ غیرتهی روی M1 (قانون ۴ + میراث وصلهٔ کشف مالک جهات)
  for (const row of seenM1.values()) {
    try {
      // تطبیق: کد آگهی (ASH-{code}) → شناسهٔ URL جزئیات → عنوان
      let existing: { id: string; rawOwnerName: string | null; rawOwnerMobile: string | null; ownerMobile: string | null; address: string | null; detailsJson: string | null; title: string | null } | null = null;
      if (row.code) {
        existing = (await db.propertyRecord.findFirst({ where: { tenantId: ASH_TENANT_ID, propertyCode: `ASH-${row.code}` } })) ?? null;
      }
      if (!existing && row.propertyUrlId) {
        const candidates = await db.propertyRecord.findMany({
          where: { tenantId: ASH_TENANT_ID, detailsJson: { contains: `"propertyUrlId":"${row.propertyUrlId}"` } },
          take: 2,
        });
        if (candidates.length === 1) existing = candidates[0];
      }
      if (!existing && row.title) {
        const candidates = await db.propertyRecord.findMany({ where: { tenantId: ASH_TENANT_ID, title: row.title }, take: 2 });
        if (candidates.length === 1) existing = candidates[0];
      }
      if (existing) {
        const patch: Record<string, unknown> = {};
        if (!existing.rawOwnerName && row.ownerName) patch.rawOwnerName = row.ownerName;
        if (!existing.rawOwnerMobile && row.ownerMobile) patch.rawOwnerMobile = row.ownerMobile;
        if (!existing.ownerMobile && row.ownerMobile) patch.ownerMobile = row.ownerMobile;
        if (!existing.address && row.address) patch.address = row.address;
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = new Date();
          patch.rawSourceVersion = "ashyaneh-dashboard-owner";
          patch.extractionBatchId = runId;
          await db.propertyRecord.update({ where: { id: existing.id }, data: patch as never });
          stats.ownerPatched++;
        }
      } else if (row.code && (row.ownerName || row.ownerMobile || row.address)) {
        // آگهی جدید داشبورد که در فهرست عمومی نبود — درج افزایشی
        await db.propertyRecord.create({
          data: {
            id: `ash-dash-${row.code}`,
            propertyCode: `ASH-${row.code}`,
            tenantId: ASH_TENANT_ID,
            title: row.title ?? `آگهی آشیانه ${row.code}`,
            status: "فعال",
            ownerName: null,
            rawOwnerName: row.ownerName,
            rawOwnerMobile: row.ownerMobile,
            ownerMobile: row.ownerMobile,
            address: row.address,
            cityName: "تبریز",
            publicUrl: row.propertyUrlId ? `${ASH_CONNECTOR_BASE}/Property/Detail/${row.propertyUrlId}` : null,
            rawSourceVersion: "ashyaneh-dashboard-owner",
            sourceRunId: runId,
            extractedAt: new Date(),
            detailsJson: JSON.stringify({ source: "ashyaneh-dashboard", propertyUrlId: row.propertyUrlId, code: row.code }),
          },
        });
        stats.ownerCreated++;
      }
    } catch {
      /* ردیف خراب تک‌ردیفی چرخه را نمی‌شکند (قانون ۱۸) */
    }
  }

  // ── M2 — /Dashboard/VisitRequests (ستون متقاضی — قلب شاهکار) ──
  const seenM2 = new Map<string, AshDashboardRequestRow>();
  for (let page = 1; page <= MAX_DASHBOARD_PAGES; page++) {
    const path = page === 1 ? "/Dashboard/VisitRequests" : `/Dashboard/VisitRequests?page=${page}`;
    const res = await ashAuthedGet(jar, path);
    await ashAudit(`GET ${path}`, res.status, 0, res.durationMs, res.error);
    if (!res.sessionAlive) break;
    const rows = parseAshDashboardRequests(res.html);
    if (rows.length === 0) break;
    for (const r of rows) {
      const key = r.requestId ?? ashRequestFallbackCode(r);
      if (!seenM2.has(key)) seenM2.set(key, r);
    }
    await sleep(PAGE_DELAY_MS); // قانون ۱۳
  }
  stats.requestRowsSeen = seenM2.size;

  if (seenM2.size > 0) {
    // DIR-M2-APPLICANT-GUARD-001 (گام دوم مالک — نکتهٔ مهم): نام/موبایل کارشناسان ASH
    // (رجیستری M4) هرگز در ستون متقاضی نمی‌نشیند — تطابق دقیق نام+موبایل = تهی صادقانه.
    const ashExpertGuard = new Set<string>();
    try {
      const guardRows = await db.expertProfile.findMany({
        where: { tenantId: ASH_TENANT_ID, fullName: { not: null }, mobile: { not: null } },
        select: { fullName: true, mobile: true },
      });
      for (const g of guardRows) {
        if (g.fullName && g.mobile) {
          const key = `${g.fullName.replace(/[\u200c\s]+/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک").trim()}|${g.mobile.replace(/\D/g, "").replace(/^(98|0098)/, "0")}`;
          ashExpertGuard.add(key);
        }
      }
    } catch {
      /* گارد خالی — استخراج ادامه می‌کند (قانون ۱۸) */
    }
    const guardedApplicant = (name: string | null, mobile: string | null): { name: string | null; mobile: string | null } => {
      if (!name || !mobile || ashExpertGuard.size === 0) return { name, mobile };
      const key = `${name.replace(/[\u200c\s]+/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک").trim()}|${mobile.replace(/\D/g, "").replace(/^(98|0098)/, "0")}`;
      return ashExpertGuard.has(key) ? { name: null, mobile: null } : { name, mobile };
    };
    const mapped = [...seenM2.values()].map((r) => {
      const applicant = guardedApplicant(r.applicantName, r.applicantMobile);
      return {
      id: `ash-req-${r.requestId ? r.requestId.replace(/^ash-visit-/, "") : ashRequestFallbackCode(r).toLowerCase()}`,
      requestCode: r.requestId ? r.requestId.replace(/^ash-visit-/, "ASH-REQ-") : ashRequestFallbackCode(r),
      source: ASH_TENANT_ID,
      tenantId: ASH_TENANT_ID,
      customerName: applicant.name,
      customerMobile: applicant.mobile,
      title: r.listingCode ? `درخواست بازدید آشیانه — آگهی ASH-${r.listingCode}` : (r.listingTitle ? `درخواست بازدید آشیانه — ${r.listingTitle}` : "درخواست بازدید آشیانه"),
      areaNames: [] as string[],
      propertyTypeName: null as string | null,
      tradeTypeName: null as string | null,
      priceFrom: null as number | null,
      priceTo: null as number | null,
      urgent: null as boolean | null,
      status: "فعال",
      actorCode: "ashyaneh-dashboard",
      actorName: null as string | null,
      createdAt: null as Date | null,
      extractedAt: new Date(),
      extractionBatchId: runId,
      rawSourceVersion: "ashyaneh-dashboard-visit",
      normalizationVersion: "ash-v1",
      };
    });
    try {
      const written = await getRequestRepository().upsertArmBulk(mapped as never, { sourceRunId: runId });
      stats.requestWritten = written.created + written.updated;
    } catch {
      /* ثبت انبوه M2 شکست خورد — شمار صادقانه صفر می‌ماند */
    }
  }

  // جمع‌بندی صادقانه (قانون ۱۶)
  if (stats.ownerPatched + stats.ownerCreated + stats.requestWritten > 0) {
    stats.state = "ok";
    stats.detail = `استخراج حساس آشیانه موفق — M1 مالک/آدرس: ${stats.ownerPatched} وصله + ${stats.ownerCreated} جدید · M2 متقاضی: ${stats.requestWritten} درخواست`;
  } else if (stats.ownerRowsSeen + stats.requestRowsSeen > 0) {
    stats.state = "no_data";
    stats.detail = `داشبورد آشیانه ${stats.ownerRowsSeen} ردیف M1 و ${stats.requestRowsSeen} ردیف M2 داشت اما هیچ خانهٔ خالی برای وصله نبود (وصلهٔ غیرتهی — قانون ۴)`;
  } else {
    stats.state = "no_data";
    stats.detail = "داشبورد آشیانه ردیف قابل‌پارس مالک/متقاضی نداشت — ساختار پنل برای این حساب خالی است یا الگوی جدیدی دارد (کاوش مجدد با HTML خام توصیه می‌شود)";
  }
  return finish();
}

/* ═════════════════════════ ۶) وضعیت کارت (صداقت — عین readMktStatus) ═════════════════════════ */

export interface AshStatusView {
  key: "ashyaneh";
  fa: string;
  short: string;
  hasCredentials: boolean;
  /** گام سوم مالک — روش اتصال برقرارشده: otp (موبایل مالک + کدپیامکی) | password | null */
  authKind: "otp" | "password" | null;
  /** گام سوم مالک — شمارهٔ متصل (موبایل مالک) */
  phone: string | null;
  lastSyncState: string | null;
  lastSyncDetail: string | null;
  lastSyncAt: string | null;
  /** DIR-ASH-LISTS-001 (گام دوم مالک — فهرست‌های سه‌گانه): شمار کارشناسان ASH (M4)
   *  برای نوار «بروزرسانی فهرست‌های سه‌گانه» در کنار آگهی/درخواست. */
  rows: { listings: number; owners: number; requests: number; experts: number };
  website: string;
}

/** وضعیت کارت ASH — عین خزانه/DB؛ بدون هیچ تماس شبکه (سریع و صادقانه) */
export async function readAshStatus(dbParam: PrismaClient | null): Promise<AshStatusView> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const vault = await readAshVault(db).catch(() => null);
  const hasCredentials = vault !== null;
  const authKind: "otp" | "password" | null = vault ? (vault.session ? "otp" : vault.password ? "password" : null) : null;
  const phone = vault?.phone ?? null;
  let lastSyncState: string | null = null;
  let lastSyncDetail: string | null = null;
  let lastSyncAt: string | null = null;
  try {
    const row = await db.syncJobState.findUnique({ where: { jobId: ASH_SYNC_JOB_ID } });
    const detail = row?.detailJson ? (JSON.parse(row.detailJson) as { stats?: { state?: string; detail?: string } }) : null;
    lastSyncState = detail?.stats?.state ?? null;
    lastSyncDetail = detail?.stats?.detail ?? null;
    lastSyncAt = row?.updatedAt?.toISOString() ?? null;
  } catch {
    /* خواندن وضعیت هرگز throw نمی‌کند */
  }
  let listings = 0;
  let owners = 0;
  let requests = 0;
  let experts = 0; // DIR-ASH-LISTS-001 — کارشناسان ASH (M4) برای فهرست سه‌گانه
  try {
    listings = await db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID } });
    owners = await db.propertyRecord.count({ where: { tenantId: ASH_TENANT_ID, NOT: { rawOwnerName: null } } });
    requests = await db.requestRecord.count({ where: { tenantId: ASH_TENANT_ID } });
    experts = await db.expertProfile.count({ where: { tenantId: ASH_TENANT_ID } }).catch(() => 0);
  } catch {
    /* شمارش‌ها صادقانه صفر می‌مانند */
  }
  return {
    key: "ashyaneh",
    fa: "آشیانه",
    short: "ASH",
    hasCredentials,
    authKind,
    phone,
    lastSyncState,
    lastSyncDetail,
    lastSyncAt,
    rows: { listings, owners, requests, experts },
    website: ASH_CONNECTOR_BASE,
  };
}
