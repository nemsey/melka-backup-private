import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
page.on("response", (r) => {
  const u = r.url();
  if (u.includes("/api/")) console.log("[api]", r.status(), u.replace("http://127.0.0.1:3000", "").slice(0, 70));
});
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  if (await input.isVisible().catch(() => false)) { await input.fill("80211186"); await page.keyboard.press("Enter"); await page.waitForTimeout(8000); }
  console.log("== customers ==");
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(6000);
  console.log("== arm-requests (long wait) ==");
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(25000);
  const t = await page.evaluate(() => document.body.innerText);
  console.log("has ثبت مشتری:", t.includes("ثبت مشتری"));
  console.log("has کل درخواست ها:", t.includes("کل درخواست"));
  console.log("body len:", t.length);
  console.log("tail 300:", t.replace(/\n+/g, " | ").slice(-320));
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
