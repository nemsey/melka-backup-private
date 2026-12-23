#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — جاروی کامل ۲۱۰ اندپوینت داشبورد پنل KSH/RLM با توکن USER
 * خروجی: هر مسیر GET-پذیر → وضعیت HTTP (فقط ۲۰۰/۴۰۱/۴۰۳ گزارش می‌شود؛ ۴۰۴ ساکت) */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const endpoints = (await Bun.file("/tmp/v2-endpoints.txt").text()).split("\n").filter((l) => l.trim() && !l.includes("${"));

async function main() {
  for (const key of ["kalanshahr", "royalmelk"] as const) {
    const chain = await refreshVaultSessionTokens(db, key).catch(() => null);
    if (!chain?.accessToken) { console.log(`❌ ${key}: توکن نیست`); continue; }
    const base = key === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
    console.log(`\n═══ ${key} — ${endpoints.length} اندپوینت ═══`);
    let ok = 0;
    for (const ep of endpoints) {
      const path = `/api/${ep.replace("api/v1/", "v1/")}?page=1&limit=2`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(`${base}${path}`, {
          signal: controller.signal, cache: "no-store",
          headers: { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` },
        });
        if (res.status === 200) {
          ok += 1;
          const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
          const rows = Array.isArray(body?.data) ? body?.data : Array.isArray(body) ? body : null;
          const first = rows && rows.length && typeof rows[0] === "object" ? Object.keys(rows[0] as object).slice(0, 10).join(",") : (rows ? "خالی" : "شیء");
          console.log(`  ✅ 200 ${ep} · ${rows ? `rows=${rows.length}` : "envelope"} · ${first}`.slice(0, 190));
        } else if (res.status === 403 || res.status === 401) {
          console.log(`  ${res.status === 403 ? "⛔" : "🔒"} ${res.status} ${ep}`);
        }
      } catch { /* شبکه — رد */ }
      finally { clearTimeout(timer); }
    }
    console.log(`  ── ${ok} مسیر ۲۰۰ برای ${key}`);
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
