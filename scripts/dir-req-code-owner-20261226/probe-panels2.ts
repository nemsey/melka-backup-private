#!/usr/bin/env bun
/** پروب ۲ — کشف مسیر واقعی صفحات درخواست پنل‌ها (لینک‌ها + ناوبری عمیق) */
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

async function browse(dept: string, base: string, startPath: string, deepPaths: string[]) {
  const material = vault(dept);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "fa-IR" });
  const cookieDomain = new URL(base).hostname;
  for (const c of material.cookies ?? []) {
    await ctx.addCookies([{ ...c, domain: c.domain ?? cookieDomain, path: c.path ?? "/" }]).catch(() => undefined);
  }
  const page = await ctx.newPage();
  await page.addInitScript((ls: Record<string, string>) => {
    for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch {} }
  }, material.localStorage ?? {});
  const xhrs: Array<{ url: string; status: number; rowsInfo: string; sample?: string }> = [];
  page.on("response", async (res) => {
    const url = res.url();
    if (!/\/api\//.test(url)) return;
    let rowsInfo = ""; let sample: string | undefined;
    try {
      const j = await res.json() as any;
      const data = j?.data;
      if (Array.isArray(data) && data.length > 0) {
        rowsInfo = `rows=${data.length} keys=${Object.keys(data[0]).slice(0, 22).join("|")}`;
        sample = JSON.stringify(data[0]).slice(0, 600);
      } else if (data && typeof data === "object") {
        rowsInfo = `objkeys=${Object.keys(data).slice(0, 14).join("|")}`;
      }
    } catch {}
    xhrs.push({ url: url.slice(0, 200), status: res.status(), rowsInfo, sample });
  });

  // مرحله ۱ — لینک‌های داشبورد
  try {
    await page.goto(base + startPath, { waitUntil: "domcontentloaded", timeout: 30000 });
    await sleep(3500);
    const links = await page.locator("a[href]").evaluateAll((els) =>
      Array.from(new Set((els as HTMLAnchorElement[]).map((a) => `${a.getAttribute("href")} :: ${((a.innerText || "").trim().replace(/\n/g, " ")).slice(0, 40)}`))).slice(0, 60),
    );
    console.log(`\n═══ ${dept} — links from ${startPath}:`);
    for (const l of links) console.log("  ", l);
  } catch (e) { console.log(`${dept} start ERR`, e); }

  // مرحله ۲ — صفحات عمیق
  for (const path of deepPaths) {
    try {
      await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
      await sleep(4500);
      const bodyText = (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n");
      const shot = `${OUT}/${dept}-deep${path.replace(/\//g, "_")}.png`;
      await page.screenshot({ path: shot }).catch(() => undefined);
      console.log(`\n═══ ${dept} ${path} → ${page.url()}`);
      console.log(bodyText.slice(0, 1100));
    } catch (e) {
      console.log(`\n═══ ${dept} ${path} ERR: ${e instanceof Error ? e.message.slice(0, 90) : String(e)}`);
    }
  }
  console.log(`\n── ${dept} API XHRs:`);
  for (const x of xhrs) console.log("  ", JSON.stringify(x.sample ? { ...x, sample: x.sample.slice(0, 260) } : x));
  writeFileSync(`${OUT}/${dept}-deep-xhrs.json`, JSON.stringify(xhrs, null, 1));
  await ctx.close();
}

// RLM/KSH — مسیرهای محتمل صفحهٔ درخواست‌ها (پنل هم‌کدبیس jahat)
await browse("royalmelk", "https://panel.royalmelk.com", "/dashboard", [
  "/buyers", "/customer-requests", "/estate-requests", "/requests-list",
]);
await browse("kalanshahr", "https://panel.kalanshahr.com", "/dashboard", [
  "/buyers", "/customer-requests", "/estate-requests",
]);
// AZM — لیست درخواست‌ها (از منوی پنل)
await browse("azarmelk", "https://azarmelk.com", "/user-panel", [
  "/user-panel/requests/list", "/user-panel/request-list", "/user-panel/estate-requests",
]);
await browser.close();
