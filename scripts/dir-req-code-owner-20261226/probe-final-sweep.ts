#!/usr/bin/env bun
/**
 * پروب نهایی — گام ۲ (مالک M1 برای RLM/KSH) + گام ۱ (کارشناس M2 برای AZM)
 * ---------------------------------------------------------------------------
 * A) RLM/KSH public/estate/{uuid} — فیلدهای کامل + customFields (شاید مالک؟)
 * B) RLM/KSH note/getList — زنجیرهٔ یادداشت‌ها (entityType=ESTATE/USER)
 * C) AZM admin/notification/getList — پیوند درخواست↔مشاور در اعلان‌ها؟
 * D) KSH/RLM client/dashboard/estate/getRequestList — درخواست‌های خود حساب
 * E) RLM/KSH estate/getList — ردیف کامل اولین ملک (تمام کلیدها)
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function session(key: string) {
  const dept = getJahatDepartment(key)!;
  await refreshVaultSessionTokens(db, key).catch(() => null);
  const sess = await readMotherSession(db, key);
  const token = sess?.token ?? null;
  const H: Record<string, string> = { Accept: "application/json" };
  if (token) H.Authorization = `Bearer ${token}`;
  return { dept, H };
}

// ── A) RLM/KSH public estate detail — همهٔ فیلدها ──
for (const key of ["royalmelk", "kalanshahr"] as const) {
  const { dept, H } = await session(key);
  // یک uuid از استخر authed
  const pool = await fetch(`${dept.apiBase}/api/v1/estate/getList?page=1&limit=1`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const row = pool?.data?.[0];
  if (!row) { console.log(`\n[${key}] pool empty`); continue; }
  console.log(`\n═══ [${key}] estate/getList r0 keys:`, Object.keys(row).join(","));
  const uuid = row.id;
  const det = await fetch(`${dept.apiBase}/api/v1/public/estate/${uuid}`, { headers: { Accept: "application/json" }, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const d = det?.data ?? {};
  console.log(`[${key}] public/estate/{uuid} keys:`, Object.keys(d).join(","));
  for (const k of ["customFields", "advisers", "owner", "owners", "user", "contact", "creator", "agency"]) {
    if (d[k] !== undefined && d[k] !== null) console.log(`  ${k}:`, JSON.stringify(d[k])?.slice(0, 400));
  }
  await sleep(800);
}

// ── B) note/getList (KSH/RLM) ──
for (const key of ["royalmelk", "kalanshahr"] as const) {
  const { dept, H } = await session(key);
  const notes = await fetch(`${dept.apiBase}/api/v1/note/getList?page=1&limit=15`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const rows = notes?.data ?? [];
  console.log(`\n═══ [${key}] note/getList → ${rows.length} rows`);
  if (rows[0]) {
    console.log("  keys:", Object.keys(rows[0]).join(","));
    const types: Record<string, number> = {};
    for (const n of rows) types[n.entityType ?? "?"] = (types[n.entityType ?? "?"] ?? 0) + 1;
    console.log("  entityTypes (page1):", JSON.stringify(types));
    console.log("  r0:", JSON.stringify(rows[0]).slice(0, 500));
  }
  await sleep(800);
}

// ── C) AZM notifications — پیوند درخواست↔مشاور ──
{
  const { dept, H } = await session("azarmelk");
  const notif = await fetch(`${dept.apiBase}/api/v1/admin/notification/getList?limit=30&page=1`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const rows = notif?.data?.notifications ?? [];
  console.log(`\n═══ [azarmelk] admin/notification/getList → ${rows.length} rows`);
  if (rows[0]) {
    console.log("  keys:", Object.keys(rows[0]).join(","));
    for (const n of rows.slice(0, 6)) console.log("  n:", JSON.stringify(n).slice(0, 300));
  }
  // AZM: درخواست‌های خود حساب از دید پنل
  const own = await fetch(`${dept.apiBase}/api/v1/client/dashboard/estate/getRequestList?page=1&limit=12&archiveStatus=NOTHING`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  console.log(`[azarmelk] client/dashboard/estate/getRequestList → rows=${own?.data?.length ?? "obj"}`);
}

// ── D) KSH/RLM client/dashboard/estate/getRequestList ──
for (const key of ["royalmelk", "kalanshahr"] as const) {
  const { dept, H } = await session(key);
  const own = await fetch(`${dept.apiBase}/api/v1/client/dashboard/estate/getRequestList?page=1&limit=12`, { headers: H, cache: "no-store" }).then((r) => r.json() as any).catch(() => null);
  const rows = Array.isArray(own?.data) ? own.data : [];
  console.log(`\n═══ [${key}] client/dashboard/estate/getRequestList → ${rows.length} rows ${rows[0] ? "keys: " + Object.keys(rows[0]).join(",") : ""}`);
  await sleep(600);
}

// ── E) AZM: آیا درخواست‌ها با creatorId/adviserId در جایی دیگر؟ جستجوی اندپوینت‌های v1 ──
{
  const { dept, H } = await session("azarmelk");
  const paths = [
    "/api/v1/admin/estate/getRequestList?page=1&limit=3",
    "/api/v1/admin/note/getList?page=1&limit=5",
    "/api/v1/admin/activity/getList?page=1&limit=5",
    "/api/v1/admin/estate/getClientRequestActivity?page=1&limit=5",
    "/api/v1/admin/customer/getList?page=1&limit=3",
    "/api/v1/admin/dashboard/getRequestSummary",
  ];
  console.log("\n═══ [azarmelk] endpoint sweep:");
  for (const p of paths) {
    const r = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store" }).catch(() => null);
    let info = "";
    if (r?.ok) {
      try {
        const j = await r.json() as any;
        const rows = Array.isArray(j?.data) ? j.data : [];
        info = rows.length > 0 ? `rows=${rows.length} keys=${Object.keys(rows[0]).slice(0, 16).join("|")}` : `data-keys=${j?.data && typeof j.data === "object" ? Object.keys(j.data).slice(0, 10).join("|") : "empty"}`;
      } catch { info = "(non-json)"; }
    }
    console.log(`  ${p.split("?")[0]} → ${r?.status ?? "ERR"} ${info}`);
    await sleep(500);
  }
}
await db.$disconnect();
