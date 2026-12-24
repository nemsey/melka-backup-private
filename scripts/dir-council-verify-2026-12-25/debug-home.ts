/** دیباگ — اسکرین‌شات پنل پس از ورود برای دیدن وضعیت واقعی */
import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(8000);
const txt = await page.evaluate(() => document.body.innerText);
console.log("=== page text (first 600 chars) ===");
console.log(txt.slice(0, 600));
console.log("=== buttons with aria-label ===");
const btns = await page.evaluate(() => Array.from(document.querySelectorAll("button[aria-label]")).map((b) => (b as HTMLButtonElement).getAttribute("aria-label")).slice(0, 20));
console.log(JSON.stringify(btns, null, 1));
await page.screenshot({ path: "/tmp/render/debug-home.png" });
await browser.close();
