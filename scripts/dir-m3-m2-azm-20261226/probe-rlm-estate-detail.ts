#!/usr/bin/env bun
/**
 * گام سوم — پروب جزئیات ملک RLM (public + authed):
 * آیا فیلد تماس مالک/کارشناس در جزئیات هست؟
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const dept = getJahatDepartment("royalmelk")!;
await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? sess?.localStorage?.["token"] ?? null;
const H = { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };

// یک id از استخر
const r0 = await fetch(`${dept.apiBase}/api/v1/estate/getList?page=1&limit=1`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(25000) });
const j0 = (await r0.json()) as { data?: Array<{ id: string; estateCode: number }> };
const est = j0.data?.[0];
if (!est) { console.log("no estate"); process.exit(2); }
console.log("estate:", est.estateCode, est.id);

for (const p of [
  `/api/v1/estate/${est.id}`,
  `/api/v1/estate/info/${est.id}`,
  `/api/v1/estate/getInfo/${est.id}`,
  `/api/v1/public/estate/${est.id}`,
  `/api/v1/estate/ownership/${est.id}`,
  `/api/v1/estate/ownershipList/${est.id}`,
  `/api/v1/estate/getOwnerships/${est.id}`,
  `/api/v1/ownership/getList?estateId=${est.id}`,
  `/api/v1/client/estate/getList?page=1&limit=2`,
]) {
  try {
    const res = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    console.log(`\n[${p.split("?")[0]}] → ${res.status}`);
    if (res.ok) console.log("  ", text.slice(0, 500));
  } catch (e) {
    console.log(`\n[${p.split("?")[0]}] ERR:`, e instanceof Error ? e.message : String(e));
  }
}
await db.$disconnect();
