#!/usr/bin/env bun
/**
 * probe-public-owner-semantics.ts — DIR-MKT-GOLDEN100-20261226 · پروب ۶
 * ---------------------------------------------------------------------------
 * آزمون تعیین‌کننده: «owner» صفحهٔ عمومی آگهی = فایلر یا مالک واقعی؟
 * زوج مرجع از CRM خصوصی (امروز):
 *   ME0053 (id=4256): مالک=بهرامی ۰۹۳۰۴۸۹۹۳۷۹ · فایلر=بهمن سرمستی القو ۱۹x617
 * اگر صفحهٔ عمومی owner=بهرامی → سایت عمومی = منبع طلایی مالک برای ۲٬۰۰۰+ آگهی.
 */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");

  // نشانی‌های محتمل برای ME0053 (id=4256)
  const urls = [
    "https://melketun.com/advert/4256",
    "https://melketun.com/آگهی/4256/x",
    "https://melketun.com/آگهی/4256/رهن-و-اجاره-دفتر-کار-در-مرزداران",
  ];
  for (const u of urls) {
    const r = await mktFetch(u, {
      headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
      redirect: "follow", timeoutMs: 40000,
    });
    log(`\nGET ${u} → HTTP ${r.status} (${r.via}) · len=${r.text.length}`);
    if (r.status === 200) {
      writeFileSync("/tmp/mkt-advert-4256.html", r.text, "utf8");
      // استخراج owner object
      const m = r.text.match(/&quot;owner&quot;:\{[^}]+\}/) ?? r.text.match(/"owner":\{[^}]+\}/);
      log(`owner object: ${m ? m[0].replace(/&quot;/g, '"') : "نیست"}`);
      // هر رخداد واژهٔ owner در متن
      const hits = [...r.text.matchAll(/owner[^,}]{0,100}/g)].slice(0, 8);
      for (const h of hits) log(`  ...${h[0].slice(0, 110)}`);
      // جستجوی نام‌های مرجع
      for (const probe of ["بهرامی", "09304899379", "سرمستی", "09145333818"]) {
        log(`  «${probe}» در صفحه: ${r.text.includes(probe) ? "هست ✓" : "نیست"}`);
      }
      break;
    }
    await sleep(3000);
  }

  // دومین زوج: ME8329 (id=444) مالک=اقای حبیبی ۰۹۱۴۳۱۹۱۵۳۲
  const urls2 = ["https://melketun.com/advert/444", "https://melketun.com/آگهی/444/x"];
  for (const u of urls2) {
    const r = await mktFetch(u, {
      headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
      redirect: "follow", timeoutMs: 40000,
    });
    log(`\nGET ${u} → HTTP ${r.status} (${r.via}) · len=${r.text.length}`);
    if (r.status === 200) {
      const m = r.text.match(/&quot;owner&quot;:\{[^}]+\}/) ?? r.text.match(/"owner":\{[^}]+\}/);
      log(`owner object: ${m ? m[0].replace(/&quot;/g, '"') : "نیست"}`);
      for (const probe of ["حبیبی", "09143191532", "سرمستی", "09145333818"]) {
        log(`  «${probe}» در صفحه: ${r.text.includes(probe) ? "هست ✓" : "نیست"}`);
      }
      break;
    }
    await sleep(3000);
  }

  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-public-owner.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-public-owner.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
