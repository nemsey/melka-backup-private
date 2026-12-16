/** AZM — refresh + پروب کامل رجیستری مالک/درخواست/آگهی با توکن تازهٔ SUPER_USER */
import { readMotherSession, storeMotherSession, newMotherSessionMaterial } from "../src/lib/integrations/jahat/session-vault";

const azm = await readMotherSession(null, "azarmelk");
const azmRefresh = azm?.localStorage["refreshToken"] ?? null;
if (!azmRefresh) { console.log("no azm refreshToken"); process.exit(1); }

const res = await fetch("https://app.jahatcrm.ir/api/v1/user/requestNewAccessTokenWithRefreshToken", {
  method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({ refresh_token: azmRefresh }), cache: "no-store",
});
const j = (await res.json()) as { accessToken?: string; refreshToken?: string; message?: string };
if (!j.accessToken) { console.log("refresh failed", JSON.stringify({ msg: j.message })); process.exit(1); }
console.log(`REFRESH OK: ${j.message} — new access (len ${j.accessToken.length}), new refresh (len ${j.refreshToken?.length})`);

// ذخیرهٔ سشن تازه در خزانه (چرخش refreshToken — همان معماری رسمی)
const stored = await storeMotherSession(null, "azarmelk", newMotherSessionMaterial({
  cookies: [{ name: "accessToken", value: j.accessToken, domain: "app.jahatcrm.ir", path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" },
            { name: "refreshToken", value: j.refreshToken ?? azmRefresh, domain: "app.jahatcrm.ir", path: "/", expires: -1, httpOnly: false, secure: true, sameSite: "Lax" }],
  localStorage: { ...(azm?.localStorage ?? {}), accessToken: j.accessToken, refreshToken: j.refreshToken ?? azmRefresh, token: j.accessToken },
  token: j.accessToken, via: "rest-login",
}, { ttlMs: 50 * 60 * 1000 }));
console.log(`vault refreshed: ${stored}`);

const at = j.accessToken;
async function probe(label: string, url: string) {
  try {
    const r = await fetch(url, { headers: { Accept: "application/json", Authorization: `Bearer ${at}` }, cache: "no-store" });
    const text = await r.text();
    let shape = "";
    try {
      const jj = JSON.parse(text);
      const d = Array.isArray(jj) ? jj : (jj.data ?? jj);
      if (Array.isArray(d)) {
        shape = `rows=${d.length}`;
        if (d.length > 0) shape += `\n     firstRow: ${JSON.stringify(Object.entries(d[0]).filter(([k]) => !/file|image|avatar|bucket/i.test(k)).slice(0, 16))}`;
        if (jj.meta) shape += ` meta=${JSON.stringify(jj.meta)}`;
      } else shape = JSON.stringify(jj).slice(0, 200);
    } catch { shape = text.slice(0, 100); }
    console.log(`${label}: HTTP ${r.status} — ${shape}`);
  } catch (e) { console.log(`${label}: NET ERROR ${String(e).slice(0, 60)}`); }
}

console.log("\n=== app.jahatcrm.ir (پنل مادر — Bearer) ===");
await probe("user/owner/getList", "https://app.jahatcrm.ir/api/v1/user/owner/getList?page=1&limit=50");
await probe("clientEstateRequest/getList", "https://app.jahatcrm.ir/api/v1/clientEstateRequest/getList?page=1&limit=50");
await probe("clientEstateRequest/admin/getList", "https://app.jahatcrm.ir/api/v1/clientEstateRequest/admin/getList?page=1&limit=50");
await probe("estate/getList", "https://app.jahatcrm.ir/api/v1/estate/getList?page=1&limit=50");
await probe("estate/admin/getList", "https://app.jahatcrm.ir/api/v1/estate/admin/getList?page=1&limit=50");
await probe("user/management/getCustomerList", "https://app.jahatcrm.ir/api/v1/user/management/getCustomerList?page=1&limit=50");
await probe("user/getUser", "https://app.jahatcrm.ir/api/v1/user/getUser");

console.log("\n=== api.azarmelk.com (v1 — raw authorization) ===");
await probe("admin/owner/getList", "https://api.azarmelk.com/api/v1/admin/owner/getList?page=1&limit=50");
await probe("admin/estate/getRequestList", "https://api.azarmelk.com/api/v1/admin/estate/getRequestList?page=1&limit=50");
process.exit(0);
