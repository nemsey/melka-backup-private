// راستی‌آزمایی زندهٔ گام ۱+۲ پس از دیپلوی 4cc48d3
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";

const SHOTS = "/tmp/render";
mkdirSync(SHOTS, { recursive: true });
const STATE = "/tmp/render/melka-e2e-state.json";
const browser = await chromium.launch({ executablePath: "/home/z/.agent-browser/browsers/chrome-159.0.8154.112/chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 900 }, bypassCSP: true, ...(existsSync(STATE) ? { storageState: STATE } : {}) });
await ctx.route("**/*", (route) => route.continue({ headers: { ...route.request().headers(), "Cache-Control": "no-cache", Pragma: "no-cache" } }));
const page = await ctx.newPage();
await page.addInitScript(() => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
});
const log = (...a) => console.log("[v]", ...a);

try {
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
  await page.waitForTimeout(9000);
  const casesTab = page.locator('button:has-text("پرونده‌ها")').first();
  if ((await casesTab.count()) > 0) { await casesTab.click(); await page.waitForTimeout(3000); }

  const tlBtns = page.locator('button[aria-label*="خط زمانی"]');
  const n = await tlBtns.count();
  log("دکمه‌های خط زمانی:", n);
  if (n > 0) {
    await tlBtns.first().scrollIntoViewIfNeeded().catch(() => {});
    await tlBtns.first().click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${SHOTS}/v-01-timeline.png` });

    // ── گام ۲: باکس خط زمانی باید در ناحیهٔ مرئی بماند (sticky + عرض محدود) ──
    const tlBox = await page.evaluate(() => {
      const el = document.querySelector('div.w-\\[min\\(94vw\\,44rem\\)\\]') ?? document.querySelector('[data-testid="summary-line"]')?.parentElement?.parentElement;
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      return {
        cls: el.className.slice(0, 60),
        sticky: cs.position, insetStart: cs.insetInlineStart ?? cs.right,
        left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), vw,
        visibleFully: r.left >= -2 && r.right <= vw + 2,
      };
    });
    console.log("TL_BOX:", JSON.stringify(tlBox));

    // ── گام ۱: موارد تطبیقی فقط با کدملک ──
    const rel = await page.evaluate(() => {
      const box = document.querySelector('[data-testid="related-listings"]');
      if (!box) return { present: false };
      const chips = [...box.querySelectorAll('[data-testid="related-listing-code"]')].map((c) => (c.textContent || "").trim());
      const header = box.querySelector("p")?.textContent?.trim() ?? "";
      return { present: true, header: header.slice(0, 110), chips };
    });
    console.log("RELATED:", JSON.stringify(rel));
    await page.screenshot({ path: `${SHOTS}/v-02-related.png` });
  }
} catch (e) {
  console.error("[v] خطا:", String(e).slice(0, 300));
} finally {
  await browser.close();
}
