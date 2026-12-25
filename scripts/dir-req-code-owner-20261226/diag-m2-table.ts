#!/usr/bin/env bun
/** دیاگ — ساختار جدول M2 + چیپ‌های دپارتمان برای E2E دقیق‌تر */
import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(8000);
await page.locator('button[aria-label*="درخواست"]').first().click();
await page.waitForTimeout(9000);

// چیپ‌های دپارتمان
const chips = await page.evaluate(() => {
  const el = document.querySelector("#arm-request-departments-filter") ?? document.body;
  return Array.from(el.querySelectorAll("button")).map((b) => ({ text: (b.textContent ?? "").trim(), id: b.id, cls: b.className.slice(0, 50) }));
});
console.log("chips:", JSON.stringify(chips, null, 1));

// سرستون‌های جدول
const headers = await page.evaluate(() =>
  Array.from(document.querySelectorAll("table thead th")).map((th) => (th.textContent ?? "").trim()),
);
console.log("headers:", JSON.stringify(headers));

// سه ردیف اول — همهٔ سلول‌ها
const rows = await page.evaluate(() =>
  Array.from(document.querySelectorAll("table tbody tr")).slice(0, 3).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => (td.textContent ?? "").trim().slice(0, 26)),
  ),
);
console.log("rows:", JSON.stringify(rows, null, 1));
await browser.close();
