#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۴-ج — سینک رسمی MKT (M2 potentials + M4 specialists)
 * با کشف این فاز: /Potentials زنده (۲۸۶ ردیف) · /contacts/potentials (۲۶) —
 * از مسیر رلهٔ گوشی مالک. خروجی: شمارش قبل/بعد M1/M2/M4 + شاهد AuditLog.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function count(tenantId: string) {
  const [m1, m1addr, m2, m2name, m2mob, m4] = await Promise.all([
    db.propertyRecord.count({ where: { tenantId } } as never),
    db.propertyRecord.count({ where: { tenantId, address: { not: null } } } as never),
    db.requestRecord.count({ where: { tenantId } } as never),
    db.requestRecord.count({ where: { tenantId, customerName: { not: null } } } as never),
    db.requestRecord.count({ where: { tenantId, customerMobile: { not: null } } } as never),
    db.expertProfile.count({ where: { tenantId } } as never),
  ]);
  return { m1, m1addr, m2, m2name, m2mob, m4 };
}

async function main() {
  console.log("═══ فاز ۴-ج — سینک رسمی MKT (از مسیر رله) ═══");
  const before = await count("melketun");
  console.log("قبل:", JSON.stringify(before));
  const { runMktSync } = await import("../../src/lib/integrations/melketun/mkt-connector");
  const stats = await runMktSync(db, { source: "manual" });
  console.log("سینک:", JSON.stringify({ state: stats.state, detail: (stats.detail ?? "").slice(0, 200), m1: stats.listingsWritten, m2: stats.requestWritten, m4: stats.expertsWritten, ms: stats.durationMs }));
  const after = await count("melketun");
  console.log("بعد:", JSON.stringify(after));
  await db.auditLog.create({
    data: {
      action: "MKT_DEEP_DISCOVERY", actor: "GLM",
      detail: `runMktSync:${stats.state}:200:${stats.requestWritten}:0 — M2 ${before.m2}→${after.m2} · نام‌دار ${before.m2name}→${after.m2name} · موبایل‌دار ${before.m2mob}→${after.m2mob} · M4 ${before.m4}→${after.m4} · ${stats.detail?.slice(0, 120) ?? ""}`,
      createdAt: new Date(),
    },
  } as never);
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
