#!/usr/bin/env bun
/** دیاگ ۲ — ایندکس دقیق ستون‌های M2 و M1 */
import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 950 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(2500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
// صبر مطمئن ورود: تا ظاهر شدن ناوبری پایین (تا ۴۵ث)
await page.locator('button[aria-label*="درخواست"], nav button').first().waitFor({ timeout: 45_000 }).catch(() => undefined);
await page.waitForTimeout(3000);

const navBtn = page.locator('button[aria-label*="درخواست"]').first();
await navBtn.waitFor({ timeout: 20_000 }).catch(async () => {
  // جایگزین: دکمهٔ متنی ناوبری
  await page.locator("nav button, [role=tab]").filter({ hasText: /درخواست/ }).first().click();
});
await navBtn.click();
await page.waitForTimeout(9000);
await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
await page.waitForTimeout(900);
await page.locator("#arm-request-departments-filter button").filter({ hasText: "RLM" }).first().click();
await page.waitForTimeout(4500);
let info = await page.evaluate(() => {
  const headers = Array.from(document.querySelectorAll("table thead th")).map((th) => (th.textContent ?? "").trim());
  const row = Array.from(document.querySelectorAll("table tbody tr")).slice(0, 2).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim().slice(0, 30)),
  );
  return { headers, row };
});
console.log("M2 headers:", JSON.stringify(info.headers));
console.log("M2 RLM rows:", JSON.stringify(info.row, null, 1));

// M1
await page.locator('button[aria-label*="آگهی"]').first().click();
await page.waitForTimeout(9000);
info = await page.evaluate(() => {
  const headers = Array.from(document.querySelectorAll("table thead th")).map((th) => (th.textContent ?? "").trim());
  const row = Array.from(document.querySelectorAll("table tbody tr")).slice(0, 2).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim().slice(0, 30)),
  );
  return { headers, row };
});
console.log("\nM1 headers:", JSON.stringify(info.headers));
console.log("M1 rows:", JSON.stringify(info.row, null, 1));
await browser.close();
