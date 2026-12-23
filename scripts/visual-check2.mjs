import { chromium } from "playwright";
const browser = await chromium.launch();
// ۱) تم روشن (پیش‌فرض اپ)
const p1 = await browser.newPage({ viewport: { width: 420, height: 840 } });
await p1.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
await p1.screenshot({ path: "/tmp/render/login-light.png" });
const light = await p1.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
await p1.close();
// ۲) تم تاریک (کلاس dark — شب حالت کاربر)
const p2 = await browser.newPage({ viewport: { width: 420, height: 840 }, colorScheme: "dark" });
await p2.addInitScript(() => { try { localStorage.setItem("theme", "dark"); } catch {} });
await p2.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
await p2.evaluate(() => { document.documentElement.classList.add("dark"); });
await p2.waitForTimeout(400);
const dark = await p2.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const over = await p2.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
await p2.screenshot({ path: "/tmp/render/login-dark.png" });
await p2.close();
await browser.close();
console.log(`html bg (light): ${light}`);
console.log(`html bg (dark class): ${dark}`);
console.log(`html overscroll-y: ${over}`);
console.log(dark.includes("0.97") ? "FAIL: dark canvas is light!" : "OK: dark canvas is dark");
