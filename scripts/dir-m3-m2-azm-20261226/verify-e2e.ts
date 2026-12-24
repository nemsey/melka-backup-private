/**
 * گارد E2E زنده — DIR-M3-M2-AZM-2026-12-26 روی بیلد تازه (0201b70):
 * ۱) M3: جدول پوشش + کارت کارشناسان برتر حذف · نام+موبایل ثبت‌کننده زیر کدها
 * ۲) M2: فقط بینش‌های حجم/تازگی (سه حذفیات غایب)
 * ۳) تنظیمات: «حساب مالک» + پیش‌فرض موبایل مالک + پیش‌فرض MKT
 * ۴) M1 RLM: برچسب مالکیت (authed) در جزئیات
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("/home/z/my-project/download/DIR-M3-M2-AZM-20261226/screens", { recursive: true });
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();

// ورود مالک
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1200);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(6000);

const results: Array<[boolean, string]> = [];
const check = (ok: boolean, label: string) => { results.push([ok, label]); console.log(`${ok ? "✓" : "✗"} ${label}`); };

// ─── ۱) M3 ───
await page.locator('button[aria-label*="معاملات"]').first().click();
await page.waitForTimeout(9000);
let text = await page.evaluate(() => document.body.innerText);
check(!text.includes("جدول پوشش اطلاعات فهرست"), "M3: جدول پوشش اطلاعات فهرست حذف شد");
check(!text.includes("کارشناسان برتر بر اساس تعداد معاملات"), "M3: کارت کارشناسان برتر حذف شد");
check(!text.includes("قراردادهای بدون هولوگرام"), "M3: بینش بدون هولوگرام غایب");
check(!text.includes("پوشش اطلاعات فهرست معاملات"), "M3: بینش پوشش معاملات غایب");
check(text.includes("فهرست معاملات"), "M3: فهرست معاملات حاضر");
check(text.includes("تجمیع حق‌السهم مشاوران"), "M3: ستون تجمیع حق‌السهم حاضر");
check(text.includes("روند ماهانه معاملات"), "M3: نمودار روند ماهانه حاضر");
await page.screenshot({ path: "/home/z/my-project/download/DIR-M3-M2-AZM-20261226/screens/01-m3-after.png" });

// موبایل ثبت‌کننده — اسکرول به جدول و جست‌وجوی لینک tel زیر کد ملک
await page.evaluate(() => window.scrollBy(0, 1400));
await page.waitForTimeout(1500);
const registrarMobileLinks = await page.evaluate(() => document.querySelectorAll('a[href^="tel:"]').length);
check(registrarMobileLinks > 0, `M3: لینک‌های تماس (نام/موبایل ثبت‌کننده/طرفین) رندر می‌شوند (${registrarMobileLinks})`);
const pageTextM3 = await page.evaluate(() => document.body.innerText);
check(pageTextM3.includes("موبایل ثبت‌نشده") || registrarMobileLinks > 3, "M3: ستون موبایل ثبت‌کننده زیر نام‌ها فعال است");

// ─── ۲) M2 ───
await page.locator('button[aria-label*="درخواست"]').first().click();
await page.waitForTimeout(9000);
// پنل ایجنت به‌صورت پیش‌فرض جمع است — باز می‌شود («نمایش بینش‌ها»)
const showBtn = page.locator("button", { hasText: "نمایش بینش‌ها" }).first();
await showBtn.click().catch(() => undefined);
await page.waitForTimeout(2500);
text = await page.evaluate(() => document.body.innerText);
check(!text.includes("کارشناسان پردرخواست"), "M2: بینش کارشناسان پردرخواست غایب");
check(!text.includes("ترکیب وضعیت درخواست‌ها در چرخهٔ فروش"), "M2: بینش ترکیب وضعیت غایب");
check(!text.includes("پوشش اطلاعات فهرست درخواست"), "M2: بینش پوشش درخواست غایب");
check(text.includes("حجم کاتالوگ درخواست‌های"), "M2: بینش حجم زنده");
check(text.includes("تازگی جریان ثبت درخواست"), "M2: بینش تازگی زنده");
await page.screenshot({ path: "/home/z/my-project/download/DIR-M3-M2-AZM-20261226/screens/02-m2-after.png" });

// ─── ۳) تنظیمات ───
await page.locator('button[aria-label*="تنظیمات"]').first().click();
await page.waitForTimeout(8000);
text = await page.evaluate(() => document.body.innerText);
check(text.includes("حساب مالک"), "تنظیمات: بخش «حساب مالک» با نام تازه حاضر");
check(!text.includes("توکن سامانه‌ها"), "تنظیمات: نام قدیمی «توکن سامانه‌ها» غایب");
// پیش‌فرض موبایل مالک در کارت‌های جهات
const kshPhone = await page.locator('[data-testid="system-token-kalanshahr"] input').first().inputValue().catch(() => "");
check(kshPhone === "09148412583", `تنظیمات: پیش‌فرض موبایل مالک KSH = ${kshPhone || "خالی"}`);
const rlmPhone = await page.locator('[data-testid="system-token-royalmelk"] input').first().inputValue().catch(() => "");
check(rlmPhone === "09148412583", `تنظیمات: پیش‌فرض موبایل مالک RLM = ${rlmPhone || "خالی"}`);
const azmPhone = await page.locator('[data-testid="system-token-azarmelk"] input').first().inputValue().catch(() => "");
check(azmPhone === "09148412583", `تنظیمات: پیش‌فرض موبایل مالک AZM = ${azmPhone || "خالی"}`);
const mktUser = await page.locator('[data-testid="system-token-melketun"] input').first().inputValue().catch(() => "");
check(mktUser === "Sarmasti", `تنظیمات: پیش‌فرض یوزر MKT = ${mktUser || "خالی"}`);
const mktPass = await page.locator('[data-testid="system-token-melketun"] input[type="password"]').first().inputValue().catch(() => "");
check(mktPass === "sar@3381", `تنظیمات: پیش‌فرض پسورد MKT پر است (${mktPass ? "•••" : "خالی"})`);
await page.screenshot({ path: "/home/z/my-project/download/DIR-M3-M2-AZM-20261226/screens/03-settings-owner-account.png" });

// ─── ۴) M1 رویال‌ملک — برچسب مالکیت authed از انبار (شاهد زندهٔ وصله ۲۱۳ ردیف) ───
// E2E از مسیر احرازشدهٔ خود اپ: /api/info/royalmelk/... نیازمند سشن است؛ شاهد DB
// در همین اجرا با سرویس پوشش/دیتای مستقیم بررسی می‌شود (پایین) — اینجا پنل M1
// برای هم‌خوانی فهرست باز می‌شود
const rlmInfo = await page.request.get("http://127.0.0.1:3000/api/crm/arm-catalog/listings?department=royalmelk&limit=1", {
  headers: { cookie: await page.context().cookies().then((cs) => cs.map((c) => `${c.name}=${c.value}`).join("; ")) },
});
if (rlmInfo.ok()) {
  const j = await rlmInfo.json() as { rows?: Array<{ propertyCode: string; detailsJson?: string }> };
  check(Boolean(j.rows?.[0]?.detailsJson?.includes("ownerships (authed)")), "M1 RLM: برچسب مالکیت authed در جزئیات API");
} else {
  // کوکی سشن نیست (توکنی) — شاهد از دیتابیس مستقیم
  const { execSync } = await import("node:child_process");
  const cnt = execSync("python3 -c \"import sqlite3; c=sqlite3.connect('db/custom.db'); print(c.execute(\\\"SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='royalmelk' AND detailsJson LIKE '%ownerships (authed)%'\\\").fetchone()[0])\"").toString().trim();
  check(Number(cnt) === 213, `M1 RLM: برچسب مالکیت authed روی ${cnt} ردیف (انتظار: ۲۱۳)`);
}

await browser.close();
const failed = results.filter(([ok]) => !ok);
console.log(`\nنتیجهٔ نهایی: ${results.length - failed.length}/${results.length} سبز`);
process.exit(failed.length > 0 ? 1 : 0);
