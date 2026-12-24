#!/usr/bin/env bun
/** DIR-COUNCIL-VERIFY-2026-12-25 — پروب شکل پاسخ properties/list (فقط-خواندن) */
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/crypto";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";
import { PrismaClient } from "@prisma/client";

async function getArmToken(): Promise<string | null> {
  const refreshed = await refreshArmTokenPairFromVault(db).catch(() => null);
  if (refreshed?.accessToken) return refreshed.accessToken;
  const vault = await (db as unknown as PrismaClient).armConnection?.findFirst?.({ where: { ownerKey: "master" } });
  if (vault?.tokenEnc) {
    const t = decryptSecret(vault.tokenEnc);
    if (t) return t;
  }
  return null;
}

const token = await getArmToken();
if (!token) { console.error("no token"); process.exit(2); }
const cfg = getMelkApiConfig();
console.log("armApiBase:", cfg.armApiBase);
const res = await armCall<unknown>({
  path: "properties/list", baseUrl: cfg.armApiBase, token,
  query: { page: 1, limit: 3 }, timeoutMs: 30_000, maxRetries: 0,
});
console.log("top-level keys:", Object.keys(res as object));
const r = res as Record<string, unknown>;
for (const k of Object.keys(r)) {
  const v = r[k];
  console.log(`  ${k}:`, typeof v === "object" && v !== null ? (Array.isArray(v) ? `array[${v.length}]` : `object{${Object.keys(v as object).slice(0, 8).join(",")}}`) : String(v).slice(0, 60));
}
// اگر data آرایه است — نمونهٔ ردیف
const d2 = r.data as Record<string, unknown>;
const data = d2?.list as unknown;
console.log("count:", d2?.count, "totalPages:", d2?.totalPages);
if (Array.isArray(data) && data.length > 0) {
  const row = data[0] as Record<string, unknown>;
  console.log("row keys:", Object.keys(row).slice(0, 40));
  const st = Array.isArray(row.status) ? (row.status[0] as Record<string, unknown>) : null;
  console.log("status[0].date:", JSON.stringify(st?.date), "| currentStatus.name:", JSON.stringify((st?.currentStatus as Record<string, unknown> | undefined)?.name));
}
await db.$disconnect();
