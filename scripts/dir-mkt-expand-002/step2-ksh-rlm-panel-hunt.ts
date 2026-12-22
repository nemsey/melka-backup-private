/**
 * DIR-MKT-EXPAND-002 · گام دوم — شکار زندهٔ پنل کلانشهر/رویال‌ملک (تزریق سشن):
 * صفحهٔ /requests پنل مدیریت — شکار XHR + جدول + متن قابل مشاهده.
 * هدف: آیا پنل با حساب USER دادهٔ درخواست‌ها را نشان می‌دهد؟ (قانون ۱۶)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step2-ksh-rlm-panel-hunt.json";

async function hunt(
  deptKey: "kalanshahr" | "royalmelk",
  panelBase: string,
): Promise<{ dept: string; pages: unknown[]; captures: unknown[] }> {
  const session = await readMotherSession(null, deptKey).catch(() => null);
  if (!session) return { dept: deptKey, pages: [], captures: [{ note: "no vault session" }] };
  console.log(`\n[${deptKey}] via=${session.via} cookies=${session.cookies?.length ?? 0} token=${session.token ? "yes" : "no"}`);
  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran", viewport: { width: 1366, height: 900 } });
  if (session.cookies?.length) {
    await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  }
  if (session.localStorage) {
    await context.addInitScript((ls: Record<string, string>) => {
      for (const [k, v] of Object.entries(ls)) {
        try { window.localStorage.setItem(k, v); } catch { /* noop */ }
      }
    }, session.localStorage);
  }
  const page = await context.newPage();
  const captures: Array<{ url: string; status: number; bodyHead: string }> = [];
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/api\.|\/api\//.test(url)) return;
      const ct = res.headers()["content-type"] ?? "";
      if (!ct.includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 2500);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), bodyHead: body });
    } catch { /* noop */ }
  });
  const pages: Array<{ path: string; finalUrl: string; title: string; visibleText: string; tableCells: string[][] }> = [];
  for (const p of ["/requests", "/dashboard", "/files"]) {
    await page.goto(`${panelBase}${p}`, { waitUntil: "networkidle", timeout: 45_000 }).catch(() => undefined);
    await page.waitForTimeout(3500);
    const visibleText = (await page.evaluate(() => document.body.innerText.slice(0, 3500))).replace(/\n{2,}/g, "\n");
    const tableCells = await page.evaluate(() => {
      const rows: string[][] = [];
      document.querySelectorAll("table tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th,td")).map((td) => (td.textContent ?? "").trim().replace(/\s+/g, " "));
        if (cells.length > 0) rows.push(cells);
      });
      return rows;
    }).catch(() => [] as string[][]);
    pages.push({ path: p, finalUrl: page.url(), title: await page.title(), visibleText, tableCells });
    await page.screenshot({ path: `scripts/dir-mkt-expand-002/step2-${deptKey}-panel${p.replace(/\//g, "_")}.png`, fullPage: true }).catch(() => undefined);
    console.log(`  ${p} → ${page.url()} · title: ${await page.title()}`);
    console.log("  text:", visibleText.slice(0, 260).replace(/\n/g, " | "));
  }
  await browser.close();
  console.log(`  xhr captured: ${captures.length}`);
  for (const c of captures.slice(0, 12)) console.log(`  ${c.status} ${c.url.slice(0, 110)} · ${c.bodyHead.slice(0, 110)}`);
  return { dept: deptKey, pages, captures };
}

async function main(): Promise<void> {
  const ksh = await hunt("kalanshahr", "https://panel.kalanshahr.com");
  const rlm = await hunt("royalmelk", "https://panel.royalmelk.com");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), ksh, rlm }, null, 2), "utf8");
  console.log("\nsaved →", OUT);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
