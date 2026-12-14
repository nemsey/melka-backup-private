/**
 * DIR-DEPT-OWNER-DEEP-001 — پروب وضعیت کشف دپارتمان‌ها (KSH/RLM/AZM)
 * شامل: خزانهٔ سشن مادر، وضعیت کشف، شمارش مالک/متقاضی، واکشی نمونه رکوردها
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("═══ 1) SyncJobState — کشف (dept-disc-*) و سینک (dept-*) ═══");
  const jobs = await db.syncJobState.findMany({
    where: { OR: [{ jobId: { startsWith: "dept-disc-" } }, { jobId: { startsWith: "dept-" } }] },
    orderBy: { updatedAt: "desc" },
  });
  for (const j of jobs) {
    console.log(`\n▶ ${j.jobId} · status=${j.status} · updatedAt=${j.updatedAt?.toISOString()}`);
    const d = j.detail as Record<string, unknown> | null;
    if (d) console.log(JSON.stringify(d).slice(0, 600));
  }

  console.log("\n═══ 2) خزانهٔ سشن مادر (DepartmentSession) ═══");
  const sessions = await db.departmentSession.findMany({ select: { id: true, updatedAt: true } });
  for (const s of sessions) {
    console.log(`▶ ${s.id} · updatedAt=${s.updatedAt?.toISOString()}`);
  }
  if (sessions.length === 0) console.log("(خالی)");

  console.log("\n═══ 3) شمارش M1 آگهی + مالک ثبت‌شده (به تفکیک tenant) ═══");
  const propByTenant = await db.propertyRecord.groupBy({ by: ["tenantId"], _count: { _all: true } });
  const ownerByTenant = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    where: { rawOwnerName: { not: null } },
    _count: { _all: true },
  });
  const ownerMobileByTenant = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    where: { rawOwnerMobile: { not: null } },
    _count: { _all: true },
  });
  const ownerMap = new Map(ownerByTenant.map((g) => [g.tenantId ?? "-", g._count._all]));
  const ownerMobileMap = new Map(ownerMobileByTenant.map((g) => [g.tenantId ?? "-", g._count._all]));
  for (const g of propByTenant) {
    console.log(
      `▶ tenant=${g.tenantId ?? "-"} · آگهی=${g._count._all} · rawOwnerName پر=${ownerMap.get(g.tenantId ?? "-") ?? 0} · rawOwnerMobile پر=${ownerMobileMap.get(g.tenantId ?? "-") ?? 0}`,
    );
  }

  console.log("\n═══ 4) شمارش M2 درخواست + متقاضی ثبت‌شده (به تفکیک tenant) ═══");
  const reqByTenant = await db.requestRecord.groupBy({ by: ["tenantId"], _count: { _all: true } });
  const custByTenant = await db.requestRecord.groupBy({
    by: ["tenantId"],
    where: { customerName: { not: null } },
    _count: { _all: true },
  });
  const custMap = new Map(custByTenant.map((g) => [g.tenantId ?? "-", g._count._all]));
  for (const g of reqByTenant) {
    console.log(`▶ tenant=${g.tenantId ?? "-"} · درخواست=${g._count._all} · customerName پر=${custMap.get(g.tenantId ?? "-") ?? 0}`);
  }

  console.log("\n═══ 5) نمونهٔ ۳ آگهی هر دپارتمان جهات (ستون‌های مالک/کارشناس) ═══");
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"]) {
    const rows = await db.propertyRecord.findMany({
      where: { tenantId: key },
      select: {
        propertyCode: true, ownerName: true, ownerCode: true, ownerMobile: true,
        rawOwnerName: true, rawOwnerMobile: true, syncStage: true, publicUrl: true,
      },
      take: 3,
      orderBy: { createdAt: "desc" },
    });
    console.log(`\n▶ ${key}:`);
    for (const r of rows) {
      console.log(
        `  · ${r.propertyCode} | ownerName(کارشناس)=${r.ownerName ?? "—"} | ownerMobile=${r.ownerMobile ?? "—"} | rawOwnerName(مالک)=${r.rawOwnerName ?? "—"} | rawOwnerMobile=${r.rawOwnerMobile ?? "—"} | stage=${r.syncStage}`,
      );
    }
  }

  console.log("\n═══ 6) نمونهٔ ۳ درخواست هر دپارتمان جهات ═══");
  for (const key of ["kalanshahr", "royalmelk", "azarmelk"]) {
    const rows = await db.requestRecord.findMany({
      where: { tenantId: key },
      select: { requestCode: true, customerName: true, customerMobile: true, actorName: true, source: true },
      take: 3,
      orderBy: { createdAt: "desc" },
    });
    console.log(`\n▶ ${key}: ${rows.length} نمونه`);
    for (const r of rows) {
      console.log(
        `  · ${r.requestCode} | customer=${r.customerName ?? "—"} | mobile=${r.customerMobile ?? "—"} | actor=${r.actorName ?? "—"} | source=${r.source}`,
      );
    }
  }

  await db.$disconnect();
}

main().catch((e) => {
  console.error("خطا:", e);
  process.exit(1);
});
