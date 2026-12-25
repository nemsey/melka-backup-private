/**
 * دروازهٔ یکپارچه‌سازی هوشمند — DIR-SYNERGY-MASTER (حکم شورا ۱۴۰۵/۰۹/۳۱)
 * + DIR-MASTER-TOUCH (گام نهایی یکپارچه‌سازی — ۱۴۰۵/۱۰/۰۱)
 * + DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (ارکستراتور سشن حاکمیتی — ۱۴۰۵/۱۰/۰۳)
 * ---------------------------------------------------------------------------
 * معماری «تزریق سشن مادر» (Mother Session Injection — بند ۲ حکم):
 *   · خزانه سشن مادر (session-vault.ts): سشن مرورگر مالک (Cookies + LocalStorage)
 *     هر دپارتمان AES-256-GCM ذخیره می‌شود — نه رمز عبور؛
 *   · مسیر نخست چرخهٔ سشن = تزریق سشن خزانه به Context مرورگر
 *     (jahatHeadlessWithMotherSession — بدون تایپ رمز)؛ منقضی/ردشده = پاک‌سازی
 *     خودکار خزانه + بوت‌استرپ دوباره؛
 *   · بوت‌استرپ خودکار: نخستین ورود موفق مرورگری (اعتبارنامهٔ env) سشن کامل
 *     (کوکی + localStorage + توکن) را خودکار در خزانه ذخیره می‌کند — از آن پس
 *     Worker فقط خزانه را می‌گشاید و سشن را تزریق می‌کند (صفر فرم، صفر تایپ رمز).
 *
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
// DIR-KSH-RLM-MASTER-001 — تبدیل امن رشتهای قیمت فارسی/لاتین (minTotalPrice و…) در نگاشت درخواست
import { toNum } from "./mappers";
import type { HeadlessCapture } from "./headless-jahat";
// DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — خزانه سشن مادر (The Session Vault):
// سشن مرورگر مالک (Cookies + LocalStorage) — AES-256-GCM — به‌جای رمز عبور.
import {
  readMotherSession,
  storeMotherSession,
  readMotherSessionStatus,
  vaultEffectiveHorizonMs,
  type MotherSessionStatusView,
} from "./session-vault";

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
  /** منبع نشست: REST · مرورگر headless · توکن env · تزریق سشن مادر خزانه */
  via: "login" | "headless" | "env-token" | "vault-session";
  /**
   * DIR-TOKEN-EXTRACT-001 — خاستگاه پلتفرم: وقتی سشن خزانه از «پلتفرم مادر»
   * (مثل app.jahatcrm.ir) آمده نه سایت خود دپارتمان، همهٔ فراخوانی‌های REST
   * باید روی همان خاستگاه بروند (اندپوینت‌های همان پلتفرم معتبرند).
   */
  apiBaseOverride?: string | null;
}

/** TTL پیش‌فرض نشست (ms) — محافظتی؛ ۴۰۱/۴۰۳ قبل از آن هم ورود مجدد می‌آورد */
const SESSION_TTL_MS = 50 * 60 * 1000;

/** حافظهٔ درون-فرایندی نشست‌ها (per process) */
const sessionCache = new Map<string, JahatSession>();

/** نقشهٔ اندپوینت‌های ورود (عین Swagger کشف‌شده)
 *  DIR-DEPT-OWNER-DEEP-001 — v1 آذرملک هم مسیر REST دارد (کشف باندل JS سایت:
 *  client/iam/auth/login با {phoneNumber, password}) — شکل بدنه با پروب زندهٔ
 *  ۴۰۰ «body must have required property 'phoneNumber'» تایید شد. */
const LOGIN_ROUTES = {
  /** v2 (کلانشهر/رویال‌ملک) — POST با JSON { phoneNumber, password } */
  v2: "/api/v1/user/login",
  /** v1 (آذرملک) — POST با JSON { phoneNumber, password } */
  v1: "/api/v1/client/iam/auth/login",
} as const;

/** پاک‌سازی نشست منقضی/ردشده */
export function clearJahatSession(key: string): void {
  sessionCache.delete(key);
  headlessCaptureCache.delete(key);
}

/* ═══════ DIR-TOKEN-EXTRACT-001 — زنجیرهٔ توکن خزانه (Vault Token Chain) ═══════
 * کشف زندهٔ ۱۴۰۵/۰۹/۲۵ (تحلیل باندل JS پنل‌ها + پروب زندهٔ REST):
 *   · توکن‌های خزانه (سشن مادر) مستقیماً روی REST کار می‌کنند — بدون مرورگر؛
 *   · هر دو لهجه (v2 کلانشهر/رویال‌ملک · v1 آذرملک) زنجیرهٔ تمدید یکسان دارند:
 *     POST {apiBase}{auth.refresh} با بدنهٔ {refresh_token} → {accessToken, refreshToken}
 *     (شواهد: باندل panel.kalanshahr.com + azarmelk.com — هر دو این مسیر را صدا می‌زنند؛
 *      پروب زندهٔ امروز: HTTP 201 «توکن جدید با موفقیت ایجاد شد» روی app.jahatcrm.ir)؛
 *   · عمر access توکن کوتاه (~۱۵ دقیقه) اما refreshToken ~۳۰ روز است — زنجیرهٔ
 *     خودتمدیدشونده تا افق refreshToken، سشن را زنده نگه می‌دارد؛
 *   · مرورگرِ سشن‌تزریق فقط برای سشن‌های کوکی‌محورِ بدون توکن می‌ماند و دیگر
 *     هرگز با حدس هیوریستی خزانه را پاک نمی‌کند (پاک‌سازی فقط با ردِّ صریح REST). */

/** انقضای JWT (epoch ms) — بدون اعتبارسنجی امضا؛ فقط برای تصمیم عمر/تمدید */
function jwtExpMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")) as { exp?: unknown };
    return typeof claims.exp === "number" ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** refreshToken خزانه — localStorage/کوکی (نام رسمی عین باندل پنل‌ها) */
function vaultRefreshToken(material: { localStorage: Record<string, string>; cookies: { name: string; value: string }[] }): string | null {
  const ls = material.localStorage?.refreshToken;
  if (typeof ls === "string" && ls.trim() !== "") return ls.trim();
  const ck = material.cookies?.find((c) => c.name === "refreshToken")?.value;
  if (typeof ck === "string" && ck.trim() !== "") return ck.trim();
  return null;
}

/**
 * خاستگاه پلتفرم سشن (Platform Origin) — DIR-TOKEN-EXTRACT-001:
 * سشن خزانه اگر کوکی‌هایش روی دامنهٔ پلتفرم مادر (مثل app.jahatcrm.ir) باشد،
 * نشستِ سازمان روی پلتفرم است نه سایت خود دپارتمان؛ آنگاه:
 *   · تمدید توکن باید روی همان پلتفرم باشد (مسیر v2 پلتفرم — شاهد زنده: ۲۰۱)
 *   · همهٔ پروب‌ها باید روی همان خاستگاه بروند (اندپوینت‌های آن پلتفرم)
 */
function platformOriginBase(
  dept: JahatDepartment,
  stored: { cookies: { name: string; domain: string }[] },
): string | null {
  const deptHosts = new Set(
    [dept.apiBase, dept.website, dept.panelWebsite]
      .filter((u): u is string => typeof u === "string")
      .map((u) => {
        try {
          return new URL(u).hostname;
        } catch {
          return "";
        }
      })
      .filter(Boolean),
  );
  const host =
    stored.cookies.find((c) => c.name === "accessToken")?.domain ??
    stored.cookies.find((c) => c.name === "refreshToken")?.domain ??
    stored.cookies[0]?.domain ??
    null;
  if (!host || deptHosts.has(host)) return null;
  return `https://${host}`;
}

/**
 * چرخش توکن خزانه با refreshToken (Refresh Chain — DIR-TOKEN-EXTRACT-001):
 * ۱) مسیر رسمی دپارتمان روی apiBase خودش؛
 * ۲) اگر سشن خاستگاه پلتفرمی دارد، مسیر v2 همان پلتفرم
 *    (شاهد زنده: POST app.jahatcrm.ir/api/v1/user/requestNewAccessTokenWithRefreshToken
 *     با بدنهٔ {refresh_token} → ۲۰۱ «توکن جدید با موفقیت ایجاد شد»).
 * شکست = null صادقانه (بدون جعل)؛ Worker متوقف نمی‌شود (قانون ۱۸).
 *
 * نسخهٔ «همه‌چیز-در-یک» با بازگشت به خزانه — مصرف‌کنندهٔ رسمی:
 * چرخهٔ کشف (vaultDirectSession) و چرخهٔ تمدید (session-renewal).
 */
export async function refreshVaultSessionTokens(
  dbParam: PrismaClient | null,
  deptKey: string,
): Promise<{ accessToken: string; refreshToken: string; expiresAt: number } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  if (!dept) return null;
  const stored = await readMotherSession(db, deptKey).catch(() => null);
  if (!stored) return null;
  const rotated = await vaultDirectSession(db, dept);
  if (!rotated) return null; // نه توکن معتبر، نه زنجیرهٔ تمدید — صداقت
  // زنجیرهٔ تمدید چرخید → refreshToken تازه از خزانهٔ به‌روزشده خوانده می‌شود
  if (rotated.rotated) {
    const fresh = await readMotherSession(db, deptKey).catch(() => null);
    const rt = fresh ? vaultRefreshToken(fresh) : null;
    return { accessToken: rotated.session.accessToken, refreshToken: rt ?? "", expiresAt: rotated.session.expiresAt };
  }
  // توکن موجود همچنان معتبر است (چرخش لازم نبود) — همان زوج خزانه صادقانه
  return { accessToken: rotated.session.accessToken, refreshToken: vaultRefreshToken(stored) ?? "", expiresAt: rotated.session.expiresAt };
}

