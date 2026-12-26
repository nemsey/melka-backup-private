#!/usr/bin/env bun
/**
 * probe-ksh-uuid-join.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۱۰
 * ---------------------------------------------------------------------------
 * فرضیهٔ پیوند UUID: اگر relations.owners دارای «id» باشد و متقاضیِ درخواست
 * خودش مالکِ یک آگهی باشد → موبایل متقاضی دقیقاً (بدون حدس نامی) حل می‌شود.
 * آزمون: (۱) شکل کامل ردیف getRelatedEstates؛ (۲) جمع uuid+موبایل مالکان از
 * چند آگهی؛ (۳) مقایسه با userIdهای درخواست‌ها.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function call(base: string, path: string, bearer: string): Promise<{ status: number; json: unknown; text: string }> {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`${base}${path}`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(18000),
        cache: "no-store",
      });
      const text = await res.text();
      let json: unknown = null;
      try { json = JSON.parse(text); } catch { /* خام */ }
      return { status: res.status, json, text };
    } catch {
      await new Promise((r) => setTimeout(r, 1400 * (i + 1)));
    }
  }
  return { status: 0, json: null, text: "network" };
}

function rowsOf(payload: unknown): Array<Record<string, unknown>> {
  const env = payload as { data?: unknown } | null;
  if (!env) return [];
  const inner = Array.isArray(env.data) ? env.data : ((env.data as { data?: unknown } | null)?.data ?? null);
  return Array.isArray(inner) ? (inner as Array<Record<string, unknown>>) : [];
}

async function main() {
  const { refreshVaultSessionTokens } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const { getJahatDepartment } = await import("../../src/lib/integrations/jahat/departments");
  const { writeFileSync } = await import("node:fs");

  for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
    const dept = getJahatDepartment(deptKey)!;
    log(`\n═══════ ${deptKey} ═══════`);
    const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
    if (!rotated?.accessToken) { log("چرخش ناموفق"); continue; }
    const bearer = rotated.accessToken;

    // ۱) سه درخواست تازه → userIdهای متقاضی
    const reqs = await db.requestRecord.findMany({
      where: { source: deptKey },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { requestCode: true, customerName: true },
    });
    const userIds = new Map<string, string>();
    for (const row of reqs) {
      const uuid = row.requestCode.slice(dept.codePrefix.length);
      const d = await call(dept.apiBase, `/api/v1/clientEstateRequest/get?requestId=${uuid}`, bearer);
      if (d.status === 200) {
        const er = (d.json as { data?: { requestResult?: { estateRequest?: Record<string, unknown> } } })?.data?.requestResult?.estateRequest;
        const user = er?.user as Record<string, unknown> | undefined;
        if (user?.id) userIds.set(String(user.id), `${row.customerName ?? "?"}`);
        log(`درخواست ${row.requestCode.slice(0, 14)}… متقاضی=${row.customerName} · user.id=${user?.id}`);
      }
      await new Promise((r) => setTimeout(r, 1100));
    }

    // ۲) سه آگهی uuid-دار → relations.owners شکل کامل
    const estates = await db.propertyRecord.findMany({
      where: { tenantId: deptKey, detailsJson: { contains: "estateUuid (authed)" } },
      take: 3,
      select: { propertyCode: true, detailsJson: true },
    });
    const ownerIds = new Map<string, string>();
    for (const e of estates) {
      const m = e.detailsJson?.match(/"label":"estateUuid \(authed\)","value":"([0-9a-f-]{36})"/);
      if (!m) continue;
      const r = await call(dept.apiBase, `/api/v1/crm/getRelatedEstates?requestId=${m[1]}&page=1&limit=5&onlyMine=false`, bearer);
      if (r.status !== 200) { log(`getRelatedEstates(${e.propertyCode}) → ${r.status}`); continue; }
      const rows = rowsOf(r.json);
      log(`آگهی ${e.propertyCode}: ${rows.length} ردیف`);
      if (rows[0]) {
        writeFileSync(`/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/${deptKey}-related-estate-row.json`, JSON.stringify(rows[0], null, 1), "utf8");
        const rel = rows[0].relations as Record<string, unknown> | undefined;
        const owners = Array.isArray(rel?.owners) ? (rel!.owners as Array<Record<string, unknown>>) : [];
        for (const o of owners) {
          if (o.id) ownerIds.set(String(o.id), `${o.firstName ?? ""} ${o.lastName ?? ""}`.trim());
          log(`  مالک: id=${o.id} ${o.firstName ?? ""} ${o.lastName ?? ""} · موبایل=${o.phoneNumber} · سهم=${o.ownershipPercentage}`);
        }
      }
      await new Promise((r2) => setTimeout(r2, 1100));
    }

    // ۳) آزمون پیوند
    let joins = 0;
    for (const [uid, nm] of userIds) {
      if (ownerIds.has(uid)) { joins++; log(`🔒 پیوند یافت شد: متقاضی «${nm}» = مالک «${ownerIds.get(uid)}» (${uid})`); }
    }
    log(`پیوندها در نمونهٔ کوچک: ${joins}/${userIds.size}`);
  }
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-uuid-join.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-uuid-join.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
