/** پروب با مقدار کلیدهای پایدار خزانه (x-site-token) — بدون چاپ راز */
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
        if (data.length > 0) shape += ` firstRowKeys=${JSON.stringify(Object.keys(data[0]).slice(0, 16))}`;
        if ((j as any).meta) shape += ` meta=${JSON.stringify((j as any).meta)}`;
      } else shape = `objKeys=${JSON.stringify(Object.keys(j).slice(0, 10))} preview=${text.slice(0, 100)}`;
    } catch { shape = `nonJson: ${text.slice(0, 100)}`; }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
    return res.status;
  } catch (e) { console.log(`${label}: NETWORK ERROR ${String(e).slice(0, 100)}`); return 0; }
}

for (const dept of ["kalanshahr", "royalmelk"] as const) {
  const s = await readMotherSession(null, dept);
  if (!s) { console.log(`${dept}: no vault session`); continue; }
  const xsk = (s.persistentKeys ?? []).find((k) => /site-token/i.test(k.name));
  console.log(`\n=== ${dept} ===`);
  console.log(`  persistent x-site-token: ${xsk ? `present (len ${xsk.value.length})` : "ABSENT"} jwt: ${s.token ? "present" : "absent"}`);
  const base = dept === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  if (xsk) {
    await probe("x-site-token only", `${base}/api/v1/user/owner/getList?page=1&limit=50`, { "X-Site-Token": xsk.value });
    await probe("x-site-token + bearer(jwt)", `${base}/api/v1/user/owner/getList?page=1&limit=50`, { "X-Site-Token": xsk.value, Authorization: `Bearer ${s.token}` });
    await probe("x-site-token as bearer", `${base}/api/v1/user/owner/getList?page=1&limit=50`, { Authorization: `Bearer ${xsk.value}` });
    await probe("requests clientEstateRequest/getList", `${base}/api/v1/clientEstateRequest/getList?page=1&limit=50`, { "X-Site-Token": xsk.value });
  }
  if (s.token) {
    await probe("cookie accessToken", `${base}/api/v1/user/owner/getList?page=1&limit=50`, { Cookie: `accessToken=${s.token}` });
  }
}
process.exit(0);
