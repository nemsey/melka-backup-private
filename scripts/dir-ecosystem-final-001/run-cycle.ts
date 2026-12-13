/**
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR — شاهد اجرای زندهٔ «چرخهٔ دینامیک ارکستراتور»
 * روی پایگاه دادهٔ تولید (دستور دوم + دستور سوم حکم شورا):
 *   ۱) رجیستری دینامیک: DepartmentRegistry (findMany isActive) — گره‌های اکوسیستم
 *   ۲) گرهٔ ملک تبریز: واکشی سشن مادر از زنجیرهٔ توکن ARM مالک (نشست‌ها/خزانه/
 *      تمدید) → خزانهٔ DepartmentSession (AES-256-GCM)
 *   ۳) تزریق سشن مادر به Context مرورگر (arm.melketabriz.ir) + شکار REST
 *      (مالکین M1 · متقاضیان M2 · پرسنل PM) — با توکن واقعی مالک
 *   ۴) صداقت (قانون ۱۶): مراحل جهات بدون اعتبارنامه env = auth_required صادقانه
 * خروجی: download/DIR-ECOSYSTEM-FINAL-ORCHESTRATOR-001/orchestrator-cycle.json
 *
 * اجرا: bun scripts/dir-ecosystem-final-001/run-cycle.ts
 */

/* eslint-disable no-console */
import { writeFileSync } from "node:fs";

const OUT = "/home/z/my-project/download/DIR-ECOSYSTEM-FINAL-ORCHESTRATOR-001";
const report: Record<string, unknown> = {
  ranAt: new Date().toISOString(),
  directive: "DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور دوم: حلقهٔ رجیستری دینامیک + دستور سوم: واکشی سشن و شکار دادهٔ ملک تبریز)",
  database: "production custom.db (تک‌اتصال singleton — عین Worker)",
};

async function main() {
  const { db } = await import("/home/z/my-project/src/lib/db.ts");
  const prisma = db as unknown as import("@prisma/client").PrismaClient;

  // ── ۱) رجیستری دینامیک: بذر خودکار + فعال‌ها (عین فرمان حکم) ──
  const { ensureRegistrySeeded, readActiveDepartments } = await import(
    "/home/z/my-project/src/lib/integrations/jahat/orchestrator.ts"
  );
  const seeded = await ensureRegistrySeeded(prisma);
  const activeDepartments = await readActiveDepartments(prisma);
  report.registry = { seeded, activeDepartments };

  // ── شمارش پیش (قانون ۴ — دادهٔ مقدس؛ گواه صادقانهٔ پیش/پس) ──
  const before = {
    tabrizListings: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizOwnersNamed: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz", rawOwnerName: { not: null } } }),
    tabrizOwnerMobiles: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz", rawOwnerMobile: { not: null } } }),
    tabrizRequests: await prisma.requestRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizRequestMobiles: await prisma.requestRecord.count({ where: { tenantId: "melk-tabriz", customerMobile: { not: null } } }),
    expertRecords: await prisma.expertRecord.count(),
    departmentSessions: await prisma.departmentSession.findMany({ select: { department: true, via: true } }),
  };
  report.before = before;

  // ── ۲+۳) چرخهٔ دینامیک ارکستراتور — اجرای واقعی روی DB تولید ──
  const { runDepartmentsDiscoveryCycle } = await import(
    "/home/z/my-project/src/lib/integrations/jahat/orchestrator.ts"
  );
  const t0 = Date.now();
  const stages = await runDepartmentsDiscoveryCycle(prisma, { source: "manual", force: true });
  report.cycle = { durationMs: Date.now() - t0, stages };

  // ── گواه خزانهٔ سشن مادر ملک تبریز پس از چرخه ──
  const tabrizSessionRow = await prisma.departmentSession.findUnique({ where: { department: "tabriz" } });
  report.motherSessionVault = tabrizSessionRow
    ? {
        present: true,
        via: tabrizSessionRow.via,
        obtainedAt: tabrizSessionRow.obtainedAt?.toISOString(),
        expiresAt: tabrizSessionRow.expiresAt?.toISOString(),
        // در حد فاصله: بار خزانه رمز است (هیچ توکن/کوکی متنی در خروجی نیست — قانون راز)
        payloadEncPreview: `${tabrizSessionRow.payloadEnc.slice(0, 12)}…`,
      }
    : { present: false };

  // ── شمارش پس ──
  const after = {
    tabrizListings: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizOwnersNamed: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz", rawOwnerName: { not: null } } }),
    tabrizOwnerMobiles: await prisma.propertyRecord.count({ where: { tenantId: "melk-tabriz", rawOwnerMobile: { not: null } } }),
    tabrizRequests: await prisma.requestRecord.count({ where: { tenantId: "melk-tabriz" } }),
    tabrizRequestMobiles: await prisma.requestRecord.count({ where: { tenantId: "melk-tabriz", customerMobile: { not: null } } }),
    expertRecords: await prisma.expertRecord.count(),
  };
  report.after = after;
  report.delta = {
    ownersNamed: after.tabrizOwnersNamed - before.tabrizOwnersNamed,
    ownerMobiles: after.tabrizOwnerMobiles - before.tabrizOwnerMobiles,
    requestMobiles: after.tabrizRequestMobiles - before.tabrizRequestMobiles,
    expertRecords: after.expertRecords - before.expertRecords,
  };

  // وضعیت کشف گرهٔ ملک تبریز در کارت تنظیمات (نمای وضعیت)
  const { readJahatDiscoveryStatus } = await import(
    "/home/z/my-project/src/lib/integrations/jahat/owner-discovery.ts"
  );
  const discoveryViews = await readJahatDiscoveryStatus(prisma);
  report.discoveryStatusViews = discoveryViews.map((v) => ({
    key: v.key,
    state: v.state,
    hasMotherSession: v.hasMotherSession,
    motherSessionVia: v.motherSessionVia,
    ownerComplete: v.ownerComplete,
    customerComplete: v.customerComplete,
  }));

  writeFileSync(`${OUT}/orchestrator-cycle.json`, JSON.stringify(report, null, 2));
  console.log("[DIR-ECOSYSTEM-FINAL] چرخهٔ ارکستراتور اجرا شد — شاهد:", `${OUT}/orchestrator-cycle.json`);
  console.log(JSON.stringify({ registry: report.registry, cycleStages: (stages as Array<Record<string, unknown>>).map((s) => ({ dept: s.department, ran: s.ran, state: s.state, endpoint: s.endpoint, detail: s.detail })) }, null, 2));

  await prisma.$disconnect?.();
}

main().catch((err) => {
  console.error("[DIR-ECOSYSTEM-FINAL] شکست چرخه:", err instanceof Error ? err.message : err);
  process.exit(1);
});
