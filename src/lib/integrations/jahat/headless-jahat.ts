/**
 * موتور مرورگری ایزولهٔ جهات — «ارکستراتور سشن حاکمیتی» (DIR-MASTER-ECOSYSTEM-ORCHESTRATOR)
 * + DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول · بند ۲ — گرهٔ ملک تبریز)
 * ---------------------------------------------------------------------------
 * حکم شورا (ثانیاً · ۱۴۰۵/۱۰/۰۳ — ارتقای DIR-MASTER-TOUCH «Playwright Everywhere»):
 *
 *   «موتور headless-jahat.ts باید به گونه‌ای بازنویسی شود که مرورگر Playwright را باز
 *    کند، و بدون نیاز به تایپ کردن رمز، فایل سشن (Cookies) را مستقیماً به Context
 *    مرورگر تزریق کند. مرورگر با این سشن، دقیقاً مانند زمانی که مالک خودش لاگین
 *    کرده، وارد سامانه‌های دپارتمان می‌شود … به جای خواندن DOM، پاسخ‌های داخلی
 *    شبکه (Network Responses) را شکار کن.»
 *
 * حکم شورا (DIR-ECOSYSTEM-FINAL-ORCHESTRATOR · دستور اول):
 *   «موتور headless-jahat.ts را طوری تنظیم کن که بتواند سشنِ ملک تبریز را هم
 *    با همان مکانیزم (Context Injection) تزریق کند.» — از همین رو موتور از
 *   «هدف مرورگری» (HeadlessTarget) عمومی شد: هر گرهٔ اکوسیستم (جهات‌ها + ملک
 *   تبریز + دپارتمان‌های آیندهٔ رجیستری) الگوی خودش را می‌دهد و همان یک مکانیزم
 *   تزریق/شکار را اجرا می‌کند.
 *
 * دو سر موتور:
 *   ۱) jahatHeadlessWithMotherSession — «تزریق سشن مادر» (Context Injection):
 *      سشن خزانه (Cookies + LocalStorage مالک) مستقیماً به Context تزریق می‌شود؛
 *      مرورگر عین پنل مالکِ لاگین‌شده صفحات مدیریتی را می‌گردد و داده (رجیستری
 *      مالکین M1 + درخواست‌ها M2) از پاسخ‌های داخلی شبکه شکار می‌شود — صفر تایپ رمز.
 *   ۲) jahatHeadlessLogin — «بوت‌استرپ یک‌بار در پس‌زمینه»: نخستین سشن مادر با
 *      اعتبارنامهٔ امن خزانهٔ env (MELK_DEPT_*) گرفته، کامل (کوکی + localStorage +
 *      توکن) برمی‌گردد تا در خزانه سشن مادر ذخیره شود؛ از آن پس مسیر ۱ حاکم است.
 *      (ملک تبریز OTP-محور است — بوت‌استرپ آن از زنجیرهٔ توکن ARM/PM مالک
 *      در tabriz-node.ts می‌آید، نه از فرم رمز.)
 *
 * صداقت (قانون ۱۶ — عین قانون اساسی ملکا):
 *   · غیبت باینری Playwright = headless_unavailable صادقانه؛ سشن ردشده/منقضی =
 *     session_expired صادقانه (خزانه پاک می‌شود و بوت‌استرپ دوباره می‌آید)؛
 *   · این موتور هرگز اعتبارنامه نمی‌سازد: «کد مدیر ملکا» (MASTER_ACCESS_CODE) سشنِ
 *     سامانه‌های دپارتمانی نیست — سشن مادر یا از خزانه سشن (تزریق) یا از اعتبارنامهٔ
 *     ثبت‌شدهٔ همان سامانه در خزانه env (بوت‌استرپ) می‌آید.
 */

import type { JahatDepartment } from "./departments";
import type { MotherSessionCookie, MotherSessionMaterial } from "./session-vault";
import { armTokenExpiresAtMs } from "@/lib/auth/arm-token-exp";

/** دادهٔ شکار‌شده از پنل دپارتمان (Network Interception) */
export interface HeadlessCapture {
  /** ردیف‌های رجیستری مالک (کد/نام/موبایل) — تغذیهٔ M1 */
  ownerRows: Record<string, unknown>[];
  /** ردیف‌های درخواست (متقاضی) — تغذیهٔ M2 */
  requestRows: Record<string, unknown>[];
}

