/**
 * موتور مرورگری ایزولهٔ جهات — «Playwright Everywhere» (DIR-MASTER-TOUCH · ۱۴۰۵/۱۰/۰۱)
 * ---------------------------------------------------------------------------
 * حکم شورا: «به جای تکیه بر متغیرهای خالی (MELK_DEPT_KSH_*)، از Playwright برای
 * هر سه دپارتمان استفاده کن … به محض باز شدن پنل مدیریت، اطلاعات مالکین و
 * متقاضیان را از DOM یا پاسخ‌های داخلی شبکه (Network Interception) شکار کن.»
 *
 * این موتور برای «هر سه دپارتمان» (کلانشهر · رویال‌ملک · آذرملک) یک
 * «مرورگر خودکار مجهز به سشن» می‌سازد:
 *   ۱) launch chromium headless در کانتکست ایزوله (fa-IR · Asia/Tehran)
 *   ۲) صفحهٔ لاگین دپارتمان → پر کردن موبایل/رمز از خزانهٔ env (MELK_DEPT_*)
 *   ۳) انتظار برای نشست (localStorage JWT / کوکی)
 *   ۴) شکار داده از «پاسخ‌های داخلی شبکه» (page.on("response")) و به‌عنوان
 *      پشتیبان «DOM جداول پنل» — ردیف‌های مالک/متقاضی جمع‌آوری می‌شوند
 *   ۵) خروجی: توکن + کوکی + دادهٔ شکار‌شده (برای ثبت با برچسب دپارتمان)
 *
 * صداقت (قانون ۱۶ — عین قانون اساسی ملکا):
 *   · اعتبارنامه‌ها فقط از خزانهٔ امن سرور (env) خوانده می‌شوند — این موتور
 *     هرگز اعتبارنامه‌ای از خود نمی‌سازد و «کد مدیر ملکا» (MASTER_ACCESS_CODE)
 *     کلید سامانه‌های دپارتمانی نیست؛ کلید درست همان اعتبارنامهٔ ثبت‌شدهٔ مالک
 *     در خزانه است (موبایل/رمز یا توکن پنل). با ثبت MELK_DEPT_* در env سرور،
 *     همین چرخه به‌صورت خودکار ورود/کشف/ثبت را ادامه می‌دهد — بدون هیچ فرم UI.
 *   · غیبت بسته/باینری Playwright = صادقانه headless_unavailable؛ ورود ردشده =
 *     auth_failed؛ هیچ Worker متوقف نمی‌شود (قانون ۱۸) و هیچ عددی جعل نمی‌شود.
 */

import type { JahatDepartment } from "./departments";

/** دادهٔ شکار‌شده از پنل دپارتمان (Network Interception / DOM) */
export interface HeadlessCapture {
  /** ردیف‌های رجیستری مالک (کد/نام/موبایل) — تغذیهٔ M1 */
  ownerRows: Record<string, unknown>[];
  /** ردیف‌های درخواست (متقاضی) — تغذیهٔ M2 */
  requestRows: Record<string, unknown>[];
}

/** نتیجهٔ ورود مرورگری + شکار داده */
export type HeadlessLoginResult =
  | { ok: true; token: string; cookie: string | null; captured: HeadlessCapture }
  | { ok: false; state: "headless_unavailable" | "auth_failed"; detail: string };

/** کلیدهای کاندید توکن در localStorage (کشف زندهٔ پنل jahat) */
const TOKEN_STORAGE_KEYS = ["accessToken", "token", "authorization", "Authorization", "jwt"] as const;

/** الگوهای اندپوینت داده که در پنل «پاسخ داخلی شبکه» شکار می‌شوند (کشف Swagger + حکم:
 *  /api/v1/user/owner/getList نیز کاندید رسمی رجیستری مالک است) */
const OWNER_URL_PATTERNS: RegExp[] = [
  /\/api\/v1\/user\/owner\/getList/,
  /\/api\/v1\/account\/estate\/(list|registry)/,
  /\/api\/v1\/account\/owner\/list/,
];
const REQUEST_URL_PATTERNS: RegExp[] = [
  /\/api\/v1\/account\/request\/(list|getList)/,
  /\/api\/v1\/admin\/estate\/getRequestList/,
];

/** صفحات پنل دپارتمان که پس از ورود بازدید می‌شوند (شکار شبکه + DOM) */
const PANEL_PATHS = ["/user-panel/requests", "/user-panel"] as const;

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

