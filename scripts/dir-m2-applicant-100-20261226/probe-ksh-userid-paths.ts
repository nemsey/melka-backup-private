#!/usr/bin/env bun
/**
 * probe-ksh-userid-paths.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۲
 * ---------------------------------------------------------------------------
 * detail زنده نشان داد estateRequest فقط «userId» دارد (نه بلوک user).
 * این پروب: (۱) پاسخ کامل خام یک درخواست را dump می‌کند تا اگر جایی موبایل هست
 * پیدا شود؛ (۲) کاندیدهای resolve شدن userId → {نام، موبایل} را می‌آزماید.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function call(base: string, path: string, bearer: string, method = "GET", body?: unknown): Promise<{ status: number; json: unknown; text: string }> {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${bearer}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000),
        cache: "no-store",
      });
      const text = await res.text();
      let json: unknown = null;
      try { json = JSON.parse(text); } catch { /* خام */ }
      return { status: res.status, json, text };
    } catch (e) {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return { status: 0, json: null, text: "network" };
}

async function main() {
  const { refreshVaultSessionTokens } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const { getJahatDepartment } = await import("../../src/lib/integrations/jahat/departments");
  const { writeFileSync } = await import("node:fs");

  const deptKey = "kalanshahr";
  const dept = getJahatDepartment(deptKey)!;
  const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
  if (!rotated?.accessToken) { log("چرخش توکن ناموفق"); return; }
  const bearer = rotated.accessToken;

  // یک درخواست شاخص
  const row = await db.requestRecord.findFirst({
    where: { source: deptKey },
    orderBy: { createdAt: "desc" },
    select: { requestCode: true, customerName: true },
  });
  if (!row) { log("رکورد نیست"); return; }
  const uuid = row.requestCode.slice(dept.codePrefix.length);
  log(`درخواست نمونه: ${row.requestCode} · متقاضی=${row.customerName}`);

  // ۱) پاسخ کامل خام
  const detail = await call(dept.apiBase, `/api/v1/clientEstateRequest/get?requestId=${uuid}`, bearer);
  log(`\n== clientEstateRequest/get کامل → HTTP ${detail.status} ==`);
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/ksh-detail-full.json", JSON.stringify(detail.json, null, 2), "utf8");
  // کلیدهای سطح ۱ و ۲
  const env = detail.json as Record<string, unknown> | null;
  const data = env?.data as Record<string, unknown> | undefined;
  const rr = data?.requestResult as Record<string, unknown> | undefined;
  log(`سطح‌ها: env=${Object.keys(env ?? {}).join(",")} · data=${Object.keys(data ?? {}).join(",")} · requestResult=${Object.keys(rr ?? {}).join(",")}`);
  const er = rr?.estateRequest as Record<string, unknown> | undefined;
  if (er) {
    log(`estateRequest کلیدها (${Object.keys(er).length}): ${Object.keys(er).join(", ")}`);
    const userId = typeof er.userId === "string" ? er.userId : null;
    log(`userId = ${userId}`);
    // هر جا رشته‌ای شبیه موبایل است؟
    const text = JSON.stringify(er);
    const phones = text.match(/09\d{9}/g);
    log(`موبایل‌های داخل estateRequest: ${phones ? [...new Set(phones)].join(",") : "هیچ"}`);

    if (userId) {
      // ۲) کاندیدهای resolve
      const paths: Array<[string, string]> = [
        ["user/get", `/api/v1/user/get?userId=${userId}`],
        ["crm/user", `/api/v1/crm/user/${userId}`],
        ["crm/user-get", `/api/v1/crm/getUser?userId=${userId}`],
        ["user-info", `/api/v1/user/info?userId=${userId}`],
        ["users/get", `/api/v1/users/get?userId=${userId}`],
        ["client-user", `/api/v1/client/user/get?userId=${userId}`],
        ["crm-getCustomer-userId", `/api/v1/crm/getCustomer?userId=${userId}`],
        ["crm-getRelatedUser", `/api/v1/crm/getRelatedUser?userId=${userId}`],
      ];
      for (const [label, path] of paths) {
        const r = await call(dept.apiBase, path, bearer);
        const short = typeof r.text === "string" ? r.text.slice(0, 160).replace(/\n/g, " ") : "";
        log(`${label} → HTTP ${r.status} · ${short}`);
        await new Promise((res) => setTimeout(res, 1100));
      }
    }
  }

  // ۳) ردیف کامل getRelatedCustomers (شاید user داخلش با موبایل باشد)
  const estate = await db.propertyRecord.findFirst({
    where: { tenantId: "kalanshahr", detailsJson: { contains: "estateUuid (authed)" } },
    select: { detailsJson: true, propertyCode: true },
  });
  if (estate) {
    const m = estate.detailsJson?.match(/"label":"estateUuid \(authed\)","value":"([0-9a-f-]{36})"/);
    if (m) {
      log(`\n== getRelatedCustomers برای ${estate.propertyCode} (uuid=${m[1]}) ==`);
      const r = await call(dept.apiBase, `/api/v1/crm/getRelatedCustomers?estateId=${m[1]}&page=1&limit=5`, bearer);
      log(`HTTP ${r.status}`);
      writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/ksh-related-customers.json", JSON.stringify(r.json, null, 2), "utf8");
      const t = JSON.stringify(r.json ?? {});
      const phones = t.match(/09\d{9}/g);
      log(`موبایل‌های داخل پاسخ: ${phones ? [...new Set(phones)].join(",") : "هیچ"}`);
      log(`نمونه (۶۰۰ حرف): ${t.slice(0, 600)}`);
    }
  }

  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-ksh-userid-paths.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-ksh-userid-paths.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
