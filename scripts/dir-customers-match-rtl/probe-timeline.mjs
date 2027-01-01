// گام ۲ — پروب دقیق: استایل محاسبه‌شدهٔ <ol> تایم‌لاین + شات المنت
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";

const SHOTS = "/tmp/render";
mkdirSync(SHOTS, { recursive: true });
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 1400 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
const log = (...a) => console.log("[probe]", ...a);

try {
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(9000);
  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  if ((await casesTab.count()) > 0) { await casesTab.click(); await page.waitForTimeout(2500); }

  let tlBtns = page.locator('button[aria-label*="خط زمانی"]');
  let n = await tlBtns.count();
  log("دکمه‌ها (پیش از تب):", n);
  if (n === 0) {
    await page.mouse.wheel(0, 1200).catch(() => {});
    await page.waitForTimeout(1500);
    tlBtns = page.locator('button[aria-label*="خط زمانی"]');
    n = await tlBtns.count();
    log("دکمه‌ها (پس از اسکرول):", n);
  }
  if (n === 0) {
    const kpi = page.locator('button:has-text("پرونده‌ها")').first();
    if ((await kpi.count()) > 0) { await kpi.click(); await page.waitForTimeout(2500); }
    tlBtns = page.locator('button[aria-label*="خط زمانی"]');
    n = await tlBtns.count();
    log("دکمه‌ها (پس از تب):", n);
  }
  if (n > 0) {
    await tlBtns.first().scrollIntoViewIfNeeded().catch(() => {});
    await tlBtns.first().click();
    await page.waitForTimeout(2000);

    const info = await page.evaluate(() => {
      const ols = [...document.querySelectorAll("ol")];
      const out = [];
      for (const ol of ols) {
        const cs = getComputedStyle(ol);
        const rect = ol.getBoundingClientRect();
        const li = ol.querySelector("li");
        const liCs = li ? getComputedStyle(li) : null;
        out.push({
          olClass: ol.className,
          direction: cs.direction,
          borderLeftWidth: cs.borderLeftWidth,
          borderRightWidth: cs.borderRightWidth,
          marginLeft: cs.marginLeft,
          marginRight: cs.marginRight,
          rect: { left: Math.round(rect.left), right: Math.round(rect.right), w: Math.round(rect.width) },
          liPaddingLeft: liCs ? liCs.paddingLeft : null,
          liPaddingRight: liCs ? liCs.paddingRight : null,
          itemCount: ol.children.length,
        });
      }
      return out;
    });
    console.log(JSON.stringify(info, null, 1));

    const tlOl = page.locator("ol.border-s-2, ol[class*='border-s-2']").first();
    if ((await tlOl.count()) > 0) {
      await tlOl.screenshot({ path: `${SHOTS}/tl-el-ol.png` });
      log("شات المنت ol گرفته شد");
    } else {
      // فال‌بک: هر ol که بچه دارد
      const anyOl = page.locator("ol").filter({ has: page.locator("li") }).first();
      if ((await anyOl.count()) > 0) await anyOl.screenshot({ path: `${SHOTS}/tl-el-ol.png` });
    }
  }
} catch (e) {
  console.error("[probe] خطا:", String(e).slice(0, 400));
} finally {
  await browser.close();
}
