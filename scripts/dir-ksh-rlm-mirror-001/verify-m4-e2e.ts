/**
 * گارد E2E گام دوم (حذفیات M4) — وارسی زندهٔ کاشی کارشناسان روی اپ تولیدی
 * ✓ پنل «بینش‌های ایجنت هوشمند» حذف · ✓ «جدول پوشش اطلاعات فهرست» حذف
 * ✓ شاخص «کل کارشناسان و کارکنان» حفظ · ✓ فهرست حاضر
 */
import { chromium } from "playwright";

const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1200);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(6000);
// انتخاب‌گر پایدار: دکمهٔ کاشی با aria-label
await page.locator('button[aria-label*="کارشناسان"]').first().click();
await page.waitForTimeout(6500);
const m4text = await page.evaluate(() => document.body.innerText);
const checks = {
  agentPanel: m4text.includes("بینش‌های ایجنت هوشمند"),
  coverageTable: m4text.includes("پوشش اطلاعات فهرست"),
  totalKpi: m4text.includes("کل کارشناسان و کارکنان"),
  listHeader: m4text.includes("فهرست کارشناسان و کارکنان"),
};
const styleCount = await page.evaluate(() => document.querySelectorAll("link[rel=stylesheet]").length);
let ok = !checks.agentPanel && !checks.coverageTable && checks.totalKpi && checks.listHeader && styleCount > 0;
console.log(`${!checks.agentPanel ? "✓" : "✗"} پنل «بینش‌های ایجنت هوشمند» حذف شده`);
console.log(`${!checks.coverageTable ? "✓" : "✗"} «جدول پوشش اطلاعات فهرست» حذف شده`);
console.log(`${checks.totalKpi ? "✓" : "✗"} شاخص «کل کارشناسان و کارکنان» حفظ شده`);
console.log(`${checks.listHeader ? "✓" : "✗"} فهرست کارشناسان حاضر`);
console.log(`${styleCount > 0 ? "✓" : "✗"} استایل‌شیت فعال (${styleCount}) — گام اول پایدار`);
await page.screenshot({ path: "/tmp/render/m4-tile.png" });
await browser.close();
console.log(ok ? "GUARD-PASS" : "GUARD-FAIL");
process.exit(ok ? 0 : 1);
