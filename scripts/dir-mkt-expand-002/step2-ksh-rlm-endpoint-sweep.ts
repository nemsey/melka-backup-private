/**
 * DIR-MKT-EXPAND-002 · گام دوم — شکار فراژرف M2 کلانشهر/رویال‌ملک:
 * ۱) رمزگشایی JWT نقش · ۲) جاروی تمام اندپوینت‌های درخواست v2 (۲۴۷ مسیر Swagger گشته شد)
 * قانون ۱۶: هر پاسخ عین ثبت — هیچ داده‌سازی.
 */
import { readMotherSession } from "../../src/lib/integrations/jahat/session-vault";

const OUT = "scripts/dir-mkt-expand-002/step2-ksh-rlm-endpoint-sweep.json";

function jwtDecode(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const claims = Buffer.from(parts[1], "base64").toString("utf8");
    return JSON.parse(claims) as Record<string, unknown>;
  } catch { return null; }
}

const CANDIDATES = [
  "/api/v1/clientEstateRequest/getList?page=1&limit=10",
  "/api/v1/clientEstateRequest/getList?page=1&limit=10&archiveStatus=NOTHING",
  "/api/v1/clientEstateRequest/admin/getList?page=1&limit=10",
  "/api/v1/clientEstateRequest/pending?page=1&limit=10",
  "/api/v1/clientEstateRequest/atRisk?page=1&limit=10",
  "/api/v1/clientEstateRequest/customerSummary?page=1&limit=10",
  "/api/v1/public/account/requests?page=1&limit=10",
  "/api/v1/account/requests?page=1&limit=10",
  "/api/v1/account/request/list?page=1&limit=10",
  "/api/v1/crm/dealCandidates/requests?page=1&limit=10",
  "/api/v1/user/estateRequests?page=1&limit=10",
  "/api/v1/user/dashboard/estateRequests?page=1&limit=10",
  "/api/v1/user/requests?page=1&limit=10",
];

async function sweepDept(deptKey: "kalanshahr" | "royalmelk", apiBase: string) {
  const session = await readMotherSession(null, deptKey);
  if (!session?.token) return { dept: deptKey, error: "no vault session" };
  const claims = jwtDecode(session.token);
  const results: Array<{ path: string; status: number; bodyHead: string; rowCount: number; firstRowKeys: string[] | null }> = [];
  for (const path of CANDIDATES) {
    try {
      const res = await fetch(`${apiBase}${path}`, {
        headers: { Authorization: `Bearer ${session.token}`, Accept: "application/json" },
        cache: "no-store", signal: AbortSignal.timeout(20_000),
      });
      const body = await res.text().catch(() => "");
      let rowCount = 0; let firstRowKeys: string[] | null = null;
      try {
        const j = JSON.parse(body) as { data?: unknown };
        const rows = Array.isArray(j.data) ? j.data : (j.data as { items?: unknown[] })?.items;
        if (Array.isArray(rows)) {
          rowCount = rows.length;
          if (rows.length > 0 && typeof rows[0] === "object") firstRowKeys = Object.keys(rows[0] as object);
        }
      } catch { /* بدون پوشه */ }
      results.push({ path, status: res.status, bodyHead: body.slice(0, 300), rowCount, firstRowKeys });
      console.log(`${deptKey} ${res.status} rows=${rowCount} ${path}`);
    } catch (e) {
      results.push({ path, status: -1, bodyHead: String(e).slice(0, 120), rowCount: 0, firstRowKeys: null });
      console.log(`${deptKey} ERR ${path}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return { dept: deptKey, via: session.via, claims, results };
}

async function main(): Promise<void> {
  const ksh = await sweepDept("kalanshahr", "https://api.kalanshahr.com");
  const rlm = await sweepDept("royalmelk", "https://api.royalmelk.com");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), ksh, rlm }, null, 2), "utf8");
  console.log("saved →", OUT);
  if (ksh.claims) console.log("\nKSH claims:", JSON.stringify(ksh.claims).slice(0, 500));
  if (rlm.claims) console.log("RLM claims:", JSON.stringify(rlm.claims).slice(0, 500));
}
main().catch((err) => { console.error("FAILED:", err instanceof Error ? err.message : err); process.exit(1); });
