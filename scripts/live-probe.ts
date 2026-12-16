/**
 * DIR-TOKEN-EXTRACT-001 — پروب زندهٔ مستقیم REST با توکن خزانه (بدون مرورگر)
 * تعیین می‌کند: آیا توکن‌های خزانهٔ کاربر مستقیماً روی API هر دپارتمان کار می‌کنند؟
 * هیچ رازی چاپ نمی‌شود — فقط وضعیت HTTP و شکل داده.
 */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

async function probe(label: string, base: string, path: string, token: string | null, headers: Record<string, string>) {
  const url = `${base}${path}`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store" });
    const text = await res.text();
    let shape = "";
    try {
      const j = JSON.parse(text);
      const data = Array.isArray(j) ? j : (j.data ?? j);
      if (Array.isArray(data)) {
        shape = `rows=${data.length}`;
        if (data.length > 0) shape += ` firstRowKeys=${JSON.stringify(Object.keys(data[0]).slice(0, 14))}`;
        const meta = (j as any).meta;
        if (meta) shape += ` meta=${JSON.stringify(meta)}`;
      } else {
        shape = `objKeys=${JSON.stringify(Object.keys(j).slice(0, 10))}`;
      }
    } catch { shape = `nonJson(${text.length} chars): ${text.slice(0, 80)}`; }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
  } catch (e) {
    console.log(`${label}: NETWORK ERROR ${String(e).slice(0, 120)}`);
  }
}

const ksh = await readMotherSession(null, "kalanshahr");
const rlm = await readMotherSession(null, "royalmelk");
const azm = await readMotherSession(null, "azarmelk");

console.log("=== KSH (v2) — api.kalanshahr.com ===");
if (ksh?.token) {
  await probe("user/owner/getList + bearer+x-site", "https://api.kalanshahr.com", "/api/v1/user/owner/getList?page=1&limit=50", ksh.token, { Authorization: `Bearer ${ksh.token}`, "X-Site-Token": ksh.token });
  await probe("clientEstateRequest/getList", "https://api.kalanshahr.com", "/api/v1/clientEstateRequest/getList?page=1&limit=50", ksh.token, { Authorization: `Bearer ${ksh.token}`, "X-Site-Token": ksh.token });
}

console.log("\n=== RLM (v2) — api.royalmelk.com ===");
if (rlm?.token) {
  await probe("user/owner/getList + bearer+x-site", "https://api.royalmelk.com", "/api/v1/user/owner/getList?page=1&limit=50", rlm.token, { Authorization: `Bearer ${rlm.token}`, "X-Site-Token": rlm.token });
  await probe("clientEstateRequest/getList", "https://api.royalmelk.com", "/api/v1/clientEstateRequest/getList?page=1&limit=50", rlm.token, { Authorization: `Bearer ${rlm.token}`, "X-Site-Token": rlm.token });
}

console.log("\n=== AZM (v1) — api.azarmelk.com / app.jahatcrm.ir ===");
if (azm) {
  const t = azm.token;
  const cookieHeader = azm.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  // api.azarmelk.com با raw-authorization
  await probe("api.azarmelk.com admin/owner/getList + raw-auth", "https://api.azarmelk.com", "/api/v1/admin/owner/getList?page=1&limit=50", t, t ? { authorization: t } : {});
  await probe("api.azarmelk.com getRequestList + raw-auth", "https://api.azarmelk.com", "/api/v1/admin/estate/getRequestList?page=1&limit=50", t, t ? { authorization: t } : {});
  // app.jahatcrm.ir (پنل مادر) — با کوکی سشن + bearer
  await probe("app.jahatcrm.ir admin/owner/getList + cookie", "https://app.jahatcrm.ir", "/api/v1/admin/owner/getList?page=1&limit=50", t, { Cookie: cookieHeader, ...(t ? { authorization: t, Authorization: `Bearer ${t}` } : {}) });
  await probe("app.jahatcrm.ir getRequestList + cookie", "https://app.jahatcrm.ir", "/api/v1/admin/estate/getRequestList?page=1&limit=50", t, { Cookie: cookieHeader, ...(t ? { authorization: t, Authorization: `Bearer ${t}` } : {}) });
  // refresh token flow (v1 jahatcrm)
  const refreshToken = azm.localStorage["refreshToken"] ?? null;
  if (refreshToken) {
    try {
      const res = await fetch("https://app.jahatcrm.ir/api/v1/client/iam/auth/refresh-token", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      const text = await res.text();
      let shape = "";
      try { const j = JSON.parse(text); shape = `objKeys=${JSON.stringify(Object.keys(j).slice(0, 10))} dataKeys=${j.data ? JSON.stringify(Object.keys(j.data).slice(0, 8)) : "none"}`; } catch { shape = text.slice(0, 100); }
      console.log(`refresh-token flow: HTTP ${res.status} — ${shape}`);
    } catch (e) { console.log(`refresh-token flow: NETWORK ERROR ${String(e).slice(0, 100)}`); }
  }
}
process.exit(0);
