// PN-081 — بررسی relay + غنی‌سازی مالک (enrichment) در فهرست آگهی
const BASE = "http://127.0.0.1:3000";
const fs = require("fs");

function masterCode() {
  const env = fs.readFileSync("/home/z/my-project/.env.local", "utf8");
  const line = env.split("\n").find((l) => l.startsWith("MASTER_ACCESS_CODE="));
  return line.split("=")[1].trim();
}

async function main() {
  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const token = (await loginRes.json())?.token;
  const H = { authorization: `Bearer ${token}` };

  // ── enrichment در پاسخ listings ──
  const l = await fetch(`${BASE}/api/v1/crm/arm-catalog/listings?limit=3`, { headers: H }).then(r => r.json());
  console.log("listings total:", l.total);
  console.log("enrichment:", JSON.stringify(l.enrichment ?? null));
  console.log("firstRow:", JSON.stringify({ ownerName: l.rows?.[0]?.ownerName, address: (l.rows?.[0]?.address || "").slice(0, 40), ownerMobile: l.rows?.[0]?.ownerMobile }));

  // ── وضعیت رله و سینک ──
  const fresh = await fetch(`${BASE}/api/v1/crm/data-freshness`, { headers: H }).then(r => r.json());
  console.log("\ndata-freshness:", JSON.stringify(fresh).slice(0, 500));
}
main().catch((e) => console.error("FATAL:", e.message));
