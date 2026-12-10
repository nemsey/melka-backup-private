// DIR-TILES-DELETE-001 + DIR-M1-DEPT-001 — شاهد زندهٔ آمار تفکیکی دپارتمان‌ها (Law 16)
// اجرا پس از build + start سرور پروداکشن روی 127.0.0.1:3000
const BASE = "http://127.0.0.1:3000";
const fs = require("fs");

function masterCode() {
  for (const f of ["/home/z/my-project/.env.local", "/home/z/my-project/.env"]) {
    try {
      for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (line.startsWith("MASTER_ACCESS_CODE=")) {
          const v = line.split("=")[1].trim().replace(/["']/g, "");
          if (v) return v;
        }
      }
    } catch (e) { /* skip */ }
  }
  throw new Error("MASTER_ACCESS_CODE not found");
}

async function main() {
  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const loginBody = await loginRes.json();
  const token = loginBody?.token;
  if (!token) throw new Error("login failed: " + JSON.stringify(loginBody));
  const auth = { authorization: `Bearer ${token}` };

  const res = await fetch(`${BASE}/api/v1/crm/arm-catalog/listings?limit=3`, { headers: auth });
  const body = await res.json();
  const out = {
    http: res.status,
    total: body.total,
    rows: body.rows?.length,
    enrichment: body.enrichment,
    departmentStats: body.departmentStats,
    statusCountsKeys: body.statusCounts ? Object.keys(body.statusCounts).length : null,
  };
  console.log(JSON.stringify(out, null, 2));

  // بررسی درون‌داد KPI: مجموع کل هر چهار دپارتمان باید با شمارش واقعی هم‌خوان باشد
  const sum = (body.departmentStats ?? []).reduce((a, s) => a + s.total, 0);
  console.log("Σ dept totals =", sum, "| API total =", body.total, "| match:", sum === body.total);
  fs.mkdirSync("/home/z/my-project/download/DIR-M1-DEPT-001", { recursive: true });
  fs.writeFileSync(
    "/home/z/my-project/download/DIR-M1-DEPT-001/live-witness.json",
    JSON.stringify({ at: new Date().toISOString(), ...out }, null, 2),
  );
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
