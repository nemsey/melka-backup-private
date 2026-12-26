#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };
  const all: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (let page = 1; page <= 40; page++) {
    const r = await mktFetch(`https://melketun.com/getPropertyRequests${page > 1 ? `/${page}` : ""}`, { headers: UA, redirect: "manual", timeoutMs: 40000 });
    if (r.status !== 200) { log(`page ${page} → HTTP ${r.status}`); if (page === 1) continue; else break; }
    let rows: Array<Record<string, unknown>> = [];
    try {
      const j = JSON.parse(r.text) as { propertyRequests?: Array<Record<string, unknown>> };
      rows = j.propertyRequests ?? [];
    } catch { log(`page ${page}: parse خطا`); break; }
    if (rows.length === 0) { log(`page ${page} → خالی (پایان)`); break; }
    let fresh = 0;
    for (const row of rows) {
      const code = String(row.code ?? row.id ?? "");
      if (code && !seen.has(code)) { seen.add(code); fresh++; all.push(row); }
    }
    log(`page ${page} → ${rows.length} ردیف (تازه ${fresh}) · تجمعی ${all.length}`);
    await sleep(2500);
  }
  // تحلیل پوشش مالک/موبایل
  const withOwnerMobile = all.filter((x) => { const o = x.owner as { mobile?: string } | undefined; return o?.mobile; }).length;
  const withRealName = all.filter((x) => { const o = x.owner as { name?: string } | undefined; return o?.name && o.name !== "کاربر ملکتون"; }).length;
  const codes = all.map((x) => String(x.code ?? x.id));
  log(`\nمجموع: ${all.length} درخواست سایت · موبایل‌دار: ${withOwnerMobile} · نام واقعی (نه کاربر ملکتون): ${withRealName}`);
  log(`کدها: ${codes.slice(0, 30).join(", ")}...`);
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/site-propertyRequests-ALL.json", JSON.stringify(all, null, 1), "utf8");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-requests-paginate.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => { log(`خطا: ${e}`); const { writeFileSync } = await import("node:fs"); writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-requests-paginate.log", OUT.join("\n"), "utf8"); await db.$disconnect(); process.exit(1); });
