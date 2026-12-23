/**
 * اتصال‌دهندهٔ توکن سامانه‌های دپارتمانی — DIR-TOKEN-EXTRACT-001
 * ---------------------------------------------------------------------------
 * «توکن سامانه‌ها» در تنظیمات: اتصال حساب شخصی مالک به سامانه‌های
 * کلانشهر (KSH) · رویال‌ملک (RLM) · آذرملک (AZM) با «موبایل + کد پیامکی».
 *
 * کشف زندهٔ ۱۴۰۵/۰۹/۲۵ (تحلیل باندل JS پنل‌ها + پروب‌های زندهٔ REST — شواهد:
 * scripts/live-probe*.ts · refresh-test.ts · bundle-context.ts):
 *   · ارسال کد: POST {apiBase}{auth.sendOtp} با بدنهٔ {phoneNumber, sendOTP:true}
 *     (عین فرم پنل: panel.kalanshahr.com و azarmelk.com — هر دو لهجه هم‌شکل‌اند)
 *   · ورود: POST {apiBase}{auth.login} — v2: {phoneNumber, code} · v1: {phoneNumber, otp}
 *     (پاسخ ۴۰۰ اعتبارسنجی، نام فیلد غلط را می‌گوید → تلاش با نام جایگزین)
 *   · پاسخ: {token, accessToken, refreshToken} — هر سه ذخیره می‌شوند (نقص جریان
 *     قبلی: refreshToken ذخیره نمی‌شد و سشن بعد از ~۱۵ دقیقه بی‌بازگشت می‌مرد)
 *   · زنجیرهٔ تمدید (auth.refresh): عمر access کوتاه، اما refreshToken ~۳۰ روز —
 *     موتور کشف (owner-discovery) خودکار با آن چرخش می‌کند (زنجیرهٔ خودتمدیدشونده).
 *
 * صداقت (قانون ۱۶): هیچ توکن/شماره‌ای جعل نمی‌شود؛ هر خطا با پیام بومی و
 * اقدام‌پذیر برمی‌گردد. Worker هرگز متوقف نمی‌شود (قانون ۱۸).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { getJahatDepartment, type JahatDepartment } from "./departments";
import { storeMotherSession, readMotherSession, readMotherSessionStatus, vaultEffectiveHorizonMs, jwtExpMsOf, type MotherSessionMaterial, type MotherSessionStatusView } from "./session-vault";
import { JobStateService } from "@/lib/melk-api/job-state";
import { discoveryJobId, type DiscoveryStageStats } from "./owner-discovery";
import { normalizeIranMobile } from "./owner-discovery";

/** نتیجهٔ ارسال کد پیامکی */
export interface DeptOtpRequestResult {
  ok: boolean;
  /** پیام بومی برای کاربر */
  message: string;
  /** کد خطای پایدار برای UI */
  code?: "INVALID_PHONE" | "NOT_FOUND" | "ALREADY_SENT" | "RATE_LIMITED" | "NETWORK" | "UNKNOWN";
}

/** نتیجهٔ تأیید کد + اتصال */
export interface DeptConnectResult {
  ok: boolean;
  message: string;
  /** افق سشن متصل‌شده (ISO) — انقضای refreshToken */
  horizonIso: string | null;
  code?: "INVALID_PHONE" | "INVALID_OTP" | "NOT_FOUND" | "RATE_LIMITED" | "NETWORK" | "UNKNOWN";
}

/** بدنهٔ پاسخ ورود هر دو لهجه (باندل پنل‌ها — شاهد زنده) */
interface DeptLoginResponse {
  message?: string;
  token?: string;
  accessToken?: string;
  refreshToken?: string;
  data?: { token?: string; accessToken?: string; refreshToken?: string };
}

function toLatinDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** انقضای JWT (epoch ms) — فقط برای تصمیم افق سشن (تک‌منبع حقیقت: session-vault) */
function jwtExpMs(token: string): number | null {
  return jwtExpMsOf(token);
}

