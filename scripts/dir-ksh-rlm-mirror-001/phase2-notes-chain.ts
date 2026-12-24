#!/usr/bin/env bun
/**
 * فاز ۲/۳ — زنجیرهٔ کشف M2-KSH از طریق note/getList:
 *   note(entityType=CLIENT_ESTATE_REQUEST, entityId) → clientEstateRequest/get?id=… → متقاضی؟
 * + تخمیف عمق استخر یادداشت‌ها (صفحه‌بندی کامل)
 */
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

// ─── KSH: یادداشت‌ها + شناسهٔ درخواست‌ها ───
const KSH = "https://api.kalanshahr.com";
const tokKsh = await refresh("kalanshahr", KSH);
console.log("═══ KSH: استخر یادداشت‌ها (صفحه‌بندی) ═══");
const notes: any[] = [];
let page = 1;
let totalNotes = 0;
while (page <= 20) {
  const r = await get(KSH, `/api/v1/note/getList?page=${page}&limit=50`, tokKsh);
  const rows = r.body?.data ?? [];
  if (r.status !== 200 || !Array.isArray(rows)) { console.log(`  p${page}: ${r.status}`); break; }
  if (rows.length === 0) break;
  notes.push(...rows);
  totalNotes = r.body?.meta?.totalCount ?? totalNotes;
  console.log(`  p${page}: ${rows.length} یادداشت (جامع=${notes.length})`);
  page++;
  await sleep(3000);
}
const reqIds = [...new Set(notes.filter((n) => n.entityType === "CLIENT_ESTATE_REQUEST").map((n) => n.entityId))];
const estateIds = [...new Set(notes.filter((n) => n.entityType === "ESTATE").map((n) => n.entityId))];
console.log(`  → شناسه‌های یکتا: درخواست=${reqIds.length} · آگهی=${estateIds.length}`);
console.log(`  → entityTypeها: ${JSON.stringify(notes.reduce((a: any, n) => { a[n.entityType] = (a[n.entityType] ?? 0) + 1; return a; }, {}))}`);

// ─── آزمون clientEstateRequest/get با شناسهٔ واقعی ───
if (reqIds.length) {
  console.log(`\n═══ KSH: clientEstateRequest/get?id= (با شناسهٔ واقعی) ═══`);
  for (const id of reqIds.slice(0, 3)) {
    for (const variant of [`id=${id}`, `requestId=${id}`, `clientEstateRequestId=${id}`]) {
      const r = await get(KSH, `/api/v1/clientEstateRequest/get?${variant}`, tokKsh);
      const brief = r.status === 200 ? JSON.stringify(r.body?.data ?? r.body)?.slice(0, 400) : JSON.stringify(r.body)?.slice(0, 100);
      console.log(`  ${r.status} ?${variant.slice(0, 30)}… → ${brief}`);
      await sleep(3000);
    }
  }
  // customerSummary با id
  const r = await get(KSH, `/api/v1/clientEstateRequest/customerSummary?id=${reqIds[0]}`, tokKsh);
  console.log(`  ${r.status} customerSummary?id= → ${JSON.stringify(r.body)?.slice(0, 200)}`);
  await sleep(3000);
}

// ─── RLM: یادداشت‌ها ───
const RLM = "https://api.royalmelk.com";
const tokRlm = await refresh("royalmelk", RLM);
console.log(`\n═══ RLM: استخر یادداشت‌ها ═══`);
const notesR: any[] = [];
page = 1;
while (page <= 20) {
  const r = await get(RLM, `/api/v1/note/getList?page=${page}&limit=50`, tokRlm);
  const rows = r.body?.data ?? [];
  if (r.status !== 200 || !Array.isArray(rows) || rows.length === 0) { console.log(`  p${page}: ${r.status} rows=${Array.isArray(rows) ? rows.length : "?"}`); break; }
  notesR.push(...rows);
  console.log(`  p${page}: ${rows.length} (جامع=${notesR.length})`);
  page++;
  await sleep(3000);
}
const reqIdsR = [...new Set(notesR.filter((n) => n.entityType === "CLIENT_ESTATE_REQUEST").map((n) => n.entityId))];
console.log(`  → درخواست یکتا: ${reqIdsR.length} · entityTypeها: ${JSON.stringify(notesR.reduce((a: any, n) => { a[n.entityType] = (a[n.entityType] ?? 0) + 1; return a; }, {}))}`);
if (reqIdsR.length) {
  const r = await get(RLM, `/api/v1/clientEstateRequest/get?id=${reqIdsR[0]}`, tokRlm);
  console.log(`  ${r.status} clientEstateRequest/get?id= → ${JSON.stringify(r.body?.data ?? r.body)?.slice(0, 350)}`);
}

// ─── خروجی شاهد ───
await Bun.write("/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001/phase2-notes-chain.json", JSON.stringify({
  at: new Date().toISOString(),
  ksh: { notes: notes.length, uniqueRequestIds: reqIds.length, uniqueEstateIds: estateIds.length, requestIds: reqIds.slice(0, 50) },
  rlm: { notes: notesR.length, uniqueRequestIds: reqIdsR.length, requestIds: reqIdsR.slice(0, 50) },
}, null, 2));
console.log("\nشاهد ذخیره شد: phase2-notes-chain.json");
