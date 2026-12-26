#!/usr/bin/env bun
/**
 * probe-ksh-crm-work-surface.ts — DIR-M2-APPLICANT-100-20261226 · پروب ۵
 * ---------------------------------------------------------------------------
 * سطح کاری CRM پنل (که XHR شاهد داشت): agenda/tasks/notifications —
 * این سطح برای «فعالیت‌ها» مشاوران است و ممکن است هویت مشتری+موبایل حمل کند.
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
  const { writeFileSync } = await import("node:fs");
  const deptKey = "kalanshahr";
  const dept = getJahatDepartment(deptKey)!;
  const rotated = await refreshVaultSessionTokens(db, deptKey).catch(() => null);
  if (!rotated?.accessToken) { log("چرخش توکن ناموفق"); return; }
  const bearer = rotated.accessToken;

  const probes: Array<[string, string]> = [
    ["agenda-3m", "/api/v1/crm/getAllAgenda?from=2026-09-26T00:00:00.000%2B03:30&to=2026-12-26T23:59:59.999%2B03:30"],
    ["undated-tasks", "/api/v1/crm/undatedTasks?"],
    ["next-work", "/api/v1/crm/nextWork?"],
    ["notifications", "/api/v1/notifications?page=1&limit=50"],
    ["notes-all", "/api/v1/note/getList?page=1&limit=50"],
    ["guide-me", "/api/v1/guide/me"],
    ["crm-tasks", "/api/v1/crm/task/getList?page=1&limit=10"],
    ["crm-activities", "/api/v1/crm/activity/getList?page=1&limit=10"],
  ];
  for (const [label, path] of probes) {
    const r = await call(dept.apiBase, path, bearer);
    const phones = r.text.match(/09\d{9}/g);
    const uniq = phones ? [...new Set(phones)] : [];
    log(`\n── ${label} → HTTP ${r.status} · len=${r.text.length}${uniq.length ? ` · موبایل‌ها(${uniq.length}): ${uniq.slice(0, 8).join(",")}` : ""}`);
    if (r.status === 200) {
      writeFileSync(`/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/ksh-${label}.json`, JSON.stringify(r.json, null, 1), "utf8");
      log(`   نمونه: ${r.text.slice(0, 260).replace(/\n/g, " ")}`);
    }
    await new Promise((res) => setTimeout(res, 1100));
  }
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-crm-work-surface.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
}
main().catch(async (e) => {
  log(`خطا: ${e instanceof Error ? e.stack : String(e)}`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync("/home/z/my-project/scripts/dir-m2-applicant-100-20261226/out/probe-crm-work-surface.log", OUT.join("\n"), "utf8");
  await db.$disconnect();
  process.exit(1);
});
