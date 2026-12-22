import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step2-rlm-panel-only.json";
async function main(): Promise<void> {
  const session = await readMotherSession(null, "royalmelk").catch(() => null);
  if (!session) throw new Error("no royalmelk session");
  console.log("via:", session.via, "· cookies:", session.cookies?.length ?? 0);
  const { chromium } = (await import(PW_CORE)) as typeof import("playwright-core");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ locale: "fa-IR", timezoneId: "Asia/Tehran", viewport: { width: 1366, height: 900 } });
  if (session.cookies?.length) await context.addCookies(session.cookies.map((c) => ({ ...c, expires: c.expires > 0 ? c.expires : -1 })) as never);
  if (session.localStorage) {
    await context.addInitScript((ls: Record<string, string>) => {
      for (const [k, v] of Object.entries(ls)) { try { window.localStorage.setItem(k, v); } catch {} }
    }, session.localStorage);
  }
  const page = await context.newPage();
  const captures: Array<{ url: string; status: number; bodyHead: string }> = [];
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/api\.royalmelk\.com/.test(url)) return;
      if (!(res.headers()["content-type"] ?? "").includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 2000);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), bodyHead: body });
    } catch {}
  });
  const pages: Array<{ path: string; finalUrl: string; title: string; visibleText: string }> = [];
  for (const p of ["/dashboard"]) {
    await page.goto(`https://panel.royalmelk.com${p}`, { waitUntil: "domcontentloaded", timeout: 40_000 }).catch(() => undefined);
    await page.waitForTimeout(6000);
    const visibleText = (await page.evaluate(() => document.body.innerText.slice(0, 3000))).replace(/\n{2,}/g, "\n");
    pages.push({ path: p, finalUrl: page.url(), title: await page.title(), visibleText });
    // لینک‌های ناوبری پنل را هم شکار کن
    const links = await page.evaluate(() => Array.from(document.querySelectorAll("a")).map((a) => `${a.getAttribute("href") ?? ""} ${(a.textContent ?? "").trim()}`).filter((s) => s.length > 2).slice(0, 40)).catch(() => []);
    console.log("links:", JSON.stringify(links, null, 1));
    await page.screenshot({ path: "scripts/dir-mkt-expand-002/step2-rlm-dashboard.png", fullPage: true }).catch(() => undefined);
    console.log(p, "→", page.url(), "· title:", await page.title());
    console.log("text:", visibleText.slice(0, 400).replace(/\n/g, " | "));
  }
  await browser.close();
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), pages, captures }, null, 2), "utf8");
  console.log("xhr:", captures.length);
  for (const c of captures.slice(0, 14)) console.log(c.status, c.url.slice(0, 110));
  console.log("saved →", OUT);
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
