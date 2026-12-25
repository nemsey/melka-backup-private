/**
 * گارد E2E گام سوم (DIR-COUNCIL-VERIFY-2026-12-25) — ستون‌های «تاریخ ثبت» و «تاریخ وضعیت» M1
 * روی اپ زنده: سرصفحه‌ها حاضرند و سلول‌های تاریخ واقعاً رندر می‌شوند (نه «—» تمام).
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
// کاشی آگهی‌های ملک تبریز (M1)
await page.locator('button[aria-label*="آگهی"]').first().click();
await page.waitForTimeout(9000);
const txt = await page.evaluate(() => document.body.innerText);

const hasRegHeader = txt.includes("تاریخ ثبت");
const hasStatusHeader = txt.includes("تاریخ وضعیت");
// faDateTime = «۲۱ شهریور ۱۴۰۵ — ساعت ۱۵:۳۰» — شمارش سال‌های شمسی رندرشده
const jalaliCells = (txt.match(/۱۴۰[۰-۹] — ساعت/g) ?? []).length;
const jalaliYears = (txt.match(/۱۴۰[۰-۹]/g) ?? []).length;
const ok = hasRegHeader && hasStatusHeader && jalaliCells >= 5;
console.log(`${hasRegHeader ? "✓" : "✗"} سرصفحهٔ «تاریخ ثبت» حاضر`);
console.log(`${hasStatusHeader ? "✓" : "✗"} سرصفحهٔ «تاریخ وضعیت» حاضر`);
console.log(`${jalaliCells >= 5 ? "✓" : "✗"} سلول‌های تاریخ شمسی رندر می‌شوند (${jalaliCells} تاریخ+ساعت · ${jalaliYears} سال شمسی)`);
await page.screenshot({ path: "/tmp/render/m1-dates.png" });
await browser.close();
console.log(ok ? "GUARD-PASS" : "GUARD-FAIL");
process.exit(ok ? 0 : 1);
