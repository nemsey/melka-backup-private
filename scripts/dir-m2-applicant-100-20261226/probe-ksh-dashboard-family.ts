#!/usr/bin/env bun
/**
 * probe-ksh-dashboard-family.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۴
 * ---------------------------------------------------------------------------
 * پنل جهات (panel.kalanshahr.com) صفحهٔ جزئیات درخواست دارد:
 * /dashboard/estate-requests/{uuid} — پس API زیرین حتماً exists می‌کند.
 * این پروب خانوادهٔ dashboard/* و مسیرهای مشابه را برای درخواست نمونه
 * می‌آزماید تا پاسخی که موبایل متقاضی دارد پیدا شود.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function call(base: string, path: string, bearer: string): Promise<{ status: number; text: string; json: unknown }> {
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
      return { status: res.status, text, json };
    } catch {
      await new Promise((r) => setTimeout(r, 1400 * (i + 1)));
    }
  }
  return { status: 0, text: "network", json: null };
}

async function main() {
  const { refreshVaultSessionTokens } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const { getJahatDepartment } = await import("../../src/lib/integrations/jahat/departments");

  for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
    const dept = getJahatDepartment(deptKey)!;
    log(`\n═══════ ${deptKey} ═══════`);
    const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
    if (!rotated?.accessToken) { log("چرخش توکن ناموفق"); continue; }
    const bearer = rotated.accessToken;

    const row = await db.requestRecord.findFirst({
      where: { source: deptKey },
      orderBy: { createdAt: "desc" },
      select: { requestCode: true, customerName: true },
    });
    if (!row) continue;
    const uuid = row.requestCode.slice(dept.codePrefix.length);
    log(`نمونه: ${row.requestCode} · ${row.customerName}`);

    const paths = [
      `/api/v1/dashboard/estate/getRequest?requestId=${uuid}`,
      `/api/v1/dashboard/estate/requests/${uuid}`,
      `/api/v1/dashboard/estate/request/${uuid}`,
      `/api/v1/dashboard/request/get?requestId=${uuid}`,
      `/api/v1/dashboard/estate/getRequestList?page=1&limit=5`,
      `/api/v1/dashboard/estate/requests?page=1&limit=5`,
      `/api/v1/client/dashboard/estate/getRequestList?page=1&limit=5`,
      `/api/v1/client/dashboard/estate/getRequest?requestId=${uuid}`,
      `/api/v1/estateRequest/get?requestId=${uuid}`,
      `/api/v1/crm/estateRequest/get?requestId=${uuid}`,
      `/api/v1/crm/getEstateRequest?requestId=${uuid}`,
      `/api/v1/crm/request/get?requestId=${uuid}`,
      `/api/v1/note/getList?page=1&limit=10`,
      `/api/v1/crm/note/getList?page=1&limit=10`,
    ];
    for (const p of paths) {
      const r = await call(dept.apiBase, p, bearer);
      const short = r.text.slice(0, 130).replace(/\n/g, " ");
      const phones = r.text.match(/09\d{9}/g);
      log(`${p.split("?")[0]}${p.includes("?") ? "?" : ""} → ${r.status}${phones ? ` · موبایل‌ها: ${[...new Set(phones)].slice(0, 3).join(",")}` : ""} · ${short}`);
      await new Promise((res) => setTimeout(res, 1100));
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-dashboard-family.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-dashboard-family.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
