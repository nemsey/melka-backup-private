/** تست توکن OTP روی اندپوینت‌های public/account/* (X-Site-Token) */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

async function probe(label: string, url: string, headers: Record<string, string>) {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store" });
    const text = await res.text();
    let shape = "";
    try {
      const j = JSON.parse(text);
      const data = Array.isArray(j) ? j : (j.data ?? j);
      if (Array.isArray(data)) {
        shape = `rows=${data.length}`;
        if (data.length > 0) shape += ` firstRowKeys=${JSON.stringify(Object.keys(data[0]).slice(0, 18))}`;
      } else shape = JSON.stringify(j).slice(0, 250);
    } catch { shape = `nonJson: ${text.slice(0, 100)}`; }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
  } catch (e) { console.log(`${label}: NET ERROR ${String(e).slice(0, 80)}`); }
}

for (const dept of ["kalanshahr", "royalmelk"] as const) {
  const s = await readMotherSession(null, dept);
  if (!s?.token) continue;
  const api = dept === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  console.log(`\n=== ${dept} — public/account/* with X-Site-Token ===`);
  const t = s.token;
  await probe("account/requests", `${api}/api/v1/public/account/requests`, { "X-Site-Token": t });
  await probe("account/requests (Bearer)", `${api}/api/v1/public/account/requests`, { Authorization: `Bearer ${t}` });
  await probe("account/files", `${api}/api/v1/public/account/files`, { "X-Site-Token": t });
  await probe("account/estates", `${api}/api/v1/public/account/estates`, { "X-Site-Token": t });
  await probe("account/profile", `${api}/api/v1/public/account/profile`, { "X-Site-Token": t });
  await probe("account/me", `${api}/api/v1/public/account/me`, { "X-Site-Token": t });
}
process.exit(0);
