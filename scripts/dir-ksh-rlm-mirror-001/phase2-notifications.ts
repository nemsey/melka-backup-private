#!/usr/bin/env bun
/** فاز ۲/۳-پ — استخر کامل اعلان‌ها (KSH/RLM) — منبع شناسهٔ درخواست‌ها */
import { Database } from "bun:sqlite";
import { createDecipheriv, createHash } from "node:crypto";

function vault(dept: string) {
  const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
  const row = db.query("SELECT payloadEnc FROM DepartmentSession WHERE department = ?").get(dept) as any;
  db.close();
  const key = createHash("sha256").update("arm-token-enc:" + process.env.MELK_TOKEN_KEY).digest();
  const buf = Buffer.from(row.payloadEnc, "base64");
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
}
async function refresh(dept: string, base: string): Promise<string> {
  const m = vault(dept);
  const res = await fetch(base + "/api/v1/user/requestNewAccessTokenWithRefreshToken", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: m.localStorage.refreshToken }),
  }).catch(() => null);
  if (!res || !res.ok) return m.token;
  const env = (await res.json().catch(() => null)) as any;
  return (env?.data?.accessToken ?? env?.accessToken ?? m.token) as string;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(base: string, path: string, token: string) {
  const res = await fetch(base + path, { headers: { Accept: "application/json", Authorization: "Bearer " + token } }).catch(() => null);
  if (!res) return { status: "ERR", body: null as any };
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}

const out: any = {};
for (const [dept, base] of [["kalanshahr", "https://api.kalanshahr.com"], ["royalmelk", "https://api.royalmelk.com"]] as const) {
  const tok = await refresh(dept, base);
  console.log(`═══ اعلان‌های ${dept} ═══`);
  const notifs: any[] = [];
  let page = 1;
  while (page <= 40) {
    const n = await get(base, `/api/v1/notifications?page=${page}&limit=50`, tok);
    const data = n.body?.data?.data ?? n.body?.data ?? [];
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) { console.log(`  p${page}: پایان (total=${n.body?.data?.total ?? n.body?.total ?? "?"})`); break; }
    notifs.push(...rows);
    page++;
    await sleep(3000);
  }
  console.log(`  → ${notifs.length} اعلان`);
  if (notifs.length) {
    console.log(`  نمونه: ${JSON.stringify(notifs[0], null, 0).slice(0, 450)}`);
    // کلیدهای یکتا
    const keyUnion = new Set<string>();
    for (const n of notifs) for (const k of Object.keys(n)) keyUnion.add(k);
    console.log(`  کلیدها: ${[...keyUnion].join(", ")}`);
  }
  out[dept] = { count: notifs.length, sample: notifs.slice(0, 3) };

  // اعلان‌ها به چه چیزی ارجاع می‌دهند؟ (استخراج uuid از متن)
  const s = JSON.stringify(notifs);
  const uuids = [...new Set(s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? [])];
  console.log(`  → ${uuids.length} uuid یکتا در متن اعلان‌ها`);
  out[dept].uniqueUuids = uuids.length;
  await sleep(1500);
}

await Bun.write("/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001/phase2-notifications-pool.json", JSON.stringify({ at: new Date().toISOString(), ...out }, null, 2));
console.log("\nشاهد ذخیره شد");
