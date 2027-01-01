import { chromium } from "playwright";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 900 } })).newPage();
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(8000);
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(9000);
  const text = await page.evaluate(() => document.body.innerText);
  console.log("CUST BODY (first 900):", text.replace(/\n+/g, " | ").slice(0, 900));
  console.log("---");
  for (const k of ["امروز", "معوق", "مشروط", "فعال", "پرونده‌ها", "فهرست درخواست", "ستون «ثبت»"])
    console.log(`has ${k}:`, text.includes(k));
  // سپس مستقیم به M2 (بدون توقف در مشتریان)
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(12000);
  const t2 = await page.evaluate(() => document.body.innerText);
  console.log("M2 after customers-visit, has ثبت مشتری:", t2.includes("ثبت مشتری"));
  const btns = await page.locator('button:has-text("ثبت مشتری")').count();
  console.log("reg buttons:", btns);
} catch (e) { console.error("FAIL:", e.message); }
finally { await browser.close(); }