async function postJson(url: string, body: unknown, timeoutMs = 20_000): Promise<{ status: number; json: DeptLoginResponse | { message?: string; error?: string; details?: string; statusCode?: number } | null; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: DeptLoginResponse | { message?: string; error?: string; details?: string; statusCode?: number } | null = null;
    try { json = JSON.parse(text); } catch { /* بدنهٔ غیرJSON */ }
    return { status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

/** خطای سرور دپارتمان → پیام بومی + کد پایدار (نقشهٔ شواهد زنده) */
function classifySendOtpFailure(status: number, json: { message?: string; error?: string; details?: string } | null, networkError: boolean): DeptOtpRequestResult {
  if (networkError) {
    return { ok: false, code: "NETWORK", message: "سامانه دپارتمان پاسخ نداد (خطای شبکهٔ گذرا) — همین حالا دوباره «دریافت کد پیامکی» را بزنید." };
  }
  const fa = `${json?.message ?? ""} ${json?.details ?? ""} ${json?.error ?? ""}`;
  if (status === 404 || /exist|نبود|وجود ندارد|پیدا نشد/i.test(fa)) {
    return { ok: false, code: "NOT_FOUND", message: "کاربری با این شماره موبایل در سامانهٔ دپارتمان یافت نشد — شمارهٔ حساب دپارتمانی را وارد کنید." };
  }
  if (status === 429 || /limit|سقف|زیاد|محدود/i.test(fa)) {
    return { ok: false, code: "RATE_LIMITED", message: "سقف ارسال پیامک سامانه دپارتمان پر شده — چند دقیقه بعد دوباره تلاش کنید." };
  }
  if (/قبلاً|already|ارسال شده/i.test(fa)) {
    return { ok: true, message: "کد پیامکی همین حالا ارسال شده و هنوز معتبر است — همان کد را وارد کنید." };
  }
  return { ok: false, code: "UNKNOWN", message: `ارسال کد ناموفق بود (HTTP ${status})${json?.message ? ` — ${json.message}` : ""}` };
}

/** ارسال کد پیامکی ورود دپارتمان (v2: sms/sendOTP · v1: client/iam/auth/sendOTP) */
export async function requestDeptOtp(deptKey: string, phoneRaw: string): Promise<DeptOtpRequestResult> {
  const dept = getJahatDepartment(deptKey);
  if (!dept?.auth) return { ok: false, code: "UNKNOWN", message: "دپارتمان شناخته نشد یا مسیر احراز ندارد." };
  const phone = normalizeIranMobile(toLatinDigits(phoneRaw));
  if (!phone) return { ok: false, code: "INVALID_PHONE", message: "شماره موبایل معتبر نیست (۰۹XXXXXXXXX)." };
  try {
    const { status, json } = await postJson(`${dept.apiBase}${dept.auth.sendOtp}`, { phoneNumber: phone, sendOTP: true });
    if (status >= 200 && status < 300) {
      return { ok: true, message: `کد پیامکی ورود ${dept.fa} به شماره ${phone} ارسال شد.` };
    }
    return classifySendOtpFailure(status, json as { message?: string; error?: string; details?: string } | null, false);
  } catch {
    return classifySendOtpFailure(0, null, true);
  }
}

/**
 * تأیید کد پیامکی + اتصال حساب شخصی دپارتمان (v2: user/login · v1: iam/auth/login).
 * هر سه توکن (token/accessToken/refreshToken) + کوکی‌ها در خزانهٔ سشن مادر ذخیره
 * می‌شوند؛ افق سشن = انقضای refreshToken (زنجیرهٔ خودتمدیدشونده).
 */
export async function verifyDeptOtp(deptKey: string, phoneRaw: string, codeRaw: string): Promise<DeptConnectResult> {
  const dept = getJahatDepartment(deptKey);
  if (!dept?.auth) return { ok: false, code: "UNKNOWN", message: "دپارتمان شناخته نشد یا مسیر احراز ندارد.", horizonIso: null };
  const phone = normalizeIranMobile(toLatinDigits(phoneRaw));
  if (!phone) return { ok: false, code: "INVALID_PHONE", message: "شماره موبایل معتبر نیست.", horizonIso: null };
  const code = toLatinDigits(codeRaw).replace(/\D/g, "");
  if (code.length < 4 || code.length > 8) return { ok: false, code: "INVALID_OTP", message: "کد پیامکی نامعتبر است.", horizonIso: null };

  // v2 (کلانشهر/رویال‌ملک): {phoneNumber, code} — عین فرم پنل (شاهد باندل).
  // v1 (آذرملک iam): {phoneNumber, otp} — نام فیلد از باندل؛ در صورت ۴۰۰ اعتبارسنجی،
  // نام جایگزین هم امتحان می‌شود (کشف زنده — صداقت، بدون حدسِ چسبیده).
  const attempts: Array<Record<string, string>> = dept.dialect === "v1-client"
    ? [{ phoneNumber: phone, otp: code }, { phoneNumber: phone, code }]
    : [{ phoneNumber: phone, code }, { phoneNumber: phone, otp: code }];

  let lastBad: { status: number; json: unknown } | null = null;
  for (const body of attempts) {
    let res: Awaited<ReturnType<typeof postJson>>;
    try {
      res = await postJson(`${dept.apiBase}${dept.auth.login}`, body);
    } catch {
      return { ok: false, code: "NETWORK", message: "سامانه دپارتمان پاسخ نداد (خطای شبکهٔ گذرا) — دوباره تلاش کنید.", horizonIso: null };
    }
    if (res.status >= 200 && res.status < 300) {
      const j = res.json as DeptLoginResponse | null;
      const data = { ...(j?.data ?? {}), ...(j ?? {}) } as DeptLoginResponse;
      const accessToken = data.accessToken ?? data.token ?? null;
      const refreshToken = data.refreshToken ?? null;
      if (!accessToken) {
        return { ok: false, code: "UNKNOWN", message: "سامانه پاسخ موفق داد اما توکنی برنگرداند — پشتیبانی سامانه را بگیرید.", horizonIso: null };
      }
      if (!refreshToken) {
        // بدون refreshToken سشن خود-تمدید نیست — اما توکنِ دسترسی تا انقضای خودشِ
        // پایدار است (افق واقعی از ادعای JWT؛ صداقت: افق در پیام)
        const stored = await storeDeptSession(dept, phone, accessToken, null, null);
        return stored.ok
          ? { ok: true, message: `اتصال ${dept.fa} برقرار شد (سامانه refreshToken نمی‌دهد؛ توکن تا ${stored.horizonFa} پایدار است).`, horizonIso: stored.horizonIso }
          : { ok: false, code: "UNKNOWN", message: "اتصال برقرار شد اما ذخیره در خزانه ناموفق بود.", horizonIso: null };
      }
      const stored = await storeDeptSession(dept, phone, accessToken, refreshToken, data.token ?? null);
      return stored.ok
        ? { ok: true, message: `اتصال ${dept.fa} برقرار شد — زنجیرهٔ تمدید خودکار فعال است (تا ${stored.horizonFa}).`, horizonIso: stored.horizonIso }
        : { ok: false, code: "UNKNOWN", message: "اتصال برقرار شد اما ذخیره در خزانه ناموفق بود.", horizonIso: null };
    }
    lastBad = { status: res.status, json: res.json };
    // ۴۰۰ اعتبارسنجی ⇒ نام فیلد دیگر را امتحان کن؛ ۴۰۱/۴۲۹/… ⇒ قطع (کد غلط/سقف)
    if (res.status !== 400) break;
  }
  const j = (lastBad?.json ?? {}) as { message?: string; details?: string };
  const fa = `${j.message ?? ""} ${j.details ?? ""}`;
  if (lastBad?.status === 401 || /کد|otp|نادرست|اشتباه|invalid/i.test(fa)) {
    return { ok: false, code: "INVALID_OTP", message: `کد پیامکی ${dept.fa} درست نیست یا منقضی شده — کد تازه بگیرید.`, horizonIso: null };
  }
  if (lastBad?.status === 404 || /exist|نبود|وجود ندارد/i.test(fa)) {
    return { ok: false, code: "NOT_FOUND", message: "کاربری با این شماره در سامانهٔ دپارتمان یافت نشد.", horizonIso: null };
  }
  if (lastBad?.status === 429 || /limit|سقف|محدود/i.test(fa)) {
    return { ok: false, code: "RATE_LIMITED", message: "سقف تأیید سامانه دپارتمان پر شده — چند دقیقه بعد دوباره.", horizonIso: null };
  }
  return { ok: false, code: "UNKNOWN", message: `اتصال ناموفق بود (HTTP ${lastBad?.status ?? "?"})${j.message ? ` — ${j.message}` : ""}`, horizonIso: null };
}

/**
 * ذخیرهٔ سشن کامل دپارتمان در خزانهٔ سشن مادر (هر سه توکن + کوکی‌ها).
 * گام اول DIR-USER-SCOPE-EXTRACTION (پایداری توکن‌ها): افق سشن = ادعای انقضای
 * واقعی توکن‌ها — بیشینهٔ (انقضای refreshToken، انقضای accessToken). سامانه‌هایی
 * که refreshToken نمی‌دهند (شاهد زنده: کلانشهر/رویال‌ملک فقط {token, accessToken})
 * دیگر با قفل ۵۰دقیقه‌ای دفن نمی‌شوند؛ توکنِ سه‌روزه، سه روز پایدار می‌ماند.
 * توکن غیرJWT (v1 خام) = افق ۲۴ ساعت محافظتی (پیش از این: ۵۰ دقیقه).
 */
async function storeDeptSession(
  dept: JahatDepartment,
  phone: string,
  accessToken: string,
  refreshToken: string | null,
  token: string | null,
): Promise<{ ok: boolean; horizonIso: string | null; horizonFa: string }> {
  const db = defaultDb as unknown as PrismaClient;
  const panelHost = new URL(dept.panelWebsite ?? dept.website).hostname;
  const accessExp = jwtExpMs(accessToken);
  const refreshExp = refreshToken ? jwtExpMs(refreshToken) : null;
  const liveClaims = [accessExp, refreshExp].filter((v): v is number => v !== null && v > Date.now());
  const horizonMs = liveClaims.length > 0
    ? Math.max(...liveClaims)
    : Date.now() + 24 * 60 * 60 * 1000;
  const material: MotherSessionMaterial = {
    cookies: [
      { name: "accessToken", value: accessToken, domain: panelHost, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" },
      ...(refreshToken ? [{ name: "refreshToken", value: refreshToken, domain: panelHost, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" as const }] : []),
    ],
    localStorage: {
      accessToken,
      token: token ?? accessToken,
      ...(refreshToken ? { refreshToken } : {}),
      __malak_connect: JSON.stringify({ phone, connectedAt: new Date().toISOString() }),
    },
    token: accessToken,
    obtainedAt: Date.now(),
    expiresAt: horizonMs,
    via: "rest-login",
  };
  const stored = await storeMotherSession(db, dept.key, material);
  const d = new Date(horizonMs);
  const horizonFa = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  return { ok: stored, horizonIso: d.toISOString(), horizonFa };
}

/** نمای وضعیت اتصال یک دپارتمان برای کارت «توکن سامانه‌ها» */
export interface DeptTokenStatusView {
  key: string;
  fa: string;
  /** متصل (توکن فعال) | منقضی (قابل تمدید/نیاز به اتصال مجدد) | متصل نیست */
  state: "connected" | "expired" | "disconnected";
  hasRefreshToken: boolean;
  /** افق زنجیرهٔ تمدید (ISO) */
  horizonIso: string | null;
  obtainedAtIso: string | null;
  via: string | null;
}

/**
 * کلید ریست مالک (گام اول DIR-USER-SCOPE-EXTRACTION): پاک‌سازی سشن مادر خزانهٔ
 * یک دپارتمان «فقط با فرمان صریح مالک» تا در صورت تمایل با «موبایل + کد پیامکی»
 * ثبت مجدد کند. حذف به هیچ حدس سیستمی ربط ندارد (قانون عدم‌پاک‌سازی مخرب)؛
 * کش درون‌فرایندی موتور کشف نیز صادقانه تهی می‌شود.
 */
export async function resetDeptConnection(deptKey: string): Promise<{ ok: boolean; message: string }> {
  const dept = getJahatDepartment(deptKey);
  if (!dept) return { ok: false, message: "دپارتمان شناخته نشد." };
  const db = defaultDb as unknown as PrismaClient;
  const { clearMotherSession } = await import("./session-vault");
  const { clearJahatSession } = await import("./owner-discovery");
  await clearMotherSession(db, deptKey);
  clearJahatSession(deptKey);
  return { ok: true, message: `اتصال ${dept.fa} ریست شد — برای ثبت مجدد، «دریافت کد پیامکی» را بزنید.` };
}

/** وضعیت اتصال هر سه دپارتمان جهات — برای GET /api/settings/system-tokens */
export async function readDeptTokenStatuses(): Promise<DeptTokenStatusView[]> {
  const db = defaultDb as unknown as PrismaClient;
  const out: DeptTokenStatusView[] = [];
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
    const dept = getJahatDepartment(key)!;
    const s = await readMotherSession(db, key).catch(() => null);
    if (!s) {
      out.push({ key, fa: dept.fa, state: "disconnected", hasRefreshToken: false, horizonIso: null, obtainedAtIso: null, via: null });
      continue;
    }
    const hasRefresh = Boolean(s.localStorage?.refreshToken ?? s.cookies?.some((c) => c.name === "refreshToken"));
    const accessAlive = s.token ? ((jwtExpMs(s.token) ?? 0) > Date.now()) : false;
    // گام اول (پایداری): افق = واقعیتِ خود توکن‌ها — انقضای refreshToken زنده یا
    // انقضای accessToken (توکن بدون زنجیرهٔ تمدید هم تا مرگ خودش «متصل» است)
    const effectiveHorizon = vaultEffectiveHorizonMs(s);
    const chainAlive = effectiveHorizon > Date.now();
    const horizonIso = chainAlive ? new Date(Math.max(effectiveHorizon, Date.now())).toISOString() : null;
    // DIR-TOKEN-STABLE-001 (گام چهارم مالک — «توکن‌ها در تنظیمات ناپایدار بودند»):
    // پیش از این: انقضای عمرِ کوتاهِ accessToken (دقایقی) کارت را به «منقضی»
    // می‌انداخت در حالی که زنجیرهٔ تمدید (refreshToken تا ~۳۰ روز) زنده است و
    // چرخهٔ تمدید خودکار هر گره توکن تازه می‌سازد — کارت بیشتر وقت‌ها «منقضی»
    // می‌بود = حس «ناپایداری/به‌سختی اتصال». حال: زنجیرهٔ تمدید زنده = متصل
    // (توکن دسترسی به‌صورت خودکار تازه می‌شود)؛ «منقضی» فقط وقتی زنجیرهٔ
    // تمدید و accessToken هر دو واقعاً مرده باشند (صداقت — قانون ۱۶).
    const state: DeptTokenStatusView["state"] = chainAlive || accessAlive ? "connected" : "expired";
    out.push({
      key,
      fa: dept.fa,
      state,
      hasRefreshToken: hasRefresh,
      horizonIso,
      obtainedAtIso: new Date(s.obtainedAt).toISOString(),
      via: s.via,
    });
  }
  return out;
}

/** وضعیت آخرین کشف یک دپارتمان (SyncJobState) — شفافیت کارت «توکن سامانه‌ها» */
export interface DeptDiscoveryStateView {
  state: string | null;
  detail: string | null;
  updatedAt: string | null;
}

export async function readDeptDiscoveryState(key: string): Promise<DeptDiscoveryStateView> {
  try {
    const jobs = new JobStateService(defaultDb as never);
    const st = await jobs.get(discoveryJobId(key));
    const stats = (st?.detail as { stats?: DiscoveryStageStats } | null)?.stats ?? null;
    return { state: stats?.state ?? null, detail: stats?.detail ?? null, updatedAt: st?.updatedAt ?? null };
  } catch {
    return { state: null, detail: null, updatedAt: null };
  }
}

/** وضعیت سشن مادر گرهٔ ملک تبریز (ARM/PM) — برای همان کارت */
export async function readTabrizMotherStatus(): Promise<MotherSessionStatusView | null> {
  try {
    const rows = await readMotherSessionStatus(defaultDb as never, ["tabriz"]);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}
