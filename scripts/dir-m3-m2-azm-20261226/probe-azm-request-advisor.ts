#!/usr/bin/env bun
/**
 * گام چهارم (AZM) — پروب زندهٔ اندپوینت‌های درخواست آذرملک:
 * آیا استخر ادعاپذیر (clientEstateRequest/pending) روی لهجهٔ v1 هم پاسخ می‌دهد؟
 * آیا ردیف‌ها فیلد کارشناس مشاور (adviser/realtor/relatedRealtor) دارند؟
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";

const dept = getJahatDepartment("azarmelk");
if (!dept) { console.log("dept not found"); process.exit(2); }
const sess = await readMotherSession(db, "azarmelk");
console.log("AZM session:", sess ? `via=${sess.via} authKind=${sess.authKind}` : "NULL");
if (!sess) process.exit(2);

const token = sess.localStorage?.["token"] ?? null;
console.log("token in localStorage:", token ? `${String(token).slice(0, 25)}…` : "none");

function headers(): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  const cookie = sess.cookies?.map((c) => `${c.name}=${c.value}`).join("; ");
  if (cookie) h.Cookie = cookie;
  return h;
}

const paths = [
  "/api/v1/clientEstateRequest/pending?page=1&limit=5",
  "/api/v1/clientEstateRequest/atRisk?page=1&limit=5",
  "/api/v1/clientEstateRequest/getList?page=1&limit=5",
  "/api/v1/admin/estate/getClientRequestList?page=1&limit=5",
  "/api/v1/client/dashboard/estate/getRequestList?page=1&limit=5",
];

for (const p of paths) {
  try {
    const res = await fetch(`${dept.apiBase}${p}`, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    console.log(`\n[${p}] → ${res.status}`);
    if (res.ok) {
      try {
        const j = JSON.parse(text) as Record<string, unknown>;
        const rowsKey = ["data", "list", "items", "results", "estateRequests"].find((k) => Array.isArray(j[k]));
        const rows = rowsKey ? (j[rowsKey] as Array<Record<string, unknown>>) : Array.isArray(j) ? j : [];
        console.log(`  rows=${rows.length}`);
        if (rows.length > 0) {
          console.log("  keys:", Object.keys(rows[0]).join(","));
          const r0 = rows[0].estateRequest && typeof rows[0].estateRequest === "object" ? rows[0].estateRequest as Record<string, unknown> : rows[0];
          console.log("  inner keys:", Object.keys(r0).join(","));
          for (const k of ["adviser", "adviserId", "realtor", "relatedRealtor", "agent", "createdBy", "creator", "user", "otherActiveAdvisors"]) {
            if (k in rows[0] || k in r0) {
              const v = k in rows[0] ? rows[0][k] : r0[k];
              console.log(`  ${k}:`, JSON.stringify(v)?.slice(0, 200));
            }
          }
        }
      } catch { console.log("  (non-json)", text.slice(0, 120)); }
    } else {
      console.log("  body:", text.slice(0, 120));
    }
  } catch (e) {
    console.log(`\n[${p}] ERR:`, e instanceof Error ? e.message : String(e));
  }
}
await db.$disconnect();
