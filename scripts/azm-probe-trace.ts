/** ردگیری دقیق: کدام کاندید AZM با سشن خزانه پاسخ می‌دهد؟ */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";
const s = await readMotherSession(null, "azarmelk");
if (!s?.token) { console.log("no vault token"); process.exit(1); }
const cookie = s.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
console.log(`token len=${s.token.length} cookies=${s.cookies.length} lsKeys=${Object.keys(s.localStorage).join(",")}`);
const base = "https://api.azarmelk.com";
for (const p of ["/api/v1/admin/owner/getList?page=1&limit=50", "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=50", "/api/v1/admin/owner/getEstateList?page=1&limit=50", "/api/v1/admin/estate/getRequestList?page=1&limit=50"]) {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(base + p, { headers: { Accept: "application/json", authorization: s.token!, Cookie: cookie }, signal: controller.signal, cache: "no-store" });
    const text = await res.text();
    console.log(`${p.split("?")[0]}: HTTP ${res.status} (${Date.now() - t0}ms) — ${text.slice(0, 120)}`);
  } catch (e) {
    console.log(`${p.split("?")[0]}: ERROR after ${Date.now() - t0}ms — ${String(e).slice(0, 60)}`);
  } finally { clearTimeout(timer); }
}
process.exit(0);
