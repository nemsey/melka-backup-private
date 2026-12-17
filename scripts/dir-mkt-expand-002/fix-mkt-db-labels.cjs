// گام چهارم — هماهنگی برچسب‌های بازگردانی‌شده MKT با اختصار (نمایش در M4/تنظیمات)
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
async function main() {
  // ۱) businessTitle/branchTitle کارشناسان MKT
  const b = await db.expertProfile.updateMany({
    where: { tenantId: 'melketun', businessTitle: 'ملکتون' },
    data: { businessTitle: 'MKT' },
  });
  const r = await db.expertProfile.updateMany({
    where: { tenantId: 'melketun', branchTitle: { contains: 'ملکتون' } },
    data: { branchTitle: 'MKT (بدون فعالیت ثبت‌شده)' },
  });
  const role = await db.expertProfile.updateMany({
    where: { tenantId: 'melketun', roleTitle: { contains: 'ملکتون' } },
    data: { roleTitle: 'مشاور املاک MKT' },
  });
  console.log(`businessTitle=${b.count} · branchTitle=${r.count} · roleTitle=${role.count}`);
  // ۲) پیام بازگردانی در SyncJobState — بدون نام فارسی
  const jobs = await db.syncJobState.findMany({ where: { jobId: { in: ['dept-melketun', 'dept-disc-melketun'] } } });
  for (const j of jobs) {
    if (!j.detailJson) continue;
    let d;
    try { d = JSON.parse(j.detailJson); } catch { continue; }
    const fix = (s) => typeof s === 'string' ? s.replace(/ملکتون/g, 'MKT') : s;
    if (d.stats) { d.stats.detail = fix(d.stats.detail); d.stats.detail = fix(d.stats.detail); }
    if (typeof d.note === 'string') d.note = fix(d.note);
    await db.syncJobState.update({ where: { jobId: j.jobId }, data: { detailJson: JSON.stringify(d) } });
    console.log(`${j.jobId}: پیام با اختصار MKT به‌روز شد`);
  }
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
