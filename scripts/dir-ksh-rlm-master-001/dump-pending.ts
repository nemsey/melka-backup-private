#!/usr/bin/env bun
/** DIR-KSH-RLM-MASTER-001 — ساختار کامل clientEstateRequest/pending (شکاف M2 در نقش USER) */
import { PrismaClient } from "@prisma/client";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
const db = new PrismaClient();
async function main() {
  for (const key of ["kalanshahr", "royalmelk"] as const) {
    const chain = await refreshVaultSessionTokens(db, key).catch(() => null);
    if (!chain?.accessToken) { console.log(`❌ ${key}`); continue; }
    const base = key === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
    for (const sub of ["pending", "atRisk", "getList?limit=50"]) {
      const res = await fetch(`${base}/api/v1/clientEstateRequest/${sub}${sub.includes("?") ? "&" : "?"}page=1&limit=5`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${chain.accessToken}` },
      }).catch(() => null);
      if (!res || res.status !== 200) { console.log(`${key} ${sub}: ${res?.status ?? "ERR"}`); continue; }
      const body = (await res.json().catch(() => null)) as { data?: unknown; meta?: { total?: number } } | null;
      const rows = (Array.isArray(body?.data) ? body?.data : Array.isArray(body) ? body : []) as Record<string, unknown>[];
      console.log(`\n═══ ${key} · ${sub} · total=${body?.meta?.total ?? rows.length} ═══`);
      if (rows.length > 0) console.log(JSON.stringify(rows[0], null, 1).slice(0, 3000));
    }
  }
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
