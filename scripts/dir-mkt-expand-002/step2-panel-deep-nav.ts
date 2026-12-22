/**
 * DIR-MKT-EXPAND-002 · گام دوم — ناوبری عمیق پنل‌های KSH/RLM:
 * ۱) داشبورد باز می‌شود (توکن داخل صفحه تمدید می‌شود) · ۲) لینک‌های ناوبری شکار می‌شوند
 * ۳) صفحات دادهٔ درخواست/خریداران/فروشندگان بازدید و XHR+جدول شکار می‌شود.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const PW_CORE = "/opt/zcode/rt/runtime/node_modules/playwright-core/index.mjs";
const CHROME = "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome";
const OUT = "scripts/dir-mkt-expand-002/step2-panel-deep-nav.json";

interface HuntResult {
  dept: string; navLinks: string[]; visited: Array<{ href: string; finalUrl: string; title: string; text: string; tableCells: string[][] }>; captures: Array<{ url: string; status: number; bodyHead: string }>;
}

async function huntDept(
  deptKey: "kalanshahr" | "royalmelk",
  panelBase: string,
  keywords: string[],
): Promise<HuntResult> {
  const session = await readMotherSession(null, deptKey).catch(() => null);
  if (!session) throw new Error(`no ${deptKey} session`);
  console.log(`\n═════ [${deptKey}] ${panelBase} ═════`);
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
      if (!/api\./.test(url)) return;
      if (!(res.headers()["content-type"] ?? "").includes("json")) return;
      const body = (await res.text().catch(() => "")).slice(0, 3000);
      captures.push({ url: url.replace(/^https:\/\//, ""), status: res.status(), bodyHead: body });
    } catch {}
  });

  // ۱) داشبورد — توکن تازه می‌شود
  await page.goto(`${panelBase}/dashboard`, { waitUntil: "domcontentloaded", timeout: 40_000 }).catch(() => undefined);
  await page.waitForTimeout(7000);

  // ۲) شکار لینک‌های ناوبری
  const navLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a[href]"))
      .map((a) => `${a.getAttribute("href")}|${(a.textContent ?? "").trim()}`)
      .filter((s) => s.length > 3 && !s.startsWith("#")),
  ).catch(() => [] as string[]);
  console.log("nav links:", navLinks.length);
  for (const l of navLinks.slice(0, 25)) console.log("  ", l);

  // ۳) صفحات کلیدواژه‌دار درخواست
  const targets = navLinks
    .map((l) => l.split("|"))
    .filter(([href, text]) => keywords.some((k) => text.includes(k) || href.toLowerCase().includes(k)))
    .map(([href]) => href);
  const visited: HuntResult["visited"] = [];
  const uniqTargets = [...new Set(targets)].slice(0, 6);
  console.log("targets:", uniqTargets);
  for (const href of uniqTargets) {
    const url = href.startsWith("http") ? href : `${panelBase}${href}`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35_000 }).catch(() => undefined);
    await page.waitForTimeout(4500);
    const text = (await page.evaluate(() => document.body.innerText.slice(0, 3000))).replace(/\n{2,}/g, "\n");
    const tableCells = await page.evaluate(() => {
      const rows: string[][] = [];
      document.querySelectorAll("table tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th,td")).map((td) => (td.textContent ?? "").trim().replace(/\s+/g, " "));
        if (cells.length > 0) rows.push(cells);
      });
      return rows;
    }).catch(() => [] as string[][]);
    visited.push({ href, finalUrl: page.url(), title: await page.title(), text, tableCells });
    await page.screenshot({ path: `scripts/dir-mkt-expand-002/step2-${deptKey}-deep${href.replace(/[\/]/g, "_").slice(0, 40)}.png`, fullPage: true }).catch(() => undefined);
    console.log(`  VISIT ${href} → ${page.url()}`);
    console.log("    ", text.slice(0, 220).replace(/\n/g, " | "));
    if (tableCells.length > 0) {
      console.log("    TABLE ROWS:", tableCells.length);
      for (const row of tableCells.slice(0, 4)) console.log("     ", JSON.stringify(row));
    }
  }
  await browser.close();
  return { dept: deptKey, navLinks, visited, captures };
}

async function main(): Promise<void> {
  const ksh = await huntDept("kalanshahr", "https://panel.kalanshahr.com", ["درخواست", "خریدار", "request", "buyer", "فایل", "file", "مشتری", "customer"]);
  const rlm = await huntDept("royalmelk", "https://panel.royalmelk.com", ["درخواست", "خریدار", "request", "buyer", "مشتری", "customer", "فعالیت"]);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), ksh, rlm }, null, 2), "utf8");
  console.log("\nsaved →", OUT);
  // خلاصهٔ XHRهای موفق داده‌دار
  for (const r of [ksh, rlm]) {
    console.log(`\n[${r.dept}] XHR ok:`);
    for (const c of r.captures) {
      if (c.status === 200 && (c.bodyHead.includes("\"data\"") || c.bodyHead.startsWith("[") || c.bodyHead.includes("items"))) {
        console.log(`  200 ${c.url.slice(0, 120)} · ${c.bodyHead.slice(0, 130)}`);
      }
    }
  }
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
