#!/usr/bin/env bun
/**
 * گام ۵-ب (ساختار جدید MBT) + گام ۲ (M3) — پروب زنده:
 * ۱) آیا requests/list با فیلتر کد، درخواست‌های غایب از کاتالوگ را برمی‌گرداند؟
 * ۲) آیا properties/list با فیلتر کد، آگهی‌های غایب را برمی‌گرداند؟
 * ۳) شکل ردیف فهرست درخواست در ساختار جدید (فیلدها + relatedRealtor)
 */
import { db } from "@/lib/db";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";

const token = await refreshArmTokenPairFromVault(db)
  .then((r) => r?.accessToken ?? null)
  .catch(() => null);
console.log("token:", token ? "OK" : "FAIL");
if (!token) process.exit(2);
const cfg = getMelkApiConfig();

// کدهای غایب (نمونه از دیتابیس): درخواست ۳۱۰۰۰-۳۱۹۹۹ و آگهی ۴۷۰۰۰-۴۷۹۹۹
const missingRequests = ["4007", "30454", "33100", "47210", "53002"];
const missingProperties = ["34415", "47212", "55123", "62383"];

async function probeList(path: string, query: Record<string, unknown>, label: string) {
  try {
    const res = await armCall<unknown>({
      path, baseUrl: cfg.armApiBase, token, query: { page: 1, limit: 5, ...query },
      timeoutMs: 30_000, maxRetries: 0,
    });
    const d = (res as { data?: Record<string, unknown> }).data ?? {};
    const list = (d.list ?? d.rows ?? []) as Array<Record<string, unknown>>;
    console.log(`\n[${label}] count=${d.count} rows=${list.length}`);
    if (list.length > 0) {
      console.log("  keys of row0:", Object.keys(list[0]).join(","));
      console.log("  sample:", JSON.stringify(list[0]).slice(0, 700));
    }
  } catch (e) {
    console.log(`\n[${label}] ERROR:`, e instanceof Error ? e.message : String(e));
  }
}

// ۱) فیلتر کد درخواست — نامزدهای مختلف پارامتر
for (const code of missingRequests.slice(0, 3)) {
  await probeList("requests/list", { code }, `req code=${code}`);
}
await probeList("requests/list", { requestCode: missingRequests[1] }, `req requestCode=${missingRequests[1]}`);
await probeList("requests/list", { search: missingRequests[1] }, `req search=${missingRequests[1]}`);

// ۲) فیلتر کد آگهی
await probeList("properties/list", { code: missingProperties[1] }, `prop code=${missingProperties[1]}`);

// ۳) ساختار فهرست درخواست (صفحهٔ ۱ — بدون فیلتر) برای دیدن فیلدها
await probeList("requests/list", {}, "req page1 structure");

await db.$disconnect();
