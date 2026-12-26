#!/usr/bin/env bun
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const OUT: string[] = [];
const log = (s = "") => { console.log(s); OUT.push(s); };
async function main() {
  const { mktFetch } = await import("../../src/lib/integrations/melketun/mkt-relay-transport");
  const { writeFileSync } = await import("node:fs");
  const UA = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" };
  const r = await mktFetch("https://melketun.com/adverts/Tabriz?page=1", { headers: UA, redirect: "follow", timeoutMs: 40000 });
  log(`adverts/Tabriz?1 → HTTP ${r.status} · len=${r.text.length}`);
  const m = r.text.match(/<div[^>]*id="app"[^>]*data-page="([^"]*)"/);
  if (m) {
    const pg = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"));
    const props = pg.props as Record<string, unknown>;
    const keys = Object.keys(props).filter((k) => !["errors", "name", "quote", "auth", "ziggy", "sidebarOpen", "headTags", "bottom_tag"].includes(k));
    log(`کلیدهای props: ${keys.join(",")}`);
    for (const k of keys) {
      const v = props[k];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const d = v as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown>; current_page?: number; last_page?: number; total?: number };
        if (Array.isArray(d.data) && d.data.length > 0) {
          log(`${k}.data: ${d.data.length} ردیف · meta(current/last/total): ${d.current_page ?? "?"}/${d.last_page ?? "?"}/${d.total ?? "?"}`);
          log(`  کلیدهای ردیف: ${Object.keys(d.data[0]).join(",")}`);
          log(`  نمونهٔ کامل: ${JSON.stringify(d.data[0]).slice(0, 900)}`);
        }
      } else if (Array.isArray(v)) {
        log(`${k}: آرایه ${v.length}${v.length ? " · کلیدها: " + Object.keys(v[0] as object).join(",") : ""}`);
        if (v.length) log(`  نمونه: ${JSON.stringify(v[0]).slice(0, 700)}`);
      }
    }
    writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/adverts-list-p1.json", JSON.stringify(pg, null, 1), "utf8");
  } else log("data-page نیافتیم");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-advert-list.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => { log(`خطا: ${e}`); const { writeFileSync } = await import("node:fs"); writeFileSync("/home/z/my-project/scripts/dir-mkt-golden100-20261226/out/probe-advert-list.log", OUT.join("\n"), "utf8"); await db.$disconnect(); process.exit(1); });