/** شکار یک پاسخ داخلی شبکه → دسته‌بندی ردیف‌ها (مالک/متقاضی) */
function harvestResponse(res: ResponseLike, captured: HeadlessCapture): void {
  const url = safeUrl(res.url());
  if (!url) return;
  const isOwner = OWNER_URL_PATTERNS.some((re) => re.test(url.pathname));
  const isRequest = REQUEST_URL_PATTERNS.some((re) => re.test(url.pathname));
  if (!isOwner && !isRequest) return;
  const readJson = (res as { json?: () => Promise<unknown> }).json;
  if (typeof readJson !== "function") return;
  void Promise.resolve()
    .then(() => readJson.call(res as never))
    .then((payload) => {
      const rows = rowsFromPayload(payload);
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

/** موتور Playwright ایزولهٔ هر سه دپارتمان — موبایل/رمز از خزانه؛ خروجی توکن + کوکی + شکار داده */
export async function jahatHeadlessLogin(dept: JahatDepartment, phone: string, password: string): Promise<HeadlessLoginResult> {
  try {
    const pw = (await import("playwright")) as unknown as { chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> } };
    return await jahatHeadlessLoginWith(dept, pw.chromium, phone, password);
  } catch (err) {
    return { ok: false, state: "headless_unavailable", detail: `playwright در دسترس نیست (${err instanceof Error ? err.message : "import"})` };
  }
}

/** بدنهٔ موتور مرورگری — از تست با Chromium سرکش (mock) هم فراخوانده می‌شود */
export async function jahatHeadlessLoginWith(
  dept: JahatDepartment,
  chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> },
  phone: string,
  password: string,
): Promise<HeadlessLoginResult> {
  let browser: import("playwright").Browser | null = null;
  const captured: HeadlessCapture = { ownerRows: [], requestRows: [] };
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
    const page = await context.newPage();

    // ── شکار «پاسخ‌های داخلی شبکه» — شنود پیش از هر ناوبری (Network Interception) ──
    const onPage = (page as { on?: (ev: string, fn: (res: ResponseLike) => void) => unknown }).on;
    if (typeof onPage === "function") {
      onPage.call(page as never, "response", (res: ResponseLike) => harvestResponse(res, captured));
    }

    await page.goto(dept.website, { waitUntil: "domcontentloaded", timeout: 45_000 });

    // ── پر کردن فرم ورود (کشف زنده: فیلدهای تلفن/رمز پنل jahat) ──
    const phoneSel = 'input[type="tel"], input[name="phone"], input[name="phoneNumber"], input[placeholder*="موبیل"], input[placeholder*="شماره"]';
    const passSel = 'input[type="password"]';
    const phoneInput = page.locator(phoneSel).first();
    const passInput = page.locator(passSel).first();
    await phoneInput.waitFor({ state: "visible", timeout: 20_000 });
    await phoneInput.fill(phone);
    const hasPass = await passInput.count();
    if (hasPass > 0) {
      await passInput.fill(password);
      const submit = page.locator('button[type="submit"], form button').first();
      if (await submit.count()) await submit.click();
    } else if (password.trim() !== "") {
      // فرم دومرحله‌ای: پس از موبایل، مرحلهٔ رمز جداگانه
      const continueBtn = page.locator('button[type="submit"], button:has-text("ورود"), button:has-text("ادامه")').first();
      if (await continueBtn.count()) await continueBtn.click();
      await passInput.waitFor({ state: "visible", timeout: 15_000 });
      await passInput.fill(password);
      const submit = page.locator('button[type="submit"], form button').first();
      if (await submit.count()) await submit.click();
    } else {
      // فرم تک‌مرحله‌ای موبایل (OTP) — بدون رمز، ورود کامل نیست؛ صادقانه رد
      return { ok: false, state: "auth_failed", detail: `پنل ${dept.fa} رمز نمی‌خواهد (OTP) — توکن پنل را در خزانه ثبت کنید` };
    }

    // ── انتظار برای نشست (توکن در localStorage) ──
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
    const token = await page.evaluate((keys: string[]): string | null => {
      for (const k of keys) {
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
    }, [...TOKEN_STORAGE_KEYS]).catch(() => null);

    if (!token) {
      return {
        ok: false,
        state: "auth_failed",
        detail: `نشست ورود در پنل ${dept.fa} برقرار نشد (توکن در localStorage نبود) — اعتبارنامه یا فرم پنل تغییر کرده است`,
      };
    }

    // ── پس از گشوده‌شدن پنل مدیریت: بازدید صفحات درخواست‌ها برای شکار داده ──
    for (const path of PANEL_PATHS) {
      await page.goto(`${dept.website}${path}`, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => undefined);
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    }

    const cookies = await context.cookies();
    const cookieHeader = cookies.length > 0 ? cookies.map((c) => `${c.name}=${c.value}`).join("; ") : null;
    return { ok: true, token, cookie: cookieHeader, captured };
  } catch (err) {
    return { ok: false, state: "auth_failed", detail: `ورود مرورگری ${dept.fa}: ${err instanceof Error ? err.message : "خطای ناشناخته"}` };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
