// PN-082 — کمپین تست آتشین: فاز ۱ (لبه‌ای) + فاز ۲ (یکپارچگی) + فاز ۳ (امنیت)
// خروجی: download/PN-082/api-stress.json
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

async function timedGet(ep, headers) {
  const t0 = Date.now();
  let status = 0, jsonValid = false, body = null, sizeBytes = 0;
  try {
    const res = await fetch(`${BASE}${ep}`, { headers });
    status = res.status;
    const text = await res.text();
    sizeBytes = Buffer.byteLength(text);
    try { body = JSON.parse(text); jsonValid = true; } catch { /* not json */ }
  } catch (e) {
    return { ep, status: 0, jsonValid: false, ms: Date.now() - t0, error: String(e) };
  }
  return { ep, status, jsonValid, ms: Date.now() - t0, sizeBytes, body };
}

async function main() {
  const results = { startedAt: new Date().toISOString() };

  // ── ورود مدیر ──
  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const loginBody = await loginRes.json().catch(() => null);
  const token = loginBody?.token;
  results.login = { status: loginRes.status, token: Boolean(token) };
  if (!token) throw new Error("login failed");
  const H = { authorization: `Bearer ${token}` };

  // ═══ فاز ۱-۲ — صفحه‌بندی: کاتالوگ کامل (~29k ردیف) ═══
  results.paginationFull = await timedGet("/api/crm/arm-catalog/listings", H);
  const pf = results.paginationFull;
  results.paginationFull.summary = {
    rows: pf.body?.rows?.length, total: pf.body?.total, ms: pf.ms,
    under2000ms: pf.ms < 2000,
  };
  // دوباره برای کش سمت سرور (اگر باشد)
  results.paginationFull2 = await timedGet("/api/crm/arm-catalog/listings", H);
  // درخواست‌ها (26.5k)
  results.requestsFull = await timedGet("/api/crm/arm-catalog/requests", H);
  results.requestsFull.summary = {
    rows: results.requestsFull.body?.rows?.length, total: results.requestsFull.body?.total, ms: results.requestsFull.ms,
    under2000ms: results.requestsFull.ms < 2000,
  };
  results.requestsFull2 = await timedGet("/api/crm/arm-catalog/requests", H);

  // ═══ فاز ۱-۱ — فیلترهای ترکیبی ناممکن (Empty States) ═══
  results.emptyFilters = [];
  const impossible = [
    { ep: "/api/crm/arm-catalog/listings?meterageFrom=1000&meterageTo=1001", label: "متراژ ۱۰۰۰m در همهٔ محله‌ها" },
    { ep: "/api/crm/arm-catalog/listings?priceFrom=999999999999&priceTo=999999999999", label: "قیمت ناممکن" },
    { ep: "/api/crm/arm-catalog/listings?code=ZZNOEXIST999", label: "کدآگهی ناموجود" },
    { ep: "/api/crm/arm-catalog/requests?dateFrom=2031-01-01&dateTo=2031-01-02", label: "تاریخ آینده" },
    { ep: "/api/crm/arm-catalog/requests?customerName=زززز-ناموجود-۹۹۹", label: "نام مشتری ناموجود" },
  ];
  for (const t of impossible) {
    const r = await timedGet(t.ep, H);
    results.emptyFilters.push({
      label: t.label, ep: t.ep, status: r.status, ms: r.ms,
      rowsLen: Array.isArray(r.body?.rows) ? r.body.rows.length : null,
      total: r.body?.total ?? null,
      ok: r.status === 200 && (r.body?.rows?.length ?? 0) === 0 && (r.body?.total ?? 0) === 0,
      noCrash: r.status !== 500,
    });
  }

  // ═══ فاز ۲-۱ — همگامی KPI (تطبیق با COUNT) ═══
  results.kpiSync = {};
  const l = results.paginationFull.body;
  results.kpiSync.listingsTotalFromApi = l?.total ?? null;
  const r1 = results.requestsFull.body;
  results.kpiSync.requestsTotalFromApi = r1?.total ?? null;

  // ═══ فاز ۳-۱ — دسترسی مستقیم به مسیرهای حذف‌شده ملکتون ═══
  results.deletedRoutes = [];
  const dead = [
    "/dashboard/melketun",
    "/api/melketun/listings",
    "/api/v1/melketun/listings",
    "/api/melketun/requests",
    "/api/v1/melketun",
    "/dashboard/malkatoon",
    "/api/malkatoon/listings",
  ];
  for (const ep of dead) {
    const r = await timedGet(ep, H);
    results.deletedRoutes.push({
      ep, status: r.status, ms: r.ms,
      verdict: (r.status === 404 || r.status === 403) ? "SECURE-404/403" : `LEAK-${r.status}`,
      bodySnippet: r.body && typeof r.body === "object" ? JSON.stringify(r.body).slice(0, 120) : String(r.body).slice(0, 120),
    });
  }

  // ═══ فاز ۱-۳ — پروب سریع همهٔ کاشی‌ها (۲۰۰ OK + JSON) ═══
  results.tileProbes = [];
  const tiles = [
    { id: "file-finder", eps: ["/api/v1/divar/connection", "/api/v1/divar/settings", "/api/v1/divar/locations"] },
    { id: "arm-listing", eps: ["/api/crm/arm-catalog/listings?limit=3"] },
    { id: "arm-request", eps: ["/api/crm/arm-catalog/requests?limit=3"] },
    { id: "customer-club", eps: ["/api/v1/customer-club"] },
    { id: "customer-mgmt", eps: ["/api/v1/customer-log?limit=3"] },
    { id: "transactions", eps: ["/api/crm/transactions?limit=3"] },
    { id: "experts", eps: ["/api/v1/experts"] },
    { id: "smart-matching", eps: ["/api/v1/matching?limit=3"] },
    { id: "changes", eps: ["/api/v1/changes"] },
    { id: "settings", eps: ["/api/v1/crm/meta", "/api/v1/runtime/health", "/api/v1/crm/data-freshness"] },
  ];
  for (const t of tiles) {
    for (const ep of t.eps) {
      const r = await timedGet(ep, H);
      results.tileProbes.push({
        tile: t.id, ep, status: r.status, jsonValid: r.jsonValid, ms: r.ms,
        total: r.body?.total ?? null,
      });
    }
  }

  results.finishedAt = new Date().toISOString();
  fs.writeFileSync("/home/z/my-project/download/PN-082/api-stress.json", JSON.stringify(results, null, 2));

  // ── چاپ خلاصه ──
  console.log("=== PAGINATION (full catalog) ===");
  console.log(`listings: ${pf.summary.rows} rows, total=${pf.summary.total}, ${pf.ms}ms (2nd run: ${results.paginationFull2.ms}ms) — under2000ms=${pf.summary.under2000ms}`);
  console.log(`requests: ${results.requestsFull.summary.rows} rows, total=${results.requestsFull.summary.total}, ${results.requestsFull.ms}ms (2nd run: ${results.requestsFull2.ms}ms) — under2000ms=${results.requestsFull.summary.under2000ms}`);
  console.log("\n=== EMPTY FILTERS ===");
  for (const e of results.emptyFilters) console.log(`${e.ok ? "PASS" : "FAIL"} ${e.label}: status=${e.status} rows=${e.rowsLen} total=${e.total} (${e.ms}ms)`);
  console.log("\n=== DELETED ROUTES (melketun) ===");
  for (const d of results.deletedRoutes) console.log(`${d.verdict} ${d.ep}: ${d.status} (${d.ms}ms)`);
  console.log("\n=== TILE PROBES ===");
  for (const p of results.tileProbes) console.log(`${p.status === 200 ? "OK " : "ERR"} ${p.tile} ${p.ep} → ${p.status} (${p.ms}ms)`);
}

main().catch((e) => { console.error("FATAL:", e); process.exit(1); });
