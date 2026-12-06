// PN-083 — پروب سطح API: زمان پاسخ/حجم/کد وضعیت برای کاشی‌های زنده (قبل/بعد)
// خروجی: download/PN-083/api-probe-<phase>.json
const fs = require("fs");
const BASE = "http://127.0.0.1:3000";
const PHASE = process.argv[2] || "before";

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

async function timed(ep, headers, gzip) {
  const h = { ...headers };
  if (gzip) h["accept-encoding"] = "gzip, deflate, br";
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}${ep}`, { headers: h });
    const buf = await res.arrayBuffer();
    return { status: res.status, ms: Date.now() - t0, bytes: buf.byteLength,
             encoding: res.headers.get("content-encoding") || "identity" };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, error: String(e) };
  }
}

async function main() {
  const out = { phase: PHASE, at: new Date().toISOString(), probes: {} };
  const login = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const token = (await login.json().catch(() => null))?.token;
  if (!token) throw new Error("login failed");
  const H = { authorization: `Bearer ${token}` };

  // فهرست‌های سنگین — سه بار، میانه گزارش (زنده = کش OS/فرایند)
  for (const [name, ep] of [
    ["M1-full-identity", "/api/crm/arm-catalog/listings"],
    ["M2-full-identity", "/api/crm/arm-catalog/requests"],
  ]) {
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(await timed(ep, H, false));
    const ms = runs.map((r) => r.ms).sort((a, b) => a - b);
    out.probes[name] = { runs, medianMs: ms[1], bytes: runs[0].bytes };
  }
  // مرورگر-واقعی (با فشرده‌سازی)
  for (const [name, ep] of [
    ["M1-full-gzip", "/api/crm/arm-catalog/listings"],
    ["M2-full-gzip", "/api/crm/arm-catalog/requests"],
  ]) {
    const r = await timed(ep, H, true);
    out.probes[name] = r;
  }
  // پروب سبک ۹ کاشی
  for (const ep of [
    "/api/v1/divar/connection", "/api/crm/arm-catalog/listings?limit=3",
    "/api/crm/arm-catalog/requests?limit=3", "/api/customer-log?limit=3",
    "/api/crm/transactions?limit=3", "/api/experts?limit=3",
    "/api/matching?limit=3", "/api/changes", "/api/v1/crm/meta",
    "/api/version",
  ]) {
    out.probes[ep] = await timed(ep, H, false);
  }
  // KPI در برابر COUNT
  const l = await fetch(`${BASE}/api/crm/arm-catalog/listings?limit=1`, { headers: H }).then((r) => r.json());
  const r = await fetch(`${BASE}/api/crm/arm-catalog/requests?limit=1`, { headers: H }).then((r) => r.json());
  out.kpi = { listingsTotal: l.total, requestsTotal: r.total };

  const path = `/home/z/my-project/download/PN-083/api-probe-${PHASE}.json`;
  fs.writeFileSync(path, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  console.error(`\n→ ${path}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
