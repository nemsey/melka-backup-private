import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function call(base: string, path: string, bearer: string) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`${base}${path}`, { headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(18000), cache: "no-store" });
      const text = await res.text();
      let json: unknown = null; try { json = JSON.parse(text); } catch {}
      return { status: res.status, json, text };
    } catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  return { status: 0, json: null, text: "network" };
}
function rowsOf(p: unknown): Array<Record<string, unknown>> {
  const env = p as { data?: unknown } | null;
  if (!env) return [];
  const inner = Array.isArray(env.data) ? env.data : ((env.data as { data?: unknown } | null)?.data ?? null);
  return Array.isArray(inner) ? (inner as Array<Record<string, unknown>>) : [];
}
async function main() {
  const { refreshVaultSessionTokens } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const { getJahatDepartment } = await import("../../src/lib/integrations/jahat/departments");
  const { writeFileSync } = await import("node:fs");
  const deptKey = "kalanshahr";
  const dept = getJahatDepartment(deptKey)!;
  const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
  if (!rotated?.accessToken) { console.log("rot fail"); return; }
  const bearer = rotated.accessToken;
  // دو درخواست واقعی → شبکهٔ تطبیق با requestId درست
  const reqs = await db.requestRecord.findMany({ where: { source: deptKey }, orderBy: { createdAt: "desc" }, take: 2, select: { requestCode: true, customerName: true } });
  const ownerWithId = new Map<string, string>();
  for (const row of reqs) {
    const uuid = row.requestCode.slice(dept.codePrefix.length);
    const r = await call(dept.apiBase, `/api/v1/crm/getRelatedEstates?requestId=${uuid}&page=1&limit=100&onlyMine=false`, bearer);
    const rows = r.status === 200 ? rowsOf(r.json) : [];
    console.log(`${row.requestCode.slice(0,16)}… (${row.customerName}) → getRelatedEstates HTTP ${r.status} · ${rows.length} ردیف`);
    for (const rw of rows.slice(0, 3)) {
      const rel = rw.relations as Record<string, unknown> | undefined;
      const owners = Array.isArray(rel?.owners) ? (rel!.owners as Array<Record<string, unknown>>) : [];
      for (const o of owners) {
        const nm = `${o.firstName ?? ""} ${o.lastName ?? ""}`.trim();
        console.log(`   مالک: id=${o.id ? String(o.id).slice(0,13)+"…" : "ندارد!"} ${nm} · موبایل=${o.phoneNumber}`);
        if (o.id && o.phoneNumber) ownerWithId.set(String(o.id), nm);
      }
    }
    await new Promise((r2) => setTimeout(r2, 1100));
  }
  console.log(`مالکان uuid-دار: ${ownerWithId.size}`);
  if (rowsOf) { /* keep */ }
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-uuid2.log", ownerWithId.size + " owners", "utf8");
  await db.$disconnect();
}
main();
