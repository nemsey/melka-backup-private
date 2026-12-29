import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(8000);
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(12000);
  const text = await page.evaluate(() => document.body.innerText);
  console.log("M2 BODY (first 1200):", text.replace(/\n+/g, " | ").slice(0, 1200));
  console.log("---");
  console.log("has ثبت مشتری:", text.includes("ثبت مشتری"));
  console.log("table headers:", await page.locator("table thead th").allInnerTexts().catch(() => "no table"));
  await page.screenshot({ path: "/tmp/render/m2probe.png" });
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
