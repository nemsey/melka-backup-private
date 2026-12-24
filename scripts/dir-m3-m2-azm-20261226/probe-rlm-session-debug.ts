#!/usr/bin/env bun
/**
 * گام سوم — پروب مقاوم RLM: بازسازی دقیق زنجیرهٔ نشست (عین authHeaders)
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";
import { refreshVaultSessionTokens } from "@/lib/integrations/jahat/owner-discovery";

const dept = getJahatDepartment("royalmelk")!;
await refreshVaultSessionTokens(db, "royalmelk").catch((e) => console.log("refresh err:", e));
const sess = await readMotherSession(db, "royalmelk");
if (!sess) { console.log("no RLM session"); process.exit(2); }

const token = sess.token ?? sess.localStorage?.["token"] ?? null;
console.log("via:", sess.via, "| authKind:", sess.authKind ?? "(none)");
console.log("token head:", token ? token.slice(0, 30) : "NULL");
// ادعاهای JWT
if (token && token.split(".").length === 3) {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString("utf8")) as Record<string, unknown>;
    console.log("claims:", JSON.stringify({ userId: claims.userId, sub: claims.sub, id: claims.id, exp: claims.exp, phoneNumber: claims.phoneNumber }));
    console.log("exp date:", claims.exp ? new Date((claims.exp as number) * 1000).toISOString() : "?");
  } catch { console.log("claims: parse error"); }
}

const bases = [dept.apiBase];
const cookie = sess.cookies?.map((c) => `${c.name}=${c.value}`).join("; ");

async function attempt(base: string, h: Record<string, string>, label: string) {
  try {
    const res = await fetch(`${base}/api/v1/estate/getList?page=1&limit=2`, { headers: h, cache: "no-store", signal: AbortSignal.timeout(25000) });
    console.log(`\n[${label} ${base}] → ${res.status}`);
    if (res.ok) {
      const j = JSON.parse(await res.text()) as { data?: Array<Record<string, unknown>>; meta?: Record<string, unknown> };
      console.log("meta:", JSON.stringify(j.meta));
      const rows = j.data ?? [];
      if (rows.length > 0) {
        console.log("keys:", Object.keys(rows[0]).join(","));
        console.log("\nrow0:", JSON.stringify(rows[0], null, 1).slice(0, 2400));
      }
      return true;
    }
    console.log("body:", (await res.text()).slice(0, 150));
    return false;
  } catch (e) {
    console.log(`\n[${label}] ERR:`, e instanceof Error ? e.message : String(e));
    return false;
  }
}

// ۱) Bearer خالص روی apiBase
if (token) {
  const ok = await attempt(dept.apiBase, { Accept: "application/json", Authorization: `Bearer ${token}` }, "bearer");
  if (ok) process.exit(0);
  // ۲) Bearer + کوکی
  const ok2 = await attempt(dept.apiBase, { Accept: "application/json", Authorization: `Bearer ${token}`, ...(cookie ? { Cookie: cookie } : {}) }, "bearer+cookie");
  if (ok2) process.exit(0);
  // ۳) raw authorization
  await attempt(dept.apiBase, { Accept: "application/json", authorization: token }, "raw");
}
await db.$disconnect();
