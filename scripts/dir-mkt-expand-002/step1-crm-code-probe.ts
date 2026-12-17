/**
 * DIR-MKT-EXPAND-002 · گام اول — پروب CRM/درخواست‌های عددی آذرملک:
 * جستجوی «کد درخواست» عددی/واقعی در اندپوینت‌های CRM (با userId از ردیف‌های موجود)
 * + getRequestList خودِ admin (شاید لهجهٔ عددی دارد) + getRequestInfo.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";
import { getJahatDepartment } from "../../src/lib/integrations/jahat/departments";

interface RowShape { path: string; status: number; rows: number; keys: string[]; codeSamples: Array<[string, unknown[]]>; }

async function main(): Promise<void> {
  const dept = getJahatDepartment("azarmelk")!;
  const stored = await readMotherSession(null, "azarmelk").catch(() => null);
  if (!stored) throw new Error("no vault session");
  const token = stored.token ?? stored.localStorage?.accessToken ?? null;
  if (!token) throw new Error("no token");
  const isJwt = token.split(".").length === 3;
  const H = { Accept: "application/json", ...(isJwt ? { Authorization: `Bearer ${token}` } : { authorization: token }) };
  const get = async (path: string): Promise<RowShape> => {
    const r = await fetch(`${dept.apiBase}${path}`, { headers: H, cache: "no-store" }).catch(() => null);
    if (!r) return { path, status: 0, rows: 0, keys: [], codeSamples: [] };
    if (r.status !== 200) return { path, status: r.status, rows: 0, keys: [], codeSamples: [] };
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    let rows: Array<Record<string, unknown>> = [];
    if (Array.isArray(body.data)) rows = body.data as Array<Record<string, unknown>>;
    else if (body.data && typeof body.data === "object" && Array.isArray((body.data as Record<string, unknown>).requests)) rows = (body.data as unknown as { requests: Array<Record<string, unknown>> }).requests;
    else if (body.data && typeof body.data === "object") rows = [body.data as Record<string, unknown>];
    else if (Array.isArray(body.items)) rows = body.items as Array<Record<string, unknown>>;
    const keys = rows.length > 0 ? Object.keys(rows[0]) : Object.keys(body);
    const codeSamples = rows.length > 0
      ? [...keys].filter((k) => /code|Code|^id$|Id$|ID|number|Number/.test(k)).map((k) => [k, rows.slice(0, 3).map((x) => x[k])] as [string, unknown[]])
      : [];
    return { path, status: 200, rows: rows.length, keys, codeSamples };
  };

  // یک userId واقعی از فهرست موجود + id درخواست
  const listRes = await fetch(`${dept.apiBase}/api/v1/admin/estate/getClientRequestList?page=1&limit=5`, { headers: H, cache: "no-store" });
  const listBody = (await listRes.json()) as { data?: Array<Record<string, unknown>> };
  const row0 = listBody.data?.[0] ?? {};
  const reqId = String(row0.id ?? "");
  const userId = String((row0.user as Record<string, unknown> | undefined)?.id ?? "");
  console.log("[seed]", { reqId, userId });

  const probes: RowShape[] = [];
  probes.push(await get(`/api/v1/crm/customer/getEstateRequestList?userId=${userId}&page=1&limit=10`));
  probes.push(await get(`/api/v1/crm/customer/admin/getEstateRequestList?userId=${userId}&page=1&limit=10`));
  probes.push(await get(`/api/v1/admin/estate/getRequestList?page=1&limit=10`));
  probes.push(await get(`/api/v1/admin/estate/getRequestInfo?id=${reqId}&page=1&limit=10`));
  probes.push(await get(`/api/v1/admin/estate/getRequestList?estateId=${reqId}&page=1&limit=10`));

  for (const p of probes) {
    console.log(`\n== ${p.path} → ${p.status} rows=${p.rows}`);
    if (p.rows > 0) {
      console.log("   keys:", p.keys.slice(0, 18).join(", "));
      for (const [k, v] of p.codeSamples) console.log(`   ${k} →`, JSON.stringify(v).slice(0, 120));
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-mkt-expand-002/step1-crm-probe.json", JSON.stringify(probes, null, 2), "utf8");
}

main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
