/**
 * ورود مرورگری آذرملک (Headless Integration) — DIR-SYNERGY-MASTER (فاز اول/۳)
 * ---------------------------------------------------------------------------
 * آذرملک مسیر REST مستقیم ورود ندارد؛ به حکم شورا یک محیط ایزوله
 * (Playwright/Chromium) به‌عنوان «کاربر مجاز» — با همان اعتبارنامهٔ خزانه —
 * وارد پنل می‌شود و نشست (authorization token) را از نشست زندهٔ مرورگر برمی‌دارد:
 *
 *   ۱) launch chromium headless در کانتکست ایزوله
 *   ۲) صفحهٔ ورود پنل آذرملک → پر کردن موبایل/رمز از خزانه (env)
 *   ۳) انتظار برای نشست (localStorage JWT / کوکی) — بستن مودال/پاپ‌آپ در صورت حضور
 *   ۴) استخراج توکن authorization + کوکی نشست → JahatSession (via: "headless")
 *
 * بارگذاری Playwright «تنبل» است (await import) — غیبت بسته/باینری = صادقانه
 * headless_unavailable (قانون ۱۶)؛ هیچ Worker متوقف نمی‌شود (قانون ۱۸).
 */

/** نتیجهٔ ورود مرورگری */
export type HeadlessLoginResult =
  | { ok: true; token: string; cookie: string | null }
  | { ok: false; state: "headless_unavailable" | "auth_failed"; detail: string };

/** پنل ورود آذرملک (سامانهٔ جست‌وجومحور — خود وب‌سایت) */
const AZM_LOGIN_URL = "https://azarmelk.com";

/** کلیدهای کاندید توکن در localStorage (کشف زندهٔ پنل jahat) */
const TOKEN_STORAGE_KEYS = ["accessToken", "token", "authorization", "Authorization", "jwt"] as const;

/**
 * ورود مرورگری ایزولهٔ آذرملک — موبایل/رمز از خزانه؛ خروجی توکن + کوکی.
 * ⚠ فقط از owner-discovery.ts فراخوانده می‌شود (زیر قفل discovery:dept:azarmelk).
 */
export async function azarmelkHeadlessLogin(phone: string, password: string): Promise<HeadlessLoginResult> {
  try {
    const pw = (await import("playwright")) as unknown as { chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> } };
    return await azarmelkHeadlessLoginWith(pw.chromium, phone, password);
  } catch (err) {
    return { ok: false, state: "headless_unavailable", detail: `playwright در دسترس نیست (${err instanceof Error ? err.message : "import"})` };
  }
}

/** بدنهٔ ورود مرورگری — از تست با Chromium سرکش (mock) هم فراخوانده می‌شود */
export async function azarmelkHeadlessLoginWith(
  chromium: { launch: (opts?: { headless?: boolean }) => Promise<import("playwright").Browser> },
  phone: string,
  password: string,
): Promise<HeadlessLoginResult> {
  let browser: import("playwright").Browser | null = null;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
    const page = await context.newPage();
    await page.goto(AZM_LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });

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
      // دکمهٔ ورود — نخستین دکمهٔ فرم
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
      return { ok: false, state: "auth_failed", detail: "پنل آذرملک رمز نمی‌خواهد (OTP) — توکن پنل را در خزانه ثبت کنید" };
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

    const cookies = await context.cookies();
    const cookieHeader = cookies.length > 0 ? cookies.map((c) => `${c.name}=${c.value}`).join("; ") : null;

    if (token) {
      return { ok: true, token, cookie: cookieHeader };
    }
    return {
      ok: false,
      state: "auth_failed",
      detail: "نشست ورود در پنل برقرار نشد (توکن در localStorage نبود) — اعتبارنامه یا فرم پنل تغییر کرده است",
    };
  } catch (err) {
    return { ok: false, state: "auth_failed", detail: `ورود مرورگری آذرملک: ${err instanceof Error ? err.message : "خطای ناشناخته"}` };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