/**
 * «کلید دسترسی پایدار» — DIR-ETERNAL-RESILIENCE-PROTOCOL (فاز ۱ · حکم شورا):
 * هدرهای احراز هویت سرویس‌های مبدا هنگام گشت‌وگذار مرورگری تحلیل می‌شوند؛
 * کلیدهای پایدار (مثل x-api-key · x-site-token یا توکن‌های بدون انقضای کوتاه‌مدت)
 * شکار و در خزانهٔ امن DepartmentSession ذخیره می‌شوند تا وابستگی سیستم به
 * انقضای توکن‌های کوتاه‌مدت کاربری حذف/به حداقل برسد (Session Longevity).
 */
export interface PersistentAccessKey {
  /** نام هدر (عین منبع — مثل x-api-key) */
  name: string;
  /** مقدار کلید (رمزنگاری‌شده در خزانه — هرگز خام روی دیسک) */
  value: string;
  /** دامنهٔ مبدأ کلید (orgin host) */
  origin: string;
}

/**
 * «هدف مرورگری» عمومی ارکستراتور — DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول/۲).
 * هر گرهٔ اکوسیستم (دپارتمان جهات، ملک تبریز، دپارتمان آیندهٔ رجیستری) همین قرارداد
 * را می‌دهد و همان یک مکانیزم «تزریق سشن مادر + شکار شبکه» را اجرا می‌کند:
 *   · jahatDepartments → jahatHeadlessTarget(dept) از ثابت‌های جهات می‌سازد؛
 *   · ملک تبریز → MTB_HEADLESS_TARGET (دامنه‌های melketabriz.ir)؛
 *   · دپارتمان آینده → رجیستری، هدف را از baseUrl رکوردش می‌سازد (orchestrator.ts).
 */
export interface HeadlessTarget {
  /** کلید گره (عین کلید tenant / کد رجیستری) */
  key: string;
  /** برچسب فارسی */
  fa: string;
  /** وب‌سایت پنل دپارتمان (پنل مدیریتی مالک) */
  website: string;
  /** صفحات پنل که پس از تزریق سشن بازدید می‌شوند (شکار شبکه) */
  panelPaths: readonly string[];
  /** الگوهای اندپوینت رجیستری مالک (M1) در «پاسخ داخلی شبکه» */
  ownerPatterns: readonly RegExp[];
  /** الگوهای اندپوینت درخواست/متقاضی (M2) در «پاسخ داخلی شبکه» */
  requestPatterns: readonly RegExp[];
  /** کلیدهای کاندید توکن در localStorage (پیش‌فرض: TOKEN_STORAGE_KEYS) */
  tokenStorageKeys?: readonly string[];
  /** ردیف‌های شکارشده با نشانهٔ مبدأ ("__originUrl") — وقتی شناسهٔ رکورد در URL است
   *  (ملک تبریز: properties/owner/{id} · requests/applicant/{id}) */
  tagRowsWithUrl?: boolean;
}

/** نشانهٔ مبدأ ردیف شکارشده — کل ردیف در URL پاسخ (خوانده و کنار گذاشته می‌شود) */
export const ORIGIN_URL_TAG = "__originUrl" as const;

/** وضعیت شنود شبکهٔ یک اجرای مرورگری — شمار ردشدگی‌های احراز (401/403)
 *  + کلیدهای پایدار شکارشده از «هدرهای درخواست» (فاز ۱ DIR-ETERNAL-RESILIENCE-PROTOCOL) */
interface NetworkWatch {
  authRejected: number;
  dataResponses: number;
  persistentKeys: Map<string, PersistentAccessKey>;
}

/** نتیجهٔ بوت‌استرپ مرورگری (ورود با اعتبارنامهٔ خزانه) + سشن کامل برای خزانه سشن مادر */
export type HeadlessLoginResult =
  | { ok: true; token: string; cookie: string | null; captured: HeadlessCapture; session: MotherSessionMaterial; persistentKeys: PersistentAccessKey[] }
  | { ok: false; state: "headless_unavailable" | "auth_failed"; detail: string };

/** نتیجهٔ گشت‌وگذار با «سشن مادر تزریق‌شده» — بدون تایپ رمز */
export type MotherSessionBrowseResult =
  | { ok: true; captured: HeadlessCapture; refreshed: MotherSessionMaterial; persistentKeys: PersistentAccessKey[] }
  | { ok: false; state: "headless_unavailable" | "session_expired" | "session_invalid"; detail: string };

/** کلیدهای کاندید توکن در localStorage (کشف زندهٔ پنل jahat) */
const TOKEN_STORAGE_KEYS = ["accessToken", "token", "authorization", "Authorization", "jwt"] as const;

