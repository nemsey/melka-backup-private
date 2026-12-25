#!/usr/bin/env bun
/**
 * DIR-REQ-CODE-OWNER-20261226 · پروب فراژرف زندهٔ منابع سه دپارتمان
 * ---------------------------------------------------------------------------
 * گام ۱ مالک: ستون‌های «کد درخواست» و «کارشناس» M2 (RLM/KSH/AZM)
 * گام ۲ مالک: ستون «مالک» M1 (RLM/KSH)
 * پرسش‌های پروب:
 *   A) ردیف درخواست RLM (clientEstateRequest/pending) — کدام فیلد «کد واقعی» است؟
 *      مشاور کجاست (otherActiveAdvisors؟ adviser؟)
 *   B) ردیف درخواست AZM (admin/estate/getClientRequestList) — کد واقعی + مشاور
 *   C) ردیف درخواست KSH — کدام اندپوینت با سشن فعلی جواب می‌دهد؟
 *   D) رجیستری مالک RLM/KSH — کدام اندپوینت نقش USER را می‌پذیرد؟
 */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";

const DEPT_KEYS = ["royalmelk", "azarmelk", "kalanshahr"] as const;

function fmt(v: unknown, n = 420): string {
  return JSON.stringify(v)?.slice(0, n) ?? "undefined";
}

async function getJson(base: string, path: string, headers: Record<string, string>) {
  try {
    const res = await fetch(`${base}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* raw */ }
    return { status: res.status, json, text: text.slice(0, 200) };
  } catch (e) {
    return { status: 0, json: null, text: e instanceof Error ? e.message : String(e) };
  }
}

for (const key of DEPT_KEYS) {
  const dept = getJahatDepartment(key)!;
  const sess = await readMotherSession(db, key);
  console.log(`\n══════════════════ ${key.toUpperCase()} (via=${sess?.via ?? "NONE"}) ══════════════════`);
  if (!sess) continue;
  const token = sess.token ?? sess.localStorage?.["token"] ?? null;
  const cookie = (sess.cookies ?? []).map((c: { name: string; value: string }) => `${c.name}=${c.value}`).join("; ");
  const H: Record<string, string> = { Accept: "application/json" };
  if (token) H.Authorization = `Bearer ${token}`;
  if (cookie) H.Cookie = cookie;

  const endpoints: Array<{ label: string; path: string }> = [];
  if (key === "royalmelk") {
    endpoints.push(
      { label: "M2-pending", path: "/api/v1/clientEstateRequest/pending?page=1&limit=4" },
      { label: "M2-atRisk", path: "/api/v1/clientEstateRequest/atRisk?page=1&limit=2" },
      { label: "M2-getList", path: "/api/v1/clientEstateRequest/getList?page=1&limit=3" },
      { label: "M2-adminGetList", path: "/api/v1/clientEstateRequest/admin/getList?page=1&limit=3" },
      { label: "M1-owner-getList", path: "/api/v1/user/owner/getList?page=1&limit=3" },
      { label: "M1-owner-admin", path: "/api/v1/admin/owner/getList?page=1&limit=3" },
      { label: "M1-owner-crm", path: "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=3" },
      { label: "M1-owner-v2estates", path: "/api/v1/account/estates?page=1&limit=3" },
    );
  } else if (key === "azarmelk") {
    endpoints.push(
      { label: "M2-clientReqList", path: "/api/v1/admin/estate/getClientRequestList?page=1&limit=4" },
      { label: "M2-pending", path: "/api/v1/clientEstateRequest/pending?page=1&limit=2" },
      { label: "M2-crm", path: "/api/v1/crm/customer/getEstateRequestList?page=1&limit=2" },
      { label: "M1-ownerEstateList", path: "/api/v1/admin/owner/getEstateListById?page=1&limit=2" },
    );
  } else {
    endpoints.push(
      { label: "M2-pending", path: "/api/v1/clientEstateRequest/pending?page=1&limit=4" },
      { label: "M2-getList", path: "/api/v1/clientEstateRequest/getList?page=1&limit=3" },
      { label: "M2-adminGetList", path: "/api/v1/clientEstateRequest/admin/getList?page=1&limit=3" },
      { label: "M1-owner-getList", path: "/api/v1/user/owner/getList?page=1&limit=3" },
      { label: "M1-owner-admin", path: "/api/v1/admin/owner/getList?page=1&limit=3" },
      { label: "M1-owner-crm", path: "/api/v1/crm/customer/getCustomerAndOwnerList?page=1&limit=3" },
    );
  }

  for (const ep of endpoints) {
    const r = await getJson(dept.apiBase, ep.path, H);
    console.log(`\n[${ep.label}] → ${r.status}`);
    if (r.status !== 200 || !r.json) { console.log("  body:", r.text.slice(0, 160)); continue; }
    const rowsKey = ["data", "list", "items", "results", "estateRequests"].find((k) => Array.isArray(r.json[k]));
    const rows: Array<Record<string, unknown>> = rowsKey ? r.json[rowsKey] : Array.isArray(r.json) ? r.json : [];
    const meta = r.json.meta ?? {};
    console.log(`  rows=${rows.length} meta=${fmt(meta, 120)}`);
    if (rows.length === 0) continue;
    // اولین ردیف — کلیدها + مقادیر کد/مشاور/مالک‌گونه
    const r0 = rows[0];
    console.log("  r0.keys:", Object.keys(r0).join(","));
    const inner = (r0.estateRequest && typeof r0.estateRequest === "object")
      ? r0.estateRequest as Record<string, unknown>
      : null;
    if (inner) {
      console.log("  inner.keys:", Object.keys(inner).join(","));
      for (const k of Object.keys(inner)) {
        const v = inner[k];
        if (v !== null && typeof v === "object" && !Array.isArray(v)) {
          console.log(`  inner.${k}:`, fmt(v, 300));
        }
      }
    }
    for (const k of ["otherActiveAdvisors", "advisers", "adviser", "advisor", "realtor", "relatedRealtor", "agent", "creator", "createdBy", "user", "owner", "owners", "ownerships", "customer"]) {
      const holder = k in r0 ? r0 : inner && k in inner ? inner : null;
      if (holder) console.log(`  ${k in r0 ? "row" : "inner"}.${k}:`, fmt(holder[k], 400));
    }
    // جست‌وجوی فیلد کدگونه: هر کلیدی که مقدارش عددی/کد کوتاه است
    const codeScan = (obj: Record<string, unknown>, prefix: string) => {
      for (const [k, v] of Object.entries(obj)) {
        if (v === null || v === undefined) continue;
        if (typeof v === "number" && /code|number|id$/i.test(k) && String(v).length <= 8) {
          console.log(`  ${prefix}.${k} = ${v} (number)`);
        } else if (typeof v === "string" && /code|requestCode|tracking/i.test(k) && v.length <= 20) {
          console.log(`  ${prefix}.${k} = "${v}"`);
        }
      }
    };
    codeScan(r0, "row");
    if (inner) codeScan(inner, "inner");
    // ردیف دوم برای اطمینان از ثبات شکل
    if (rows[1]) {
      const r1 = rows[1];
      const i1 = (r1.estateRequest && typeof r1.estateRequest === "object") ? r1.estateRequest as Record<string, unknown> : null;
      console.log("  r1 (sample for stability):", fmt({ row: { id: r1.id, code: r1.code, requestCode: r1.requestCode }, inner: i1 ? { id: i1.id, code: i1.code, requestCode: i1.requestCode, title: i1.title } : null }, 300));
    }
  }
}
await db.$disconnect();
