/**
 * DIR-MKT-EXPAND-002 · گام اول — شکار زندهٔ صفحهٔ «لیست درخواست ها» آذرملک
 * (مسیر صحیح: /user-panel/estate-request — از ناوبری پنل).
 * هدف: کشف ستون «کد درخواست» در UI خود سامانه + شکار XHR همان صفحه.
 * صادقانه: هیچ داده‌ای ساخته نمی‌شود — فقط شکار عین منبع (قانون ۱۶).
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step1-estate-request-hunt.json";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk").catch((e) => { console.error("vault read failed:", e); return null; });
  if (!session) throw new Error("no vault session for azarmelk");
  console.log("session via:", (session as { via?: string }).via ?? "?", "· cookies:", session.cookies?.length ?? 0);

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
  const captures: Array<{ url: string; status: number; method: string; body: string }> = [];
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/api\.azarmelk\.com|\/api\//.test(url)) return;
      const ct = res.headers()["content-type"] ?? "";
      if (!ct.includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 8000);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), method: res.request().method(), body });
    } catch { /* noop */ }
  });

  const pagesToVisit = ["/user-panel/estate-request", "/user-panel/estate-request/create"];
  const report: Array<{ path: string; finalUrl: string; title: string; visibleText: string; tableCells: string[][] }> = [];
  for (const p of pagesToVisit) {
    await page.goto(`https://azarmelk.com${p}`, { waitUntil: "networkidle", timeout: 45_000 }).catch(() => undefined);
    await page.waitForTimeout(3500);
    const visibleText = (await page.evaluate(() => document.body.innerText.slice(0, 6000))).replace(/\n{2,}/g, "\n");
    // جدول‌ها: همهٔ سلول‌ها به تفکیک ردیف (شکار ستون «کد»)
    const tableCells = await page.evaluate(() => {
      const rows: string[][] = [];
      document.querySelectorAll("table tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th,td")).map((td) => (td.textContent ?? "").trim().replace(/\s+/g, " "));
        if (cells.length > 0) rows.push(cells);
      });
      return rows;
    }).catch(() => [] as string[][]);
    report.push({ path: p, finalUrl: page.url(), title: await page.title(), visibleText, tableCells });
    await page.screenshot({ path: `scripts/dir-mkt-expand-002/panel-hunt-${p.replace(/\//g, "_")}.png`, fullPage: true }).catch(() => undefined);
  }

  await browser.close();
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ report, captures }, null, 2), "utf8");
  console.log("pages:", report.length, "· xhr captured:", captures.length);
  for (const r of report) {
    console.log("\n===", r.path, "→", r.finalUrl, "· title:", r.title);
    console.log("--- متن قابل مشاهده (ابتدای ۱۲۰۰):");
    console.log(r.visibleText.slice(0, 1200));
    if (r.tableCells.length > 0) {
      console.log("--- سطرهای جدول:");
      for (const row of r.tableCells.slice(0, 8)) console.log(JSON.stringify(row));
    }
  }
  console.log("\n--- XHR ها:");
  for (const c of captures) console.log(c.status, c.method, c.url, "·", c.body.slice(0, 150).replace(/\n/g, " "));
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
