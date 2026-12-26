// وارسی بصری E2E — ورود مدیر از فرم رسمی + داشبورد + فهرست درخواست (M2 متقاضی)
import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-158.0.8127.107/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 } });
const page = await ctx.newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
await page.screenshot({ path: "/tmp/render/m2-01-login.png" });
// فرم کد مدیر — DIR-MASTER-TOUCH: تنها کلید ورود
const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
await input.fill("80211186");
await page.keyboard.press("Enter");
await page.waitForTimeout(6000);
await page.screenshot({ path: "/tmp/render/m2-02-dashboard.png" });
const body = await page.evaluate(() => document.body.innerText.slice(0, 400));
console.log("BODY:", body.replace(/\n+/g, " | ").slice(0, 380));
await browser.close();
