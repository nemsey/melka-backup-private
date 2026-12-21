/**
 * شاهد زندهٔ سه گام مالک (نسخهٔ ۲ — مقاوم در برابر پاسخ فشرده)
 */
import { createSession } from "@/lib/auth/session";
import { gunzipSync, brotliDecompressSync } from "node:zlib";

const { token } = await createSession(
  { personnelCode: "950032", displayName: "شاهد گام‌های مالک", role: "OWNER" },
  { ip: "127.0.0.1" },
  null,
);

async function getJson(path: string): Promise<{ status: number; body: any }> {
  // identity → compressedJson عین Response.json برمی‌گرداند (سازگاری تست‌ها — بند ۳-۱)
  const res = await fetch(`http://127.0.0.1:3000${path}`, {
    headers: { authorization: `Bearer ${token}`, "accept-encoding": "identity" },
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let body: any = null;
  try { body = JSON.parse(buf.toString("utf8")); } catch { /* فشرده؟ */ }
  if (body === null) {
    try { body = JSON.parse(gunzipSync(buf).toString("utf8")); } catch {
      try { body = JSON.parse(brotliDecompressSync(buf).toString("utf8")); } catch { /* واقعاً خراب */ }
    }
  }
  return { status: res.status, body };
}

const report: Record<string, unknown> = { at: new Date().toISOString() };

// ── گام ۱: کاشی معاملات با سنجاق MTB (همان واکشی کاشی) ──
const txMtb = await getJson("/api/crm/transactions?department=tabriz&limit=500&offset=0&sortBy=contractDate&sortDir=desc");
const txMtbRows: Array<Record<string, unknown>> = txMtb.body?.rows ?? [];
const deptPinned: Record<string, number> = {};
for (const r of txMtbRows) deptPinned[String(r.department ?? "null")] = (deptPinned[String(r.department ?? "null")] ?? 0) + 1;
report.gam1_tx_pinned = { fetched: txMtbRows.length, departments: deptPinned, total: txMtb.body?.total ?? null };

// مقایسه: بدون سنجاق (رفتار API عمومی — شامل MKT)
const txAll = await getJson("/api/crm/transactions?limit=500&offset=0&sortBy=contractDate&sortDir=desc");
const txAllRows: Array<Record<string, unknown>> = txAll.body?.rows ?? [];
const deptAll: Record<string, number> = {};
for (const r of txAllRows) deptAll[String(r.department ?? "null")] = (deptAll[String(r.department ?? "null")] ?? 0) + 1;
report.gam1_tx_unpinned_api = { fetched: txAllRows.length, departments: deptAll, total: txAll.body?.total ?? null };

// ── گام ۳: توزیع شعبهٔ ردیف‌های MKT در M2 (پیمایش ۳×۴۰۰۰ ردیف) ──
const branchDist: Record<string, number> = {};
let tabrizLeak = 0;
let mktSeen = 0;
for (const off of [0, 4000, 8000]) {
  const m2 = await getJson(`/api/crm/arm-catalog/requests?limit=4000&offset=${off}`);
  const rows: Array<Record<string, unknown>> = m2.body?.rows ?? [];
  if (rows.length === 0) break;
  for (const r of rows) {
    if (r.department !== "MKT") continue;
    mktSeen += 1;
    const b = String(r.branch ?? "—");
    branchDist[b] = (branchDist[b] ?? 0) + 1;
    if (["ارتش", "باغلارباغی", "ملکی تبریزی", "هتل مرمر"].includes(b)) tabrizLeak += 1;
  }
}
report.gam3_m2_mkt_branches = { mktRowsScanned: mktSeen, tabrizBranchLeak: tabrizLeak, distribution: branchDist };

// ── گام ۳: توزیع شعبهٔ ردیف‌های MKT در M1 (پیمایش ۲×۴۰۰۰) ──
const branchDistM1: Record<string, number> = {};
let tabrizLeakM1 = 0;
let mktSeenM1 = 0;
for (const off of [0, 4000]) {
  const m1 = await getJson(`/api/crm/arm-catalog/listings?limit=4000&offset=${off}`);
  const rows: Array<Record<string, unknown>> = m1.body?.rows ?? [];
  if (rows.length === 0) break;
  for (const r of rows) {
    if (r.department !== "MKT") continue;
    mktSeenM1 += 1;
    const b = String(r.branch ?? "—");
    branchDistM1[b] = (branchDistM1[b] ?? 0) + 1;
    if (["ارتش", "باغلارباغی", "ملکی تبریزی", "هتل مرمر"].includes(b)) tabrizLeakM1 += 1;
  }
}
report.gam3_m1_mkt_branches = { mktRowsScanned: mktSeenM1, tabrizBranchLeak: tabrizLeakM1, distribution: branchDistM1 };

console.log(JSON.stringify(report, null, 2));
process.exit(0);
