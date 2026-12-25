#!/usr/bin/env bun
/**
 * گام چهارم (AZM) — پروب اندپوینت‌های «جزئیات درخواست» v1:
 * آیا جزئیات، فیلد کارشناس مشاور دارد؟
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";

const dept = getJahatDepartment("azarmelk")!;
const sess = await readMotherSession(db, "azarmelk");
if (!sess) { console.log("no session"); process.exit(2); }
const token = sess.localStorage?.["token"] ?? null;
const cookie = sess.cookies?.map((c) => `${c.name}=${c.value}`).join("; ");
const headers: Record<string, string> = { Accept: "application/json" };
if (token) headers.Authorization = `Bearer ${token}`;
if (cookie) headers.Cookie = cookie;

// یک شناسهٔ واقعی از خود فهرست
const res0 = await fetch(`${dept.apiBase}/api/v1/admin/estate/getClientRequestList?page=1&limit=1`, { headers, cache: "no-store", signal: AbortSignal.timeout(20000) });
const j0 = (await res0.json()) as { data?: Array<{ id: string; user?: { firstName?: string; lastName?: string } }> };
const row = j0.data?.[0];
console.log("sample id:", row?.id, "| user:", JSON.stringify(row?.user));
if (!row) process.exit(2);
const id = row.id;

const paths = [
  `/api/v1/admin/estate/getRequest/${id}`,
  `/api/v1/admin/estate/getClientRequest/${id}`,
  `/api/v1/admin/estate/request/${id}`,
  `/api/v1/client/estate/request/${id}`,
  `/api/v1/estate/request/${id}`,
  `/api/v1/admin/estate/getRequestInfo/${id}`,
  // endpointهای مشاور (نقش مشاور ۴۰۳ می‌خورد ولی احتمالاً فیلد مشاور دارد)
  `/api/v1/advisor/estate/getRequestList?page=1&limit=2`,
  `/api/v1/crm/estateRequest/getList?page=1&limit=2`,
];

for (const p of paths) {
  try {
    const res = await fetch(`${dept.apiBase}${p}`, { headers, cache: "no-store", signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    console.log(`\n[${p.split("?")[0]}] → ${res.status}`);
    if (res.ok) {
      try {
        const j = JSON.parse(text) as Record<string, unknown>;
        const rowsKey = ["data", "list", "items", "results"].find((k) => Array.isArray(j[k]));
        const obj = rowsKey ? null : (j.data ?? j);
        if (rowsKey) {
          const rows = j[rowsKey] as Array<Record<string, unknown>>;
          console.log("  rows:", rows.length, rows.length > 0 ? "| keys: " + Object.keys(rows[0]).join(",") : "");
        } else if (obj && typeof obj === "object") {
          console.log("  keys:", Object.keys(obj as object).join(","));
          console.log("  body:", text.slice(0, 400));
        }
      } catch { console.log("  (non-json)", text.slice(0, 150)); }
    } else {
      console.log("  body:", text.slice(0, 100));
    }
  } catch (e) {
    console.log(`\n[${p.split("?")[0]}] ERR:`, e instanceof Error ? e.message : String(e));
  }
}
await db.$disconnect();
