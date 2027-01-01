// DIR-step2-GOLDEN300 — E2E بصری روی بیلد زنده (حذفیات گام صفر + گراف تماس)
// ورود مدیر → M1 (بدون کارت «کارشناسان فعال» · چهار KPI) → M2 (بدون «کارشناسان ثبت‌کننده») → بخش بروزرسانی
import { chromium } from "playwright";

const SHOTS = "/tmp/render";
const browser = await chromium.launch({
  executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome",
  args: ["--no-sandbox"],
});
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 } });
const page = await ctx.newPage();
const out = {};
try {
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
  await input.fill("80211186");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(7000);

  // ── M1: فهرست آگهی‌ها ──
  await page.goto("http://127.0.0.1:3000/?tile=arm-listings", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const m1 = await page.evaluate(() => document.body.innerText);
  out.m1_hasExpertsKpi = m1.includes("کارشناسان فعال");
  out.m1_hasOwnerInfoKpi = m1.includes("اطلاعات مالک");
  out.m1_kpiCount = await page.locator("#m1-kpi-section > *").count();
  await page.screenshot({ path: `${SHOTS}/g300-01-m1.png` });

  // ── M2: فهرست درخواست‌ها ──
  await page.goto("http://127.0.0.1:3000/?tile=arm-requests", { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const m2 = await page.evaluate(() => document.body.innerText);
  out.m2_hasRegistrarKpi = m2.includes("کارشناسان ثبت\u200cکننده") || m2.includes("کارشناسان ثبت‌کننده");
  out.m2_hasApplicantInfoKpi = m2.includes("اطلاعات متقاضی");
  out.m2_kpiCount = await page.locator("#m2-kpi-section > *").count();
  await page.screenshot({ path: `${SHOTS}/g300-02-m2.png` });

  // ── بخش بروزرسانی (فوق پیشرفته) روی M1 ──
  out.m1_superUpdate = await page.evaluate(() => document.body.innerText.includes("بروزرسانی"));

  console.log("VERDICT-JSON: " + JSON.stringify(out));
  const pass =
    !out.m1_hasExpertsKpi && !out.m2_hasRegistrarKpi &&
    out.m1_kpiCount === 4 && out.m2_kpiCount === 4 &&
    out.m1_hasOwnerInfoKpi && out.m2_hasApplicantInfoKpi;
  console.log(pass ? "E2E-PASS ✓" : "E2E-FAIL ✗");
} catch (e) {
  console.log("E2E-ERROR: " + String(e).slice(0, 200));
  console.log("VERDICT-JSON: " + JSON.stringify(out));
} finally {
  await browser.close();
}
