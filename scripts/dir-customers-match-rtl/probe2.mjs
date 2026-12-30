// گام ۲ — پروب دقیق (همان جریان موفق اسکریپت اول)
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";

const SHOTS = "/tmp/render";
mkdirSync(SHOTS, { recursive: true });
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
const log = (...a) => console.log("[probe]", ...a);

try {
  // عین جریان موفق: اول هوم
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60000 });
  const needsLogin = await page.locator('input[type="tel"], input[inputmode="numeric"]').first().isVisible().catch(() => false);
  if (needsLogin) {
    const input = page.locator('input[type="tel"], input[inputmode="numeric"]').first();
    await input.fill("80211186");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(8000);
  }
  await ctx.storageState({ path: STATE });

  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${SHOTS}/p-01.png` });

  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  log("تب پرونده‌ها:", await casesTab.count());
  if ((await casesTab.count()) > 0) {
    await casesTab.click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/p-02.png` });
  }

  let tlBtns = page.locator('button[aria-label*="خط زمانی"]');
  let n = await tlBtns.count();
  log("دکمه‌ها:", n);
  if (n === 0) {
    const body1 = await page.evaluate(() => document.body.innerText.slice(0, 600));
    console.log("BODY:", JSON.stringify(body1));
  } else {
    await tlBtns.first().scrollIntoViewIfNeeded().catch(() => {});
    await tlBtns.first().click();
    await page.waitForTimeout(2000);

    const info = await page.evaluate(() => {
      const ols = [...document.querySelectorAll("ol")];
      return ols.map((ol) => {
        const cs = getComputedStyle(ol);
        const rect = ol.getBoundingClientRect();
        const li = ol.querySelector("li");
        const liCs = li ? getComputedStyle(li) : null;
        const dot = ol.querySelector("li > span");
        const dotCs = dot ? getComputedStyle(dot) : null;
        return {
          cls: ol.className.slice(0, 80),
          dir: cs.direction,
          blw: cs.borderLeftWidth, brw: cs.borderRightWidth,
          ml: cs.marginLeft, mr: cs.marginRight,
          rect: { l: Math.round(rect.left), r: Math.round(rect.right), w: Math.round(rect.width) },
          liPl: liCs?.paddingLeft ?? null, liPr: liCs?.paddingRight ?? null,
          dot: dotCs ? { pos: dotCs.position, left: dotCs.left, right: dotCs.right } : null,
          n: ol.children.length,
        };
      });
    });
    console.log(JSON.stringify(info, null, 1));
    const tlOl = page.locator("ol.border-s-2").first();
    if ((await tlOl.count()) > 0) {
      await tlOl.screenshot({ path: `${SHOTS}/p-03-ol.png` });
      log("شات ol ✓");
    }
    await page.screenshot({ path: `${SHOTS}/p-04-full.png` });
  }
} catch (e) {
  console.error("[probe] خطا:", String(e).slice(0, 400));
} finally {
  await browser.close();
}
