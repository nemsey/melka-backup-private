/** تست v1 api.azarmelk.com با توکن تازهٔ jahatCRM — سبک‌های هدر مختلف + هویت سایت */
import { readMotherSession } from "../src/lib/integrations/jahat/session-vault";
const azm = await readMotherSession(null, "azarmelk");
const at = azm?.token!;

async function probe(label: string, url: string, headers: Record<string, string>) {
  try {
    const r = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store" });
    const text = await r.text();
    console.log(`${label}: HTTP ${r.status} — ${text.slice(0, 160)}`);
  } catch (e) { console.log(`${label}: NET ERROR`); }
}

console.log("=== api.azarmelk.com v1 admin — header styles with fresh jahatCRM token ===");
const base = "https://api.azarmelk.com";
await probe("raw authorization (no Bearer)", `${base}/api/v1/admin/owner/getList?page=1&limit=50`, { authorization: at });
await probe("Bearer", `${base}/api/v1/admin/owner/getList?page=1&limit=50`, { Authorization: `Bearer ${at}` });
await probe("X-Site-Token", `${base}/api/v1/admin/owner/getList?page=1&limit=50`, { "X-Site-Token": at });
await probe("x-api-key", `${base}/api/v1/admin/owner/getList?page=1&limit=50`, { "x-api-key": at });

console.log("\n=== public v1 (بدون احراز — برای اطمینان از زنده بودن) ===");
await probe("client/estate/getList", `${base}/api/v1/client/estate/getList?page=1&limit=5`, {});
await probe("client/category/getFilterList", `${base}/api/v1/client/category/getFilterList`, {});

console.log("\n=== هویت سایت azarmelk.com ===");
const html = await (await fetch("https://azarmelk.com", { cache: "no-store" })).text();
const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
console.log(`title: ${title}`);
for (const kw of ["سیدی", "jahat", "جهات", "آذرملک", "azarmelk"]) {
  console.log(`  contains "${kw}": ${html.includes(kw)}`);
}
// دنبال api base و توکن سایت
for (const m of html.matchAll(/https?:\/\/api\.[a-z]+\.[a-z]+/g)) { console.log(`  API BASE: ${m[0]}`); break; }
process.exit(0);
