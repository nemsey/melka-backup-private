#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — پروب AZM: زنجیرهٔ شاهکار روی api.azarmelk.com (خاستگاه اصلی)
 * آیا اندپوینت‌های v1 شاهکار (getEstateListById · getClientRequestList) روی apiBase خودِ
 * آذرملک در دسترس‌اند؟ (app.jahatcrm.ir — خاستگاه پلتفرم — از این eggress در دسترس نیست) */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const BASES = ["https://api.azarmelk.com", "https://azarmelk.com"];
const PATHS = [
  "/api/v1/admin/owner/getEstateListById?page=1&limit=2",
  "/api/v1/admin/estate/getClientRequestList?page=1&limit=2",
  "/api/v1/client/dashboard/owner/getList?page=1&limit=2",
  "/api/v1/client/estate/getList?page=1&limit=2",
];

async function main() {
  const chain = await refreshVaultSessionTokens(db, "azarmelk").catch(() => null);
  if (!chain?.accessToken) { console.log("❌ توکن AZM نیست"); await db.$disconnect(); return; }
  for (const base of BASES) {
    console.log(`\n═══ ${base} ═══`);
    for (const p of PATHS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(`${base}${p}`, {
          signal: controller.signal, cache: "no-store",
          headers: { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` },
        });
        let info = "";
        if (res.status === 200) {
          const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
          const rows = Array.isArray(body?.data) ? body?.data : Array.isArray(body) ? body : null;
          const first = rows && rows.length ? Object.keys(rows[0] as object).slice(0, 14).join(",") : "خالی";
          info = ` · rows=${rows ? rows.length : "?"} · keys=${first}`;
        }
        console.log(`  ${res.status} ${p.split("?")[0]}${info}`);
      } catch (e) {
        console.log(`  ERR ${p.split("?")[0]} — ${e instanceof Error ? e.message.split("\n")[0].slice(0, 40) : "?"}`);
      } finally { clearTimeout(timer); }
    }
  }
  await db.$disconnect();
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
