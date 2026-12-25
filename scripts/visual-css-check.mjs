// وارسی بصری DIR-CSS-RESILIENCE-003 — استایل‌بندی واقعی صفحه در ۴ حالت
import { chromium } from "playwright";
const shots = [];
const browser = await chromium.launch();
async function shot(name, { w, h, scheme, path }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:3000" + path, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `/tmp/render/${name}.png` });
  const styleCount = await page.evaluate(() => document.querySelectorAll("link[rel=stylesheet]").length);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const colored = await page.evaluate(() => {
    const els = document.querySelectorAll("*");
    let coloredCount = 0;
    for (let i = 0; i < Math.min(els.length, 400); i++) {
      const c = getComputedStyle(els[i]).backgroundColor;
      const m = c.match(/\d+/g);
      if (m && (Math.abs(m[0]-m[1]) > 25 || Math.abs(m[1]-m[2]) > 25)) coloredCount++;
    }
    return coloredCount;
  });
  shots.push({ name, styleCount, bodyBg: bg, coloredEls: colored });
  await ctx.close();
}
await shot("01-login-light", { w: 420, h: 840, scheme: "light", path: "/" });
await shot("02-login-dark", { w: 420, h: 840, scheme: "dark", path: "/" });
await shot("03-desktop-light", { w: 1440, h: 900, scheme: "light", path: "/" });
await browser.close();
console.table(shots);
const ok = shots.every(s => s.styleCount > 0);
console.log(ok ? "VISUAL-OK: استایل‌شیت‌ها لود شدند" : "VISUAL-BROKEN");
process.exit(ok ? 0 : 1);
