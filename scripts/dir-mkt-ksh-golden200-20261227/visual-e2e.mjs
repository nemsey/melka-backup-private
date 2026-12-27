// DIR-MKT-KSH-GOLDEN200-20261227 — E2E بصری روی بیلد زنده b50d5b4
// ورود مدیر → داشبورد → M1 (فیلتر MKT — مالکان پیوند طلایی) → پنل هوش پوشش طلایی
import { chromium } from "playwright";

const SHOTS = "/tmp/render";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-158.0.8127.107/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 } });
const page = await ctx.newPage();

try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  await page.screenshot({ path: `${SHOTS}/g200-01-login.png` });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${SHOTS}/g200-02-dashboard.png` });

  // ناوبری به M1 (فهرست آگهی‌ها)
  const m1 = page.locator('[data-testid="tile-m1"], [data-tile="m1"], text=آگهی').first();
  await m1.click().catch(async () => {
    await page.goto("http://127.0.0.1:3000/?tile=arm-listings", { waitUntil: "networkidle", timeout: 60000 });
  });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${SHOTS}/g200-03-m1.png` });
  const m1Body = await page.evaluate(() => document.body.innerText.slice(0, 500));
  console.log("M1 BODY:", m1Body.replace(/\n+/g, " | ").slice(0, 450));

  // پنل هوش پوشش طلایی — اگر بخش فوق پیشرفته هوشمند رندر شده باشد
  const goldenPanel = await page.locator('[data-testid="super-update-golden-panel"]').count();
  console.log("GOLDEN PANEL on M1:", goldenPanel);
  const goldenTitle = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="super-list-update"]');
    return el ? el.getAttribute("aria-label") : null;
  });
  console.log("SECTION ARIA:", goldenTitle);

  if (goldenPanel > 0) {
    const insight = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="golden-smart-insight"]');
      return el ? el.textContent?.slice(0, 250) : null;
    });
    console.log("SMART INSIGHT:", insight);
    const bars = await page.evaluate(() => {
      const out = [];
      for (const b of document.querySelectorAll('[data-testid^="golden-bar-"]')) {
        out.push({
          dept: b.getAttribute("data-testid")?.replace("golden-bar-", ""),
          width: (b.firstElementChild && b.firstElementChild.style) ? b.firstElementChild.style.width : null,
        });
      }
      return out;
    });
    console.log("GOLDEN BARS:", JSON.stringify(bars));
    await page.screenshot({ path: `${SHOTS}/g200-04-golden-panel.png` });
  }

  // M2 — پنل متقاضی (ناوبری از داشبورد: کاشی درخواست‌ها)
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2500);
  // کلیک روی کاشی M2 در داشبورد (اولین کارت حاوی «درخواست»)
  const m2tile = page.locator("text=درخواست").first();
  await m2tile.click().catch(() => {});
  await page.waitForTimeout(5000);
  const goldenPanelM2 = await page.locator('[data-testid="super-update-golden-panel"]').count();
  console.log("GOLDEN PANEL on M2:", goldenPanelM2);
  if (goldenPanelM2 > 0) {
    const insightM2 = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="golden-smart-insight"]');
      return el ? el.textContent?.slice(0, 250) : null;
    });
    console.log("M2 SMART INSIGHT:", insightM2);
    const barsM2 = await page.evaluate(() => {
      const out = [];
      for (const b of document.querySelectorAll('[data-testid^="golden-bar-"]')) {
        out.push({
          dept: b.getAttribute("data-testid")?.replace("golden-bar-", ""),
          width: (b.firstElementChild && b.firstElementChild.style) ? b.firstElementChild.style.width : null,
        });
      }
      return out;
    });
    console.log("M2 GOLDEN BARS:", JSON.stringify(barsM2));
  }
  await page.screenshot({ path: `${SHOTS}/g200-05-m2-golden.png`, fullPage: false });

  console.log("E2E OK");
} catch (e) {
  console.error("E2E FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
} finally {
  await browser.close();
}