/** الگوهای اندپوینت داده که در پنل «پاسخ داخلی شبکه» شکار می‌شوند (کشف Swagger + حکم:
 *  /api/v1/user/owner/getList نیز کاندید رسمی رجیستری مالک است) */
const OWNER_URL_PATTERNS: RegExp[] = [
  /\/api\/v1\/user\/owner\/getList/,
  /\/api\/v1\/account\/estate\/(list|registry)/,
  /\/api\/v1\/account\/owner\/list/,
  // DIR-DEPT-OWNER-DEEP-001 (کشف زندهٔ ۱۴۰۵/۰۹/۲۴ — تحلیل باندل JS پنل‌ها):
  // v1 (app.jahatcrm/آذرملک): رجیستری مالک + پیوند مالک←آگهی + فهرست مشتری/مالک — تایید زندهٔ ۴۰۰/۴۰۱
  /\/api\/v1\/admin\/owner\/getList/,
  /\/api\/v1\/admin\/owner\/getEstateList/,
  /\/api\/v1\/crm\/customer\/getCustomerAndOwnerList/,
];
const REQUEST_URL_PATTERNS: RegExp[] = [
  /\/api\/v1\/account\/request\/(list|getList)/,
  /\/api\/v1\/admin\/estate\/getRequestList/,
  // DIR-DEPT-OWNER-DEEP-001 (کشف زندهٔ پنل‌های v2 — panel.kalanshahr/royalmelk):
  // فهرست درخواست‌های مشتری + خلاصهٔ متقاضی — مسیر رسمی پنل مدیریت
  /\/api\/v1\/clientEstateRequest\/(getList|admin\/getList|get|customerSummary|pending)/,
  /\/api\/v1\/public\/account\/requests/,
  /\/api\/v1\/crm\/customer\/getEstateRequestList/,
  /\/api\/v1\/admin\/estate\/getOwnRequestList/,
  /\/api\/v1\/client\/dashboard\/estate\/getRequestList/,
];

/** صفحات پنل دپارتمان که پس از ورود/تزریق بازدید می‌شوند (شکار شبکه)
 *  DIR-DEPT-OWNER-DEEP-001 — پنل‌های واقعی (کشف زنده): panel.<domain> برای v2 و
 *  app.jahatcrm.ir برای آذرملک — صفحات داده: داشبورد/درخواست‌ها/فایل‌ها (همگی ۳۰۷ → auth = موجود) */
const PANEL_PATHS = ["/dashboard", "/requests", "/files"] as const;
/** مسیرهای میراثی پنلِ عمومی سایت (وقتی دپارتمان panelWebsite ندارد) */
const LEGACY_SITE_PANEL_PATHS = ["/user-panel/requests", "/user-panel"] as const;

/**
 * هدف مرورگری گرهٔ ملک تبریز — DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول):
 * دامنه‌های melketabriz.ir (پنل ARM + API درونی arus-api) با همان مکانیزم تزریق.
 * شکار: رجیستری مالک آگهی (properties/owner) · درخواست‌ها/متقاضی (requests) —
 * شناسهٔ رکورد در URL است → tagRowsWithUrl (کوکی + localStorage سشن در tabriz-node
 * از زنجیرهٔ توکن ARM/PM مالک بوت‌استرپ می‌شود؛ ورود OTP-محور فرم رمز ندارد).
 */
