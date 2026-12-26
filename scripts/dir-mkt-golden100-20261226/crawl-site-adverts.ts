#!/usr/bin/env bun
/**
 * crawl-site-adverts.ts — DIR-MKT-GOLDEN100-20261226 · خزش کامل آگهی‌های سایت MKT
 * ---------------------------------------------------------------------------
 * کشف طلایی: /adverts/Tabriz?page=N — ردیف‌های کامل با {code, owner{id,name,mobile,
 * is_verified}, detail, price, address, ...} — همان فضای کد CRM (ME####)!
 * خزش همهٔ صفحات با checkpoint + ذخیرهٔ خام برای تحلیل معناشناسی مالک.
 */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CKPT = "/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/adverts-crawl.ckpt.json";
const DATA = "/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/adverts-crawl-rows.json";
const LOCK = "/tmp/mkt-adverts-crawler.pid";

async function main() {
  // گارد تک-نمونه — فقط یک نمونه زنده مجاز است (درس رقابت چک‌پوینت)
  const { existsSync, readFileSync, writeFileSync } = await import("node:fs");
  if (existsSync(LOCK)) {
    const pid = Number(readFileSync(LOCK, "utf8").trim());
    if (Number.isFinite(pid) && pid > 0) {
      try { process.kill(pid, 0); log(`نمونهٔ دیگری زنده است (PID ${pid}) — خروج بدون دست‌زدن به فایل‌ها`); process.exit(0); } catch { /* مرده — ادامه */ }
    }
  }
  writeFileSync(LOCK, String(process.pid));
  // بارگذاری checkpoint
  let rows: Array<Record<string, unknown>> = [];
  let startPage = 1;
  if (existsSync(CKPT)) {
    try {
      const ck = JSON.parse(readFileSync(CKPT, "utf8"));
      rows = ck.rows ?? [];
      startPage = ck.nextPage ?? 1;
      log(`بازیابی checkpoint: ${rows.length} ردیف · از صفحهٔ ${startPage}`);
    } catch { /* تازه */ }
  }
  const MAX_PAGES = 230;
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  for (let page = startPage; page <= MAX_PAGES; page++) {
    try {
      const r = await mktFetch(`https://melketun.com/adverts/Tabriz?page=${page}`, {
        headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" },
        redirect: "follow", timeoutMs: 45000,
      });
      if (r.status !== 200) { log(`page ${page} → HTTP ${r.status} — توقف (قابل ادامه از checkpoint)`); break; }
      const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
      if (!m) { log(`page ${page}: data-page نیست`); break; }
      const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
      const data = ((pg.props as Record<string, unknown>).data as { data?: Array<Record<string, unknown>> })?.data ?? [];
      if (data.length === 0) { log(`page ${page} → خالی (پایان)`); writeFileSync(CKPT, JSON.stringify({ nextPage: page, rows, complete: true }), "utf8"); break; }
      let fresh = 0;
      const seen = new Set(rows.map((x) => String(x.code ?? x.id)));
      for (const row of data) {
        const code = String(row.code ?? "");
        if (!code || seen.has(code)) continue;
        rows.push({
          code, id: row.id, name: row.name, slug: row.slug, status: row.status,
          owner: row.owner, price: row.price, address: row.address,
          detail: { description: (row.detail as Record<string, unknown>)?.description ?? null,
                    builtYear: (row.detail as Record<string, unknown>)?.builtYear ?? null,
                    property_size: (row.detail as Record<string, unknown>)?.property_size ?? null,
                    property_type: (row.detail as Record<string, unknown>)?.property_type ?? null,
                    deal_type: (row.detail as Record<string, unknown>)?.deal_type ?? null,
                    trade: (row.detail as Record<string, unknown>)?.trade ?? null },
          created_at: row.created_at, date_time: row.date_time,
        });
        fresh++;
      }
      writeFileSync(CKPT, JSON.stringify({ nextPage: page + 1, rows, complete: false }), "utf8");
      writeFileSync(DATA, JSON.stringify(rows), "utf8");
      if (page % 10 === 0 || fresh === 0) log(`page ${page} → ${data.length} ردیف (تازه ${fresh}) · تجمعی ${rows.length}`);
      if (fresh === 0 && page > 5) { log(`صفحهٔ بدون ردیف تازه — احتمالاً تکرار صفحه‌ها؛ ادامهٔ محتاط`); }
      await sleep(1600);
    } catch (e) {
      log(`page ${page}: خطا ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)} — checkpoint ذخیره شد`);
      break;
    }
  }
  log(`\nمجموع نهایی: ${rows.length} آگهی یکتا`);
  const { writeFileSync: wf, unlinkSync } = await import("node:fs");
  wf("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/crawl-site-adverts.log", OUT.join("\n"), "utf8");
  try { unlinkSync(LOCK); } catch { /* */ }
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync, unlinkSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/crawl-site-adverts.log", OUT.join("\n"), "utf8");
  try { unlinkSync(LOCK); } catch { /* */ }
  await db.$disconnect();
  process.exit(1);
});
