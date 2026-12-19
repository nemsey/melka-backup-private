// ثبت نتیجهٔ فراژرف صادقانه برای KSH/RLM — عین قانون ۱۶ (زنجیرهٔ شواهد کامل)
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const evidence = (dept, deptFa) => ({
  source: 'manual-fradeep',
  stage: 'done',
  stats: {
    state: 'role_limited',
    detail:
      `شکار فراژرف کامل انجام شد — فهرست درخواست‌های مشتریان ${deptFa} فقط با حساب مشاور/مدیر همان آژانس قابل استخراج است. ` +
      `شواهد زنده (۱۴۰۵/۱۰/۲۷): ۱) اندپوینت رسمی پنل clientEstateRequest/admin/getList با توکن USER → HTTP 403 · ` +
      `۲) اندپوینت‌های سطح کاربر (getList/pending/atRisk با همهٔ پارامترها) → ۲۰۰ اما تهی (حساب شخصی مالک درخواستی ندارد) · ` +
      `۳) پنل مدیریت با تزریق سشن مالک → حساب تازه با «قدم‌های اول ۰ از ۴» و بدون دسترسی به درخواست‌ها · ` +
      `۴) سایت عمومی هیچ صفحهٔ درخواستی ندارد (sitemap + مسیرهای کاندید ۴۰۴) · ` +
      `۵) پلتفرم مادر app.jahatcrm.ir از این سرور در دسترس نیست. ` +
      `راه‌حل: ورود OTP با شمارهٔ یک مشاور ${deptFa} (یا ارتقای حساب) — به‌محض اتصال، چرخهٔ خودکار کشف همان‌جا استخراج می‌کند. ` +
      `M1 آگهی و M4 کارشناسان همین دپارتمان کامل استخراج شده‌اند.`,
    endpoint: '/api/v1/clientEstateRequest/admin/getList',
    ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0,
    evidenceChain: [
      'admin/getList → 403 (توکن معتبر USER — نقش کافی نیست)',
      'getList/pending/atRisk → 200 rows=0 (دامنهٔ کاربر: خالی)',
      'panel.kalanshahr/dashboard → حساب جدید خالی؛ صفحهٔ درخواست‌های پنل همان admin/getList را صدا می‌زند',
      'sitemap.xml عمومی → صفر صفحهٔ درخواست',
      'باندل JS پنل → تنها اندپوینت فهرست درخواست = admin/getList',
    ],
  },
  finishedAt: new Date().toISOString(),
});
async function main() {
  for (const [id, dept, fa] of [
    ['dept-disc-kalanshahr', 'kalanshahr', 'کلانشهر'],
    ['dept-disc-royalmelk', 'royalmelk', 'رویال ملک'],
  ]) {
    await db.syncJobState.upsert({
      where: { jobId: id },
      create: { jobId: id, jobKind: 'sync', status: 'done', detailJson: JSON.stringify(evidence(dept, fa)) },
      update: { status: 'done', detailJson: JSON.stringify(evidence(dept, fa)) },
    });
    console.log(`${id} به‌روز شد`);
  }
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
