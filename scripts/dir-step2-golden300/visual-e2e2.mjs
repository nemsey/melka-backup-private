// DIR-step2-GOLDEN300 — E2E فاز ۲: تشخیص ناوبری صحیح M2 + شمارش KPI
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome",
  args: ["--no-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 } });
const page = await ctx.newPage();
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(8000);

  // ناوبری از داشبورد — دکمه/کاشی M2 (الگوی GOLDEN200)
  const m2btn = page.locator('text=درخواست').first();
  await m2btn.click({ timeout: 8000 }).catch(async () => {
    await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "domcontentloaded", timeout: 60000 });
  });
  // پنجرهٔ بارگذاری KPI — تا ۲۰ث
  await page.waitForSelector("#m2-kpi-section > *", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(4000);
  const body = await page.evaluate(() => document.body.innerText);
  const kpi = await page.evaluate(() => {
    const el = document.querySelector("#m2-kpi-section");
    return el ? el.children.length : -1;
  });
  console.log("KPI-CHILDREN:", kpi);
  console.log("HAS-REGISTRAR-KPI:", body.includes("کارشناسان ثبت"));
  console.log("HAS-APPLICANT-KPI:", body.includes("اطلاعات متقاضی"));
  console.log("HAS-TOTAL-KPI:", body.includes("کل درخواست"));
  console.log("BODY-HEAD:", body.replace(/\n+/g, " | ").slice(0, 260));
  await page.screenshot({ path: "/tmp/render/g300-03-m2-retry.png" });
} catch (e) {
  console.log("ERR: " + String(e).slice(0, 160));
} finally {
  await browser.close();
}
