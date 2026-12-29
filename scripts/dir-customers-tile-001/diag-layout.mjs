// تشخیص دقیق چیدمان سطل‌ها و اسکرول جدول پرونده‌ها (DIR-CUSTOMERS-TILE-002 · خامساً/ثالثاً)
import { chromium } from "playwright";
import { existsSync } from "node:fs";

const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
try {
  await page.goto("http://127.0.0.1:3000/?tile=customers", { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(9000);

  // ۱) اندازه‌گیری دقیق کلیدهای سطر سطل (نخستین سطل دارای آیتم)
  const btns = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("a[href^='tel:']")].filter((a) => a.textContent?.includes("تماس"));
    const out = [];
    for (const call of rows.slice(0, 3)) {
      const reg = [...(call.closest("div.flex")?.querySelectorAll("button") ?? [])].find((b) => b.textContent?.includes("ثبت نتیجه"));
      if (!reg) continue;
      const c = call.getBoundingClientRect();
      const r = reg.getBoundingClientRect();
      out.push({
        call: { w: Math.round(c.width), h: Math.round(c.height), x: Math.round(c.x), y: Math.round(c.y) },
        reg: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) },
        sameRow: Math.abs(c.y - r.y) < 4,
        dw: Math.round(Math.abs(c.width - r.width)),
        dh: Math.round(Math.abs(c.height - r.height)),
        callClass: call.className.slice(0, 60),
      });
    }
    return out;
  });
  console.log(JSON.stringify(btns, null, 1));

  // ۲) جدول پرونده‌ها — هندسهٔ اسکرول
  await page.locator('button:has-text("پرونده‌ها")').first().click();
  await page.waitForTimeout(4000);
  const geom = await page.evaluate(() => {
    const containers = [...document.querySelectorAll('[data-slot="table-container"]')];
    return containers.map((el) => {
      const cs = getComputedStyle(el);
      const thead = el.querySelector("thead");
      const th = thead ? getComputedStyle(thead) : null;
      return {
        clientH: el.clientHeight,
        scrollH: el.scrollHeight,
        overflowX: cs.overflowX,
        overflowY: cs.overflowY,
        maxHeight: cs.maxHeight,
        canScrollY: el.scrollHeight > el.clientHeight + 4,
        theadPosition: th?.position ?? null,
        theadTop: th?.top ?? null,
        rows: el.querySelectorAll("tbody tr").length,
      };
    });
  });
  console.log(JSON.stringify(geom, null, 1));

  // ۳) اسکرول واقعی + چسبندگی
  const sticky = await page.evaluate(() => {
    const el = document.querySelector('[data-slot="table-container"]');
    if (!el) return null;
    el.scrollTop = 400;
    return new Promise((res) => setTimeout(() => {
      const thead = el.querySelector("thead");
      const rect = thead.getBoundingClientRect();
      const cRect = el.getBoundingClientRect();
      res({
        scrollTop: el.scrollTop,
        theadTopInContainer: Math.round(rect.top - cRect.top),
        visibleHeaders: [...thead.querySelectorAll("th")].slice(0, 5).map((t) => t.textContent?.trim()),
      });
    }, 700));
  });
  console.log("sticky:", JSON.stringify(sticky));
  await page.screenshot({ path: "/tmp/render/diag-sticky.png" });
} finally {
  await browser.close();
}
