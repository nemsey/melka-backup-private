import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 400)));
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(8000);
  console.log("== visit customers ==");
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(6000);
  console.log("== visit arm-requests ==");
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(14000);
  const t = await page.evaluate(() => document.body.innerText);
  console.log("M2 body starts:", t.replace(/\n+/g, " | ").slice(0, 260));
  console.log("has ثبت مشتری:", t.includes("ثبت مشتری"));
  console.log("has درخواست‌های ملک تبریز:", t.includes("درخواست‌های ملک تبریز"));
  console.log("error state:", t.includes("خطا") || t.includes("ناموفق"));
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
