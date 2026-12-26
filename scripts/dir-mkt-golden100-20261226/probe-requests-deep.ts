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
  const parse = (text: string): Record<string, unknown> | null => {
    const m = text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
    if (!m) return null;
    try {
      const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
      return pg.props as Record<string, unknown>;
    } catch { return null; }
  };
  // صفحهٔ ۲ درخواست‌ها را با ساختار کامل ببینیم
  for (const p of [1, 2, 3]) {
    const r = await mktFetch(`https://melketun.com/getPropertyRequests${p > 1 ? `/${p}` : ""}`, { headers: UA, redirect: "manual", timeoutMs: 40000 });
    log(`getPropertyRequests/${p} → HTTP ${r.status} · len=${r.text.length}`);
    const props = parse(r.text);
    if (props) {
      const keys = Object.keys(props).filter((k) => !["errors", "name", "quote", "auth", "ziggy", "sidebarOpen", "headTags", "bottom_tag", "pageLocation"].includes(k));
      log(`  کلیدها: ${keys.join(",")}`);
      for (const k of keys) {
        const v = props[k];
        if (Array.isArray(v) && v.length) log(`  ${k}: آرایه ${v.length} · نمونه: ${JSON.stringify(v[0]).slice(0, 450)}`);
        else if (v && typeof v === "object") {
          const d = v as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown> };
          if (Array.isArray(d.data)) {
            log(`  ${k}.data: ${d.data.length} ردیف · meta=${JSON.stringify(d.meta).slice(0, 180)}`);
            if (d.data.length) log(`    نمونه: ${JSON.stringify(d.data[0]).slice(0, 550)}`);
          } else log(`  ${k}: ${JSON.stringify(v).slice(0, 300)}`);
        }
      }
    } else log("  props نیافتیم");
    await sleep(2500);
  }
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-requests-deep.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => { log(`خطا: ${e}`); const { writeFileSync } = await import("node:fs"); writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-requests-deep.log", OUT.join("\n"), "utf8"); await db.$disconnect(); process.exit(1); });
