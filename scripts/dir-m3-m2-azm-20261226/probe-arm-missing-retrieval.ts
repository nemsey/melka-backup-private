#!/usr/bin/env bun
/**
 * پروب ۳ — نرخ بازیابی کدهای غایب M3 از ARM (نمونهٔ ۳۰تایی: ۱۵ درخواست + ۱۵ آگهی)
 * هدف: تعیین سهم قابل-بازیابی (آرشیو) در برابر حذف‌شده (۰ نتیجه)
 */
import { db } from "@/lib/db";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";

const token = await refreshArmTokenPairFromVault(db).then((r) => r?.accessToken ?? null).catch(() => null);
if (!token) { console.log("token: FAIL"); process.exit(2); }
const cfg = getMelkApiConfig();

const missingReq = ["56873","56859","56729","56694","56687","56664","56643","56583","56544","56497","56424","56380","4007","15452","25078"];
const missingProp = ["62660","62473","62441","62221","61750","61379","61138","60990","60804","60790","60346","60263","10666","34415","55123"];

interface Row { code?: string; relatedRealtor?: unknown; title?: string; status?: unknown }

async function probe(path: string, code: string): Promise<string> {
  try {
    const res = await armCall<unknown>({
      path, baseUrl: cfg.armApiBase, token,
      query: { page: 1, limit: 3, code }, timeoutMs: 30_000, maxRetries: 0,
    });
    const d = (res as { data?: { list?: Row[]; count?: number } }).data ?? {};
    const list = d.list ?? [];
    if (list.length === 0) return "NOT-FOUND";
    const row = list[0];
    const rr = typeof row.relatedRealtor === "string" ? row.relatedRealtor : (row.relatedRealtor && typeof row.relatedRealtor === "object" ? String((row.relatedRealtor as { fullName?: string }).fullName ?? "?") : "none");
    const st = Array.isArray(row.status) && row.status.length > 0 ? ((row.status[0] as { currentStatus?: { name?: string } }).currentStatus?.name ?? "?") : "?";
    return `FOUND ${row.code} | realtor=${rr} | status=${st}`;
  } catch (e) {
    return `ERR ${e instanceof Error ? e.message.slice(0, 60) : "?"}`;
  }
}

console.log("=== requests/list?code=X — ۱۵ نمونهٔ غایب ===");
for (const c of missingReq) {
  console.log(`  ${c}: ${await probe("requests/list", c)}`);
}
console.log("=== properties/list?code=X — ۱۵ نمونهٔ غایب ===");
for (const c of missingProp) {
  console.log(`  ${c}: ${await probe("properties/list", c)}`);
}
await db.$disconnect();
