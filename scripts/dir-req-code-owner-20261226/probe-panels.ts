#!/usr/bin/env bun
/**
 * DIR-REQ-CODE-OWNER-20261226 · پروب پنل‌های سه دپارتمان (Playwright + سشن خزانه)
 * ---------------------------------------------------------------------------
 * پرسش: پنل خود دپارتمان در صفحهٔ «درخواست‌ها» چه چیزی به‌عنوان «کد درخواست» و
 * «کارشناس» نشان می‌دهد؟ (شاهد بصری + XHR + DOM)
 */
import { chromium } from "playwright";
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "fs";

const REPO = "/home/z/my-project";
const OUT = `${REPO}/scripts/dir-req-code-owner-20261226/out`;
mkdirSync(OUT, { recursive: true });

function vault(dept: string) {
  const db = new Database(`${REPO}/db/custom.db`, { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

const PANELS = [
  { dept: "royalmelk", base: "https://panel.royalmelk.com", paths: ["/", "/requests", "/request/list"] },
  { dept: "kalanshahr", base: "https://panel.kalanshahr.com", paths: ["/", "/requests"] },
  { dept: "azarmelk", base: "https://azarmelk.com", paths: ["/user-panel/requests", "/user-panel", "/"] },
] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const report: unknown[] = [];

for (const panel of PANELS) {
  const material = vault(panel.dept);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "fa-IR" });
  const cookieDomain = new URL(panel.base).hostname;
  for (const c of material.cookies ?? []) {
    await ctx.addCookies([{ ...c, domain: c.domain ?? cookieDomain, path: c.path ?? "/" }]).catch(() => undefined);
  }
  const page = await ctx.newPage();
  // تزریق localStorage توکن
  await page.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch {} }
  }, material.localStorage ?? {});
  const xhrs: unknown[] = [];
  page.on("response", async (res) => {
    const url = res.url();
    if (!/\/api\//.test(url)) return;
    let rowsInfo = "";
    try {
      const j = await res.json() as any;
      const data = j?.data;
      if (Array.isArray(data) && data.length > 0) {
        rowsInfo = `rows=${data.length} keys=${Object.keys(data[0]).slice(0, 18).join("|")}`;
      } else if (data && typeof data === "object") {
        rowsInfo = `objkeys=${Object.keys(data).slice(0, 12).join("|")}`;
      }
    } catch {}
    xhrs.push({ url: url.slice(0, 180), status: res.status(), rowsInfo });
  });

  for (const path of panel.paths) {
    try {
      await page.goto(panel.base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
      await sleep(4000);
      const title = await page.title().catch(() => "");
      const bodyText = (await page.locator("body").innerText().catch(() => "")).slice(0, 1800);
      const shot = `${OUT}/${panel.dept}${path.replace(/\//g, "_")}.png`;
      await page.screenshot({ path: shot, fullPage: false }).catch(() => undefined);
      report.push({
        dept: panel.dept, path, title,
        url: page.url(),
        bodyText: bodyText.replace(/\n{2,}/g, "\n").slice(0, 1200),
        shot,
      });
      console.log(`\n═══ ${panel.dept} ${path} → ${page.url()} (title=${title})`);
      console.log(bodyText.replace(/\n{2,}/g, "\n").slice(0, 900));
    } catch (e) {
      console.log(`\n═══ ${panel.dept} ${path} ERR: ${e instanceof Error ? e.message.slice(0, 100) : String(e)}`);
    }
  }
  report.push({ dept: panel.dept, xhrs: xhrs.slice(0, 40) });
  console.log(`\n── ${panel.dept} XHRs:`);
  for (const x of xhrs.slice(0, 25)) console.log("  ", JSON.stringify(x));
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/panel-report.json`, JSON.stringify(report, null, 1));
console.log("\nSaved:", `${OUT}/panel-report.json`);
