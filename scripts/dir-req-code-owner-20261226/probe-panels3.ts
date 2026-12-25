#!/usr/bin/env bun
/** پروب ۳ — صفحات واقعی درخواست‌های هر سه پنل + شکار XHR درخواست‌ها */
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

async function browse(dept: string, base: string, paths: string[]) {
  const material = vault(dept);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, locale: "fa-IR" });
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
      const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : null;
      if (rows && rows.length > 0) {
        rowsInfo = `rows=${rows.length} keys=${Object.keys(rows[0]).slice(0, 24).join("|")}`;
        sample = JSON.stringify(rows[0]).slice(0, 700);
      } else if (data && typeof data === "object") {
        rowsInfo = `objkeys=${Object.keys(data).slice(0, 14).join("|")}`;
      }
    } catch {}
    xhrs.push({ url: url.slice(0, 220), status: res.status(), rowsInfo, sample });
  });

  for (const path of paths) {
    try {
      await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
      await sleep(6000);
      const bodyText = (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n");
      const shot = `${OUT}/${dept}-req${path.replace(/\//g, "_")}.png`;
      await page.screenshot({ path: shot, fullPage: false }).catch(() => undefined);
      console.log(`\n═══════ ${dept} ${path} ═══════`);
      console.log(bodyText.slice(0, 2200));
    } catch (e) {
      console.log(`\n═══════ ${dept} ${path} ERR: ${e instanceof Error ? e.message.slice(0, 90) : String(e)}`);
    }
  }
  console.log(`\n── ${dept} API XHRs (پاسخ‌دار):`);
  for (const x of xhrs) console.log("  ", JSON.stringify(x));
  writeFileSync(`${OUT}/${dept}-req-xhrs.json`, JSON.stringify(xhrs, null, 1));
  await ctx.close();
}

await browse("royalmelk", "https://panel.royalmelk.com", ["/dashboard/estate-requests", "/dashboard/estate-requests/list"]);
await browse("kalanshahr", "https://panel.kalanshahr.com", ["/dashboard/estate-requests"]);
await browse("azarmelk", "https://azarmelk.com", ["/user-panel/estate-request"]);
await browser.close();
