#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · بخش ۴-۲ — کشف اندپوینت‌های مخفی از Bundle JS
 * ---------------------------------------------------------------------------
 * الف) باندل‌های JS پنل‌ها (panel.kalanshahr.com · panel.royalmelk.com) و سایت‌های
 *      عمومی دانلود و برای «/api/v1/...» + کلیدها جستجو می‌شوند.
 * ب) صفحات عمومی کاندید حکم (listings/properties/search/agencies/advisors)
 *      پروب می‌شوند (بدون توکن — صادقانه).
 * خروجی: download/DIR-DEEP-DISCOVERY-001/bundle-public-discovery.json
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT = "download/DIR-DEEP-DISCOVERY-001/bundle-public-discovery.json";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: "BUNDLE_PUBLIC_DISCOVERY", actor: "GLM", detail, createdAt: new Date() } } as never).catch(() => {});
}

async function get(url: string, timeoutMs = 20_000): Promise<{ status: number; text: string; finalUrl: string }> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/javascript,*/*" }, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
    return { status: res.status, text: await res.text().catch(() => ""), finalUrl: res.url };
  } catch (e) {
    return { status: 0, text: "", finalUrl: url };
  }
}

/** استخراج مسیرهای /api/v1/... از متن JS */
function apiPaths(text: string): string[] {
  const set = new Set<string>();
  for (const m of text.matchAll(/[\"'`](\/api\/v1\/[A-Za-z0-9\/_\\-{}$.]+)[\"'`]/g)) set.add(m[1]);
  for (const m of text.matchAll(/[\"'`](api\/v1\/[A-Za-z0-9\/_\\-{}$.]+)[\"'`]/g)) set.add("/" + m[1]);
  return [...set].sort();
}

async function main() {
  const result: Record<string, unknown> = { directive: "DIR-DEEP-DISCOVERY-001", at: new Date().toISOString(), bundle: {}, publicPages: {}, keyFindings: [] as string[] };
  const keyFindings: string[] = [];

  /* ── الف) پنل‌ها: صفحهٔ اصلی → کشف چانک‌ها → جاروی JS ── */
  for (const panel of ["https://panel.kalanshahr.com", "https://panel.royalmelk.com"]) {
    const home = await get(panel);
    await audit(`GET ${panel}:${home.status}:${home.text.length}:0`);
    const chunks = [...home.text.matchAll(/[\"'"]([^\"'"']+\.js)[\"'"]/g)].map((m) => m[1]).slice(0, 25);
    const endpoints = new Set<string>();
    let scanned = 0;
    // خودِ HTML صفحه
    for (const p of apiPaths(home.text)) endpoints.add(p);
    // چانک‌های JS (نسبی → مطلق)
    for (const c of chunks.slice(0, 12)) {
      const url = c.startsWith("http") ? c : c.startsWith("/") ? `${panel}${c}` : `${panel}/${c}`;
      const r = await get(url);
      scanned++;
      if (r.status === 200) for (const p of apiPaths(r.text)) endpoints.add(p);
      await sleep(1500);
    }
    (result.bundle as Record<string, unknown>)[panel] = {
      homeStatus: home.status, homeSize: home.text.length,
      chunkCandidates: chunks.length, chunksScanned: scanned,
      apiEndpoints: [...endpoints],
      keyHeaders: [...home.text.matchAll(/x-(?:api-key|site-token|auth[a-z-]*)/gi)].length,
    };
    await audit(`bundle:${panel}:200:${endpoints.size}:0 — ${scanned} چانک اسکن شد · ${endpoints.size} اندپوینت`);
    console.log(`${panel}: status=${home.status} · چانک‌ها=${chunks.length} (اسکن ${scanned}) · اندپوینت‌ها=${endpoints.size}`);
    for (const e of [...endpoints].slice(0, 15)) console.log(`   ${e}`);
  }

  /* ── ب) صفحات عمومی کاندید حکم ── */
  const candidates: Array<[string, string[]]> = [
    ["kalanshahr.com", ["https://kalanshahr.com/listings", "https://kalanshahr.com/properties", "https://kalanshahr.com/search", "https://kalanshahr.com/agencies", "https://kalanshahr.com/advisors", "https://kalanshahr.com/sitemap.xml", "https://kalanshahr.com/robots.txt"]],
    ["royalmelk.com", ["https://royalmelk.com/listings", "https://royalmelk.com/properties", "https://royalmelk.com/search", "https://royalmelk.com/agencies", "https://royalmelk.com/advisors", "https://royalmelk.com/sitemap.xml", "https://royalmelk.com/robots.txt"]],
  ];
  for (const [site, urls] of candidates) {
    const pages: Array<{ path: string; status: number; title: string | null; size: number; nextData: boolean; jsonLd: boolean }> = [];
    for (const u of urls) {
      const r = await get(u);
      const title = r.text.match(/<title[^>]*>([^<]{1,100})</i)?.[1]?.trim() ?? null;
      pages.push({ path: new URL(u).pathname, status: r.status, title, size: r.text.length, nextData: r.text.includes("__NEXT_DATA__"), jsonLd: r.text.includes('application/ld+json') });
      await audit(`GET ${u}:${r.status}:${r.text.length}:0`);
      console.log(`  ${r.status} ${new URL(u).pathname} → ${title ?? "—"} ${r.text.includes("__NEXT_DATA__") ? "· Next.js" : ""}`);
      await sleep(1500);
    }
    (result.publicPages as Record<string, unknown>)[site] = pages;
  }

  await Bun.write(OUT, JSON.stringify({ ...result, keyFindings }, null, 2));
  await audit(`report:${OUT}:200:0:0`);
  console.log("\nگزارش:", OUT);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
