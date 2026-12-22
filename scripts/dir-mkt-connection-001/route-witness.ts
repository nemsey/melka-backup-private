/**
 * DIR-MKT-CONNECTION-001 — شاهد وضعیت مسیر/فایروال + تازگی سینک (برای بازبینی گام سوم دستور پیشین)
 */
import { readFileSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:3000";
const OUT = "/home/z/my-project/download/DIR-MKT-CONNECTION-001";

function masterCode(): string {
  const env = readFileSync("/home/z/my-project/.env.local", "utf8");
  const m = env.match(/^MASTER_ACCESS_CODE=(.*)$/m);
  if (!m) throw new Error("no code");
  return m[1].trim();
}

async function main() {
  const login = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const { token } = (await login.json()) as { token: string };
  const H = { authorization: `Bearer ${token}` };

  // ۱) داوری فایروال/مسیر هوشمند MTB (DirectRouteSection — دستور پیشین گام ۱)
  const probe = await fetch(`${BASE}/api/connection/direct-probe`, { headers: H });
  const probeBody = (await probe.json().catch(() => null)) as Record<string, unknown> | null;
  const route = probeBody
    ? {
        firewall: probeBody.firewall ?? null,
        firewallFa: (probeBody.firewallFa as string | undefined)?.slice(0, 160) ?? null,
        hosts: probeBody.hosts ?? null,
      }
    : { http: probe.status };

  // ۲) تازگی زنجیرهٔ سینک (SyncState — برادر DIAG-DATA-003 در سرویس ۲۵بررسی)
  const conn = await fetch(`${BASE}/api/connection/status`, { headers: H });
  const connBody = (await conn.json().catch(() => null)) as { sync?: { lastSuccessAt: string | null; lastError: string | null; attempts: number } } | null;
  const sync = connBody?.sync ?? null;

  writeFileSync(`${OUT}/route-sync-witness.json`, JSON.stringify({ at: new Date().toISOString(), route, sync }, null, 2), "utf8");
  console.log("ROUTE:", JSON.stringify(route.firewall), "| hosts:", JSON.stringify(route.hosts)?.slice(0, 200));
  console.log("SYNC lastSuccessAt:", sync?.lastSuccessAt ?? "null", "| lastError:", sync?.lastError ?? "null");
}

main().catch((e) => { console.error("FAILED:", e instanceof Error ? e.message : e); process.exit(1); });
