#!/usr/bin/env bun
/** فاز ۴+۵ — جاروی M3 (deal/transaction/contract) + تازه‌سازی M4 از public/advisor */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

function vault(dept: string) {
  const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}
async function refresh(dept: string, base: string): Promise<string> {
  const m = vault(dept);
  const res = await fetch(base + "/api/v1/user/requestNewAccessTokenWithRefreshToken", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: m.localStorage.refreshToken }),
  }).catch(() => null);
  if (!res || !res.ok) return m.token;
  const env = (await res.json().catch(() => null)) as any;
  return (env?.data?.accessToken ?? env?.accessToken ?? m.token) as string;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const M3_PATHS = [
  "/api/v1/deal/getList?page=1&limit=5",
  "/api/v1/deal/list?page=1&limit=5",
  "/api/v1/transaction/getList?page=1&limit=5",
  "/api/v1/transaction/list?page=1&limit=5",
  "/api/v1/contract/getList?page=1&limit=5",
  "/api/v1/contract/list?page=1&limit=5",
  "/api/v1/admin/deal/getList?page=1&limit=5",
  "/api/v1/admin/transaction/getList?page=1&limit=5",
  "/api/v1/estate/deals?page=1&limit=5",
  "/api/v1/request/deals?page=1&limit=5",
  "/api/v1/crm/deal/getList?page=1&limit=5",
  "/api/v1/crm/transaction/getList?page=1&limit=5",
  "/api/v1/settlement/getList?page=1&limit=5",
  "/api/v1/commission/getList?page=1&limit=5",
  "/api/v1/crm/getAllAgenda?from=2025-01-01T00:00:00.000Z",
];

const out: any = {};
for (const [dept, base] of [["kalanshahr", "https://api.kalanshahr.com"], ["royalmelk", "https://api.royalmelk.com"]] as const) {
  console.log(`═══ ${dept} — جاروی M3 ═══`);
  const tok = await refresh(dept, base);
  const hits: any[] = [];
  for (const p of M3_PATHS) {
    const res = await fetch(base + p, { headers: { Accept: "application/json", Authorization: "Bearer " + tok } }).catch(() => null);
    const st = res?.status ?? "ERR";
    let note = "";
    if (st === 200) {
      const b = (await res.json().catch(() => null)) as any;
      const data = b?.data ?? b;
      note = Array.isArray(data) ? `rows=${data.length}` : `obj=${Object.keys(data ?? {}).slice(0, 6).join(",")}`;
    }
    if (st !== 404) hits.push({ path: p.split("?")[0], status: st, note });
    console.log(`  ${st} ${p.split("?")[0]} ${note}`);
    await sleep(3000);
  }
  out[dept] = hits;

  // ── M4: public/advisor (تازه‌سازی رجیستری عمومی) ──
  console.log(`\n═══ ${dept} — public/advisor (M4) ═══`);
  const adv = await fetch(base + "/api/v1/public/advisor", { headers: { Accept: "application/json", Authorization: "Bearer " + tok } }).catch(() => null);
  if (adv?.status === 200) {
    const b = (await adv.json().catch(() => null)) as any;
    const rows = b?.data ?? [];
    console.log(`  200 rows=${Array.isArray(rows) ? rows.length : "?"} keys=${Array.isArray(rows) && rows.length ? Object.keys(rows[0]).join(",") : ""}`);
    if (Array.isArray(rows) && rows.length) out[dept + "_advisors"] = rows;
  } else {
    console.log(`  ${adv?.status ?? "ERR"}`);
  }
}

await Bun.write("/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001/phase45-m3-m4-sweep.json", JSON.stringify({ at: new Date().toISOString(), ...out }, null, 2));
console.log("\nشاهد: phase45-m3-m4-sweep.json");
