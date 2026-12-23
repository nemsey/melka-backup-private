// وارسی بصری — اسکرین‌شات ورود + تم تاریک (css اسکرول) از اپ زنده
import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 420, height: 840 }, colorScheme: "dark" });
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
await page.screenshot({ path: "/tmp/render/login-dark.png" });
// بررسی رنگ پس‌زمینهٔ html در تم تاریک (نباید سفید باشد)
const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const overscrollHtml = await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
console.log("html bg:", bg, "| body bg:", bodyBg, "| html overscroll-y:", overscrollHtml);
await browser.close();
