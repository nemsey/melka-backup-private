#!/usr/bin/env bun
/** RLM — پاسخ کامل clientEstateRequest/get (جزئیات درخواست) + پروفایل creator/advisor */
import { db } from "@/lib/db";
import { getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { readMotherSession } from "@/lib/integrations/jahat/session-vault";

const dept = getJahatDepartment("royalmelk")!;
const sess = await readMotherSession(db, "royalmelk");
const token = sess?.token ?? null;
const H = { Accept: "application/json", Authorization: `Bearer ${token}` };

// یک شناسه از استخر pending
const list = await fetch(`${dept.apiBase}/api/v1/clientEstateRequest/pending?page=1&limit=1`, { headers: H, cache: "no-store" }).then((r) => r.json() as any);
const row = list?.data?.[0] ?? {};
const inner = row.estateRequest ?? {};
const id = inner.id ?? row.id;
console.log("requestId:", id);

const det = await fetch(`${dept.apiBase}/api/v1/clientEstateRequest/get?requestId=${id}`, { headers: H, cache: "no-store" }).then((r) => r.json() as any);
const rr = det?.data?.requestResult ?? det?.data ?? {};
console.log("\nrequestResult keys:", Object.keys(rr).join(","));
const erq = rr.estateRequest ?? {};
console.log("\nestateRequest keys:", Object.keys(erq).join(","));
for (const k of ["user", "creator", "advisor", "adviser", "otherActiveAdvisors", "label", "categories", "closedEstate", "closedShares"]) {
  const v = rr[k] ?? erq[k];
  if (v !== undefined && v !== null) console.log(`\n${k}:`, JSON.stringify(v)?.slice(0, 500));
}
// آیا فیلد کد واقعی وجود دارد؟ جست‌وجوی کلیدهای code در کل پاسخ
const found: string[] = [];
const walk = (o: unknown, path: string) => {
  if (!o || typeof o !== "object") return;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (/code/i.test(k) && v !== null && v !== "") found.push(`${path}.${k} = ${JSON.stringify(v)?.slice(0, 60)}`);
    if (typeof v === "object") walk(v, `${path}.${k}`);
  }
};
walk(det, "root");
console.log("\ncode-like fields:", found.length ? found.join("\n  ") : "(هیچ — کد عددی مستقل ندارد)");

// پروفایل creator/advisor از اندپوینت‌های احتمالی user
const creatorId = erq.creatorId ?? rr.creatorId;
const advisorId = erq.advisorId ?? rr.advisorId;
for (const [label, uid] of [["creator", creatorId], ["advisor", advisorId]] as const) {
  if (!uid) continue;
  for (const p of [`/api/v1/user/${uid}`, `/api/v1/user/get/${uid}`, `/api/v1/user/profile/${uid}`, `/api/v1/account/user/${uid}`]) {
    const r = await fetch(`${dept.apiBase}${p}`, { headers: H, cache: "no-store" }).catch(() => null);
    if (r && r.ok) { console.log(`\n${label} profile via ${p}:`, (await r.text()).slice(0, 300)); break; }
    if (r && r.status !== 404) console.log(`\n${label} profile via ${p} → ${r.status}`);
  }
}
await db.$disconnect();
