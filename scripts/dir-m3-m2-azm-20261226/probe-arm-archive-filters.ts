#!/usr/bin/env bun
/**
 * پروب ۲ — آیا فهرستِ درخواست‌های آرشیو‌شده به‌صورت انبوه قابل واکشی است؟
 * نامزدهای پارامتر: status / inbox / currentStatus / box / archived / isActive / deleted
 */
import { db } from "@/lib/db";
import { armCall } from "@/lib/melk-api/client";
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { refreshArmTokenPairFromVault } from "@/lib/integrations/jahat/tabriz-node";

const token = await refreshArmTokenPairFromVault(db).then((r) => r?.accessToken ?? null).catch(() => null);
if (!token) { console.log("token: FAIL"); process.exit(2); }
const cfg = getMelkApiConfig();

async function probe(query: Record<string, unknown>, label: string, showSample = false) {
  try {
    const res = await armCall<unknown>({
      path: "requests/list", baseUrl: cfg.armApiBase, token,
      query: { page: 1, limit: 3, ...query }, timeoutMs: 30_000, maxRetries: 0,
    });
    const d = (res as { data?: Record<string, unknown> }).data ?? {};
    const list = (d.list ?? []) as Array<Record<string, unknown>>;
    const stat = (r: Record<string, unknown>) => {
      const st = Array.isArray(r.status) && r.status.length > 0 ? r.status[0] as Record<string, unknown> : null;
      const cs = st && typeof st.currentStatus === "object" && st.currentStatus ? (st.currentStatus as Record<string, unknown>).name : "?";
      return `${r.code} [${cs}]`;
    };
    console.log(`[${label}] count=${d.count} rows=${list.length} ${list.map(stat).join(" | ")}`);
    if (showSample && list.length > 0) {
      console.log("  relatedRealtor:", JSON.stringify(list[0].relatedRealtor), "| createdByRealtor:", list[0].createdByRealtor);
      console.log("  code field:", list[0].code, "| _id:", list[0]._id);
    }
  } catch (e) {
    console.log(`[${label}] ERROR:`, e instanceof Error ? e.message : String(e));
  }
}

// خط پایه
await probe({}, "baseline");
// نامزدهای فیلتر آرشیو
await probe({ status: "آرشیو درخواست ها" }, "status=آرشیو");
await probe({ currentStatus: "آرشیو درخواست ها" }, "currentStatus=آرشیو");
await probe({ inbox: "آرشیو درخواست ها" }, "inbox=آرشیو");
await probe({ archived: true }, "archived=true");
await probe({ box: "آرشیو" }, "box=آرشیو");
await probe({ deleted: true }, "deleted=true");
await probe({ isActive: false }, "isActive=false");
await probe({ sort: "createdAt", order: "asc" }, "sort asc (قدیمی‌ترین)");
await probe({ limit: 100 }, "limit=100 (سقف صفحه)");
// sample of baseline for structure
await probe({ page: 1 }, "page1 sample", true);

await db.$disconnect();
