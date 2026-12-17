/**
 * DIR-MKT-EXPAND-002 · گام اول — ناوبری پنل آذرملک: یافتن صفحهٔ «لیست درخواست ها»
 * و دیدن نمایشِ «کد درخواست» در خود سامانه (لیست درخواست‌های پنل کاربری).
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step1-panel-nav.json";

async function main(): Promise<void> {
  const session = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!session) throw new Error("no vault session");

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
  const captures: Array<{ url: string; status: number; bodyHead: string }> = [];
  page.on("response", async (res) => {
    try {
      const url = res.url();
      if (!/api\.azarmelk\.com/.test(url)) return;
      const ct = res.headers()["content-type"] ?? "";
      if (!ct.includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 8000);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), bodyHead: body });
    } catch { /* noop */ }
  });

  // ۱) پنل کاربری — استخراج لینک‌های منوی «درخواست ملک»
  await page.goto("https://azarmelk.com/user-panel", { waitUntil: "networkidle", timeout: 35_000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  const links = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a[href]")).map((a) => ({ href: (a as HTMLAnchorElement).getAttribute("href"), text: (a.textContent ?? "").trim() })),
  );
  console.log("== panel links ==");
  for (const l of links) console.log(`  ${l.href}  «${l.text}»`);

  // ۲) رفتن به هر لینکِ درخواستی
  const reqLinks = links.filter((l) => l.href && /request|درخواست/.test(`${l.href} ${l.text}`) && !/auth|logout/.test(l.href ?? ""));
  const report: Array<{ href: string; text: string; finalUrl: string; visibleText: string }> = [];
  for (const l of reqLinks.slice(0, 6)) {
    const target = l.href!.startsWith("http") ? l.href! : `https://azarmelk.com${l.href}`;
    await page.goto(target, { waitUntil: "networkidle", timeout: 35_000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
    const visibleText = (await page.evaluate(() => document.body.innerText.slice(0, 5000))).replace(/\n{2,}/g, "\n");
    report.push({ href: l.href!, text: l.text, finalUrl: page.url(), visibleText });
    await page.screenshot({ path: `scripts/dir-mkt-expand-002/panel-nav-${report.length}.png` }).catch(() => undefined);
    console.log(`\n== ${l.href} «${l.text}» → ${page.url()}`);
    console.log(visibleText.slice(0, 700));
  }

  await browser.close();
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ links, report, captures }, null, 2), "utf8");
  console.log("\n saved:", OUT, "· xhr:", captures.length);
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
