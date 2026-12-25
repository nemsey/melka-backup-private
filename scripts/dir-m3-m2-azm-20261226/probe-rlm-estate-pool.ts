#!/usr/bin/env bun
/**
 * گام سوم — پروب مسیر هم‌خانوادهٔ RLM: estate/getList (همان پلتفرم v2 که متقاضی M2 را می‌دهد)
 * هدف: شکل ردیف املاک + فیلدهای مالک/کارشناس/تماس
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const dept = getJahatDepartment("royalmelk")!;
let sess = await readMotherSession(db, "royalmelk");
if (!sess) { console.log("no RLM session"); process.exit(2); }
// چرخش توکن در صورت انقضا (زنجیرهٔ خزانه — عین مسیر کشف)
const rot = await refreshVaultSessionTokens(db, "royalmelk").catch(() => null);
if (rot?.ok) sess = await readMotherSession(db, "royalmelk");
console.log("RLM session:", sess ? `via=${sess.via} token=${sess.token ? sess.token.slice(0, 20) + "…" : "none"}` : "NULL");
const token = sess?.localStorage?.["token"] ?? sess?.token ?? null;
const cookie = sess?.cookies?.map((c) => `${c.name}=${c.value}`).join("; ");
const headers: Record<string, string> = { Accept: "application/json" };
if (token) headers.Authorization = `Bearer ${token}`;
if (cookie) headers.Cookie = cookie;

async function get(path: string) {
  const res = await fetch(`${dept.apiBase}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(25000) });
  const text = await res.text();
  return { status: res.status, text };
}

// ۱) estate/getList — صفحهٔ ۱
const r1 = await get("/api/v1/estate/getList?page=1&limit=3");
console.log("estate/getList →", r1.status);
if (r1.status === 200) {
  const j = JSON.parse(r1.text) as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown> };
  const rows = j.data ?? [];
  console.log("meta:", JSON.stringify(j.meta));
  if (rows.length > 0) {
    console.log("keys:", Object.keys(rows[0]).join(","));
    console.log("\nrow0 full:", JSON.stringify(rows[0], null, 1).slice(0, 2600));
  }
}

// ۲) clientEstateRequest/pending — همان مسیر M2 (برای مقایسه)
const r2 = await get("/api/v1/clientEstateRequest/pending?page=1&limit=2");
console.log("\npending →", r2.status);
if (r2.status === 200) {
  const j = JSON.parse(r2.text) as { data?: Array<Record<string, unknown>> };
  const rows = j.data ?? [];
  if (rows.length > 0) {
    console.log("pending row0 keys:", Object.keys(rows[0]).join(","));
    const er = rows[0].estateRequest as Record<string, unknown> | undefined;
    if (er) console.log("estateRequest keys:", Object.keys(er).join(","));
  }
}
await db.$disconnect();
