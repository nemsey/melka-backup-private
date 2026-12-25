#!/usr/bin/env bun
/** فاز ۱-E2 — نقشهٔ ناوبری واقعی پنل KSH: مسیرهای SPA از DOM داشبورد */
import { chromium } from "playwright";
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

function vault(dept: string) {
  const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}

const material = vault("kalanshahr");
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
for (const c of material.cookies ?? []) {
  await ctx.addCookies([{ name: c.name, value: c.value, domain: c.domain, path: c.path || "/", secure: true, sameSite: "Lax" as any }]);
}
const page = await ctx.newPage();
await page.addInitScript((ls: Record<string, string>) => {
  for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
}, material.localStorage ?? {});

const hitLog: string[] = [];
page.on("response", async (res: any) => {
  const url = res.url();
  if (!url.includes("/api/")) return;
  const short = url.replace("https://api.kalanshahr.com", "").split("?")[0];
  hitLog.push(`${res.status()} ${res.request().method()} ${short}`);
});
for (const path of ["/dashboard", "/dashboard/reports", "/dashboard/me", "/dashboard/estates", "/dashboard/estate-requests", "/dashboard/estates/mutate"]) {
  hitLog.length = 0;
  await page.goto("https://panel.kalanshahr.com" + path, { waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(1800);
  const visible = await page.evaluate(() => (document.body.innerText ?? "").slice(0, 350).replace(/\n+/g, " | "));
  console.log(`\n→ ${path}:`);
  console.log(`  متن: ${visible.slice(0, 300)}`);
  for (const h of hitLog.slice(0, 12)) console.log(`  XHR: ${h}`);
}

const NAV_DONE = false;
if (!NAV_DONE) {
const nav = await page.evaluate(() => {
  const links = Array.from(document.querySelectorAll("a[href]"))
    .map((a) => ({ href: (a as HTMLAnchorElement).getAttribute("href"), text: (a.textContent ?? "").trim().slice(0, 40) }))
    .filter((l) => l.href && l.href.startsWith("/"));
  const seen = new Set<string>();
  const uniq = links.filter((l) => (seen.has(l.href!) ? false : (seen.add(l.href!), true)));
  return uniq;
});
console.log("ناوبری داشبورد پنل:");
for (const l of nav) console.log(`  ${l.href} — ${l.text}`);

// متن‌های هدر صفحه برای فهم نقش
const headings = await page.evaluate(() =>
  Array.from(document.querySelectorAll("h1,h2,h3,[class*=title]")).map((h) => (h.textContent ?? "").trim()).filter(Boolean).slice(0, 15)
);
console.log("\nعنوان‌ها:", JSON.stringify(headings));

// مسیرهای _next/data یا chunkهای JS برای کشف روت‌های SPA
const routes = await page.evaluate(() => {
  const html = document.documentElement.outerHTML;
  return html.length;
});
console.log("DOM size:", routes);
}
await browser.close();
