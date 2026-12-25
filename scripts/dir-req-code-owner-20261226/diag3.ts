#!/usr/bin/env bun
/** دیاگ ۳ — سرستون‌ها + ایندکس کارشناس/مالک + سلول‌های واقعی (پس از بستن پنل فیلتر) */
import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 950 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(2500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.locator('button[aria-label*="درخواست"]').first().waitFor({ timeout: 45_000 });
await page.waitForTimeout(2000);

// M2 — RLM
await page.locator('button[aria-label*="درخواست"]').first().click();
await page.waitForTimeout(10000);
await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
await page.waitForTimeout(900);
await page.locator("#arm-request-departments-filter button").filter({ hasText: "RLM" }).first().click();
await page.waitForTimeout(6000);
await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click(); // بستن پنل
await page.waitForTimeout(1500);
await page.evaluate(() => window.scrollBy(0, 2200));
await page.waitForTimeout(2000);
const m2 = await page.evaluate(() => {
  const headers = Array.from(document.querySelectorAll("table thead th")).map((th, i) => `${i}:${(th.textContent ?? "").trim().slice(0, 16)}`);
  const rows = Array.from(document.querySelectorAll("table tbody tr")).slice(0, 4).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim().slice(0, 24)),
  );
  return { headers, rows, rowCount: document.querySelectorAll("table tbody tr").length };
});
console.log("M2 headers:", JSON.stringify(m2.headers));
console.log("M2 rowCount:", m2.rowCount);
console.log("M2 RLM rows:", JSON.stringify(m2.rows, null, 1));
await page.screenshot({ path: "/home/z/my-project/scripts/dir-req-code-owner-20261226/out/diag3-m2-rlm.png" });

// M2 — AZM
await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
await page.waitForTimeout(900);
await page.locator("#arm-request-departments-filter button").filter({ hasText: "RLM" }).first().click();
await page.waitForTimeout(1000);
await page.locator("#arm-request-departments-filter button").filter({ hasText: "AZM" }).first().click();
await page.waitForTimeout(6000);
await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
await page.waitForTimeout(1500);
const m2azm = await page.evaluate(() => {
  const headers = Array.from(document.querySelectorAll("table thead th")).map((th, i) => `${i}:${(th.textContent ?? "").trim().slice(0, 16)}`);
  const rows = Array.from(document.querySelectorAll("table tbody tr")).slice(0, 3).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim().slice(0, 24)),
  );
  return { headers, rows, rowCount: document.querySelectorAll("table tbody tr").length };
});
console.log("\nM2 AZM rowCount:", m2azm.rowCount);
console.log("M2 AZM rows:", JSON.stringify(m2azm.rows, null, 1));
await browser.close();
