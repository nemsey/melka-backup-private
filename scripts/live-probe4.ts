/** تست اعتبار JWT روی اندپوینت پروفایل + مسیرهای دیگر (v2) */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

async function probe(label: string, url: string, headers: Record<string, string>) {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store" });
    const text = await res.text();
    let shape = "";
    try { const j = JSON.parse(text); shape = JSON.stringify(j).slice(0, 220); } catch { shape = `nonJson: ${text.slice(0, 100)}`; }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
  } catch (e) { console.log(`${label}: NET ERROR ${String(e).slice(0, 80)}`); }
}

for (const dept of ["kalanshahr"] as const) {
  const s = await readMotherSession(null, dept);
  if (!s?.token) continue;
  const api = "https://api.kalanshahr.com";
  const t = s.token;
  await probe("getUser (Bearer)", `${api}/api/v1/user/getUser`, { Authorization: `Bearer ${t}` });
  await probe("getUserById (Bearer)", `${api}/api/v1/user/getUserById`, { Authorization: `Bearer ${t}` });
  await probe("owner/getList (Bearer خالص)", `${api}/api/v1/user/owner/getList?page=1&limit=50`, { Authorization: `Bearer ${t}` });
  await probe("clientEstateRequest/getList (Bearer خالص)", `${api}/api/v1/clientEstateRequest/getList?page=1&limit=50`, { Authorization: `Bearer ${t}` });
  await probe("admin/getList (Bearer خالص)", `${api}/api/v1/clientEstateRequest/admin/getList?page=1&limit=50`, { Authorization: `Bearer ${t}` });
  await probe("public/account/requests (Bearer)", `${api}/api/v1/public/account/requests?page=1&limit=50`, { Authorization: `Bearer ${t}` });
  // JWT خراب برای مقایسهٔ پیام
  await probe("getUser (JWT خراب)", `${api}/api/v1/user/getUser`, { Authorization: `Bearer eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.x` });
  // تست شکل بدنهٔ ورود (بدون اعتبارنامهٔ واقعی — فقط نقشه)
  try {
    const res = await fetch(`${api}/api/v1/user/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phoneNumber: "0000000000", password: "probe-shape-only" }) });
    console.log(`login shape probe: HTTP ${res.status} — ${(await res.text()).slice(0, 150)}`);
  } catch (e) { console.log(`login shape probe: NET ERROR`); }
}
process.exit(0);
