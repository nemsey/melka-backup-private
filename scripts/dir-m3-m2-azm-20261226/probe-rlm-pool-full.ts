#!/usr/bin/env bun
/**
 * گام سوم — واکشی کامل استخر املاک RLM (همان مسیر M2) + تحلیل مالکیت‌ها:
 *  · ۲۱۳ املاک authed → ownerships (userId+percent) · adviserIds · creatorId
 *  · آزمون رزولوشن تماس مالک: user/{id} · public/user · crm/people/{id}
 *  · هم‌پوشانی با M1 فعلی (RML-{estateCode})
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";
import { PrismaClient } from "@prisma/client";

const dept = getJahatDepartment("royalmelk")!;
await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? sess?.localStorage?.["token"] ?? null;
if (!token) { console.log("no token"); process.exit(2); }
const H = { Accept: "application/json", Authorization: `Bearer ${token}` };

async function getJson(path: string): Promise<{ status: number; j: Record<string, unknown> | null }> {
  try {
    const res = await fetch(`${dept.apiBase}${path}`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(25000) });
    if (!res.ok) return { status: res.status, j: null };
    return { status: 200, j: (await res.json()) as Record<string, unknown> };
  } catch (e) {
    return { status: 0, j: null };
  }
}

// ۱) واکشی کامل استخر (صفحهٔ ۱ با limit=100 → meta؛ سپس همهٔ صفحات)
const first = await getJson("/api/v1/estate/getList?page=1&limit=100");
if (first.status !== 200) { console.log("first page failed:", first.status); process.exit(2); }
const meta = (first.j?.meta ?? {}) as { total?: number; totalPages?: number };
console.log("pool meta:", JSON.stringify(meta));
const rows = ((first.j?.data ?? []) as Array<Record<string, unknown>>).slice();
const totalPages = meta.totalPages ?? 1;
for (let p = 2; p <= totalPages; p++) {
  const r = await getJson(`/api/v1/estate/getList?page=${p}&limit=100`);
  if (r.status !== 200) { console.log(`page ${p} → ${r.status} (stop)`); break; }
  rows.push(...((r.j?.data ?? []) as Array<Record<string, unknown>>));
}
console.log("fetched rows:", rows.length);

// ۲) تحلیل مالکیت‌ها
let withOwnerships = 0;
const allOwnerIds = new Set<string>();
for (const r of rows) {
  const own = Array.isArray(r.ownerships) ? (r.ownerships as Array<Record<string, unknown>>) : [];
  if (own.length > 0) {
    withOwnerships++;
    for (const o of own) if (typeof o.userId === "string") allOwnerIds.add(o.userId);
  }
}
console.log("rows with ownerships:", withOwnerships);
console.log("distinct owner userIds:", allOwnerIds.size);
const sample = rows.find((r) => Array.isArray(r.ownerships) && (r.ownerships as unknown[]).length > 0);
if (sample) {
  console.log("\n--- نمونهٔ مالکیت ---");
  console.log("estateCode:", sample.estateCode, "| title:", sample.title);
  console.log("ownerships:", JSON.stringify(sample.ownerships));
}

// ۳) رزولوشن تماس مالک — آزمون اندپوینت‌ها با یک userId
const testId = [...allOwnerIds][0];
if (testId) {
  console.log("\n--- آزمون رزولوشن userId:", testId, "---");
  for (const p of [
    `/api/v1/user/${testId}`,
    `/api/v1/user/getInfo/${testId}`,
    `/api/v1/user/info/${testId}`,
    `/api/v1/public/user/${testId}`,
    `/api/v1/crm/people/${testId}`,
    `/api/v1/client/user/${testId}`,
  ]) {
    const r = await getJson(p);
    console.log(`  ${p.split("?")[0]} → ${r.status}${r.status === 200 ? " ✅ " + JSON.stringify(r.j).slice(0, 250) : ""}`);
  }
}

// ۴) هم‌پوشانی با M1 (RML-{estateCode})
const pdb = new PrismaClient();
const existing = await pdb.propertyRecord.findMany({
  where: { tenantId: "royalmelk" },
  select: { propertyCode: true, rawOwnerName: true, ownerMobile: true },
} as never) as Array<{ propertyCode: string; rawOwnerName: string | null; ownerMobile: string | null }>;
const existingCodes = new Set(existing.map((r) => r.propertyCode.replace("RML-", "")));
let inM1 = 0, notInM1 = 0;
const missing: string[] = [];
for (const r of rows) {
  const code = String(r.estateCode ?? "");
  if (existingCodes.has(code)) inM1++;
  else { notInM1++; missing.push(code); }
}
console.log(`\nهم‌پوشانی: در M1=${inM1} · خارج از M1=${notInM1}`);
console.log("کدهای خارج از M1 (۲۰ نخست):", missing.slice(0, 20).join(", "));
console.log("M1 فعلی rawOwnerName پر:", existing.filter((r) => r.rawOwnerName?.trim()).length);
await pdb.$disconnect();
await db.$disconnect();
