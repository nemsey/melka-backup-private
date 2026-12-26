#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };
  // مرحله ۱: ردیابی 301
  for (const u of ["https://melketun.com/آگهی/4256/x", "https://melketun.com/آگهی/444/x"]) {
    const r = await mktFetch(u, { headers: UA, redirect: "manual", timeoutMs: 40000 });
    log(`GET ${u} → HTTP ${r.status}`);
    const loc = r.text.match(/href="([^"]+)"[^>]*>Found|window\.location|redirect/i);
    // پیدا کردن مکان ریدایرکت از html
    const locMatch = r.text.match(/<a href="([^"]+)"/) ?? r.text.match(/href="(http[^"]+)"/);
    log(`  redirect target: ${locMatch ? locMatch[1] : "?"} · len=${r.text.length}`);
    if (locMatch) {
      const r2 = await mktFetch(locMatch[1], { headers: UA, redirect: "follow", timeoutMs: 40000 });
      log(`GET target → HTTP ${r2.status} · len=${r2.text.length}`);
      if (r2.status === 200) {
        writeFileSync(`/tmp/mkt-advert-${u.includes("4256") ? "4256" : "444"}.html`, r2.text, "utf8");
        const m = r2.text.match(/&quot;owner&quot;:\{[^}]+\}/) ?? r2.text.match(/"owner":\{[^}]+\}/);
        log(`  owner object: ${m ? m[0].replace(/&quot;/g, '"') : "نیست"}`);
        const probes = u.includes("4256") ? ["بهرامی", "09304899379", "سرمستی", "09145333818"] : ["حبیبی", "09143191532", "سرمستی", "09145333818"];
        for (const p of probes) log(`  «${p}» در صفحه: ${r2.text.includes(p) ? "هست ✓" : "نیست"}`);
      }
    }
  }
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-public-follow.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => { log(`خطا: ${e instanceof Error ? e.stack : String(e)}`); const { writeFileSync } = await import("node:fs"); writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-public-follow.log", OUT.join("\n"), "utf8"); await db.$disconnect(); process.exit(1); });
