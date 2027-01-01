import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(`[console.${m.type()}]`, m.text().slice(0, 400)); });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 500)));
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  if (await input.isVisible().catch(() => false)) { await input.fill("80211186"); await page.keyboard.press("Enter"); await page.waitForTimeout(9000); }
  const t1 = await page.evaluate(() => document.body.innerText);
  console.log("HOME ok:", t1.includes("مشتریان"), "| error-page:", t1.includes("خطای غیرمنتظره"));
  console.log("== goto customers ==");
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(8000);
  const t2 = await page.evaluate(() => document.body.innerText);
  console.log("CUSTOMERS ok:", t2.includes("امروز"), t2.includes("معوق"), "| error-page:", t2.includes("خطای غیرمنتظره"));
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
