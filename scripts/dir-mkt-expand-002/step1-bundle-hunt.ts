/**
 * DIR-MKT-EXPAND-002 · گام اول — تحلیل باندل صفحهٔ «لیست درخواست ها» پنل آذرملک:
 * کدام فیلد ردیف درخواست را UI نمایش می‌دهد؟ (requestCode? code? title?)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!session) throw new Error("no vault session");

  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran" });
  if (session.cookies.length > 0) {
    await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  }
  await context.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) {
      try { window.localStorage.setItem(k, v); } catch { /* noop */ }
    }
  }, session.localStorage ?? {});

  const page = await context.newPage();
  await page.goto("https://azarmelk.com/user-panel/estate-request", { waitUntil: "networkidle", timeout: 40_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);

  const scripts = await page.evaluate(() => Array.from(document.querySelectorAll("script[src]")).map((s) => (s as HTMLScriptElement).src));
  console.log("== scripts loaded:", scripts.length);

  // هر باندل را بگیر و در جستجوی فیلدهای درخواست بگرد
  const { writeFileSync } = await import("node:fs");
  const found: Array<{ chunk: string; snippet: string }> = [];
  for (const src of scripts) {
    if (!src.includes("/_next/static/chunks/")) continue;
    const name = src.split("/").pop() ?? "?";
    const js = await (await fetch(src)).text().catch(() => "");
    if (!js) continue;
    // الگوها: درخواست‌محور
    const patterns = [/getRequestList/i, /getClientRequestList/i, /estateRequest/i, /requestCode/i, /request_code/i, /کد درخواست/];
    for (const re of patterns) {
      const idx = js.search(re);
      if (idx >= 0) {
        found.push({ chunk: name, snippet: js.slice(Math.max(0, idx - 120), idx + 260).replace(/\s+/g, " ") });
      }
    }
  }
  for (const f of found) {
    console.log(`\n[${f.chunk}]`);
    console.log("  ", f.snippet.slice(0, 380));
  }
  writeFileSync("scripts/dir-mkt-expand-002/step1-bundle-findings.json", JSON.stringify({ scripts: scripts.length, found }, null, 2), "utf8");
  console.log("\n saved. findings:", found.length);
  await browser.close();
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
