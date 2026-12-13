# گزارش اجرای گام اول + گام دوم — قانون اساسی ۲.۲ (۱۴۰۵/۰۹/۲۳ · 2026-12-10)

## گام اول — حذف فراکامل «کشف زندهٔ موبایل مالک (DIR-OWNER-MOBILE-001)»

حذف فراکامل و فراجامع اجرا شد (فهرست کامل: `removal-manifest.json`):
موتور `owner-discovery.ts` · روت‌های API اختصاصی (crm + v1) · کارت تنظیمات · تست ۱۶گانه · اسکریپت‌های شاهد · تمام اسناد `download/DIR-OWNER-MOBILE-001/` و `download/PN-084*/` کهنه.
لایهٔ مشترک رجیستری در `owner-registry.ts` ماندگار شد؛ ردیف‌های تاریخی حسابرسی مطابق قانون ۱۵ دست‌نخورده ماندند.
شاهد صداقت پیش از حذف نجات یافت: `auth-required-witness-v1.json` + سه کاوش زندهٔ دیوار احراز (`login-probes/`).

## گام دوم — قانون اساسی ۲.۲ (تنفیذ)

`docs/CONSTITUTION-2.2.md` ثبت شد (قانون ۲۱ عین متن حکم + تعلیق‌های بخش ۲) و `AGENTS.md` §۰ به سند مافوق ۲.۲ ارتقا یافت.

## بازسازی وضعیت هدف PN-084 (این جلسه)

قطعه‌های جلسهٔ قبل که reset-guard پلتفرم به HEAD برگردانده بود بازسازی شد:
`DepartmentCredential` در هر دو اسکیمای دوقلو (SQLite + PostgreSQL) · مهاجرت اعمال‌شده روی custom.db و test.db · jobKind `owner-extraction` + JOB_IDS `dept-extract-*` · کارت خزانهٔ AES-256 (`data-department-vault-card`) + کارت Worker استخراج (`data-owner-extraction-card`) جایگزین کارت کشف · KPI ششم M1 «اطلاعات مالک (دپارتمان‌های سه‌گانه)» (گرید شش‌تایی + `ownerExtractionStats` مخزن) · مانیفست api-versioning بازتولید (قالب رسمی aliasOf+v1).

## شاهد صادقانهٔ زندهٔ Worker (قانون ۱۶)

اجرای تازهٔ `bun run scripts/run-department-extraction.ts` (2026-12-10T14:42Z):
هر سه دپارتمان `ran:false · reason:auth_required` — صفر جعل، صفر رکورد — خزانه و env تهی‌اند؛
ردیف‌های `dept-extract-*` (jobKind=owner-extraction, status=idle, detail.stage=login) در custom.db ثبت شدند.
مسیر عملیاتی فعال‌سازی عین بخش ۲-۲ قانون اساسی: اعتبارنامهٔ واقعی مالک در خزانه → Worker خودکار (تعلیق قانون ۵ در قلمرو ملکا) → KPI از صفرِ واقعی به شمارِ واقعی.

## دکتر دیتابیس (تزئینی — test.db)

ایندکس `sqlite_autoindex_SyncJobState_1` ناقص + ردیف تکراری jobId (میراث WAL معلق جلسهٔ قبل) —
درمان: چک‌پوینت WAL + حذف تکراری (۱۲→۱۱) + REINDEX کامل → `quick_check = ok` (شاهد: `scripts/pn084/heal-test-db.ts`).

## راستی‌آزمایی

`tsc --noEmit` صفر خطا · dir-owner-extract-supreme-001 = **۱۹/۱۹** · کل مجموعه = **۳۶۲۴+ pass / ≤۵ شکست محیطی مستند** (در اجرای ایزوله همه سبز — الگوی پایهٔ جلسات) · بیلد production سبز.