async function refreshVaultTokens(
  dept: JahatDepartment,
  material: { cookies: import("./session-vault").MotherSessionCookie[]; localStorage: Record<string, string>; token: string | null; via: "owner-bootstrap" | "headless-login" | "rest-login" },
): Promise<{ accessToken: string; refreshToken: string; horizonMs: number } | null> {
  const refreshToken = vaultRefreshToken(material);
  if (!refreshToken || !dept.auth) return null;
  const platformBase = platformOriginBase(dept, material);
  const targets = platformBase && platformBase !== dept.apiBase
    ? [
        { base: dept.apiBase, route: dept.auth.refresh },
        { base: platformBase, route: "/api/v1/user/requestNewAccessTokenWithRefreshToken" },
      ]
    : [{ base: dept.apiBase, route: dept.auth.refresh }];
  for (const t of targets) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(`${t.base}${t.route}`, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) continue; // این خاستگاه نپذیرفت — خاستگاه بعدی
      const env = (await res.json()) as { data?: { accessToken?: string; refreshToken?: string }; accessToken?: string; refreshToken?: string };
      const accessToken = env?.data?.accessToken ?? env?.accessToken ?? null;
      const nextRefresh = env?.data?.refreshToken ?? env?.refreshToken ?? null;
      if (!accessToken || !nextRefresh) continue;
      return {
        accessToken: String(accessToken),
        refreshToken: String(nextRefresh),
        horizonMs: jwtExpMs(String(nextRefresh)) ?? Date.now() + SESSION_TTL_MS,
      };
    } catch {
      // این خاستگاه در دسترس نبود — خاستگاه بعدی
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * نوع هدر احراز بر اساس خودِ توکن — DIR-USER-SCOPE-EXTRACTION فاز ۵ (شاهد زنده):
 * IAM تازهٔ آذرملک توکنِ سه‌بخشیِ JWT می‌دهد که فقط با «Authorization: Bearer» پذیرفته
 * می‌شود (raw همان ۴۰۱ «Invalid token» می‌دهد — ریشهٔ مرگ کشف آذرملک تا امروز)؛
 * لهجهٔ v1 خام قدیمی همچنان raw-authorization. ملاک = شکل توکن، نه لهجهٔ دپارتمان.
 */
function vaultAuthKind(dept: JahatDepartment, token: string | null | undefined): JahatSession["authKind"] {
  if (typeof token === "string" && token !== "" && token.split(".").length === 3) return "bearer";
  return dept.dialect === "v2-public" ? "bearer" : "raw-authorization";
}

/** توکن پیش‌احراز؟ (JWT بدون ادعای هویت — فقط phoneNumber) — شاهد زندهٔ فاز ۱/۲:
 * ورود OTP کلانشهر/رویال‌ملک توکنِ بدون userId/accessPerms می‌دهد؛ سامانه چنین توکنی را
 * در مسیرهای امنیتی ۴۰۱ می‌کند (نقشی است نه انقضا — اتصال مجدد همان توکن را می‌دهد). */
function isIdentityLessJwt(token: string | null | undefined): boolean {
  if (typeof token !== "string" || token.split(".").length !== 3) return false;
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString("utf8")) as Record<string, unknown>;
    return claims.userId === undefined && claims.sub === undefined && claims.id === undefined;
  } catch {
    return false;
  }
}

/**
 * مسیر صفر — توکن خزانه → نشست مستقیم REST (بدون مرورگر):
 *   · توکن معتبر → نشست فوری؛
 *   · توکن منقضی + refreshToken زنده → چرخش → توکن تازه (خزانه هم تازه می‌شود)؛
 *   · هیچ‌کدام → null (مسیرهای بعدی: تزریق مرورگر / env / REST).
 */
