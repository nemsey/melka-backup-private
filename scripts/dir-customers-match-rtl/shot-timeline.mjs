// گام ۲ (راست‌چینی خط زمانی) — شات عینی از خط زمانی کاشی مشتریان روی بیلد زنده
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";

const SHOTS = "/tmp/render";
mkdirSync(SHOTS, { recursive: true });
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
const log = (...a) => console.log("[shot]", ...a);

try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const needsLogin = await page.locator('input[type="tel"], input[inputmode="numeric"]').first().isVisible().catch(() => false);
  if (needsLogin) {
    const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
    await input.fill("80211186");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(8000);
  }
  await ctx.storageState({ path: STATE });

  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${SHOTS}/tl-01-customers.png` });

  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  if ((await casesTab.count()) > 0) {
    await casesTab.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/tl-02-cases.png` });
  }

  const tlBtns = page.locator('button[aria-label*="خط زمانی"]');
  const n = await tlBtns.count();
  log("دکمه‌های خط زمانی:", n);
  if (n > 0) {
    await tlBtns.first().scrollIntoViewIfNeeded().catch(() => {});
    await tlBtns.first().click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/tl-03-timeline.png`, fullPage: false });
    const tl = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="related-listings"], ol');
      return el ? getComputedStyle(el).direction + " | " + document.documentElement.dir : "no-timeline-el";
    });
    log("direction:", tl);
  }
  const body = await page.evaluate(() => document.body.innerText);
  log("خط زمانی باز شد:", body.includes("خط زمانی"));
} catch (e) {
  console.error("[shot] خطا:", String(e).slice(0, 300));
} finally {
  await browser.close();
}
