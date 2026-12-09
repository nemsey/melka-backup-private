# ماتریس انطباق قانون اساسی ۲.۱ (ADV-MELKA-CONSTITUTION-2.1)

> تاریخ حسابرسی: 2026-12-09T00:40:00Z · موتور راستی‌آزمایی: `scripts/constitution-2.1-audit.py` (قانون ۱۶)
> شمارش‌های مقدس زنده (منبع حقیقت): آگهی 29464 · درخواست 26533 · معاملات 870 · کارشناسان 322

| # | قانون | وضعیت | شاهد دیجیتال |
|---|---|---|---|
| 1 | قانون ضد-شکنندگی داده (UNION + گارد مقدس) | سبز — منطبق | `resurrect-ultimate.sh:26 | scripts/recovery/sacred-data-guard.ts` |
| 2 | قانون حقیقت مطلق (COUNT(*) منبع یگانه) | سبز — منطبق | `db/custom.db COUNT(*): PropertyRecord=29464 · RequestRecord=26533 · TransactionRecord=870 · ExpertRecord=322 | src/app/api/crm/arm-catalog/listings/route.ts:115` |
| 3 | قانون تفکیک مقدس هویت (جدول‌های مستقل) | سبز — منطبق | `prisma/schema.prisma: model User@L1175 · model ExpertProfile@L1093 · model RequestRecord@L1356 · model CustomerRecord@L706 · model PersonnelAccess@L1157` |
| 4 | قانون تغییرپذیری مبدا (کاشی تغییرات) | سبز — منطبق | `src/lib/changes/executor.ts:30` |
| 5 | قانون صفر-اعتماد به خودکارسازی (Propose→Approve) | سبز — منطبق | `db: GovernanceCheckRecord + RepairProposalRecord (پیشنهاد→تایید) | src/lib/changes/executor.ts:55` |
| 6 | قانون شفافیت و توضیح‌پذیری | سبز — منطبق | `src/lib/logger/index.ts + src/lib/services/self-diagnosis-service.ts:133` |
| 7 | قانون تقویت یادگیری (Regression Tests) | سبز — منطبق | `tests/: 171 فایل · گارد تازهٔ ۲.۱: tests/constitution-2.1-sync.test.ts (۲۲ تست — قانون ۱۹/۲۰/ترمیم P-۱)` |
| 8 | قانون صفر-هزینه و استقلال ابزاری | سبز — منطبق | `package.json: 93 خط · وابستگی پولی یافت‌شده: صفر (SQLite+Prisma متن‌باز)` |
| 9 | قانون صفر-قطعی (Socket-Master + Blue/Green) | سبز — منطبق | `scripts/pn054/socket-master.py:83 | scripts/heal-deploy.sh:79` |
| 10 | قانون قلاب طلایی و خود-ترمیمی (<۶۰ث — ترمیم P-۱) | سبز — منطبق | `resurrect-ultimate.sh (UNION موازی) | merge_union.py: busy_timeout=300000 | boot-recovery.sh: prefetch repo.tar | log@2026-12-08` |
| 11 | قانون مدیریت خطای انسانی-شبکه‌ای (Offline Queue) | سبز — منطبق | `db: RelayQueue + RelayDevice | src/lib/relay/health.ts` |
| 12 | قانون اولویت‌بندی آبشاری (LCPP P0→P1) | سبز — منطبق | `src/lib/melk-api/sync-stage.ts:19` |
| 13 | قانون حالت مخفی‌کاری (رفتار انسانی) | سبز — منطبق | `src/lib/melk-api/relay.ts:577` |
| 14 | قانون حداقل‌سازی منابع (ایندکس+فشرده‌سازی+Select) | سبز — منطبق | `ایندکس‌ها: PropertyRecord=17 · RequestRecord=17 | PRAGMA synchronous=2 · journal=wal | src/lib/db-optimize.ts:34` |
| 15 | قانون تغییرناپذیری لاگ‌ها (زنجیره هش — ترمیم P-۲) | سبز — منطبق | `src/lib/request/customer-log-journal.ts:38 | db: AuditLog | tests/constitution-2.1-sync.test.ts:246` |
| 16 | قانون شاهد قبل از ادعا (SHA256+JSON) | سبز — منطبق | `download/**/SHA256SUMS: 39 فایل | src/lib/services/self-diagnosis-service.ts:136` |
| 17 | قانون بقای اسناد (گیت‌هاب + repo.tar) | سبز — منطبق | `remotes: melka-backup, origin | /home/sync/repo.tar: 2509MB @2026-12-09 | status: ## main` |
| 18 | قانون انسان‌محوری نهایی (مالک در راس) | سبز — منطبق | `src/lib/services/master-auth.ts + src/lib/services/governance-service.ts:198` |
| 19 | قانون حاکمیت اراده کارشناس (برنده در تصادم) | سبز — منطبق | `src/core/repositories/prisma/base.ts:120 | src/core/repositories/prisma/property.repository.ts:171 | src/lib/melk-api/arm-catalog.ts:198 | db: fieldChanges/lastSyncedAt/lastModified* در PropertyRecord+RequestRecord | src/app/api/changes/route.ts:30 | UI: ChangesPage پنل قانون ۱۹` |
| 20 | قانون زنجیره شواهد تغییرناپذیر (Hash-Chain) | سبز — منطبق | `src/lib/request/customer-log-journal.ts:115 | tests/constitution-2.1-sync.test.ts:246` |

## اجرای سه دستور DIR-CONSTITUTION-2.1-SYNC (بخش ۲ حکم)

- **دستور ۱ (قانون ۱۹):** دروازهٔ «برنده در تصادم» در `runBulkUpsert` — `updated_at` مبدا در برابر `lastSyncedAt` ملکا؛ null رد (شرط ۱) · بازنویسی معتبر (شرط ۲) · ثبت `fieldChanges` با source=`expert_update`/confidence=1.0 + فید و پنل کاشی «تغییرات» (شرط ۳).
- **دستور ۲ (قانون ۲۰):** `prevHash` + `hash = SHA256(محتوا + prevHash)` در هر خط ژورنال «ثبت»؛ گارد تست دستکاری → شکست زنجیره.
- **دستور ۳ (ترمیم P-۱):** UNION موازی با Process های `&` + `wait` · `busy_timeout=300000` در merge_union.py · پیش‌دریافت repo.tar در boot-recovery.sh.

## جمع‌بندی

**20 قانون سبز · 0 قانون ناقص (با پیشنهاد) · 0 شکست — از 20 قانون.**
هیچ خط قرمزی (WAL · synchronous=FULL · ساختار ۹ کاشی) نقض نشده است.
