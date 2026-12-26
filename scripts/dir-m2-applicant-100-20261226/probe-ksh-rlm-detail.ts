#!/usr/bin/env bun
/**
 * probe-ksh-rlm-detail.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۱
 * ---------------------------------------------------------------------------
 * «گام دوم/کشف طلایی KSH» — چرا موبایل متقاضی = ۰ ؟
 * شاهد زندهٔ قبلی: clientEstateRequest/get → estateRequest.user = متقاضی (نام+موبایل)
 * اما اجرای طلایی KSH: named=1293 · mobile=0 — یعنی user.phoneNumber در پاسخ نیست
 * یا جای دیگری است. این پروب کل پاسخ خام را برای چند درخواست KSH/RLM dump می‌کند
 * تا مکان واقعی موبایل متقاضی (یا نبودش در این نقش) مستند شود.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const OUT: string[] = [];
function log(s = "") { console.log(s); OUT.push(s); }

async function getJson(url: string, bearer: string, timeoutMs = 20000, tries = 4): Promise<{ status: number; body: unknown; text: string }> {
  let last: { status: number; body: unknown; text: string } = { status: 0, body: null, text: "" };
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json", Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      const text = await res.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* خام */ }
      return { status: res.status, body, text };
    } catch (e) {
      last = { status: 0, body: null, text: e instanceof Error ? e.message.slice(0, 80) : "network" };
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return last;
}

function summarize(value: unknown, depth = 0, maxDepth = 4): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value.length > 90 ? value.slice(0, 90) + "…" : value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return `[${value.length}× ${summarize(value[0], depth + 1, maxDepth)}]`;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (depth >= maxDepth) return `{${keys.length} کلید}`;
    return "{ " + keys.map((k) => `${k}: ${summarize(obj[k], depth + 1, maxDepth)}`).join(", ") + " }";
  }
  return String(value);
}

async function main() {
  const { refreshVaultSessionTokens } = await import("../../src/lib/integrations/jahat/owner-discovery");
  const { getJahatDepartment } = await import("../../src/lib/integrations/jahat/departments");

  for (const deptKey of ["kalanshahr", "royalmelk"] as const) {
    const dept = getJahatDepartment(deptKey);
    if (!dept) continue;
    log(`\n═══════ ${dept.fa} (${deptKey}) ═══════`);
    const rotated = await refreshVaultSessionTokens(db, deptKey).catch((e) => null);
    if (!rotated?.accessToken) { log("چرخش توکن خزانه ناموفق"); continue; }
    log(`توکن خزانه تازه (انقضا ${new Date(rotated.expiresAt).toISOString()})`);

    // چند درخواست نمونه (خودِ دیتابیس)
    const rows = await db.requestRecord.findMany({
      where: { source: deptKey },
      select: { requestCode: true, customerName: true, customerMobile: true, actorName: true },
      take: 3,
      orderBy: { createdAt: "desc" },
    });
    for (const row of rows) {
      const uuid = row.requestCode.slice(dept.codePrefix.length);
      log(`\n── درخواست ${row.requestCode} · متقاضی=${row.customerName ?? "—"} · موبایل=${row.customerMobile ?? "—"} · کارشناس=${row.actorName ?? "—"}`);
      const r = await getJson(`${dept.apiBase}/api/v1/clientEstateRequest/get?requestId=${uuid}`, rotated.accessToken);
      log(`GET clientEstateRequest/get → HTTP ${r.status}`);
      log(summarize(r.body, 0, 6).slice(0, 2400));
      await new Promise((res) => setTimeout(res, 1100));

      if (r.status === 200) {
        // مقصدهای فرعی: user.id اگر هست → user/get
        const env = r.body as { data?: { requestResult?: { estateRequest?: Record<string, unknown> } } } | null;
        const er = env?.data?.requestResult?.estateRequest as Record<string, unknown> | undefined;
        const user = er?.user as Record<string, unknown> | undefined;
        const userId = user && typeof user.id === "string" ? user.id : null;
        if (userId) {
          for (const path of [`/api/v1/user/get?userId=${userId}`, `/api/v1/user/${userId}`]) {
            const u = await getJson(`${dept.apiBase}${path}`, rotated.accessToken);
            log(`GET ${path} → HTTP ${u.status}: ${summarize(u.body, 0, 3).slice(0, 400)}`);
            await new Promise((res) => setTimeout(res, 1100));
          }
        }
        // اگر userCode در بلوک user هست (شاهد RLM) — مسیرهای کاندید
        const userCode = user && typeof user.userCode === "string" ? user.userCode : null;
        if (userCode) {
          const c = await getJson(`${dept.apiBase}/api/v1/crm/getCustomer?customerCode=${userCode}`, rotated.accessToken);
          log(`GET crm/getCustomer?customerCode → HTTP ${c.status}: ${summarize(c.body, 0, 3).slice(0, 400)}`);
          await new Promise((res) => setTimeout(res, 1100));
        }
      }
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-ksh-rlm-detail.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-ksh-rlm-detail.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
