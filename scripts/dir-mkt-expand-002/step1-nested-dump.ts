/**
 * DIR-MKT-EXPAND-002 · گام اول — دامپ کامل nested properties در ردیف درخواست آذرملک
 * (شاید فیلد کد در دل properties/location پنهان باشد)
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";

async function main(): Promise<void> {
  const dept = getJahatDepartment("azarmelk")!;
  const stored = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!stored) throw new Error("no vault session");
  const token = stored.token ?? stored.localStorage?.accessToken ?? null;
  if (!token) throw new Error("no token");
  const isJwt = token.split(".").length === 3;
  const H = { Accept: "application/json", ...(isJwt ? { Authorization: `Bearer ${token}` } : { authorization: token }) };
  const res = await fetch(`${dept.apiBase}/api/v1/admin/estate/getClientRequestList?page=1&limit=8`, { headers: H, cache: "no-store" });
  const body = (await res.json()) as { data?: Array<Record<string, unknown>> };
  const rows = body.data ?? [];
  for (const [i, r] of rows.entries()) {
    console.log(`row${i} properties =`, JSON.stringify(r.properties));
    console.log(`row${i} location =`, JSON.stringify(r.location));
  }
  // کلیدهای موجود در همهٔ ردیف‌ها
  const allKeys = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) allKeys.add(k);
  console.log("\nALL top-level keys:", [...allKeys].sort().join(", "));
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