async function vaultDirectSession(
  db: PrismaClient,
  dept: JahatDepartment,
): Promise<{ session: JahatSession; rotated: boolean } | null> {
  const stored = await readMotherSession(db, dept.key);
  if (!stored) return null;
  // گام اول DIR-USER-SCOPE-EXTRACTION (پایداری توکن‌ها): دروازهٔ حیات = ادعای
  // انقضای خودِ توکن‌ها (JWT) نه قفل قدیمی ردیف — شاهد زندهٔ ریشه: کلانشهر/
  // رویال‌ملک refreshToken نمی‌دهند و قفل ۵۰دقیقه‌ای، توکنِ تا ۳ روز زنده را
  // می‌کشت (کارت مالک به چرخهٔ بی‌پایان «اتصال مجدد» می‌افتاد).
  const effectiveHorizon = vaultEffectiveHorizonMs(stored);
  const accessExp = stored.token ? jwtExpMs(stored.token) : null;
  const accessAlive = accessExp !== null && accessExp > Date.now() + 30_000;
  if (!accessAlive && effectiveHorizon <= Date.now() + 30_000 && stored.expiresAt <= Date.now()) return null;
  // خودترمیمی ردیف خزانه (بدون تغییر بار رمزنگاری‌شده): قفل قدیمی ردیف به افق
  // واقعی توکن تازه می‌شود — سشن‌های ثبت‌شدهٔ پیشین (مثل کلانشهر ۰۹:۲۱ امروز)
  // بدون اتصال مجددِ مالک شفا می‌یابند (قانون دادهٔ مقدس: صفر حذف، فقط تمدید).
  if (effectiveHorizon > stored.expiresAt + 60_000) {
    await db.departmentSession
      .update({ where: { department: dept.key }, data: { expiresAt: new Date(effectiveHorizon) } })
      .catch(() => undefined);
    stored.expiresAt = effectiveHorizon;
  }
  // DIR-TOKEN-EXTRACT-001 — خاستگاه پلتفرم: سشن سازمانی روی پلتفرم مادر (app.jahatcrm.ir)
  const platformBase = platformOriginBase(dept, stored);
  // سشن پلتفرمی = لهجهٔ v2 پلتفرم (Authorization: Bearer)؛ سهم دپارتمان = لهجهٔ خودش
  // DIR-USER-SCOPE-EXTRACTION فاز ۵: JWT سه‌بخشی = Bearer — لهجه نه، خودِ توکن ملاک است
  const authKind: JahatSession["authKind"] = platformBase || vaultAuthKind(dept, stored.token) === "bearer" ? "bearer" : "raw-authorization";
  if (process.env.JAHAT_DEBUG) console.error(`[vault-debug] ${dept.key} direct? accessAlive=${accessAlive} accessExp=${accessExp ? new Date(accessExp).toISOString() : "none"} horizon=${new Date(effectiveHorizon).toISOString()}`);
  if (stored.token && accessAlive) {
    return {
      session: {
        accessToken: stored.token,
        authKind,
        cookie: stored.cookies.length > 0 ? stored.cookies.map((c) => `${c.name}=${c.value}`).join("; ") : null,
        obtainedAt: Date.now(),
        expiresAt: accessExp as number,
        via: "vault-session",
        apiBaseOverride: platformBase,
      },
      rotated: false,
    };
  }
  // access منقضی/نزدیک انقضا → چرخش با refreshToken (زنجیرهٔ خودتمدیدشونده)
  const refreshed = await refreshVaultTokens(dept, stored);
  if (!refreshed) return null;
  const cookieHost = platformBase ? new URL(platformBase).hostname : new URL(dept.panelWebsite ?? dept.website).hostname;
  const material = {
    cookies: [
      { name: "accessToken", value: refreshed.accessToken, domain: cookieHost, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" as const },
      { name: "refreshToken", value: refreshed.refreshToken, domain: cookieHost, path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" as const },
    ],
    localStorage: { ...(stored.localStorage ?? {}), accessToken: refreshed.accessToken, token: refreshed.accessToken, refreshToken: refreshed.refreshToken },
    token: refreshed.accessToken,
    via: "rest-login" as const,
  };
  await storeMotherSession(db, dept.key, { ...material, obtainedAt: Date.now(), expiresAt: refreshed.horizonMs }).catch(() => undefined);
  return {
    session: {
      accessToken: refreshed.accessToken,
      authKind,
      cookie: material.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
      obtainedAt: Date.now(),
      expiresAt: refreshed.horizonMs,
      via: "vault-session",
      apiBaseOverride: platformBase,
    },
    rotated: true,
  };
}

/** دادهٔ شکارشدهٔ موتور مرورگری هر دپارتمان (Network Interception/DOM) —
 *  DIR-MASTER-TOUCH: با نشست headless ذخیره و در همان چرخهٔ کشف ثبت می‌شود */
const headlessCaptureCache = new Map<string, HeadlessCapture>();

/** ورود خودکار یک دپارتمان — سشن مادر خزانه (تزریق) · توکن/REST · مرورگر (بوت‌استرپ) */
async function loginJahatDepartment(
  dept: JahatDepartment,
  dbParam: PrismaClient | null,
): Promise<
  { ok: true; session: JahatSession } | { ok: false; state: "auth_required" | "auth_failed" | "headless_unavailable"; detail: string }
> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;

  // ── صفر) DIR-TOKEN-EXTRACT-001 — توکن خزانه → نشست مستقیم REST (بدون مرورگر):
  //     سریع‌ترین مسیر؛ مرورگر فقط برای سشن‌های کوکی‌محورِ بدون توکن می‌آید؛
  //     خزانه هرگز با حدس مرورگری پاک نمی‌شود (پاک‌سازی فقط با ردِّ صریح REST). ──
  const direct = await vaultDirectSession(db, dept);
  if (direct) {
    return { ok: true, session: direct.session };
  }

  // ── الف) سشن مادر خزانه (Mother Session Injection — DIR-MASTER-ECOSYSTEM-ORCHESTRATOR) ──
  //   سشن مرورگر مالک (Cookies + LocalStorage) مستقیماً به Context تزریق می‌شود —
  //   بدون تایپ رمز؛ داده از Network Interception شکار می‌شود. مسیر نخست و حاکم.
  //   گام اول (پایداری): دروازهٔ حیات = ادعای توکن‌ها (JWT) نه قفل قدیمی ردیف.
  const stored = await readMotherSession(db, dept.key);
  if (stored && (stored.expiresAt > Date.now() || vaultEffectiveHorizonMs(stored) > Date.now())) {
    const { jahatHeadlessWithMotherSession } = await import("./headless-jahat");
    const browse = await jahatHeadlessWithMotherSession(dept, stored);
    if (browse.ok) {
      // سشن تازه (چرخش کوکی/توکن) به خزانه بازمی‌گردد — تزریق بعدی خودکار می‌ماند
      void storeMotherSession(db, dept.key, browse.refreshed).catch(() => undefined);
      if (browse.captured.ownerRows.length > 0 || browse.captured.requestRows.length > 0) {
        headlessCaptureCache.set(dept.key, browse.captured);
      }
      const token = browse.refreshed.token ?? "";
      const cookieHeader =
        browse.refreshed.cookies.length > 0
          ? browse.refreshed.cookies.map((c) => `${c.name}=${c.value}`).join("; ")
          : null;
      const session: JahatSession = {
        accessToken: token,
        authKind: token ? vaultAuthKind(dept, token) : "cookie",
        cookie: cookieHeader,
        obtainedAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
        via: "vault-session",
      };
      return { ok: true, session };
    }
    // صداقت (قانون ۱۶) — DIR-TOKEN-EXTRACT-001: حدس هیوریستی مرورگر («ردشدگی») دیگر
    // خزانه را پاک نمی‌کند (شاهد: سشن کلانشهر با JWT معتبرِ تا ۳۰ روز، با یک قضاوت
    // اشتباه مرورگر پاک شده بود). پاک‌سازی خزانه فقط با ردِّ صریح REST/انقضای واقعی
    // رخ می‌دهد؛ وضعیت منقضی صادقانه در UI «حساب مالک» دیده می‌شود.
    // headless_unavailable / session_expired / session_invalid → ادامه به مسیرهای بعدی (Worker متوقف نمی‌شود)
  }

  const cred = readDeptCredentials(dept.key);

  // ── ب) توکن آمادهٔ خزانه env → نشست بی‌ورود (سریع‌ترین مسیر REST) ──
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

  // ── ج) بدون اعتبارنامه و بدون سشن مادر = صادقانه auth_required (قانون ۱۶ — صفر جعل) ──
  // DIR-TRUST-CHARTER-001 (اقدام ۴): مجوز شورا (owner_shareholder_council_member) در
  // رجیستری ثبت است؛ همهٔ مسیرهای بدون-اعتبارنامه (کاتالوگ عمومی M1/M4 در sync.ts و
  // آینه/آرشیو) همچنان در چرخهٔ خود فعال‌اند. دادهٔ ستون‌های مالک/متقاضی این
  // دپارتمان پشتِ ورود سامانهٔ مبدأ است — واقعیت فنی مبدأ، نه سیاست مجوز.
  if (!cred.phone || !cred.password) {
    return {
      ok: false,
      state: "auth_required",
      detail:
        "اعتبارنامهٔ دپارتمان در خزانه (env) ثبت نشده و سشن مادر نیز در خزانه سشن نیست. چارتر حاکمیتی ملکا (DIR-TRUST-CHARTER-001) ثبت است — کاتالوگ عمومی M1/M4 و آینهٔ این دپارتمان در چرخهٔ خود بدون وقفه فعال‌اند؛ کلید فنی ستون‌های مالک/متقاضی، ورودِ خود سامانهٔ مبدأ است (موبایل/رمز یا توکن پنل: MELK_DEPT_*)؛ نخستین ورود موفق، سشن مادر را خودکار در خزانه ذخیره می‌کند و از آن پس چرخهٔ پس‌زمینه فقط سشن را «تزریق» می‌کند",
    };
  }

  // ── د) v2 (کلانشهر/رویال‌ملک) — ورود REST استاندارد؛ اگر رد شد،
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

  // ── د-ب) DIR-DEPT-OWNER-DEEP-001 — ورود REST لهجهٔ v1 (آذرملک · کشف زندهٔ باندل):
  //        POST /api/v1/client/iam/auth/login {phoneNumber, password} → توکن خام ──
  if (dept.dialect === "v1-client") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(`${dept.apiBase}${LOGIN_ROUTES.v1}`, {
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
            authKind: "raw-authorization",
            cookie: res.headers.get("set-cookie"),
            obtainedAt: Date.now(),
            expiresAt: Date.now() + SESSION_TTL_MS,
            via: "login",
          };
          return { ok: true, session };
        }
      }
      // ورود REST v1 رد شد (مثلاً OTP-محور) → مسیر مرورگری ایزوله ادامه می‌دهد
    } catch {
      // خطای شبکهٔ REST v1 → مسیر مرورگری
    } finally {
      clearTimeout(timer);
    }
  }

  // ── هـ) موتور مرورگری ایزوله — بوت‌استرپ سشن مادر (برای هر سه دپارتمان):
  //        نخستین ورود موفق، سشن کامل (کوکی + localStorage + توکن) را «خودکار»
  //        در خزانه سشن مادر ذخیره می‌کند — از آن پس مسیر الف (تزریق) حاکم است ──
  const { jahatHeadlessLogin } = await import("./headless-jahat");
  const headless = await jahatHeadlessLogin(dept, cred.phone, cred.password);
  if (headless.ok) {
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — بوت‌استرپ خودکار خزانه سشن مادر
    void storeMotherSession(db, dept.key, headless.session).catch(() => undefined);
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

/** نشست معتبر دپارتمان (کش‌شده) — منقضی/غایب = ورود مجدد (تزریق سشن مادر → REST/env) */
async function getSession(
  dept: JahatDepartment,
  dbParam: PrismaClient | null = null,
): Promise<
  { ok: true; session: JahatSession } | { ok: false; state: string; detail: string }
> {
  const cached = sessionCache.get(dept.key);
  if (cached && cached.expiresAt > Date.now()) return { ok: true, session: cached };
  const login = await loginJahatDepartment(dept, dbParam);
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
    readonly state: "auth_required" | "auth_failed" | "http" | "network" | "subscription_required" | "role_limited",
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
    // DIR-KSH-RLM-MASTER-001 (گام سوم مالک — اولاً «اتصال پایدار و بی‌عیب»):
    // خاستگاه سشن (مثل app.jahatcrm.ir پلتفرم مادر) اگر در دسترس نبود، همان
    // مسیر روی apiBase خود دپارتمان می‌آید — هر دو خاستگاه پلتفرم‌اند و همین
    // اندپوینت‌ها را سرو می‌کنند (شاهد زندهٔ امروز: هر سه اندپوینت شاهکار AZM
    // روی api.azarmelk.com هم ۲۰۰ می‌دهند؛ خاستگاه پلتفرم از این egress در
    // دسترس نیست). بدون این سقوط، قطعیِ یک خاستگاه = مرگ کل چرخهٔ کشف.
    const bases = [sess.session.apiBaseOverride ?? dept.apiBase];
    if (sess.session.apiBaseOverride && sess.session.apiBaseOverride !== dept.apiBase) bases.push(dept.apiBase);
    let lastNetErr: unknown = null;
    for (const base of bases) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000);
      try {
        const res = await fetch(`${base}${path}${qs}`, {
          signal: controller.signal,
          cache: "no-store",
          headers: authHeaders(sess.session, opts.kind ?? "api"),
        });
        if (process.env.JAHAT_DEBUG) console.error(`[jahat-debug] ${base}${path} → ${res.status} · via=${sess.session.via} · kind=${opts.kind ?? "api"} · authKind=${sess.session.authKind} · tokenExp=${new Date(sess.session.expiresAt).toISOString()}`);
        if (res.ok) return (await res.json()) as unknown;
        // DIR-TOKEN-EXTRACT-001 — ۴۰۲ = دیوار اشتراک (TENANT_SUSPENDED): احراز درست است،
        // داده پشت پرداخت قفل شده — صداقت کامل با وضعیت اختصاصی و اقدام‌پذیر
        if (res.status === 402) {
          let faMessage = "";
          try {
            const j = (await res.clone().json().catch(() => null)) as { message?: string; code?: string } | null;
            faMessage = j?.message ?? "";
          } catch { /* بدنهٔ غیرJSON */ }
          throw new DiscoveryApiError(
            402,
            "subscription_required",
            faMessage || `${dept.fa}: اشتراک سامانه به پایان رسیده است (HTTP 402) — برای استخراج داده، اشتراک سامانهٔ مربوطه باید تمدید شود`,
          );
        }
        throw new DiscoveryApiError(res.status, "http", `${dept.key} ${path}: HTTP ${res.status}`);
      } catch (err) {
        if (err instanceof DiscoveryApiError) throw err;
        lastNetErr = err; // خطای شبکه — خاستگاه بعدی (اگر بود) آزموده می‌شود
      } finally {
        clearTimeout(timer);
      }
    }
    throw new DiscoveryApiError(0, "network", `${dept.key} ${path}: ${lastNetErr instanceof Error ? lastNetErr.message : "شبکه"}`);
  };

  try {
    return await attempt();
  } catch (err) {
    // ── DIR-USER-SCOPE-EXTRACTION — تفکیک صادقانهٔ ۴۰۳ از ۴۰۱ (قانون ۱۶): ──
    //   · ۴۰۳ = توکن معتبر است اما نقشِ حساب (کاربر عادی) به این اندپوینت دسترسی
    //     ندارد → role_limited — اتصال مجدد کمکی نمی‌کند؛ کارت مالک نباید «منقضی»
    //     جا بزند. راه‌حل نهایی: حساب مشاور/مدیر همان سامانه.
    //   · ۴۰۱/۴۰۰ = توکن کهنه/ردشده → چرخش نشست (Refresh Token منطق فاز ۱/۱) →
    //     یک تلاش مجدد.
    if (err instanceof DiscoveryApiError && err.status === 403) {
      throw new DiscoveryApiError(
        403,
        "role_limited",
        `سطح دسترسی حساب ${dept.fa} برای این اندپوینت کافی نیست (HTTP 403 — توکن معتبر است؛ برای استخراج کامل، حساب مشاور/مدیر همان سامانه لازم است)`,
      );
    }
    if (err instanceof DiscoveryApiError && (err.status === 401 || err.status === 400)) {
      clearJahatSession(dept.key);
      try {
        return await attempt();
      } catch (retryErr) {
        // صداقت تخصصی (قانون ۱۶): توکن خزانه رد شد و اعتبارنامهٔ ورود (موبایل/رمز)
        // در خزانه نیست → auth_requiredِ دقیق، نه auth_failed مبهم
        if (retryErr instanceof DiscoveryApiError && (retryErr.status === 401 || retryErr.status === 400 || retryErr.status === 403)) {
          if (retryErr.status === 403) {
            throw new DiscoveryApiError(
              403,
              "role_limited",
              `سطح دسترسی حساب ${dept.fa} برای این اندپوینت کافی نیست (HTTP 403 — توکن معتبر است؛ برای استخراج کامل، حساب مشاور/مدیر همان سامانه لازم است)`,
            );
          }
          const cred = readDeptCredentials(dept.key);
          if (!cred.phone || !cred.password) {
            // DIR-USER-SCOPE-EXTRACTION — تفکیک صادقانهٔ توکن پیش‌احراز (قانون ۱۶):
            // توکن OTP کلانشهر/رویال‌ملک فقط phoneNumber دارد (بدون userId) — سامانه چنین
            // توکنی را ۴۰۱ می‌کند؛ این نقشی است نه انقضا: اتصال مجدد همان توکن را می‌دهد.
            const sess = sessionCache.get(dept.key);
            if (sess && isIdentityLessJwt(sess.accessToken)) {
              throw new DiscoveryApiError(
                0,
                "role_limited",
                `سطح حساب ${dept.fa} (کاربر عادی — توکن بدون نقش مشاور) برای رجیستری مالک/درخواست کافی نیست؛ اتصال مجدد همان توکن را می‌دهد — برای استخراج کامل، حساب مشاور همان سامانه لازم است`,
              );
            }
            throw new DiscoveryApiError(
              0,
              "auth_required",
              `توکن خزانهٔ ${dept.fa} رد شد (HTTP ${retryErr.status}) — سشن سامانه منقضی شده است؛ از بخش «حساب مالک» در تنظیمات با «موبایل + کد پیامکی» دوباره متصل کنید`,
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
 *  DIR-MASTER-TOUCH: مسیر رسمی حکم /api/v1/user/owner/getList نیز کاندید است
 *  DIR-DEPT-OWNER-DEEP-001 (کشف زندهٔ ۱۴۰۵/۰۹/۲۴): user/owner/getList روی هر دو
 *  سامانهٔ v2 (api.kalanshahr/royalmelk) موجود و تایید شد (پاسخ ۴۰۱ = مسیر زنده — پنل
 *  panel.<domain> همین مسیر را صدا می‌زند؛ باندل JS پنل شاهد) */
const OWNER_ENDPOINT_CANDIDATES_V2 = [
  "/api/v1/user/owner/getList",
  "/api/v1/account/estate/list",
  "/api/v1/account/estate/registry",
  "/api/v1/account/owner/list",
  "/api/v1/account/file/list",
  "/api/v1/account/estates",
] as const;

/** کاندیدهای رجیستری مالک لهجهٔ v1 (آذرملک) — DIR-DEPT-OWNER-DEEP-001
 * + DIR-USER-SCOPE-EXTRACTION فاز ۵ (کشف زندهٔ ۱۴۰۵/۰۹/۲۶ جاروب ۱۴۲ اندپوینت):
 *   · admin/owner/getEstateListById بدون userId = همهٔ آگهی‌ها با estateCode +
 *     owners[{firstName,lastName,phoneNumber}] — کامل‌ترین پیوند مالک→آگهی (۷٬۰۷۳ ردیف زنده)؛
 *   · client/dashboard/owner/getList = رجیستری مالک سطح کاربر (۵٬۰۷۵ ردیف — بدون پیوند آگهی)؛
 *   · admin/owner/getList = ۴۰۳ برای نقش USER → با تفکیک role_limited، کاندید بعدی می‌آید.
 * شاهد: توکن نقش USER آذرملک هر دوی این‌ها را با Authorization: Bearer می‌پذیرد. */
const OWNER_ENDPOINT_CANDIDATES_V1 = [
  "/api/v1/admin/owner/getEstateListById",
  "/api/v1/client/dashboard/owner/getList",
  "/api/v1/admin/owner/getList",
  "/api/v1/crm/customer/getCustomerAndOwnerList",
] as const;

/** کاندیدهای فهرست درخواست — v1 آذرملک مسیر شاهد-دار؛ v2 پس از ورود پروب زنده
 *  DIR-DEPT-OWNER-DEEP-001 (کشف زندهٔ پنل‌های v2): فهرست درخواست‌های مشتری پنل
 *  مدیریت = clientEstateRequest/getList (+ admin/getList) — مسیر رسمی پنل
 *  panel.kalanshahr/royalmelk (باندل JS شاهد؛ public/account/requests هم موجود است)
 *  DIR-KSH-RLM-MASTER-001 (گام سوم مالک — شاهکار AZM برای KSH/RLM · کشف زندهٔ
 *  ۱۴۰۵/۱۰/۰۲): استخر درخواست‌های ادعاپذیر «pending» و «atRisk» با توکن نقش USER
 *  پاسخ می‌دهد (۲۰۰) — شاهد زندهٔ رویال‌ملک: ۸۱ درخواست کامل با متقاضی + قیمت.
 *  ردیف‌ها {estateRequest:{…,user:{firstName,lastName,phoneNumber},minTotalPrice,
 *  maxTotalPrice,categories[]},otherActiveAdvisors} — نقشهٔ تودرتو در mapDiscoveredRequestRow باز می‌شود. */
const REQUEST_ENDPOINT_CANDIDATES_V2 = [
  "/api/v1/clientEstateRequest/pending", // نخست — استخر ادعاپذیر (در دسترس نقش USER)
  "/api/v1/clientEstateRequest/atRisk", // درخواست‌های در خطر — همان استخر برای مشاوران
  "/api/v1/clientEstateRequest/getList",
  "/api/v1/clientEstateRequest/admin/getList",
  "/api/v1/public/account/requests",
  "/api/v1/account/request/list",
  "/api/v1/account/requests",
  "/api/v1/account/request/getList",
  "/api/v1/public/request/list",
] as const;

/** کاندیدهای فهرست درخواست لهجهٔ v1 (آذرملک) — DIR-DEPT-OWNER-DEEP-001
 * + DIR-USER-SCOPE-EXTRACTION فاز ۵: admin/estate/getClientRequestList با توکن USER
 * زنده است (۲۲۷ درخواست با user:{firstName,lastName,phoneNumber} داخل هر ردیف)؛
 * getRequestList قدیمی ۴۰۳ می‌دهد (نقش مشاور) — کاندیدهای زنده نخست می‌آیند. */
const REQUEST_ENDPOINT_CANDIDATES_V1 = [
  "/api/v1/admin/estate/getClientRequestList",
  "/api/v1/client/dashboard/estate/getRequestList",
  "/api/v1/admin/estate/getRequestList",
  "/api/v1/crm/customer/getEstateRequestList",
] as const;

/** پروب زندهٔ یک مسیر: نخستین پاسخ‌گو (۲۰۰/۲۰۱) برگردانده می‌شود؛ ۴۰۴ = رد
 * DIR-USER-SCOPE-EXTRACTION — role_limited (۴۰۳) مثل ۴۰۴ کاندید بعدی را می‌آزماید
 * (کاندیدهای سطح کاربر شاید بپذیرند)؛ اما اگر «همهٔ» کاندیدها با نقش‌محدود
 * رد شدند، همان خطای صادقانه برمی‌گردد تا وضعیت نهایی دروغِ «اندپوینت یافت
 * نشد» نگوید (قانون ۱۶). */
async function probeFirstResponding(
  dept: JahatDepartment,
  paths: readonly string[],
  opts: { query?: Record<string, string | number>; kind?: "api" | "account" } = {},
): Promise<{ path: string; data: unknown } | null> {
  let lastRoleLimited: DiscoveryApiError | null = null;
  for (const p of paths) {
    try {
      const data = await authedGet(dept, p, { ...opts, timeoutMs: 15_000 });
      if (data !== null && data !== undefined) return { path: p, data };
    } catch (err) {
      if (err instanceof DiscoveryApiError && err.state === "role_limited") {
        lastRoleLimited = err; // کاندید بعدی — شاید اندپوینت سطح کاربر بپذیرد
        continue;
      }
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed" || err.state === "subscription_required")) throw err;
      // ۴۰۴/۴۰۰ این کاندید = ادامه با کاندید بعدی (کشف زنده)
    }
  }
  if (lastRoleLimited) throw lastRoleLimited; // همهٔ کاندیدها نقش‌محدود — صداقت کامل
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

/* ═══ DIR-M2-APPLICANT-GUARD-001 (گام دوم مالک — نکتهٔ مهم) ═══
 * گارد ضدسوگیری ستون متقاضی: «نام و موبایل کارشناس به اشتباه در ستون متقاضی
 * ثبت نشود» — هویت‌های M4 همان دپارتمان (نام+موبایل) به‌صورت کلید نرمال
 * («نام|موبایل») مقایسه می‌شوند. */
function normalizeGuardName(name: string): string {
  return name.replace(/[\u200c\s]+/g, " ").replace(/[ي]/g, "ی").replace(/[ك]/g, "ک").trim();
}
function normalizeGuardMobile(mobile: string): string {
  return mobile.replace(/\D/g, "").replace(/^(98|0098)/, "0");
}
export function buildExpertGuardKey(name: string, mobile: string): string {
  return `${normalizeGuardName(name)}|${normalizeGuardMobile(mobile)}`;
}
/** بارگیری هویت‌های کارشناسان یک دپارتمان از رجیستری M4 ملکا (ExpertProfile) */
export async function loadDeptExpertIdentities(dbParam: PrismaClient | null, tenantKey: string): Promise<Set<string>> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const guard = new Set<string>();
  try {
    const rows = await db.expertProfile.findMany({
      where: { tenantId: tenantKey, fullName: { not: null }, mobile: { not: null } },
      select: { fullName: true, mobile: true },
    });
    for (const r of rows) {
      if (r.fullName && r.mobile) guard.add(buildExpertGuardKey(r.fullName, r.mobile));
    }
  } catch {
    /* گارد خالی = بدون سوگیری شناخته‌شده — استخراج ادامه می‌کند (قانون ۱۸) */
  }
  return guard;
}

/* ═══════════════════════════ ۶) نگاشت ردیف‌های کشف‌شده → رکوردهای ملکا ═══════════════════════════ */

/** نام/موبایل مالک کشف‌شده برای یک آگهی (کلید = کد estateCode منبع) */
export interface DiscoveredOwnerInfo {
  estateCode: string;
  ownerName: string | null;
  ownerMobile: string | null;
  /** DIR-KSH-RLM-MASTER-001 (گام چهارم مالک) — آدرس کامل عین منبع (رجیستری v1:
   *  address کامل «منطقه،محله،کوچه/کوی» مثل «شهریار،تعاون اول شرقی ، نبش کوچه صادقی»؛
   *  سقوط به approximateAddress) — وصلهٔ غیرتهی روی ستون آدرس M1. */
  address?: string | null;
}

/** آیا مقدار شبیهٔ «کد آگهی» است؟ (کدهای آگهی عددی‌اند — id/UUID منبع هرگز جا نمی‌زنیم) */
function looksLikeEstateCode(v: unknown): boolean {
  const s = String(v ?? "").trim();
  return s !== "" && /^\d{1,10}$/.test(s);
}

/** کلیدهای آرایهٔ آگهی‌های تودرتوی رکورد مالک (رجیستری مالک v1/v2 — کشف زنده) */
const OWNER_ESTATE_ARRAY_KEYS = ["estates", "clientEstates", "ownerEstates", "estateCodes"] as const;

/**
 * تجزیهٔ دفاعی رجیستری مالک → جفت‌های کد/نام/موبایل — DIR-DEPT-OWNER-DEEP-001:
 * سه شکل ردیف پشتیبانی می‌شود (هر دو لهجه — دادهٔ عین منبع، صفر جعل):
 *   ۱. آگهی‌محور — {estateCode, owner|ownerName|…, phoneNumber|…} (پیوند مستقیم)
 *   ۲. مالک‌محور با آگهی‌های تودرتو — {fullName, phoneNumber, estates:[{estateCode}|کد]}
 *      (رجیستری مالک پنل v2: user/owner/getList · v1: admin/owner/getList)
 *   ۳. شکل getEstateList (v1) — {estateCode, owner:{fullName, phoneNumber}}
 * قانون ایمنی: کلید «id» منبع هرگز به‌عنوان کد آگهی جا نمی‌زنیم (id رکورد مالک
 * روی کد آگهیِ هم‌عددی تصادف می‌کند = وصلهٔ غلط؛ قانون دادهٔ مقدس).
 */
export function parseOwnerRegistryRows(rows: Record<string, unknown>[]): DiscoveredOwnerInfo[] {
  const out: DiscoveredOwnerInfo[] = [];
  // کلیدهای شیء-دار (owner/customer/requester/client/user) هر دو شاخهٔ نام و موبایل
  // را از دل خود شیء برمی‌دارند (firstName+lastName / phoneNumber) — دفاعی.
  const NAME_KEYS = ["ownerName", "customerName", "requesterName", "clientName", "owner", "customer", "requester", "client", "user"];
  const MOBILE_KEYS = ["ownerMobile", "customerMobile", "ownerPhone", "phoneNumber", "mobile", "phone", "owner", "customer", "requester", "client", "user"];
  /** DIR-DEPT-OWNER-DEEP-001 — هویت مالکِ رکورد مالک‌محور (رجیستری پنل):
   *  نام مستقیم ردیف (fullName/name) یا پیوند نام/نام‌خانوادگی — به دفاعی pickFullName اضافه می‌شود. */
  const rowOwnerName = (row: Record<string, unknown>): string | null => {
    const nested = pickFullName(row, NAME_KEYS);
    if (nested) return nested;
    const direct = [row.fullName, row.name].find((v) => typeof v === "string" && v.trim() !== "");
    if (typeof direct === "string") return direct.trim();
    const joined = [row.firstName ?? "", row.lastName ?? ""].map((v) => (typeof v === "string" ? v.trim() : "")).join(" ").trim();
    return joined !== "" ? joined : null;
  };
  for (const row of rows) {
    let ownerName = rowOwnerName(row);
    let ownerMobile = pickMobile(row, MOBILE_KEYS);
    // DIR-USER-SCOPE-EXTRACTION فاز ۵: آگهی‌محور با آرایهٔ مالکین — آذرملک
    // (admin/owner/getEstateListById): ردیف = {estateCode, owners:[{firstName,
    // lastName, phoneNumber}]} — اولین مالک آرایه، مالک اصلی آگهی است.
    for (const arrKey of ["owners", "customers"] as const) {
      const arr = row[arrKey];
      if (!Array.isArray(arr) || arr.length === 0 || !arr[0] || typeof arr[0] !== "object") continue;
      const o = arr[0] as Record<string, unknown>;
      const joined = [o.firstName ?? o.name ?? o.fullName ?? "", o.lastName ?? ""].map((v) => (typeof v === "string" ? v.trim() : "")).join(" ").trim();
      if (joined !== "") ownerName = joined;
      const mob = normalizeIranMobile(o.phoneNumber ?? o.mobile ?? o.phone);
      if (mob) ownerMobile = mob;
      break;
    }
    if (!ownerName && !ownerMobile) continue;
    // DIR-KSH-RLM-MASTER-001 (گام چهارم مالک) — آدرس کامل ردیف رجیستری (v1):
    // address عین منبع (کامل‌ترین — کوچه/کوی) و در نبودش approximateAddress.
    const address =
      (typeof row.address === "string" && row.address.trim() !== "" ? row.address.trim() : null) ??
      (typeof row.approximateAddress === "string" && row.approximateAddress.trim() !== "" ? row.approximateAddress.trim() : null);
    // ── ۱) پیوند مستقیم: کد آگهی صریح (estateCode هر شکلی · code فقط عددی‌شکل) ──
    const direct =
      row.estateCode !== undefined && row.estateCode !== null && String(row.estateCode).trim() !== ""
        ? String(row.estateCode)
        : looksLikeEstateCode(row.code)
          ? String(row.code)
          : null;
    if (direct !== null) {
      out.push({ estateCode: direct, ownerName, ownerMobile, ...(address ? { address } : {}) });
      continue;
    }
    // ── ۲) مالک‌محور: آگهی‌های تودرتو — گسترش به ازای هر کد آگهی ──
    for (const arrKey of OWNER_ESTATE_ARRAY_KEYS) {
      const arr = row[arrKey];
      if (!Array.isArray(arr)) continue;
      for (const e of arr) {
        const ec =
          e !== null && typeof e === "object"
            ? (e as Record<string, unknown>).estateCode ?? (e as Record<string, unknown>).code ?? null
            : e;
        if (ec === null || ec === undefined || String(ec).trim() === "") continue;
        out.push({ estateCode: String(ec), ownerName, ownerMobile, ...(address ? { address } : {}) });
      }
    }
  }
  return out;
}

/** ردیف درخواست کشف‌شده → ArmRequestBulkRow (برچسب دپارتمان: tenantId + source)
 * DIR-M2-APPLICANT-GUARD-001 (گام دوم مالک — نکتهٔ مهم): expertGuard = مجموعهٔ
 * «نام|موبایل» کارشناسان همان دپارتمان از رجیستری M4 ملکا؛ اگر متقاضیِ برداشته‌شده
 * دقیقاً با هویت یک کارشناس بخواند (نام + موبایل هر دو)، هرگز در ستون متقاضی
 * نمی‌نشیند → null صادقانه («در ستون متقاضی به اشتباه نام و موبایل کارشناس
 * ثبت نشود و فقط نام درخواست‌دهنده + موبایل ثبت گردد»). */
/** DIR-REQ-CODE-OWNER-2026-12-26 — عنوان‌های متقاضی که هرگز نام کارشناس نیستند
 * (شاهد زندهٔ آلودگی AZM: «آقای»×۵۶ · «اقای»×۲۱ · «خانم»×۲۰ · «دکتر» · «مهندس» …) */
const APPELLATION_ONLY_RE =
  /^(آقای|اقای|آقا|خانم|دکتر|دکتز|مهندس|وکیل|تست|آذرمک|آذرملک|مسیحا|ملکا|پسر\s*اقای|خانم\s*تبریزی)\s*$/;
export function mapDiscoveredRequestRow(
  dept: JahatDepartment,
  row: Record<string, unknown>,
  expertGuard?: Set<string>,
): ArmRequestBulkRowLite | null {
  // DIR-KSH-RLM-MASTER-001 (گام سوم مالک — شاهکار AZM برای KSH/RLM): ردیف‌های v2
  // استخر ادعاپذیر تودرتو هستند — {estateRequest:{…},otherActiveAdvisors:[…]}؛
  // نگاشت روی خودِ estateRequest می‌رود (لهجهٔ v1 تخت است و بی‌تغییر می‌ماند).
  const req =
    row.estateRequest && typeof row.estateRequest === "object" && !Array.isArray(row.estateRequest)
      ? (row.estateRequest as Record<string, unknown>)
      : row;
  const code = req.requestCode ?? req.code ?? req.id ?? req.number ?? null;
  if (code === null || code === undefined) return null;
  // DIR-USER-SCOPE-EXTRACTION فاز ۵: آذرملک — درخواست مشتری با user:{} داخل ردیف
  // (admin/estate/getClientRequestList زنده: {title, min/max, user:{firstName,
  // lastName, phoneNumber}}) — کلیدهای متقاضی فقط برای لهجهٔ v1 «user/customer»
  // شیء-دار را می‌پذیرند (v2 همان قرارداد قبلی — سوگیری عامل/مشتری ممکن نشود).
  // DIR-KSH-RLM-MASTER-001 (گام سوم مالک): در شکل تودرتوی v2 (استخر ادعاپذیر
  // pending/atRisk)، بلوک user داخل خودِ estateRequest «متقاضی» است (شاهد زندهٔ
  // RLM: {firstName,lastName,phoneNumber,userCode} و adviserId تهی) — کلید
  // «user» فقط برای همین شکل تودرتو می‌آید، نه ردیف تخت v2 قدیمی.
  const nestedV2 = req !== row;
  const customerNameKeys = dept.dialect === "v1-client" || nestedV2
    ? ["customerName", "requesterName", "clientName", "userName", "customer", "user", "fullName", "name"]
    : ["customerName", "requesterName", "clientName", "userName", "fullName", "name"];
  const customerMobileKeys = dept.dialect === "v1-client" || nestedV2
    ? ["customerMobile", "customerPhone", "requesterPhone", "customer", "user", "phoneNumber", "mobile", "phone"]
    : ["customerMobile", "customerPhone", "requesterPhone", "phoneNumber", "mobile", "phone"];
  const customerName = pickFullName(req, customerNameKeys) ?? pickFullName(row, customerNameKeys);
  const customerMobile = pickMobile(req, customerMobileKeys) ?? pickMobile(row, customerMobileKeys);
  if (!customerName && !customerMobile) return null;
  // DIR-M2-APPLICANT-GUARD-001 — هویت کارشناس هرگز متقاضی نیست (نکتهٔ مهم مالک):
  // تطابق دقیق نام+موبایل با رجیستری M4 همان دپارتمان = سوگیری منبع (شاهد زنده:
  // ۱۰ ردیف AZM که متقاضی = کارشناسِ «رسول تقی‌زاده» ثبت شده بود) → تهی صادقانه.
  if (expertGuard && customerName && customerMobile) {
    const guardKey = `${normalizeGuardName(customerName)}|${normalizeGuardMobile(customerMobile)}`;
    if (expertGuard.has(guardKey)) {
      return {
        id: String(req.id ?? req._id ?? code),
        requestCode: `${dept.codePrefix}${code}`,
        source: dept.key,
        tenantId: TENANT_DB_VALUES[dept.key],
        customerName: null,
        customerMobile: null,
        actorName: null,
        tradeTypeName: null,
        armUpdatedAt: typeof req.updatedAt === "string" && req.updatedAt ? new Date(req.updatedAt) : null,
        createdAt: typeof req.createdAt === "string" && req.createdAt ? new Date(req.createdAt) : null,
      };
    }
  }
  // DIR-KSH-RLM-MASTER-001: در شکل تودرتو، user «متقاضی» است نه کارشناس —
  // هرگز از قلم متقاضی به ستون کارشناس نمی‌رود (سوگیری ممنوع).
  // DIR-AZM-REGISTRAR-CLEANUP-2026-12-26 (گام چهارم مالک — ریشه‌یابی فراژرف):
  //   در لهجهٔ v1 نیز «user» همیشه متقاضی است (admin/estate/getClientRequestList:
  //   user:{firstName,lastName,phoneNumber} = مشتری). پیش‌تر req.user در زنجیرهٔ
  //   actorObj بود و عنوان‌های متقاضی («آقای»، «خانم»، «دکتر»، نام کوچک) در ستون
  //   کارشناس M2 آذرملک می‌نشست (۱۴۴ ردیف آلوده — ترمیم داده جداگانه). از این پس
  //   کارشناس فقط از فیلدهای واقعی مشاور می‌آید: adviser/realtor/relatedRealtor/agent.
  // DIR-REQ-CODE-OWNER-2026-12-26 (گام اول مالک — ریشه‌یابی فراژرف ستون کارشناس):
  //   در شکل تودرتوی v2 (استخر ادعاپذیر pending/atRisk · clientEstateRequest/get)
  //   «کارشناس ثبت‌کننده» عین خود منبع در بلوک‌های creator/advisor است — شاهد زندهٔ
  //   RLM: ۸۷/۸۷ جزئیات دارای creator با نام+موبایل واقعی‌اند (رضا پولادی·
  //   userCode 438) اما نگاشت قبلی فقط adviser/realtor/relatedRealtor/agent را
  //   می‌خواند → ستون کارشناس M2 رویال‌ملک در ۸۵/۸۵ ردیف تهی ماند. زنجیرهٔ حل
  //   (هر مرحله با گارد دفاعی):
  //     ۱) req.advisor — کارشناس مسئول تخصیص‌یافته (وقتی ست)
  //     ۲) req.creator — ثبت‌کنندهٔ درخواست (کارشناس ثبت‌کننده عین سامانه)
  //     ۳) req.adviser/realtor/relatedRealtor/agent — زنجیرهٔ پیشین (v1 و ردیف تخت)
  //   گاردها (قانون دادهٔ مقدس): خودثبتی (creator.id === user.id → متقاضی است نه
  //   کارشناس)، هم‌نامی با متقاضی، و عنوان‌های متقاضی («آقای»/«خانم»/«دکتر»/…)
  //   هرگز کارشناس نیستند.
  const customerUserObj = (nestedV2 ? req.user : null) as Record<string, unknown> | null;
  const customerId = customerUserObj && typeof customerUserObj.id === "string" ? customerUserObj.id : null;
  const isNotSelfRegistered = (obj: Record<string, unknown>): boolean =>
    !(customerId && typeof obj.id === "string" && obj.id === customerId);
  const fullNameOfExpert = (obj: Record<string, unknown>): string | null => {
    const full = [obj.firstName ?? "", obj.lastName ?? ""]
      .map((v) => (typeof v === "string" ? v.trim() : ""))
      .join(" ")
      .trim();
    if (full === "") return null;
    if (APPELLATION_ONLY_RE.test(full)) return null; // عنوان متقاضی — هرگز کارشناس نیست
    if (customerName && normalizeGuardName(full) === normalizeGuardName(customerName)) return null; // هم‌نام متقاضی
    return full;
  };
  const advisorObj = nestedV2 ? ((req.advisor ?? null) as Record<string, unknown> | null) : null;
  const creatorObj = nestedV2 ? ((req.creator ?? null) as Record<string, unknown> | null) : null;
  const legacyActorObj = (req.adviser ?? req.realtor ?? req.relatedRealtor ?? req.agent) as Record<string, unknown> | null;
  const expertObj =
    (advisorObj && isNotSelfRegistered(advisorObj) ? advisorObj : null) ??
    (creatorObj && isNotSelfRegistered(creatorObj) ? creatorObj : null) ??
    legacyActorObj;
  const actorName =
    pickFullName(req, ["actorName", "adviserName", "realtorName"]) ??
    (expertObj ? fullNameOfExpert(expertObj) : null);
  // کد کارشناس ثبت‌کننده عین منبع (userCode خود بلوک مشاور v2 — مثل 438)
  const expertUserCode =
    expertObj && expertObj.userCode !== undefined && expertObj.userCode !== null ? String(expertObj.userCode) : null;
  const tradeObj = (req.category ?? req.categoryTree?.[0]) as Record<string, unknown> | undefined;
  // DIR-KSH-RLM-MASTER-001 (گام سوم مالک) — «ستون متقاضی و قیمت» در M2:
  // بازهٔ بودجهٔ خرید عین منبع (minTotalPrice/maxTotalPrice رشته‌ای → عدد) + عنوان
  // درخواست + منطقه‌های منتخب (categories[].name — همان ستون‌های KPI فهرست M2).
  const priceFrom = toNum(req.minTotalPrice ?? row.minTotalPrice);
  const priceTo = toNum(req.maxTotalPrice ?? row.maxTotalPrice);
  const title = typeof req.title === "string" && req.title.trim() !== "" ? req.title.trim() : null;
  const areaNames = Array.isArray(req.categories)
    ? (req.categories as Array<Record<string, unknown>>)
        .map((c) => (typeof c?.name === "string" ? c.name.trim() : ""))
        .filter(Boolean)
    : null;
  return {
    id: String(req.id ?? req._id ?? code),
    requestCode: `${dept.codePrefix}${code}`,
    source: dept.key,
    tenantId: TENANT_DB_VALUES[dept.key],
    customerName,
    customerMobile,
    actorName,
    // DIR-REQ-CODE-OWNER-2026-12-26 — کد کارشناس ثبت‌کننده عین منبع (مثل RML-438)
    ...(expertUserCode ? { actorCode: `${dept.codePrefix}${expertUserCode}` } : {}),
    tradeTypeName: typeof tradeObj?.name === "string" ? (tradeObj.name as string) : null,
    // DIR-KSH-RLM-MASTER-001 — متقاضی + قیمت (گام سوم مالک · ثانیاً)
    ...(title ? { title } : {}),
    ...(priceFrom !== null ? { priceFrom } : {}),
    ...(priceTo !== null ? { priceTo } : {}),
    ...(areaNames && areaNames.length > 0 ? { areaNames } : {}),
    armUpdatedAt: typeof req.updatedAt === "string" && req.updatedAt ? new Date(req.updatedAt) : null,
    createdAt: typeof req.createdAt === "string" && req.createdAt ? new Date(req.createdAt) : null,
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
  /** DIR-REQ-CODE-OWNER-2026-12-26 — کد کارشناس ثبت‌کننده عین منبع (userCode بلوک creator/advisor) */
  actorCode?: string | null;
  tradeTypeName: string | null;
  /** DIR-KSH-RLM-MASTER-001 (گام سوم مالک) — عنوان + بازهٔ قیمت متقاضی + منطقه‌ها */
  title?: string | null;
  priceFrom?: number | null;
  priceTo?: number | null;
  areaNames?: string[] | null;
  armUpdatedAt: Date | null;
  createdAt: Date | null;
}

/* ═══════════════════════════ ۷) اجرای کشف یک دپارتمان (قفل + وضعیت) ═══════════════════════════ */

export interface DiscoveryStageStats {
  state: "ok" | "auth_required" | "auth_failed" | "endpoint_not_found" | "no_data" | "headless_unavailable" | "subscription_required" | "role_limited" | "network"; // DIR-MKT-EXPAND-002: +network (ملکتون — سرور در دسترس نیست)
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
  const dept = getJahatDepartment(deptKey);
  if (!dept) {
    const empty: DiscoveryStageStats & { ran: boolean } = {
      state: "auth_required", detail: "", endpoint: null, ownerPatched: 0, ownerCandidates: 0,
      requestWritten: 0, requestCandidates: 0, durationMs: 0, ran: false,
    };
    return { ...empty, detail: "دپارتمان شناخته نشد" };
  }
  return runJahatDiscoveryForDept(dbParam, dept, opts);
}

/**
 * هستهٔ کشف یک دپارتمان جهات — DIR-ECOSYSTEM-FINAL-ORCHESTRATOR:
 * عین بدنهٔ پیشین، اما «شیء دپارتمان» را می‌پذیرد نه کلید رجیستری ثابت؛
 * ارکستراتور برای دپارتمان‌های ثبت‌شدهٔ خودکار (Auto-Registration) همین هسته را
 * با شیء ساخته‌شده از رکورد رجیستری صدا می‌زند — صفر کپی، صفر هاردکد.
 */
export async function runJahatDiscoveryForDept(
  dbParam: PrismaClient | null,
  dept: JahatDepartment,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<DiscoveryStageStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: DiscoveryStageStats & { ran: boolean } = {
    state: "auth_required", detail: "", endpoint: null, ownerPatched: 0, ownerCandidates: 0,
    requestWritten: 0, requestCandidates: 0, durationMs: 0, ran: false,
  };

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

    // ── نشست (تزریق سشن مادر خزانه → توکن env → REST → بوت‌استرپ مرورگر) ──
    const sess = await getSession(dept, db);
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
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR: ردیف‌های شکارشده از «تزریق سشن مادر»
    // (Network Interception پنل) حتی اگر REST بدون توکن رد شود، همان خط لولهٔ
    // ثبت مالک را تغذیه می‌کنند — سشن مرورگرِ تزریق‌شده، خودش احراز است.
    // DIR-DEPT-OWNER-DEEP-001: کاندیدها بر اساس لهجه — v2: user/owner/getList
    // (تایید زنده) · v1 آذرملک: admin/owner/getList + پیوند getEstateList + CRM.
    // DIR-TOKEN-EXTRACT-001: سشنِ با خاستگاه پلتفرم (apiBaseOverride) لهجهٔ v2
    // پلتفرم را صحبت می‌کند — کاندیدهای v2 روی همان خاستگاه پروب می‌شوند.
    // پیمایش صفحه‌ای کامل (تا سقف ۲۰ صفحه × ۵۰ = ۱۰۰۰ ردیف در هر چرخه).
    const captured = headlessCaptureCache.get(dept.key) ?? { ownerRows: [], requestRows: [] };
    let ownerAuthErr: DiscoveryApiError | null = null;
    let probedOwnerRows: Record<string, unknown>[] = [];
    let probePath: string | null = null;
    const platformDialect = Boolean((sess.session as JahatSession).apiBaseOverride);
    const ownerCandidates = platformDialect || dept.dialect === "v2-public" ? OWNER_ENDPOINT_CANDIDATES_V2 : OWNER_ENDPOINT_CANDIDATES_V1;
    try {
      const probe = await probeFirstResponding(dept, ownerCandidates, { query: { page: 1, limit: 50 }, kind: "api" });
      if (probe) {
        probePath = probe.path;
        probedOwnerRows = envelopeRows<Record<string, unknown>>(probe.data).rows;
        // پیمایش صفحات بعدی همان مسیر پاسخ‌گو — DIR-USER-SCOPE-EXTRACTION فاز ۵:
        // سقف ۲۰ صفحه (۱٬۰۰۰ ردیف) برای رجیستری مالکِ آذرملک (۷٬۰۷۳ آگهی با owners)
        // ناکافی بود → سقف مرحلهٔ مالک ۱۵۰ صفحه (۷٬۵۰۰ ردیف ≈ ~۳ دقیقه در چرخهٔ ۶ساعته)؛
        // درخواست‌ها همان ۲۰ صفحه می‌مانند (کل منبع ۲۲۷ ردیف است).
        // توقف هوشمند: ردیف تکراری (API بدون صفحه‌بندی همان داده را برمی‌گرداند) = پایان
        const ownerPageCap = dept.dialect === "v1-client" && !platformDialect ? 150 : 20;
        const seenRows = new Set(probedOwnerRows.map((r) => JSON.stringify(r)));
        for (let page = 2; page <= ownerPageCap; page++) {
          try {
            const more = await authedGet(dept, probe.path, { query: { page, limit: 50 }, kind: "api" });
            const moreRows = envelopeRows<Record<string, unknown>>(more).rows;
            if (moreRows.length === 0) break;
            const fresh = moreRows.filter((r) => {
              const sig = JSON.stringify(r);
              if (seenRows.has(sig)) return false;
              seenRows.add(sig);
              return true;
            });
            if (fresh.length === 0) break; // همهٔ ردیف‌ها تکراری — پیمایش تمام
            probedOwnerRows.push(...fresh);
          } catch {
            break; // صفحه بعدی رد شد — پیمایش تمام
          }
        }
      }
    } catch (err) {
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed" || err.state === "subscription_required" || err.state === "role_limited")) {
        // REST رد شد — دادهٔ شکارشدهٔ سشن تزریق‌شده همچنان معتبر است (ادامه)
        ownerAuthErr = err;
      }
    }
    const ownerRows = [...probedOwnerRows, ...captured.ownerRows];
    if (probePath !== null || ownerRows.length > 0) {
      stats.endpoint = probePath ?? (captured.ownerRows.length > 0 ? "browser-capture" : stats.endpoint);
      const owners = parseOwnerRegistryRows(ownerRows);
      stats.ownerCandidates = owners.length;
      // ثبت با برچسب دپارتمان — وصلهٔ غیرتهی (قانون ۴: merge non-null)
      // DIR-KSH-RLM-MASTER-001 (گام چهارم مالک): آدرس کامل عین منبع نیز وصله
      // می‌شود (منطقه+محله+کوچه/کوی — کامل‌ترین زنجیرهٔ خود رجیستری v1).
      for (const o of owners) {
        const patch = mergeNonNullUpdate({
          rawOwnerName: o.ownerName,
          rawOwnerMobile: o.ownerMobile,
          ownerMobile: o.ownerMobile,
          ...(o.address ? { address: o.address } : {}),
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
    } else if (!stats.detail) {
      stats.detail = ownerAuthErr ? ownerAuthErr.message : "اندپوینت رجیستری مالک یافت نشد";
    }

    // ── ب) کشف درخواست‌ها (M2 · اطلاعات متقاضی) ──
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR: ردیف‌های شکارشده از تزریق سشن مادر
    // (پنل درخواست‌ها) حتی با REST ردشده وارد همان upsert می‌شوند — صادقانه.
    // DIR-M2-APPLICANT-GUARD-001 (نکتهٔ مهم مالک): گارد هویت کارشناسان M4 همان
    // دپارتمان — نام+موبایل کارشناس هرگز در ستون متقاضی نمی‌نشیند.
    const expertGuard = await loadDeptExpertIdentities(db, TENANT_DB_VALUES[dept.key]).catch(() => new Set<string>());
    let requestAuthErr: DiscoveryApiError | null = null;
    try {
      let payload: unknown = null;
      let endpoint: string | null = null;
      // DIR-DEPT-OWNER-DEEP-001 — کاندیدها بر اساس لهجه:
      // v1 آذرملک: admin/estate/getRequestList (شاهد‌دار) + crm/customer/getEstateRequestList
      // v2 کلانشهر/رویال‌ملک: clientEstateRequest/getList (مسیر رسمی پنل مدیریت — کشف زنده)
      // DIR-TOKEN-EXTRACT-001: سشن پلتفرمی → لهجهٔ v2 پلتفرم
      const requestCandidates =
        platformDialect || dept.dialect === "v2-public" ? REQUEST_ENDPOINT_CANDIDATES_V2 : REQUEST_ENDPOINT_CANDIDATES_V1;
      const probe = await probeFirstResponding(
        dept,
        requestCandidates,
        platformDialect || dept.dialect === "v2-public" ? { query: { page: 1, limit: 50 }, kind: "api" } : { query: { page: 1, limit: 50 } },
      );
      if (probe) { payload = probe.data; endpoint = probe.path; }
      // پیمایش صفحات بعدی همان مسیر پاسخ‌گو (تا سقف محافظ ۲۰ صفحه × ۵۰ = ۱۰۰۰ ردیف)
      // توقف هوشمند: ردیف تکراری (API بدون صفحه‌بندی همان داده را برمی‌گرداند) = پایان
      if (payload !== null && endpoint) {
        const firstRows = envelopeRows<Record<string, unknown>>(payload).rows;
        const allRows = [...firstRows];
        const seenRows = new Set(firstRows.map((r) => JSON.stringify(r)));
        for (let page = 2; page <= 20; page++) {
          try {
            const more = await authedGet(
              dept,
              endpoint,
              platformDialect || dept.dialect === "v2-public" ? { query: { page, limit: 50 }, kind: "api" } : { query: { page, limit: 50 } },
            );
            const moreRows = envelopeRows<Record<string, unknown>>(more).rows;
            if (moreRows.length === 0) break;
            const fresh = moreRows.filter((r) => {
              const sig = JSON.stringify(r);
              if (seenRows.has(sig)) return false;
              seenRows.add(sig);
              return true;
            });
            if (fresh.length === 0) break; // همهٔ ردیف‌ها تکراری — پیمایش تمام
            allRows.push(...fresh);
          } catch {
            break; // صفحهٔ بعدی رد شد — پیمایش تمام
          }
        }
        if (allRows.length > firstRows.length) {
          payload = { data: allRows }; // پوشهٔ سازگار با envelopeRows
        }
      }
      const probedRows = payload !== null ? envelopeRows<Record<string, unknown>>(payload).rows : [];
      const rows = [...probedRows, ...captured.requestRows];
      if (payload !== null || captured.requestRows.length > 0) {
        stats.endpoint = stats.endpoint ?? endpoint ?? "browser-capture";
        const mapped = rows.map((r) => mapDiscoveredRequestRow(dept, r, expertGuard)).filter((r): r is NonNullable<typeof r> => r !== null);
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
      if (err instanceof DiscoveryApiError && (err.state === "auth_required" || err.state === "auth_failed" || err.state === "subscription_required" || err.state === "role_limited")) {
        // REST رد شد — دادهٔ شکارشدهٔ سشن تزریق‌شده همچنان معتبر است (ادامه)
        requestAuthErr = err;
        if (captured.requestRows.length > 0) {
          stats.endpoint = stats.endpoint ?? "browser-capture";
          const mapped = captured.requestRows.map((r) => mapDiscoveredRequestRow(dept, r, expertGuard)).filter((r): r is NonNullable<typeof r> => r !== null);
          stats.requestCandidates = mapped.length;
          if (mapped.length > 0) {
            const repo = getRequestRepository();
            const written = await repo.upsertArmBulk(mapped as never, { sourceRunId });
            stats.requestWritten = written.created + written.updated;
          }
        }
      }
    }

    // دادهٔ شکارشدهٔ مرورگر مصرف شد — کش همان چرخه پاک می‌شود (تهی‌سازی صادقانه)
    headlessCaptureCache.delete(dept.key);

    // ── وضعیت نهایی — صداقت کامل: دادهٔ ثبت‌شده؟ ok؛ دادهٔ دیده‌شدهٔ هم‌اکنونِ
    // به‌روز (دروازهٔ قانون ۱۹ رد کرد = تکراری) هم یعنی چرخه سالم است — DIR-KSH-RLM-MASTER-001:
    // استخر درخواست‌های ادعاپذیر v2 (pending/atRisk) در چرخهٔ بعدی همان ردیف‌های
    // دست‌نخورده را برمی‌گرداند (updatedAt مبدا تغییر نکرده) — candidates>0 با
    // written=0 نباید به «role_limited» دروغ بگوید؛ واقعیت: داده هست و به‌روز است.
    // REST ردشده بدون هیچ داده؟ همان خطای احراز صادقانه ──
    const authErr = requestAuthErr ?? ownerAuthErr;
    stats.state =
      stats.ownerPatched + stats.requestWritten > 0
        ? "ok"
        : stats.requestCandidates > 0
          ? "ok"
          : authErr
            ? (authErr.state as DiscoveryStageStats["state"])
            : stats.ownerCandidates + stats.requestCandidates > 0
              ? "no_data"
              : "endpoint_not_found";
    if (stats.state === "ok") {
      stats.detail =
        stats.requestWritten > 0
          ? `کشف موفق (${sess.session.via})`
          : stats.requestCandidates > 0
            ? `استخر درخواست‌های دیده‌شده هم‌اکنون به‌روز است (${sess.session.via} · ${stats.requestCandidates} ردیف — دروازهٔ قانون ۱۹ ردیف تکراری را بازنویسی نکرد)`
            : `کشف موفق (${sess.session.via})`;
    } else if (authErr && authErr.state === stats.state) stats.detail = authErr.message;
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
  /** DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — وضعیت خزانه سشن مادر (فقط شفافیت؛ بدون فرم) */
  hasMotherSession: boolean;
  motherSessionVia: string | null;
  motherSessionObtainedAt: string | null;
}

/** وضعیت کشف هر دپارتمان — برای کارت «وضعیت همگام‌سازی دپارتمان‌ها» (فاز دوم/۲ حکم) */
export async function readJahatDiscoveryStatus(dbParam: PrismaClient | null): Promise<DiscoveryStatusView[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const jobs = new JobStateService(db);
  const [ownerCounts, customerCounts, motherSessions] = await Promise.all([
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
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — وضعیت خزانه سشن مادر (بدون رمزگشایی بار)
    // DIR-ECOSYSTEM-FINAL-ORCHESTRATOR — گرهٔ ملک تبریز هم خوانده می‌شود
    readMotherSessionStatus(db, [...JAHAT_DEPARTMENT_KEYS, "tabriz"]).catch(
      () => [] as Array<{ key: string; present: boolean; active: boolean; via: string | null; obtainedAt: string | null; expiresAt: string | null }>,
    ),
  ]);
  const ownerByTenant = new Map(ownerCounts.map((g) => [g.tenantId ?? "", g._count._all]));
  const customerByTenant = new Map(customerCounts.map((g) => [g.tenantId ?? "", g._count._all]));
  const motherBy = new Map<string, MotherSessionStatusView>(
    (motherSessions as MotherSessionStatusView[]).map((m) => [m.key, m]),
  );

  const views: DiscoveryStatusView[] = [];

  // ── DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول/سوم) — گرهٔ ملک تبریز:
  // وضعیت چرخهٔ کشف سشن مادر (dept-disc-tabriz) + شمار مالک/متقاضی ثبت‌شدهٔ M1/M2
  // + وضعیت خزانهٔ سشن مادر — عین ردیف جهات‌ها (بدون هیچ فرم؛ صرفاً شفافیت).
  try {
    const [tabrizOwners, tabrizCustomers] = await Promise.all([
      db.propertyRecord.count({ where: { tenantId: TENANT_DB_VALUES.tabriz, rawOwnerName: { not: null } } }),
      db.requestRecord.count({ where: { tenantId: TENANT_DB_VALUES.tabriz, customerName: { not: null } } }),
    ]);
    const stTabriz = await jobs.get(discoveryJobId("tabriz")).catch(() => null);
    const statsTabriz = (stTabriz?.detail as { stats?: DiscoveryStageStats } | null)?.stats ?? null;
    const motherTabriz = motherBy.get("tabriz");
    views.push({
      key: "tabriz",
      state: statsTabriz?.state ?? "idle",
      detail: statsTabriz?.detail ?? null,
      hasCredentials: true, // سشن مادر ملک تبریز از زنجیرهٔ توکن ARM/PM مالک زنده می‌ماند — نه فرم
      ownerComplete: tabrizOwners,
      customerComplete: tabrizCustomers,
      updatedAt: stTabriz?.updatedAt ?? null,
      hasMotherSession: Boolean(motherTabriz?.active),
      motherSessionVia: motherTabriz?.via ?? null,
      motherSessionObtainedAt: motherTabriz?.obtainedAt ?? null,
    });
  } catch {
    // شمارش ملک تبریز در دسترس نبود — ردیف جهات‌ها همچنان برمی‌گردد (قانون ۱۸)
  }

  for (const key of JAHAT_DEPARTMENT_KEYS) {
    const st = await jobs.get(discoveryJobId(key)).catch(() => null);
    const stats = (st?.detail as { stats?: DiscoveryStageStats } | null)?.stats ?? null;
    const mother = motherBy.get(key);
    views.push({
      key,
      state: stats?.state ?? "idle",
      detail: stats?.detail ?? null,
      hasCredentials: hasDeptCredentials(key),
      ownerComplete: ownerByTenant.get(TENANT_DB_VALUES[key]) ?? 0,
      customerComplete: customerByTenant.get(TENANT_DB_VALUES[key]) ?? 0,
      updatedAt: st?.updatedAt ?? null,
      hasMotherSession: Boolean(mother?.active),
      motherSessionVia: mother?.via ?? null,
      motherSessionObtainedAt: mother?.obtainedAt ?? null,
    });
  }

  // DIR-MKT-EXPAND-002 · گام سوم — ردیف کشف ملکتون (MKT):
  // اعتبارنامه از خزانهٔ MKT (DepartmentSession 'melketun' — یوزر+پسورد AES-256)؛
  // وضعیت/شمارش عین ردیف سایر دپارتمان‌ها (قانون ۱۶ — صداقت کامل).
  try {
    const [mktOwners, mktCustomers, mktCreds, mktJob, mktMother] = await Promise.all([
      db.propertyRecord.count({ where: { tenantId: TENANT_DB_VALUES.melketun, rawOwnerName: { not: null } } }),
      db.requestRecord.count({ where: { tenantId: TENANT_DB_VALUES.melketun, customerName: { not: null } } }),
      import("../melketun/mkt-connector").then((m) => m.hasMktCredentials(db)),
      jobs.get("dept-disc-melketun").catch(() => null),
      readMotherSessionStatus(db, ["melketun"]).catch(() => [] as MotherSessionStatusView[]),
    ]);
    const mktStats = (mktJob?.detail as { stats?: DiscoveryStageStats } | null)?.stats ?? null;
    const mktMotherRow = (mktMother as MotherSessionStatusView[])[0];
    views.push({
      key: "melketun",
      state: (mktStats?.state ?? "idle") as DiscoveryStatusView["state"],
      detail: mktStats?.detail ?? null,
      hasCredentials: mktCreds,
      ownerComplete: mktOwners,
      customerComplete: mktCustomers,
      updatedAt: mktJob?.updatedAt ?? null,
      hasMotherSession: Boolean(mktMotherRow?.active),
      motherSessionVia: mktMotherRow?.via ?? null,
      motherSessionObtainedAt: mktMotherRow?.obtainedAt ?? null,
    });
  } catch {
    // شمارش ملکتون در دسترس نبود — ردیف نمی‌سازیم (قانون ۱۸)
  }
  return views;
}
