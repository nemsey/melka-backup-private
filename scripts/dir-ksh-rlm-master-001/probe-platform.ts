#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 · گام سوم — پروب خاستگاه پلتفرم مادر (app.jahatcrm.ir)
 * با توکن‌های KSH/RLM: آیا اندپوینت‌های v1 (که برای AZM کار کردند) توکن‌های v2 را می‌پذیرند؟ */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const db = new PrismaClient();
const PLATFORM = "https://app.jahatcrm.ir";

const PATHS = [
  // زنجیرهٔ شاهکار AZM (v1) — روی پلتفرم مادر
  { p: "/api/v1/admin/owner/getEstateListById?page=1&limit=2", layer: "owner" },
  { p: "/api/v1/admin/estate/getClientRequestList?page=1&limit=2", layer: "request" },
  { p: "/api/v1/admin/estate/getRequestList?page=1&limit=2", layer: "request" },
  { p: "/api/v1/admin/owner/getList?page=1&limit=2", layer: "owner" },
  { p: "/api/v1/client/dashboard/owner/getList?page=1&limit=2", layer: "owner" },
  { p: "/api/v1/crm/customer/getEstateRequestList?page=1&limit=2", layer: "request" },
  { p: "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=2", layer: "owner" },
  { p: "/api/v1/client/estate/getList?page=1&limit=2", layer: "listing" },
  { p: "/api/v1/user/owner/getList?page=1&limit=2", layer: "owner" },
  { p: "/api/v1/user/login", layer: "auth-probe" },
];

async function probe(token: string, style: "bearer" | "raw") {
  for (const { p, layer } of PATHS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (style === "bearer") headers.Authorization = `Bearer ${token}`;
      else headers.authorization = token;
      const res = await fetch(`${PLATFORM}${p}`, { signal: controller.signal, cache: "no-store", headers });
      let info = "";
      if (res.status === 200) {
        const body = (await res.json().catch(() => null)) as { data?: unknown } | null;
        const rows = Array.isArray(body?.data) ? body?.data : Array.isArray(body) ? body : null;
        const first = rows && rows.length ? Object.keys(rows[0] as object).slice(0, 14).join(",") : "خالی";
        info = ` · rows=${rows ? rows.length : "?"} · keys=${first}`;
      }
      console.log(`  ${res.status} [${style}] ${layer} ${p.split("?")[0]}${info}`);
    } catch (e) {
      console.log(`  ERR [${style}] ${layer} ${p.split("?")[0]} — ${e instanceof Error ? e.message.split("\n")[0].slice(0, 50) : "?"}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

async function main() {
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"] as const) {
    console.log(`\n═══ ${key} — توکن خزانه روی ${PLATFORM} ═══`);
    const chain = await refreshVaultSessionTokens(db, key).catch(() => null);
    if (!chain?.accessToken) { console.log("  ❌ توکن نیست"); continue; }
    await probe(chain.accessToken, "bearer");
  }
  await db.$disconnect();
}
main().catch(async (e) => { console.error("FAILED:", e); await db.$disconnect(); process.exit(1); });
