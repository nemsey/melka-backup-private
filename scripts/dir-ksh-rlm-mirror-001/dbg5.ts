import { chromium } from "playwright";
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
// صبر سازگار تا ظهور کارت کارشناسان
try {
  await page.waitForSelector('button:has-text("کارشناسان")', { timeout: 30000 });
} catch { console.log("کارت نیامد — متن:", (await page.evaluate(() => document.body.innerText)).slice(0, 150)); process.exit(1); }
await page.waitForTimeout(1000);
const btns = await page.evaluate(() => Array.from(document.querySelectorAll("button")).map(b => ({ aria: b.getAttribute("aria-label"), text: b.textContent?.trim().slice(0, 40) })).filter(x => x.text?.includes("کارشناس") || x.aria?.includes("کارشناس")).slice(0, 5));
console.log("BTN:", JSON.stringify(btns, null, 1));
await page.locator('button:has-text("کارشناسان")').first().click();
await page.waitForTimeout(7000);
const t = await page.evaluate(() => document.body.innerText);
console.log("پنل بینش:", t.includes("بینش‌های ایجنت هوشمند"), "| جدول پوشش:", t.includes("پوشش اطلاعات فهرست"), "| کل:", t.includes("کل کارشناسان و کارکنان"), "| فهرست:", t.includes("فهرست کارشناسان و کارکنان"));
await browser.close();