export const MTB_HEADLESS_TARGET: HeadlessTarget = {
  key: "tabriz",
  fa: "ملک تبریز",
  website: "https://arm.melketabriz.ir",
  panelPaths: ["/", "/requests"],
  ownerPatterns: [/\/api\/apm\/properties\/owner\//],
  requestPatterns: [/\/api\/apm\/requests\/(list|applicant)/, /\/api\/pm\/realtors\/list/],
  tokenStorageKeys: [...TOKEN_STORAGE_KEYS, "tokenArm", "armToken"],
  tagRowsWithUrl: true,
};

/** تبدیل دپارتمان جهات به هدف مرورگی عمومی (همان الگوهای شکار ثابت‌های جهات)
 *  DIR-DEPT-OWNER-DEEP-001 — هدف ناوبری = پنل واقعی مدیریتی (panelWebsite — کشف زنده)؛
 *  دپارتمان بدون پنل مشخص = سایت عمومی (مسیرهای میراثی user-panel). */
export function jahatHeadlessTarget(dept: JahatDepartment): HeadlessTarget {
  const hasPanel = typeof dept.panelWebsite === "string" && dept.panelWebsite !== "";
  return {
    key: dept.key,
    fa: dept.fa,
    website: hasPanel ? (dept.panelWebsite as string) : dept.website,
    panelPaths: hasPanel ? PANEL_PATHS : LEGACY_SITE_PANEL_PATHS,
    ownerPatterns: OWNER_URL_PATTERNS,
    requestPatterns: REQUEST_URL_PATTERNS,
    tokenStorageKeys: TOKEN_STORAGE_KEYS,
  };
}

/** پذیرش هر دو شکل ورودی — دپارتمان جهات (خودکار تبدیل) یا هدف عمومی (گریز فنی) */
function toTarget(deptOrTarget: JahatDepartment | HeadlessTarget): HeadlessTarget {
  const t = deptOrTarget as HeadlessTarget;
  if (Array.isArray(t.panelPaths) && Array.isArray(t.ownerPatterns) && Array.isArray(t.requestPatterns)) {
    return t;
  }
  return jahatHeadlessTarget(deptOrTarget as JahatDepartment);
}

/** TTL سشن مادر تازه‌گرفته‌شده (ms) — عین SESSION_TTL_MS موتور کشف؛ محافظتی */
const SESSION_TTL_MS = 50 * 60 * 1000;

/** استخراج ردیف‌ها از پوشهٔ NestJS (data آرایه یا خودِ پاسخ آرایه) — دفاعی */
function rowsFromPayload(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  const env = payload as { data?: unknown } | null;
  if (env && Array.isArray(env.data)) return env.data as Record<string, unknown>[];
  return [];
}

/** ردپای شبکه‌ای پاسخ (شکل عمومی — با mock سازگار) */
interface ResponseLike {
  url: () => string;
  json?: () => Promise<unknown>;
  status?: () => number;
}

/** ردپای درخواست Playwright (شکل عمومی — با mock سازگار) */
interface RequestLike {
  url?: () => string;
  headers?: () => Record<string, string>;
}

/**
 * فاز ۱ — تحلیل هدرهای احراز هویت درخواست (Session Longevity Optimization):
 * «به دنبال کلیدهای پایدار (مثل x-api-key یا توکن‌های بدون تاریخ انقضای کوتاه‌مدت) بگرد».
 *   · هدرهای کلید-محور (x-api-key/api-key/x-site-token/x-auth-token…) ذاتاً پایدارند؛
 *   · هدر authorization (Bearer JWT) فقط وقتی «کلید پایدار» شمرده می‌شود که عمرش
 *     بلندمدت باشد (exp > ۲۴ ساعت از اکنون) — توکن کوتاه‌مدت کاربری شکار نمی‌شود.
 * کلیدهای شکارشده به خزانهٔ سشن مادر (DepartmentSession · AES-256) می‌روند.
 */
function harvestRequestHeaders(req: RequestLike, watch: NetworkWatch): void {
  const readHeaders = (req as { headers?: () => Record<string, string> }).headers;
  if (typeof readHeaders !== "function") return;
  let headers: Record<string, string> = {};
  try {
    headers = readHeaders.call(req as never) ?? {};
  } catch {
    return;
  }
  const url = safeUrl(typeof req.url === "function" ? req.url() : "");
  const origin = url?.host ?? "unknown";
  for (const [rawName, rawValue] of Object.entries(headers)) {
    const name = rawName.toLowerCase();
    const value = (rawValue ?? "").trim();
    if (value === "") continue;
    const isKeyHeader = /^(x-api-key|api-key|x-site-token|x-auth-token|x-auth|api_token|x-access-key)$/.test(name);
    if (isKeyHeader) {
      watch.persistentKeys.set(`${name}@${origin}`, { name, value, origin });
      continue;
    }
    if (name === "authorization" && /^bearer\s+\S+$/i.test(value)) {
      const token = value.replace(/^bearer\s+/i, "");
      const expMs = armTokenExpiresAtMs(token);
      // توکن بدون انقضای کوتاه‌مدت (exp بلندمدت یا اصلاً بدون exp) = کلید پایدار
      if (expMs === null || expMs - Date.now() > 24 * 60 * 60 * 1000) {
        watch.persistentKeys.set(`${name}@${origin}`, { name, value: token, origin });
      }
    }
  }
}

/** شکار یک پاسخ داخلی شبکه → دسته‌بندی ردیف‌ها (مالک/متقاضی) + پایش احراز */
function harvestResponse(res: ResponseLike, captured: HeadlessCapture, watch: NetworkWatch, target: HeadlessTarget): void {
  const url = safeUrl(res.url());
  if (!url) return;
  const isOwner = target.ownerPatterns.some((re) => re.test(url.pathname));
  const isRequest = target.requestPatterns.some((re) => re.test(url.pathname));
  if (!isOwner && !isRequest) return;
  const status = typeof res.status === "function" ? res.status() : 200;
  if (status === 401 || status === 403) {
    // سشن تزریق‌شده رد شد — شمارش برای تشخیص session_expired (صداقت قانون ۱۶)
    watch.authRejected += 1;
    return;
  }
  watch.dataResponses += 1;
  const readJson = (res as { json?: () => Promise<unknown> }).json;
  if (typeof readJson !== "function") return;
  void Promise.resolve()
    .then(() => readJson.call(res as never))
    .then((payload) => {
      const rows = rowsFromPayload(payload);
      if (target.tagRowsWithUrl) {
        // نشانهٔ مبدأ — ردیف‌های ملک تبریز شناسه‌شان در URL پاسخ است (properties/owner/{id}…)
        for (const row of rows) (row as Record<string, unknown>)[ORIGIN_URL_TAG] = url.href;
      }
      if (isOwner) captured.ownerRows.push(...rows);
      if (isRequest) captured.requestRows.push(...rows);
    })
    .catch(() => undefined);
}

/** URL امن (خروجی مبهم/آدرس نامعتبر → null) */
function safeUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** کوکی‌های Context مرورگر → شکل سشن مادر (واحد expires عین Playwright: ثانیه) */
function toMotherCookies(raw: Array<Record<string, unknown>>): MotherSessionCookie[] {
  const out: MotherSessionCookie[] = [];
  for (const c of raw) {
    if (typeof c.name !== "string" || typeof c.value !== "string" || typeof c.domain !== "string") continue;
    out.push({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: typeof c.path === "string" ? c.path : "/",
      expires: typeof c.expires === "number" ? c.expires : -1,
      httpOnly: Boolean(c.httpOnly),
      secure: Boolean(c.secure),
      sameSite: typeof c.sameSite === "string" ? c.sameSite : undefined,
    });
  }
  return out;
}

/** قرص‌های Context مرورگر — هر متد به‌صورت دفاعی فراخوانده می‌شود (mock-سازگار) */
interface BrowserContextLike {
  newPage: () => Promise<PageLike>;
  cookies: () => Promise<Array<Record<string, unknown>>>;
  addCookies?: (cookies: unknown[]) => Promise<void>;
  addInitScript?: (script: unknown, arg?: unknown) => Promise<void>;
  close?: () => Promise<void>;
}

/** ردپای صفحهٔ Playwright (شکل عمومی — با mock سازگار) */
interface PageLike {
  on?: (ev: string, fn: (res: ResponseLike) => void) => unknown;
  goto: (url: string, opts?: unknown) => Promise<unknown>;
  locator?: (selector: string) => { first: () => { waitFor: (o: unknown) => Promise<void>; fill: (v: string) => Promise<void>; count: () => Promise<number>; click: () => Promise<void> } };
  waitForLoadState?: (state: string, opts?: unknown) => Promise<unknown>;
  evaluate: <T>(fn: unknown, arg?: unknown) => Promise<T>;
  url?: () => string;
}

/** شنود پاسخ‌های داخلی شبکه + هدرهای درخواست روی صفحه — پیش از هر ناوبری
 *  (Network Interception + تحلیل هدرهای احراز — فاز ۱ DIR-ETERNAL-RESILIENCE-PROTOCOL) */
function wireResponseListener(page: PageLike, captured: HeadlessCapture, watch: NetworkWatch, target: HeadlessTarget): void {
  const onPage = (page as { on?: (ev: string, fn: (res: ResponseLike) => void) => unknown }).on;
  if (typeof onPage !== "function") return;
  onPage.call(page as never, "response", (res: ResponseLike) => harvestResponse(res, captured, watch, target));
  onPage.call(page as never, "request", (req: RequestLike) => harvestRequestHeaders(req, watch));
}

/** خواندن توکن از localStorage صفحه (کلیدهای کاندید هدف مرورگی — دفاعی) */
async function readTokenFromPage(page: PageLike, target: HeadlessTarget): Promise<string | null> {
  const keys = [...(target.tokenStorageKeys ?? TOKEN_STORAGE_KEYS)];
  try {
    const token = await page.evaluate<string | null>(
      (ks: string[]) => {
        for (const k of ks) {
          const v = window.localStorage.getItem(k);
          if (v && v.trim() !== "") {
            try {
              const j = JSON.parse(v) as { accessToken?: string; token?: string };
              if (j && typeof j === "object" && (j.accessToken || j.token)) return j.accessToken ?? j.token ?? null;
            } catch {
              return v.trim();
            }
          }
        }
        return null;
      },
      keys,
    );
    return typeof token === "string" && token !== "" ? token : null;
  } catch {
    return null;
  }
}

/** خواندن عکس localStorage صفحه — دفاعی (خروجی غیر-شیء → تهی) */
async function readLocalStorageFromPage(page: PageLike): Promise<Record<string, string>> {
  try {
    const snapshot = await page.evaluate<unknown>(() => {
      try {
        // پیمایش دفاعی Storage (Object.fromEntries روی Storage در تایپ‌ها مجاز نیست)
        const out: Record<string, string> = {};
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k !== null) {
            const v = window.localStorage.getItem(k);
            if (v !== null) out[k] = v;
          }
        }
        return JSON.stringify(out);
      } catch {
        return "{}";
      }
    });
    if (typeof snapshot === "string" && snapshot.trim() !== "") {
      try {
        const parsed = JSON.parse(snapshot) as Record<string, unknown>;
        if (parsed && typeof parsed === "object") {
          const out: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) if (typeof v === "string") out[k] = v;
          return out;
        }
      } catch {
        /* قالب نامعتبر — تهی صادقانه */
      }
    }
    return {};
  } catch {
    return {};
  }
}

