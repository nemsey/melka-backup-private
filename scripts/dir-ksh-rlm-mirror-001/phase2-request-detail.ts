#!/usr/bin/env bun
/** فاز ۲/۳-ب — پاسخ کامل درخواست + استخر کامل اعلان‌ها (منبع شناسهٔ درخواست‌ها) */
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
  const rt = m.localStorage?.refreshToken;
  const res = await fetch(base + "/api/v1/user/requestNewAccessTokenWithRefreshToken", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: rt }),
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

const KSH = "https://api.kalanshahr.com";
const tok = await refresh("kalanshahr", KSH);

// ۱) پاسخ کامل clientEstateRequest/get
console.log("═══ پاسخ کامل clientEstateRequest/get (KSH) ═══");
const r = await get(KSH, "/api/v1/clientEstateRequest/get?requestId=de1bf853-1b23-402c-a492-01f5e78708ec", tok);
console.log(JSON.stringify(r.body, null, 1).slice(0, 3200));
await sleep(3000);

// ۲) استخر کامل اعلان‌ها (صفحه‌بندی)
console.log("\n═══ استخر اعلان‌ها (KSH) ═══");
const notifs: any[] = [];
let page = 1;
while (page <= 40) {
  const n = await get(KSH, `/api/v1/notifications?page=${page}&limit=50`, tok);
  const data = n.body?.data?.data ?? n.body?.data ?? [];
  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) break;
  notifs.push(...rows);
  const total = n.body?.data?.total ?? n.body?.total ?? "?";
  console.log(`  p${page}: +${rows.length} (جامع=${notifs.length} · total=${total})`);
  page++;
  await sleep(3000);
}
// تحلیل: شناسه‌های ارجاع‌شده
const refs: Record<string, Set<string>> = {};
for (const n of notifs) {
  const s = JSON.stringify(n);
  const uuids = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? [];
  for (const u of uuids) {
    const kind = (n as any).entityType ?? (n as any).type ?? (n as any).notificationType ?? "UNKNOWN";
    (refs[kind] ??= new Set()).add(u);
  }
}
console.log(`  → انواع: ${JSON.stringify(Object.fromEntries(Object.entries((n2: any) => n2).map(() => [])).slice(0, 0))}`);
const types: Record<string, number> = {};
for (const n of notifs) types[(n as any).type ?? (n as any).notificationType ?? "?"] = (types[(n as any).type ?? (n as any).notificationType ?? "?"] ?? 0) + 1;
console.log(`  → انواع اعلان: ${JSON.stringify(types)}`);
console.log(`  → نمونهٔ اعلان: ${JSON.stringify(notifs[0]).slice(0, 400)}`);

await Bun.write("/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001/phase2-notifications-pool.json", JSON.stringify({ at: new Date().toISOString(), count: notifs.length, sample: notifs.slice(0, 5) }, null, 2));
console.log(`\nشاهد ذخیره شد (${notifs.length} اعلان)`);
