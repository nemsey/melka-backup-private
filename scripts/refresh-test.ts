/** تست جریان refresh برای KSH/RLM (توکن خزانه به‌عنوان refresh_token) + AZM (refreshToken واقعی) */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

async function tryRefresh(label: string, base: string, refreshToken: string) {
  try {
    const res = await fetch(`${base}/api/v1/user/requestNewAccessTokenWithRefreshToken`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const text = await res.text();
    let shape = "";
    try {
      const j = JSON.parse(text);
      const d = j.data ?? j;
      shape = `objKeys=${JSON.stringify(Object.keys(j))} hasAccessToken=${Boolean(d.accessToken)} hasRefreshToken=${Boolean(d.refreshToken)} message=${j.message ?? ""}`;
    } catch { shape = text.slice(0, 120); }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
    return { ok: res.ok, text };
  } catch (e) { console.log(`${label}: NET ERROR ${String(e).slice(0, 80)}`); return { ok: false, text: "" }; }
}

const ksh = await readMotherSession(null, "kalanshahr");
const rlm = await readMotherSession(null, "royalmelk");
const azm = await readMotherSession(null, "azarmelk");

// KSH: شاید توکن خزانه در واقع refreshToken باشد
if (ksh?.token) await tryRefresh("KSH vault-jwt as refresh_token", "https://api.kalanshahr.com", ksh.token);
if (rlm?.token) await tryRefresh("RLM vault-jwt as refresh_token", "https://api.royalmelk.com", rlm.token);

// AZM: refreshToken واقعی (JWT exp 2027-01-05) روی پایه‌های مختلف
const azmRefresh = azm?.localStorage["refreshToken"] ?? null;
if (azmRefresh) {
  await tryRefresh("AZM refreshToken @ api.jahatcrm.ir", "https://api.jahatcrm.ir", azmRefresh);
  await tryRefresh("AZM refreshToken @ app.jahatcrm.ir", "https://app.jahatcrm.ir", azmRefresh);
  // v1 refresh path (آزمایشی)
  for (const p of ["/api/v1/client/iam/auth/refresh-token", "/api/v1/user/requestNewAccessTokenWithRefreshToken"]) {
    try {
      const res = await fetch(`https://app.jahatcrm.ir${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: azmRefresh }) });
      console.log(`AZM @app.jahatcrm.ir${p}: HTTP ${res.status} — ${(await res.text()).slice(0, 100)}`);
    } catch (e) { console.log(`AZM @app.jahatcrm.ir${p}: NET ERROR`); }
  }
}
process.exit(0);
