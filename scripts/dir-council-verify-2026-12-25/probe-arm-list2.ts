#!/usr/bin/env bun
/** DIR-COUNCIL-VERIFY-2026-12-25 — پروب شکل پاسخ properties/list (نسخهٔ ۲ — مقاوم) */
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/auth/crypto";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";

const token = await refreshArmTokenPairFromVault(db)
  .then((r) => r?.accessToken ?? null)
  .catch(() => null);
console.log("token:", token ? "OK" : "FAIL");
if (!token) process.exit(2);
const cfg = getMelkApiConfig();
try {
  const res = await armCall<unknown>({
    path: "properties/list", baseUrl: cfg.armApiBase, token,
    query: { page: 1, limit: 2 }, timeoutMs: 30_000, maxRetries: 0,
  });
  const d = (res as { data?: Record<string, unknown> }).data ?? {};
  console.log("count:", d.count, "| totalPages:", d.totalPages);
  const list = (d.list ?? []) as Array<Record<string, unknown>>;
  console.log("rows:", list.length);
  if (list.length > 0) {
    const st = Array.isArray(list[0].status) ? (list[0].status as Array<Record<string, unknown>>)[0] : null;
    console.log("status[0] keys:", st ? Object.keys(st) : "none");
    console.log("status[0].date:", JSON.stringify(st?.date));
  }
} catch (e) {
  console.error("armCall error:", e instanceof Error ? e.message : e);
}
await db.$disconnect();
