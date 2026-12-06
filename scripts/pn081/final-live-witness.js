// PN-081 — شاهد نهایی زنده برای گزارش حسابرسی کاشی‌ها (فاز ۳-۴ قانون لینک)
const BASE = "http://127.0.0.1:3000";
const fs = require("fs");

function masterCode() {
  const env = fs.readFileSync("/home/z/my-project/.env.local", "utf8");
  const line = env.split("\n").find((l) => l.startsWith("MASTER_ACCESS_CODE="));
  return line.split("=")[1].trim();
}

async function main() {
  const out = { at: new Date().toISOString(), probes: [] };
  const loginRes = await fetch(`${BASE}/api/v1/auth/master-login`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ masterCode: masterCode() }),
  });
  const token = (await loginRes.json())?.token;
  if (!token) throw new Error("login rate-limited — retry later");
  const H = { authorization: `Bearer ${token}` };

  async function probe(ep, label) {
    const r = await fetch(`${BASE}${ep}`, { headers: H });
    const j = await r.json().catch(() => null);
    const entry = { label, ep, status: r.status, ok: !!j?.ok };
    if (j) {
      if (typeof j.total === "number") entry.total = j.total;
      if (j.stats && typeof j.stats.totalEntries === "number") entry.stats = j.stats;
    }
    out.probes.push(entry);
    console.log(r.status, ep, entry.total ?? entry.stats?.totalEntries ?? "", label);
    return entry;
  }

  // KPI های ۹ کاشی — همان روت‌هایی که UI از آن‌ها تغذیه می‌شود
  await probe("/api/v1/crm/arm-catalog/listings?limit=1", "آگهی (M1)");
  await probe("/api/v1/crm/arm-catalog/requests?limit=1", "درخواست (M2)");
  await probe("/api/v1/crm/transactions?limit=1", "معاملات (M3)");
  await probe("/api/v1/experts?limit=1", "کارشناسان (M4)");
  await probe("/api/v1/customer-log?limit=1", "مدیریت مشتری");
  await probe("/api/v1/divar/connection", "فایل‌یابی (اتصال دیوار)");
  await probe("/api/v1/changes", "تغییرات");
  await probe("/api/v1/crm/meta", "تنظیمات (متا)");
  await probe("/api/v1/matching?listingCode=59820&limit=1", "تطبیق (M5)");
  await probe("/api/v1/health", "سلامت کلی");
  fs.writeFileSync("/home/z/my-project/download/PN-081/final-live-witness.json", JSON.stringify(out, null, 2));
}
main().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