/** «درج localStorage سشن مادر در هر صفحه پیش از اسکریپتهای پنل» — Context Injection بخش دوم */
async function injectLocalStorage(context: BrowserContextLike, items: Record<string, string>): Promise<void> {
  const add = (context as { addInitScript?: (script: unknown, arg?: unknown) => Promise<void> }).addInitScript;
  if (typeof add !== "function") return; // mock — بی‌صدا
  try {
    await add.call(
      context as never,
      (entries: [string, string][]) => {
        try {
          for (const [k, v] of entries) window.localStorage.setItem(k, v);
        } catch {
          /* دسترسی localStorage مسدود — کوکی‌ها هنوز حمل می‌کنند */
        }
      },
      Object.entries(items),
    );
  } catch {
    // مرورگر نپذیرفت — تلاش صفحه-محور بعد از باز شدن صفحه انجام می‌شود
  }
}

/** ناوبری پنل‌ها + شکار شبکه — بازدید صفحات مدیریتی (رجیستری مالکین/درخواست‌ها) */
async function browsePanelPages(page: PageLike, target: HeadlessTarget, watch: NetworkWatch): Promise<void> {
  for (const path of target.panelPaths) {
    try {
      await page.goto(`${target.website}${path}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    } catch {
      // ناوبری رد شد — صفحهٔ بعدی؛ دادهٔ شبکهٔ شکارشده معتبر می‌ماند
    }
    const wls = (page as { waitForLoadState?: (s: string, o?: unknown) => Promise<unknown> }).waitForLoadState;
    if (typeof wls === "function") {
      try {
        await wls.call(page as never, "networkidle", { timeout: 15_000 });
      } catch {
        /* تایم‌اوت شبکه-آرام — ادامه */
      }
    }
    // نشانهٔ هدایت به صفحهٔ ورود = سشن تزریق‌شده پذیرفته نشده (صداقت)
    const url = (page as { url?: () => string }).url;
    if (typeof url === "function") {
      try {
        const u = url.call(page as never);
        if (typeof u === "string" && /login|auth|sign-?in/i.test(u)) watch.authRejected += 1;
      } catch {
        /* خواندن URL ناممکن — شبکه خودش حقیقت را می‌گوید */
      }
    }
  }
}

/* ═══════════════════ ۱) Mother Session Injection — تزریق سشن خزانه به Context ═══════════════════ */

/** موتور تزریق سشن مادر — سشن خزانه را مستقیماً به Context مرورگر می‌دمد (بدون تایپ رمز) */
export async function jahatHeadlessWithMotherSession(
  deptOrTarget: JahatDepartment | HeadlessTarget,
  material: MotherSessionMaterial,
): Promise<MotherSessionBrowseResult> {
  try {
    const pw = (await import("playwright")) as unknown as { chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> } };
    return await jahatHeadlessWithMotherSessionWith(deptOrTarget, material, pw.chromium);
  } catch (err) {
    return { ok: false, state: "headless_unavailable", detail: `playwright در دسترس نیست (${err instanceof Error ? err.message : "import"})` };
  }
}

/** بدنهٔ موتور تزریق — از تست با Chromium mock هم فراخوانده می‌شود */
export async function jahatHeadlessWithMotherSessionWith(
  deptOrTarget: JahatDepartment | HeadlessTarget,
  material: MotherSessionMaterial,
  chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> },
): Promise<MotherSessionBrowseResult> {
  const target = toTarget(deptOrTarget);
  let browser: import("playwright").Browser | null = null;
  const captured: HeadlessCapture = { ownerRows: [], requestRows: [] };
  const watch: NetworkWatch = { authRejected: 0, dataResponses: 0, persistentKeys: new Map() };
  try {
    browser = await chromium.launch({ headless: true });
  } catch (err) {
    // غیبت باینری مرورگر = headless_unavailable صادقانه (قانون ۱۶)
    return { ok: false, state: "headless_unavailable", detail: `playwright در دسترس نیست (${err instanceof Error ? err.message : "launch"})` };
  }
  try {
    const context = (await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" })) as unknown as BrowserContextLike;
    const page = await context.newPage();

    // ── تزریق سشن مادر به Context (Mother Session Injection — عین بند ۲ حکم) ──
    //   · کوکی‌های مالک مستقیم در Context (بدون هیچ تایپ رمز)
    //   · localStorage سشن پیش از اسکریپت‌های پنل در هر صفحه درج می‌شود
    const add = (context as { addCookies?: (cookies: unknown[]) => Promise<void> }).addCookies;
    if (typeof add === "function" && material.cookies.length > 0) {
      await add.call(context as never, material.cookies);
    }
    await injectLocalStorage(context, material.localStorage ?? {});

    // ── شکار «پاسخ‌های داخلی شبکه» — شنود پیش از هر ناوبری ──
    wireResponseListener(page, captured, watch, target);

    // ── بازدید صفحات مدیریتی (رجیستری مالکین + درخواست‌ها) — عین پنل مالکِ لاگین‌شده ──
    await browsePanelPages(page, target, watch);

    // ── سشن تازه (چرخش کوکی/توکن) برای بازگرداندن به خزانه ──
    // فاز ۱ — کلیدهای پایدار شکارشده از هدرهای درخواست هم همراه سشن تازه
    // به خزانهٔ سشن مادر می‌روند (با پیشینِ خزانه merge می‌شوند — session-vault).
    const refreshedCookies = toMotherCookies(await context.cookies());
    const refreshedStorage = await readLocalStorageFromPage(page);
    const refreshedToken = await readTokenFromPage(page, target);
    const persistentKeys = [...watch.persistentKeys.values()];

    // ── صداقت (قانون ۱۶): سشن ردشده/منقضی = session_expired صادقانه ──
    if (watch.authRejected > 0 && watch.dataResponses === 0) {
      return {
        ok: false,
        state: "session_expired",
        detail: `سشن مادر ${target.fa} توسط سامانه رد شد (هدایت به ورود/۴۰۱) — خزانه پاک می‌شود و بوت‌استرپ دوباره می‌آید`,
      };
    }
    if (watch.dataResponses === 0 && captured.ownerRows.length === 0 && captured.requestRows.length === 0 && refreshedToken === null) {
      return {
        ok: false,
        state: "session_invalid",
        detail: `سشن مادر ${target.fa} داده‌ای باز نکرد (نه پاسخ شبکه، نه توکن) — سشن معتبر نیست`,
      };
    }

    return {
      ok: true,
      captured,
      persistentKeys,
      refreshed: {
        cookies: refreshedCookies.length > 0 ? refreshedCookies : material.cookies,
        localStorage: Object.keys(refreshedStorage).length > 0 ? refreshedStorage : material.localStorage ?? {},
        token: refreshedToken ?? material.token,
        // فاز ۱ — کلیدهای پایدار: شکارهای این چرخه + میراث مواد قبلی (merge در خزانه)
        persistentKeys: [...persistentKeys, ...(material.persistentKeys ?? [])],
        obtainedAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
        via: material.via,
      },
    };
  } catch (err) {
    return { ok: false, state: "session_invalid", detail: `تزریق سشن مادر ${target.fa}: ${err instanceof Error ? err.message : "خطای ناشناخته"}` };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

/* ═══════════════════ ۲) بوت‌استرپ سشن مادر — ورود یک‌بار در پس‌زمینه ═══════════════════ */

/** موتور بوت‌استرپ — ورود با اعتبارنامهٔ خزانه env؛ خروجی سشن کامل برای خزانه سشن مادر */
export async function jahatHeadlessLogin(dept: JahatDepartment, phone: string, password: string): Promise<HeadlessLoginResult> {
  try {
    const pw = (await import("playwright")) as unknown as { chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> } };
    return await jahatHeadlessLoginWith(dept, pw.chromium, phone, password);
  } catch (err) {
    return { ok: false, state: "headless_unavailable", detail: `playwright در دسترس نیست (${err instanceof Error ? err.message : "import"})` };
  }
}

/** بدنهٔ موتور بوت‌استرپ — از تست با Chromium سرکش (mock) هم فراخوانده می‌شود */
export async function jahatHeadlessLoginWith(
  dept: JahatDepartment,
  chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> },
  phone: string,
  password: string,
): Promise<HeadlessLoginResult> {
  const target = toTarget(dept);
  let browser: import("playwright").Browser | null = null;
  const captured: HeadlessCapture = { ownerRows: [], requestRows: [] };
  const watch: NetworkWatch = { authRejected: 0, dataResponses: 0, persistentKeys: new Map() };
  try {
    browser = await chromium.launch({ headless: true });
    const context = (await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" })) as unknown as BrowserContextLike;
    const page = await context.newPage();

    // ── شکار «پاسخ‌های داخلی شبکه» — شنود پیش از هر ناوبری (Network Interception) ──
    wireResponseListener(page, captured, watch, target);

    await page.goto(target.website, { waitUntil: "domcontentloaded", timeout: 45_000 });

    // ── پر کردن فرم ورود (کشف زنده: فیلدهای تلفن/رمز پنل jahat) ──
    const phoneSel = 'input[type="tel"], input[name="phone"], input[name="phoneNumber"], input[placeholder*="موبیل"], input[placeholder*="شماره"]';
    const passSel = 'input[type="password"]';
    const phoneInput = page.locator!(phoneSel).first();
    const passInput = page.locator!(passSel).first();
    await phoneInput.waitFor({ state: "visible", timeout: 20_000 });
    await phoneInput.fill(phone);
    const hasPass = await passInput.count();
    if (hasPass > 0) {
      await passInput.fill(password);
      const submit = page.locator!('button[type="submit"], form button').first();
      if (await submit.count()) await submit.click();
    } else if (password.trim() !== "") {
      // فرم دومرحله‌ای: پس از موبایل، مرحلهٔ رمز جداگانه
      const continueBtn = page.locator!('button[type="submit"], button:has-text("ورود"), button:has-text("ادامه")').first();
      if (await continueBtn.count()) await continueBtn.click();
      await passInput.waitFor({ state: "visible", timeout: 15_000 });
      await passInput.fill(password);
      const submit = page.locator!('button[type="submit"], form button').first();
      if (await submit.count()) await submit.click();
    } else {
      // فرم تک‌مرحله‌ای موبایل (OTP) — بدون رمز، ورود کامل نیست؛ صادقانه رد
      return { ok: false, state: "auth_failed", detail: `پنل ${target.fa} رمز نمی‌خواهد (OTP) — توکن پنل را در خزانه ثبت کنید` };
    }

    // ── انتظار برای نشست (توکن در localStorage) ──
    const wls = (page as { waitForLoadState?: (s: string, o?: unknown) => Promise<unknown> }).waitForLoadState;
    if (typeof wls === "function") await wls.call(page as never, "networkidle", { timeout: 30_000 }).catch(() => undefined);
    const token = await readTokenFromPage(page, target);

    if (!token) {
      return {
        ok: false,
        state: "auth_failed",
        detail: `نشست ورود در پنل ${target.fa} برقرار نشد (توکن در localStorage نبود) — اعتبارنامه یا فرم پنل تغییر کرده است`,
      };
    }

    // ── پس از گشوده‌شدن پنل مدیریت: بازدید صفحات درخواست‌ها برای شکار داده ──
    await browsePanelPages(page, target, watch);

    const cookies = await context.cookies();
    const cookieHeader = cookies.length > 0 ? cookies.map((c) => `${c.name}=${c.value}`).join("; ") : null;

    // ── سشن مادر کامل (کوکی + localStorage + توکن + کلیدهای پایدار فاز ۱) — برای ذخیره در خزانه سشن مادر ──
    const persistentKeys = [...watch.persistentKeys.values()];
    const session: MotherSessionMaterial = {
      cookies: toMotherCookies(cookies),
      localStorage: await readLocalStorageFromPage(page),
      token,
      persistentKeys: persistentKeys.length > 0 ? persistentKeys : undefined,
      obtainedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL_MS,
      via: "headless-login",
    };
    return { ok: true, token, cookie: cookieHeader, captured, session, persistentKeys };
  } catch (err) {
    return { ok: false, state: "auth_failed", detail: `ورود مرورگری ${target.fa}: ${err instanceof Error ? err.message : "خطای ناشناخته"}` };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
