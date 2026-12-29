import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
async function checkTile(url, marker) {
  await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(9000);
  const t = await page.evaluate(() => document.body.innerText);
  console.log(`[${marker}] stage-home=${t.includes("وضعیت اتصال‌ها") && !t.includes("پرونده‌ها")} | has-${marker}:`, t.includes(marker));
  return t;
}
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  if (await input.isVisible().catch(() => false)) { await input.fill("80211186"); await page.keyboard.press("Enter"); await page.waitForTimeout(8000); }
  console.log("== nav 1: arm-requests (پس از لاگین) ==");
  await checkTile("http://127.0.0.1:3000/?tile=arm-requests", "ثبت مشتری");
  console.log("== nav 2: بازگشت به هوم ==");
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(5000);
  console.log("== nav 3: دوباره arm-requests (دومین ?tile=) ==");
  await checkTile("http://127.0.0.1:3000/?tile=arm-requests", "ثبت مشتری");
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
