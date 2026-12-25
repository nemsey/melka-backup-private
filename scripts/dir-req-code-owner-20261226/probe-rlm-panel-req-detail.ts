#!/usr/bin/env bun
/** صفحهٔ جزئیات درخواست در پنل RLM — چه شناسه‌ای نمایش می‌دهد؟ */
import { chromium } from "playwright";
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
import { mkdirSync } from "fs";

const OUT = "/home/z/my-project/scripts/dir-req-code-owner-20261226/out";
mkdirSync(OUT, { recursive: true });

const dept = getJahatDepartment("royalmelk")!;
await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
const sess = await readMotherSession(db, "royalmelk");
const material = sess as unknown as { cookies?: Array<Record<string, string>>; localStorage?: Record<string, string> };

// شناسهٔ یک درخواست از استخر pending
const list = await fetch(`${dept.apiBase}/api/v1/clientEstateRequest/pending?page=1&limit=3`, {
  headers: { Accept: "application/json", Authorization: `Bearer ${sess?.token ?? ""}` }, cache: "no-store",
}).then((r) => r.json() as any).catch(() => null);
const rows = list?.data ?? [];
console.log("pending rows:", rows.length);
const reqId = rows[0]?.estateRequest?.id ?? rows[0]?.id;

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, locale: "fa-IR" });
const cookieDomain = new URL("https://panel.royalmelk.com").hostname;
for (const c of material.cookies ?? []) {
  await ctx.addCookies([{ ...c, domain: c.domain ?? cookieDomain, path: c.path ?? "/" }]).catch(() => undefined);
}
const page = await ctx.newPage();
await page.addInitScript((ls: Record<string, string>) => {
  for (const [k, v] of Object.entries(ls)) { try { localStorage.setItem(k, v); } catch {} }
}, material.localStorage ?? {});

const candidates = [
  `/dashboard/estate-requests/${reqId}`,
  `/dashboard/estate-request/${reqId}`,
  `/dashboard/estate-requests/view/${reqId}`,
  `/dashboard/estate-requests/mutate?id=${reqId}`,
];
for (const p of candidates) {
  try {
    await page.goto("https://panel.royalmelk.com" + p, { waitUntil: "domcontentloaded", timeout: 25000 });
    await new Promise((r) => setTimeout(r, 5000));
    const text = (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n");
    const shot = `${OUT}/rlm-req-detail${p.replace(/[^a-z0-9]/gi, "_").slice(0, 50)}.png`;
    await page.screenshot({ path: shot }).catch(() => undefined);
    console.log(`\n════ ${p} → ${page.url()}`);
    console.log(text.slice(0, 1500));
    if (!text.includes("404") && !text.includes("یافت نشد")) break;
  } catch (e) {
    console.log(`${p} ERR: ${e instanceof Error ? e.message.slice(0, 80) : String(e)}`);
  }
}
await browser.close();
await db.$disconnect();
