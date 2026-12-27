/**
 * شناخت فراژرف ASH — وضعیت خزانه، دادهٔ موجود M1/M2، دیده‌بان مبدأ
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  // ۱) خزانهٔ سشن ASH
  const sess = await db.departmentSession.findUnique({ where: { department: "ashyaneh" } });
  console.log(`[ASH] DepartmentSession: ${sess ? `موجود (via=${sess.via} · obtained=${sess.obtainedAt.toISOString()} · expires=${sess.expiresAt.toISOString()} · payloadLen=${sess.payloadEnc?.length ?? 0})` : "غایب"}`);

  // ۲) JobState های ASH
  const jobs = await db.syncJobState.findMany({
    where: { OR: [{ jobId: { contains: "ash" } }, { jobId: { contains: "Ash" } }] },
    select: { jobId: true, status: true, updatedAt: true },
  });
  for (const j of jobs) {
    console.log(`[ASH] JobState ${j.jobId}: ${j.status} (${j.updatedAt?.toISOString()})`);
  }
  const watchJob = await db.syncJobState.findMany({
    where: { jobId: { contains: "ash-origin-watch" } },
    orderBy: { updatedAt: "desc" },
    take: 3,
  });
  for (const w of watchJob) {
    const d = w as unknown as { detail?: string | null };
    console.log(`[ASH] origin-watch detail: ${(d.detail || "").slice(0, 300)}`);
  }

  // ۳) دادهٔ موجود M1 ASH
  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh" },
    select: { id: true, propertyCode: true, title: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, address: true, detailsJson: true, rawSourceVersion: true, publicUrl: true, syncStage: true, ownerName: true },
    take: 6000,
  });
  console.log(`\n[ASH] M1 کل=${m1.length}`);
  console.log(`[ASH] M1 rawOwnerName=${m1.filter((r) => (r.rawOwnerName || "").trim()).length} · rawOwnerMobile=${m1.filter((r) => (r.rawOwnerMobile || "").trim()).length} · ownerMobile=${m1.filter((r) => (r.ownerMobile || "").trim()).length}`);
  console.log(`[ASH] M1 address=${m1.filter((r) => (r.address || "").trim()).length} · publicUrl=${m1.filter((r) => (r.publicUrl || "").trim()).length}`);
  const srcVer = new Map<string, number>();
  for (const r of m1) srcVer.set(r.rawSourceVersion || "(null)", (srcVer.get(r.rawSourceVersion || "(null)") || 0) + 1);
  console.log(`[ASH] M1 rawSourceVersion: ${JSON.stringify(Object.fromEntries(srcVer))}`);

  // ۴) نمونه detailsJson — چه کلیدهایی دارد؟
  const keyStats = new Map<string, number>();
  for (const r of m1) {
    if (!r.detailsJson) continue;
    try {
      const d = JSON.parse(r.detailsJson) as Record<string, unknown>;
      for (const k of Object.keys(d)) keyStats.set(k, (keyStats.get(k) || 0) + 1);
    } catch { /* skip */ }
  }
  console.log(`\n[ASH] M1 detailsJson کلیدها (رایج):`);
  const sortedKeys = [...keyStats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  for (const [k, c] of sortedKeys) console.log(`   ${c}\t${k}`);

  // ۵) نمونهٔ کامل دو رکورد
  const sample = m1.filter((r) => r.detailsJson).slice(0, 2);
  for (const s of sample) {
    console.log(`\n--- نمونه ${s.propertyCode}:`);
    console.log((s.detailsJson || "").slice(0, 700));
  }

  // ۶) کارشناسان ASH (ExpertProfile=62)
  const ep = await db.expertProfile.findMany({ where: { tenantId: "ashyaneh" }, select: { fullName: true, mobile: true, businessTitle: true, rawRegistryJson: true } });
  console.log(`\n[ASH] ExpertProfile=${ep.length}`);
  for (const e of ep.slice(0, 5)) console.log(`   ${e.fullName} · ${e.mobile} · ${e.businessTitle}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
