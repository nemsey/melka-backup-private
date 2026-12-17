/**
 * DIR-MKT-EXPAND-002 · گام اول — بازکردن پنل آذرملک با سشن خزانه (Playwright):
 * هدف: دیدن نحوهٔ نمایش «کد درخواست» در UI خود سامانه (user-panel/requests)
 * و شکار XHR های همان صفحه + دامپ متن قابل‌مشاهده.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step1-panel-requests.json";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!session) throw new Error("no vault session for azarmelk");

  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran", viewport: { width: 1366, height: 900 } });
  if (session.cookies.length > 0) {
    await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  }
  await context.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) {
      try { window.localStorage.setItem(k, v); } catch { /* noop */ }
    }
  }, session.localStorage ?? {});

  const page = await context.newPage();
  const captures: Array<{ url: string; status: number; method: string; bodyHead: string }> = [];
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/api\.azarmelk\.com|\/api\//.test(url)) return;
      const ct = res.headers()["content-type"] ?? "";
      if (!ct.includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 4000);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), method: res.request().method(), bodyHead: body });
    } catch { /* noop */ }
  });

  const pagesToVisit = ["/user-panel", "/user-panel/requests", "/user-panel/requests/buy", "/user-panel/requests/sell"];
  const report: Array<{ path: string; finalUrl: string; title: string; visibleText: string; rows: number }> = [];
  for (const p of pagesToVisit) {
    await page.goto(`https://azarmelk.com${p}`, { waitUntil: "networkidle", timeout: 35_000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
    const visibleText = (await page.evaluate(() => document.body.innerText.slice(0, 4000))).replace(/\n{2,}/g, "\n");
    const rowCount = await page.evaluate(() => document.querySelectorAll("table tr, [class*=card], [class*=row]").length).catch(() => 0);
    report.push({ path: p, finalUrl: page.url(), title: await page.title(), visibleText, rows: rowCount });
    await page.screenshot({ path: `scripts/dir-mkt-expand-002/panel-${p.replace(/\//g, "_") || "root"}.png` }).catch(() => undefined);
  }

  await browser.close();
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ report, captures }, null, 2), "utf8");
  console.log("pages:", report.length, "· xhr captured:", captures.length);
  for (const r of report) {
    console.log("===", r.path, "→", r.finalUrl);
    console.log(r.visibleText.slice(0, 600));
    console.log();
  }
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
