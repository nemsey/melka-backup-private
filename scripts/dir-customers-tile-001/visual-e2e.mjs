// DIR-CUSTOMERS-TILE-001 — E2E بصری روی بیلد زنده
// ورود مدیر → هوم (هشت کاشی + مشتریان) → کاشی مشتریان → M2 ستون «ثبت مشتری» (یک‌ضربه)
// → ثبت مشتری → کاشی مشتریان (پرونده + KPI) → ثبت اقدام بدون-تایپ → خط زمانی
import { chromium } from "playwright";
import { existsSync } from "node:fs";

const SHOTS = "/tmp/render";
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();

const log = (...a) => console.log("[e2e]", ...a);

try {
  // ── ۱) ورود مدیر — فقط یک‌بار (نشست ذخیره و بازاستفاده — احترام به محدودندهٔ نرخ ۵/۱۵دقیقه) ──
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const needsLogin = await page.locator('input[type="tel"], input[inputmode="numeric"]').first().isVisible().catch(() => false);
  if (needsLogin) {
    const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
    await input.fill("80211186");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(8000);
  }
  await ctx.storageState({ path: STATE });
  await page.screenshot({ path: `${SHOTS}/cust-01-home.png` });
  const homeText = await page.evaluate(() => document.body.innerText);
  log("هوم شامل «مشتریان»:", homeText.includes("مشتریان"));

  // ── ۲) کاشی مشتریان — حالت آغازین (راهنمای ستون ثبت) ──
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${SHOTS}/cust-02-customers-empty.png` });
  const emptyText = await page.evaluate(() => document.body.innerText);
  log("کاشی مشتریان باز شد — KPI امروز/معوق:", emptyText.includes("امروز"), emptyText.includes("معوق"));

  // ── ۳) M2 — ستون «ثبت مشتری» ──
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(15000);
  await page.screenshot({ path: `${SHOTS}/cust-03-m2-column.png`, fullPage: false });
  const m2Text = await page.evaluate(() => document.body.innerText);
  log("M2 ستون «ثبت مشتری»:", m2Text.includes("ثبت مشتری"));

  // یافتن دکمهٔ «ثبت مشتری»ی که ردیفش موبایل دارد — از دکمه‌های جدول مجازی
  const regBtns = page.locator('button:has-text("ثبت مشتری")');
  const regCount = await regBtns.count();
  log("دکمه‌های ثبت مشتری نمایان:", regCount);
  let registered = false;
  for (let i = 0; i < Math.min(regCount, 25); i++) {
    const btn = regBtns.nth(i);
    const row = btn.locator("xpath=ancestor::tr").first();
    const rowText = await row.innerText().catch(() => "");
    if (rowText.includes("موبایل ندارد")) continue;
    await btn.scrollIntoViewIfNeeded().catch(() => {});
    await btn.click();
    await page.waitForTimeout(3500);
    const after = await page.evaluate(() => document.body.innerText);
    if (after.includes("در پیگیری") || after.includes("مشتری ثبت شد")) {
      registered = true;
      await page.screenshot({ path: `${SHOTS}/cust-04-m2-registered.png` });
      log("ثبت مشتری یک‌ضربه: انجام شد ✓");
      break;
    }
  }
  log("نتیجهٔ ثبت:", registered);

  // ── ۴) کاشی مشتریان — پروندهٔ تازه + KPI ──
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(10000);
  await page.screenshot({ path: `${SHOTS}/cust-05-customers-case.png` });
  const custText = await page.evaluate(() => document.body.innerText);
  log("KPI زنده:", ["امروز", "معوق", "مشروط", "فعال"].every((k) => custText.includes(k)));

  // تب «پرونده‌ها» + خط زمانی
  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  if ((await casesTab.count()) > 0) {
    await casesTab.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/cust-06-cases-table.png` });
    const tableText = await page.evaluate(() => document.body.innerText);
    log("جدول پرونده‌ها (آخرین خدمت/اقدام بعدی):", tableText.includes("اقدام بعدی"), tableText.includes("آخرین خدمت"));
    const tlBtns = page.locator('button[aria-label*="خط زمانی"]');
    const n = await tlBtns.count();
    log("دکمه‌های خط زمانی:", n);
    if (n > 0) {
      await tlBtns.first().click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: `${SHOTS}/cust-07-timeline.png` });
      const tlText = await page.evaluate(() => document.body.innerText);
      log("خط زمانی مشتری:", tlText.includes("خط زمانی"), tlText.includes("ثبت مشتری"));
    }
  }

  // ── ۵) ثبت اقدام بدون-تایپ (دیالوگ چیپی) ──
  const actBtn = page.locator('button:has-text("ثبت نتیجه")').first();
  if ((await actBtn.count()) > 0) {
    await actBtn.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/cust-08-action-dialog.png` });
    const dlg = await page.evaluate(() => document.body.innerText);
    log("دیالوگ بدون-تایپ (چه اقدامی/قانون خودکار):", dlg.includes("چه اقدامی"), dlg.includes("قانون خودکار"));
    const visitChip = page.locator('button:has-text("بازدید")').first();
    if ((await visitChip.count()) > 0) { await visitChip.click(); await page.waitForTimeout(600); }
    const likedChip = page.locator('button:has-text("پسندید")').first();
    if ((await likedChip.count()) > 0) { await likedChip.click(); await page.waitForTimeout(600); }
    await page.screenshot({ path: `${SHOTS}/cust-09-action-filled.png` });
    const submitBtn = page.locator('button:has-text("ثبت اقدام")').last();
    if ((await submitBtn.count()) > 0) {
      await submitBtn.click();
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `${SHOTS}/cust-10-action-saved.png` });
      const saved = await page.evaluate(() => document.body.innerText);
      log("اقدام ثبت شد (پیگیری بعدی):", saved.includes("اقدام ثبت شد") || saved.includes("پیگیری بعدی"));
    }
  }

  log("E2E COMPLETE ✓");
} catch (e) {
  console.error("[e2e] FAILED:", e.message);
  await page.screenshot({ path: `${SHOTS}/cust-99-fail.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
