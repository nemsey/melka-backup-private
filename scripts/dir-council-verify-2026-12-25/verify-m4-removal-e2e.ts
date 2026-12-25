/**
 * گارد E2E گام دوم (DIR-COUNCIL-VERIFY-2026-12-25) — حذف فراکامل مبایعه/اجاره از M4
 * روی اپ زندهٔ تازه‌دیپلوی‌شده بررسی می‌شود:
 * ✓ ستون‌های جدول «مبایعه نامه» و «اجاره نامه» حذف · ✓ فیلترهای بازه‌ای حذف
 * ✓ شاخص‌های «مجموع مبایعه‌نامه/اجاره‌نامه» حذف · ✓ فهرست و شاخص کل حاضر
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
await page.locator('button[aria-label*="کارشناسان"]').first().click();
await page.waitForTimeout(6500);
const m4text = await page.evaluate(() => document.body.innerText);

const saleColumnHeader = m4text.includes("مبایعه نامه");
const rentColumnHeader = m4text.includes("اجاره نامه");
const saleKpi = m4text.includes("مجموع مبایعه‌نامه");
const rentKpi = m4text.includes("مجموع اجاره‌نامه");
const totalKpi = m4text.includes("کل کارشناسان و کارکنان");
const branchKpi = m4text.includes("دارای شعبه");
const listHeader = m4text.includes("فهرست کارشناسان و کارکنان");

// فیلترها — آکاردئون باز شود (موبایل نمای ۴۲۰px)
await page.locator("#m4-filter-section button[type=button]").first().click().catch(() => {});
await page.waitForTimeout(800);
const filterText = await page.evaluate(() => document.body.innerText);
const saleFilter = filterText.includes("مبایعه‌نامه");
const rentFilter = filterText.includes("اجاره‌نامه");

const styleCount = await page.evaluate(() => document.querySelectorAll("link[rel=stylesheet]").length);
let ok =
  !saleColumnHeader &&
  !rentColumnHeader &&
  !saleKpi &&
  !rentKpi &&
  !saleFilter &&
  !rentFilter &&
  totalKpi &&
  branchKpi &&
  listHeader &&
  styleCount > 0;

console.log(`${!saleColumnHeader ? "✓" : "✗"} ستون جدول «مبایعه نامه» حذف شده`);
console.log(`${!rentColumnHeader ? "✓" : "✗"} ستون جدول «اجاره نامه» حذف شده`);
console.log(`${!saleKpi ? "✓" : "✗"} شاخص «مجموع مبایعه‌نامه» حذف شده`);
console.log(`${!rentKpi ? "✓" : "✗"} شاخص «مجموع اجاره‌نامه» حذف شده`);
console.log(`${!saleFilter ? "✓" : "✗"} فیلتر بازه‌ای «مبایعه‌نامه» حذف شده`);
console.log(`${!rentFilter ? "✓" : "✗"} فیلتر بازه‌ای «اجاره‌نامه» حذف شده`);
console.log(`${totalKpi ? "✓" : "✗"} شاخص «کل کارشناسان و کارکنان» حفظ شده`);
console.log(`${branchKpi ? "✓" : "✗"} شاخص «دارای شعبه» حفظ شده`);
console.log(`${listHeader ? "✓" : "✗"} فهرست کارشناسان حاضر`);
console.log(`${styleCount > 0 ? "✓" : "✗"} استایل‌شیت فعال (${styleCount})`);
await page.screenshot({ path: "/tmp/render/m4-after-removal.png" });
await browser.close();
console.log(ok ? "GUARD-PASS" : "GUARD-FAIL");
process.exit(ok ? 0 : 1);
