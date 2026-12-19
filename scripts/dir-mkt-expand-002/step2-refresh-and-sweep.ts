/**
 * گام دوم — نوسازی توکن KSH/RLM از ریشهٔ refresh خزانه + جاروی نهایی M2.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const KSH_USER_ID = "0c006c53-5321-4a9f-9b1a-ba2d8c12446d";
const RLM_USER_ID = "d6d14907-41c6-40c4-937b-cee9a24ece00";

async function refreshToken(key: "kalanshahr" | "royalmelk", base: string): Promise<string | null> {
  const s = await readMotherSession(null, key).catch(() => null);
  if (!s) return null;
  const rt = s.localStorage?.refreshToken ?? s.cookies?.find((c) => c.name === "refreshToken")?.value ?? null;
  if (!rt) return null;
  const res = await fetch(`${base}/api/v1/user/requestNewAccessTokenWithRefreshToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ refresh_token: rt }),
    cache: "no-store", signal: AbortSignal.timeout(18_000),
  }).catch(() => null);
  if (!res || !res.ok) { console.log(`${key}: refresh → ${res?.status ?? "NET"}`); return null; }
  const j = (await res.json().catch(() => null)) as { accessToken?: string } | null;
  console.log(`${key}: refresh → ${res.status} · token=${j?.accessToken ? "fresh" : "empty"}`);
  return j?.accessToken ?? null;
}

async function call(base: string, path: string, token: string): Promise<{ label: string; status: number; body: string }> {
  try {
    const r = await fetch(`${base}${path}`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store", signal: AbortSignal.timeout(18_000),
    });
    return { label: path.slice(0, 80), status: r.status, body: (await r.text().catch(() => "")).slice(0, 400) };
  } catch (e) { return { label: path.slice(0, 80), status: -1, body: `NET ${String(e).slice(0, 60)}` }; }
}

async function main(): Promise<void> {
  const results: Array<Record<string, unknown>> = [];
  for (const [key, base, uid] of [
    ["kalanshahr", "https://api.kalanshahr.com", KSH_USER_ID],
    ["royalmelk", "https://api.royalmelk.com", RLM_USER_ID],
  ] as const) {
    console.log(`\n═══ ${key} ═══`);
    const t = await refreshToken(key, base);
    if (!t) { results.push({ dept: key, error: "no fresh token" }); continue; }
    const probes = [
      `/api/v1/clientEstateRequest/getList?page=1&limit=50`,
      `/api/v1/clientEstateRequest/customerSummary?userId=${uid}&page=1&limit=50`,
      `/api/v1/clientEstateRequest/getList?page=1&limit=50&archiveStatus=ALL`,
      `/api/v1/crm/dealCandidates/requests?estateId=${uid}&page=1&limit=50`,
      `/api/v1/clientEstateRequest/pending?page=1&limit=50`,
      `/api/v1/clientEstateRequest/atRisk?page=1&limit=50`,
    ];
    for (const p of probes) {
      const r = await call(base, p, t);
      let rows = 0; let rowKeys: string[] | null = null;
      try {
        const j = JSON.parse(r.body) as { data?: unknown };
        const data = Array.isArray(j.data) ? j.data : (j.data as { items?: unknown[] })?.items;
        if (Array.isArray(data)) { rows = data.length; if (data[0]) rowKeys = Object.keys(data[0] as object).slice(0, 14); }
      } catch { /* بدون پوشه */ }
      console.log(`  ${r.status} rows=${rows} ${r.label}`);
      if (rows > 0) console.log(`    keys: ${JSON.stringify(rowKeys)}`);
      results.push({ dept: key, path: r.label, status: r.status, rows, rowKeys, body: r.body.slice(0, 220) });
      await new Promise((r2) => setTimeout(r2, 300));
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync("scripts/dir-mkt-expand-002/step2-refresh-sweep.json", JSON.stringify({ at: new Date().toISOString(), results }, null, 2), "utf8");
  console.log("\nsaved → scripts/dir-mkt-expand-002/step2-refresh-sweep.json");
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
