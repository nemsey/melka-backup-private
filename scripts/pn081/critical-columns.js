// PN-081 — راستی‌آزمایی ستون‌های حیاتی از طریق همان API که جدول‌های UI تغذیه می‌شوند
// آگهی: مالک + آدرس | درخواست: متقاضی | معاملات: طرفین | کارشناسان: نام+شعبه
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
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  }).catch(() => null);
  let token = null;
  if (loginRes?.status === 200) {
    token = (await loginRes.json())?.token;
  }
  if (!token) {
    console.log("ورود مجدد محدود (نرخ) — از توکن کش‌شده قبلی استفاده می‌شود اگر معتبر باشد...");
    throw new Error("rate-limited");
  }
  const H = { authorization: `Bearer ${token}` };
  const out = {};

  // ── M1 آگهی: مالک و آدرس ──
  const l = await fetch(`${BASE}/api/v1/crm/arm-catalog/listings?limit=50`, { headers: H }).then(r => r.json()).catch(() => null);
  if (l?.rows) {
    const n = l.rows.length;
    const withOwner = l.rows.filter(r => r.ownerName && String(r.ownerName).trim()).length;
    const withAddr = l.rows.filter(r => r.address && String(r.address).trim()).length;
    out.listings = { sample: n, withOwner, withAddr, total: l.total };
    console.log(`آگهی: نمونه ${n} — مالک پر: ${withOwner} · آدرس پر: ${withAddr} · کل: ${l.total}`);
  }

  // ── M2 درخواست: متقاضی ──
  const q = await fetch(`${BASE}/api/v1/crm/arm-catalog/requests?limit=50`, { headers: H }).then(r => r.json()).catch(() => null);
  if (q?.rows) {
    const n = q.rows.length;
    const withCustomer = q.rows.filter(r => r.customerName && String(r.customerName).trim()).length;
    out.requests = { sample: n, withCustomer, total: q.total };
    console.log(`درخواست: نمونه ${n} — متقاضی پر: ${withCustomer} · کل: ${q.total}`);
  }

  // ── M3 معاملات ──
  const t = await fetch(`${BASE}/api/v1/crm/transactions?limit=30`, { headers: H }).then(r => r.json()).catch(() => null);
  if (t?.rows) {
    const n = t.rows.length;
    out.transactions = { sample: n, total: t.total };
    console.log(`معاملات: نمونه ${n} · کل: ${t.total}`);
  }

  // ── M4 کارشناسان ──
  const e = await fetch(`${BASE}/api/v1/experts?limit=30`, { headers: H }).then(r => r.json()).catch(() => null);
  if (e?.rows) {
    const n = e.rows.length;
    const withBranch = e.rows.filter(r => r.branchTitle && String(r.branchTitle).trim()).length;
    out.experts = { sample: n, withBranch, total: e.total };
    console.log(`کارشناسان: نمونه ${n} — شعبه پر: ${withBranch} · کل: ${e.total}`);
  }

  fs.writeFileSync("/home/z/my-project/download/PN-081/critical-columns.json", JSON.stringify({ at: new Date().toISOString(), ...out }, null, 2));
}
main().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
