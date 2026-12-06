// PN-081 فاز ۱-ب — آزمون API هر ۹ کاشی با نشست معتبر مدیر
// خروجی: download/PN-081/api-probe.json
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

const TILES = [
  { id: "file-finder", label: "فایل‌یابی", endpoints: [
    "/api/v1/divar/connection", "/api/v1/divar/settings", "/api/v1/file-finder/advice", "/api/v1/divar/locations",
  ]},
  { id: "arm-listing", label: "آگهی (M1)", endpoints: [
    "/api/v1/crm/arm-catalog/listings?limit=3", "/api/v1/crm/arm-catalog/sync",
  ]},
  { id: "arm-request", label: "درخواست (M2)", endpoints: [
    "/api/v1/crm/arm-catalog/requests?limit=3",
  ]},
  { id: "customer-mgmt", label: "مدیریت مشتری", endpoints: [
    "/api/v1/customer-log?limit=3",
  ]},
  { id: "transactions", label: "معاملات (M3)", endpoints: [
    "/api/v1/crm/transactions?limit=3",
  ]},
  { id: "experts", label: "کارشناسان (M4)", endpoints: [
    "/api/v1/experts",
  ]},
  { id: "smart-matching", label: "تطبیق (M5)", endpoints: [
    "/api/v1/matching?limit=3", "/api/v1/smart-matching/advice",
  ]},
  { id: "changes", label: "تغییرات", endpoints: [
    "/api/v1/changes",
  ]},
  { id: "settings", label: "تنظیمات", endpoints: [
    "/api/v1/crm/meta", "/api/v1/crm/data-freshness", "/api/v1/intelligence/status", "/api/v1/runtime/health",
  ]},
  // کاشی‌های حذف‌شده (ملکتون M7-M10) — باید از دید کاربر پنهان باشند؛ اگر API زنده است مشکلی نیست
  { id: "orphan-check", label: "کدهای مرده (M7-M10)", endpoints: [
    "/api/v1/market-index", "/api/v1/coverage", "/api/v1/graphs", "/api/v1/indicators",
  ]},
];

async function main() {
  // ── ورود مدیر ──
  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const loginBody = await loginRes.json().catch(() => null);
  const token = loginBody?.token;
  console.log("LOGIN:", loginRes.status, token ? "TOKEN-OK" : "NO-TOKEN");
  if (!token) throw new Error("login failed");
  const authHeaders = { authorization: `Bearer ${token}` };

  const results = [];
  for (const tile of TILES) {
    for (const ep of tile.endpoints) {
      const t0 = Date.now();
      let status = 0, ok = false, jsonValid = false, bodySnippet = "", countHint = "";
      try {
        const res = await fetch(`${BASE}${ep}`, { headers: authHeaders });
        status = res.status;
        const text = await res.text();
        try {
          const j = JSON.parse(text);
          jsonValid = true;
          // شناسایی ساختارهای شمارشی
          if (typeof j.total === "number") countHint = `total=${j.total}`;
          else if (typeof j.count === "number") countHint = `count=${j.count}`;
          else if (Array.isArray(j.items) && typeof j.total === "undefined") countHint = `items=${j.items.length}`;
          else if (Array.isArray(j.data)) countHint = `data=${j.data.length}`;
          else if (Array.isArray(j)) countHint = `array=${j.length}`;
          bodySnippet = text.slice(0, 180);
        } catch (e) {
          bodySnippet = text.slice(0, 120);
        }
        ok = status === 200 && jsonValid;
      } catch (e) {
        bodySnippet = "FETCH-ERR:" + e.message.slice(0, 80);
      }
      results.push({
        tile: tile.id, tileLabel: tile.label, endpoint: ep,
        status, jsonValid, ok, ms: Date.now() - t0, countHint, bodySnippet,
      });
      console.log(`${ok ? "OK " : "FAIL"} ${status} ${ep} ${countHint}`);
    }
  }
  const out = { at: new Date().toISOString(), login: { status: loginRes.status }, results };
  fs.mkdirSync("/home/z/my-project/download/PN-081", { recursive: true });
  fs.writeFileSync("/home/z/my-project/download/PN-081/api-probe.json", JSON.stringify(out, null, 2));
  const bad = results.filter((r) => !r.ok);
  console.log(`\nSUMMARY: ${results.length} probes, ${results.filter(r=>r.ok).length} OK, ${bad.length} FAIL`);
}

main().catch((e) => { console.error("FATAL", e); process.exit(1); });
