// DIR-CUSTOMERS-TILE-002 — E2E بصری دور دوم روی بیلد زنده (پس از پاک‌سازی اجرا می‌شود)
// هدف: ثبت ~۱۲ مشتری آزمونی از ستون «ثبت مشتری» M2 (جایگاه تازه: مابین شعبه و متقاضی)
// → کاشی مشتریان: سطل‌های امروز (نام کامل + کلیدهای هم‌اندازه) + جدول پرونده‌ها
// (قیمت/منطقه + سرستون چسبان هنگام اسکرول) + دیالوگ ثبت نتیجه با توضیحات + خط زمانی.
// توجه: این ثبت‌های آزمونی بلافاصله پس از E2E با دستور سادساً (پاک‌سازی کامل) حذف می‌شوند.
import { chromium } from "playwright";
import { existsSync } from "node:fs";

const SHOTS = "/tmp/render";
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
const log = (...a) => console.log("[e2e2]", ...a);

try {
  // ── ۱) ورود مدیر (نشست ذخیره — احترام به محدودندهٔ نرخ) ──
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 90000 });
  const needsLogin = await page.locator('input[type="tel"], input[inputmode="numeric"]').first().isVisible().catch(() => false);
  if (needsLogin) {
    const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
    await input.fill("80211186");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(9000);
  }
  await ctx.storageState({ path: STATE });
  await page.screenshot({ path: `${SHOTS}/r2-00-home.png` });

  // ── ۲) M2 — ستون «ثبت مشتری» مابین شعبه و متقاضی + ثبت ۱۲ مشتری آزمونی ──
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(15000);
  await page.screenshot({ path: `${SHOTS}/r2-01-m2-column-position.png` });
  const m2Text = await page.evaluate(() => document.body.innerText);
  log("M2 شامل «ثبت مشتری»:", m2Text.includes("ثبت مشتری"));
  // جایگاه ستون: در سطر سرستون، «ثبت مشتری» باید پیش از «متقاضی» بیاید
  const headerOrderOk = await page.evaluate(() => {
    const heads = [...document.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
    const iBranch = heads.findIndex((h) => h.includes("شعبه"));
    const iReg = heads.findIndex((h) => h.includes("ثبت مشتری"));
    const iApplicant = heads.findIndex((h) => h.includes("متقاضی"));
    return iBranch >= 0 && iReg === iBranch + 1 && iApplicant === iReg + 1;
  });
  log("جایگاه ستون (شعبه ← ثبت مشتری ← متقاضی):", headerOrderOk);
  await page.screenshot({ path: `${SHOTS}/r2-02-header-order.png` });

  // ثبت مشتری — تا ۱۲ مشتری (برای جدول بلندتر از پنجرهٔ اسکرول ۳۲rem)
  let registered = 0;
  for (let round = 0; round < 4 && registered < 12; round++) {
    await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForTimeout(12000);
    const btns = page.locator('button:has-text("ثبت مشتری")');
    const n = await btns.count();
    for (let i = 0; i < Math.min(n, 30) && registered < 12; i++) {
      const btn = btns.nth(i);
      const row = btn.locator("xpath=ancestor::tr").first();
      const rowText = await row.innerText().catch(() => "");
      if (rowText.includes("موبایل ندارد") || rowText.includes("در پیگیری")) continue;
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      await btn.click();
      await page.waitForTimeout(2600);
      registered += 1;
    }
  }
  log("مشتریان آزمونی ثبت‌شده:", registered);

  // ── ۳) کاشی مشتریان — سطل‌های امروز (خامساً: نام کامل + کلیدهای هم‌اندازه) ──
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `${SHOTS}/r2-03-today-buckets.png`, fullPage: true });
  const bucketOk = await page.evaluate(() => {
    const first = document.querySelector("a[href^='tel:']");
    if (!first) return { a: false };
    const callBtn = first;
    const regBtn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("ثبت نتیجه"));
    if (!regBtn) return { a: false, b: false };
    return {
      a: true,
      b: Math.abs(callBtn.getBoundingClientRect().width - regBtn.getBoundingClientRect().width) < 2, // هم‌اندازه
      c: Math.abs(callBtn.getBoundingClientRect().height - regBtn.getBoundingClientRect().height) < 2,
      d: callBtn.closest("div.flex") === regBtn.closest("div.flex"), // در یک سطر
    };
  });
  log("سطل امروز — کلیدهای هم‌اندازه در یک سطر:", JSON.stringify(bucketOk));

  // ── ۴) تب پرونده‌ها — ستون‌های قیمت/منطقه + سرستون چسبان هنگام اسکرول ──
  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  await casesTab.click();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${SHOTS}/r2-04-cases-table.png` });
  const casesCheck1 = await page.evaluate(() => {
    const heads = [...document.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
    const iCustomer = heads.findIndex((h) => h.includes("مشتری"));
    const iPrice = heads.findIndex((h) => h.includes("قیمت"));
    const iRegion = heads.findIndex((h) => h.includes("منطقه"));
    return { heads, iCustomer, iPrice, iRegion, ok: iCustomer >= 0 && iPrice === iCustomer + 1 && iRegion === iPrice + 1 };
  });
  log("جدول پرونده‌ها (مشتری ← قیمت ← منطقه):", casesCheck1.ok, "| سرستون‌ها:", casesCheck1.heads.slice(0, 6).join("،"));

  // اسکرول داخل جدول و بررسی چسبندگی سرستون (ثالثاً)
  const stickyOk = await page.evaluate(() => {
    const container = document.querySelector('[data-slot="table-container"]');
    if (!container) return { found: false };
    container.scrollTop = 600;
    return new Promise((resolve) => {
      setTimeout(() => {
        const thead = container.querySelector("thead");
        const rect = thead ? thead.getBoundingClientRect() : null;
        const cRect = container.getBoundingClientRect();
        resolve({
          found: true,
          scrolled: container.scrollTop > 100,
          theadVisible: !!rect && rect.top >= cRect.top - 2 && rect.top <= cRect.top + 8,
          theadText: thead?.textContent?.slice(0, 40) ?? "",
        });
      }, 600);
    });
  });
  log("سرستون چسبان پس از اسکرول ۶۰۰px:", JSON.stringify(stickyOk));
  await page.screenshot({ path: `${SHOTS}/r2-05-cases-scrolled-sticky.png` });

  // ── ۵) دیالوگ ثبت نتیجه با توضیحات + خط زمانی (ثانیاً) ──
  const actBtn = page.locator('button:has-text("ثبت نتیجه")').first();
  await actBtn.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/r2-06-dialog-top.png` });
  const dlgText = await page.evaluate(() => document.body.innerText);
  log("دیالوگ شامل «توضیحات»:", dlgText.includes("توضیحات"));
  // انتخاب: بازدید + مشروط + تایپ توضیحات
  const visitChip = page.locator('button:has-text("بازدید")').first();
  await visitChip.click();
  await page.waitForTimeout(300);
  const condChip = page.locator('button:has-text("مشروط")').first();
  await condChip.click();
  await page.waitForTimeout(300);
  const ta = page.locator("textarea").first();
  await ta.fill("تعهد پرداخت نقدی پس از فروش خانهٔ فعلی — همراه مادرش بازدید می‌کند");
  await page.screenshot({ path: `${SHOTS}/r2-07-dialog-note.png` });
  const submit = page.locator('button:has-text("ثبت اقدام")').first();
  await submit.click();
  await page.waitForTimeout(3500);
  // خط زمانی باز + اسکرین‌شات توضیحات با فونت ریز
  const tlBtn = page.locator('button[aria-label*="خط زمانی"], button[aria-label*="نمایش خط زمانی"]').first();
  if ((await tlBtn.count()) > 0) {
    await tlBtn.scrollIntoViewIfNeeded().catch(() => {});
    await tlBtn.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/r2-08-timeline-note.png` });
    const tlText = await page.evaluate(() => document.body.innerText);
    log("خط زمانی شامل توضیحات:", tlText.includes("تعهد پرداخت نقدی"));
  }
  const priceShown = await page.evaluate(() => document.body.innerText.includes("تومان"));
  log("ستون قیمت مقدار دارد (تومان):", priceShown);

  await page.screenshot({ path: `${SHOTS}/r2-09-final.png`, fullPage: false });
  log("E2E دور دوم کامل شد — این ثبت‌ها با دستور سادساً پاک می‌شوند");
} catch (e) {
  console.error("[e2e2] ERROR:", e?.message ?? e);
  await page.screenshot({ path: `${SHOTS}/r2-error.png` }).catch(() => {});
} finally {
  await browser.close();
}
