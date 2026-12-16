/** پروب پنل-دامنه (panel.<domain>/api) + مقایسهٔ ادعاهای JWT — بدون چاپ راز */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";

function jwtClaims(t: string): any | null {
  const parts = t.split(".");
  if (parts.length !== 3) return null;
  try { return JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")); } catch { return null; }
}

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
      } else shape = `objKeys=${JSON.stringify(Object.keys(j).slice(0, 10))} preview=${text.slice(0, 120)}`;
    } catch { shape = `nonJson: ${text.slice(0, 120)}`; }
    console.log(`${label}: HTTP ${res.status} — ${shape}`);
    return res.status;
  } catch (e) { console.log(`${label}: NETWORK ERROR ${String(e).slice(0, 90)}`); return 0; }
}

for (const dept of ["kalanshahr", "royalmelk"] as const) {
  const s = await readMotherSession(null, dept);
  if (!s) continue;
  const panel = dept === "kalanshahr" ? "https://panel.kalanshahr.com" : "https://panel.royalmelk.com";
  const api = dept === "kalanshahr" ? "https://api.kalanshahr.com" : "https://api.royalmelk.com";
  console.log(`\n=== ${dept} ===`);
  const at = s.token!;
  const xsk = (s.persistentKeys ?? []).find((k) => /site-token/i.test(k.name))?.value;
  const atC = jwtClaims(at) ?? {};
  const xskC = xsk ? (jwtClaims(xsk) ?? {}) : {};
  console.log(`  accessToken claims: ${JSON.stringify(Object.fromEntries(Object.entries(atC).filter(([k]) => !/phone|mobile/i.test(k)).slice(0, 8)))}`);
  console.log(`  x-site-token same as accessToken: ${xsk === at}`);
  const cookie = s.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  // پنل-دامنه API
  await probe("panel/api owner/getList + bearer", `${panel}/api/v1/user/owner/getList?page=1&limit=50`, { Authorization: `Bearer ${at}`, "X-Site-Token": at, Cookie: cookie });
  await probe("panel/api clientEstateRequest/getList", `${panel}/api/v1/clientEstateRequest/getList?page=1&limit=50`, { Authorization: `Bearer ${at}`, "X-Site-Token": at, Cookie: cookie });
  // ورود مستقیم API — آیا مسیر user/login زنده است؟ (فقط OPTIONS/HEAD بدون بدنه = نباید لاگین واقعی بزنیم)
  await probe("api user/login (بدون بدنه — فقط تست مسیر)", `${api}/api/v1/user/login`, { "Content-Type": "application/json" });
  // مسیرهای account
  await probe("api account/estate/list + x-site", `${api}/api/v1/account/estate/list?page=1&limit=50`, { "X-Site-Token": at, Authorization: `Bearer ${at}` });
}
process.exit(0);
