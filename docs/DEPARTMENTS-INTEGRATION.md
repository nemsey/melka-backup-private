# PN-087 — دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک) — تحلیل و یکپارچه‌سازی

> دستور مالک ۱۴۰۵/۰۹/۲۱ — «سامانه‌های دپارتمان‌های املاک» (شش گام). سند تحلیل گام اول/دوم + معماری اجرا.
> شاهد سینک واقعی: `download/PN-087/sync-run-report.json` · گارد رگرسیون: `tests/pn087-departments.test.ts` (۲۶ تست).

---

## ۱. شناخت فراکامل سامانه‌ها (گام اول)

هر سه دپارتمان روی **پلتفرم «جهات» (Jahat CRM — jahatcrm.ir)** سفید-برچسب ساخته شده‌اند:

| دپارتمان | وب‌سایت | API | لهجه | همکدبیس |
|---|---|---|---|---|
| کلانشهر | kalanshahr.com | api.kalanshahr.com | v2-public | با رویال‌ملک یکسان (چانک‌های _next یکسان) |
| رویال ملک | royalmelk.com | api.royalmelk.com | v2-public | — |
| آذرملک | azarmelk.com | api.azarmelk.com | v1-client | بیلد قدیمی‌تر پلتفرم |

- شواهد: لوگوی `jahat-logo.svg` و پیوند `jahatcrm.ir` در هر سه سایت؛ هر سه Next.js (App Router)؛ API ها NestJS (پوشهٔ `{message, data, meta}`؛ «Cannot GET» = NestJS).
- ساختار سایت‌ها: `/listings` (آگهی‌های UUID-محور) · `/advisors` + `/a/{code}` (مشاوران) · `/user-panel/requests/{buy,sell}` (فرم درخواست) · وب‌لاگ/درباره.
- هر سه سامانه **متمرکز**اند (فایل+مشتری+وب‌سایت یک سیستم — عین بیان مالک)؛ ملک تبریز در مقابل غیرمتمرکز است (سامانه عمومی جدا از ARM/PM).

## ۲. قابلیت استخراج چهار فهرست (گام دوم — حکم مالک: فقط M4 نبود ⇒ ادامه)

| فهرست | قابل استخراج | مسیر | وضعیت |
|---|---|---|---|
| M1 آگهی | ✅ عمومی | `estate/search` (v2 · صفحه‌بندی ≤۴۸) · `estate/getList` (v1 · یک‌جا) | ✅ سینک شد |
| M4 کارشناسان | ✅ عمومی | `public/advisor` (v2) · `estate/get.adviser` (v1 عمق) | ✅ سینک شد |
| M2 درخواست | ❌ نیازمند اعتبارنامه | `account/*` با X-Site-Token (v2) · `getRequestList` با authorization (v1) | 🔒 رزرو (با حساب مدیر فعال می‌شود) |
| M3 معاملات | ❌ اندپوینت یافت نشد | — | 🔒 رزرو |

شمارش زندهٔ منبع (۱۴۰۵/۰۹/۲۱): کلانشهر ۶۰۹ آگهی/۲۹ مشاور · رویال‌ملک ۱۹۵/۶ · آذرملک ۲۲۱۴ (فهرست یک‌جا ~۳.۵MB).

## ۳. اندپوینت‌های استخراج (گام چهارم — نقشهٔ کامل)

**لهجهٔ v2 (کلانشهر/رویال‌ملک):**
- `GET /api/v1/public/estate/search?page=N&limit=48` → `{data[], meta:{total,page,limit,totalPages}}`
- `GET /api/v1/public/advisor` → `{data:[{firstName,lastName,phoneNumber,bio,code,avatar,files:{total,FOR_SALE,FOR_RENT,PRE_SALE,PARTICIPATION}}]}`
- `GET /api/v1/public/estate/{uuid}` · `category/list` · `property/filterable` · `category/region-tree` · `account/*` (X-Site-Token)

**لهجهٔ v1 (آذرملک):**
- `GET /api/v1/client/estate/getList` (بدون پارامتر = کل فهرست؛ `?page&limit` = برش) → `{data[]}`
- `GET /api/v1/client/estate/get?id={uuid}` → جزئیات + `adviser{phoneNumber,firstName,lastName,avatar}` + `createdAt/updatedAt`
- `client/category/getFilterList` · `admin/*` (authorization لازم) · `crm/*` (authorization لازم)

دادهٔ هر آگهی: id (UUID) · estateCode · title · metrage · buildYear · floor · roomCount · totalPrice/rahnPrice/ejarePrice/metragePrice · direction · files[] · advisers[] (v2) · category/categoryTree (زنجیرهٔ [دسته‌بندی، دستهٔ اصلی، نوع ملک، منطقه، محله] — نام‌ها فارسی عین منبع) · createdAt/updatedAt.

## ۴. معماری پیاده‌سازی (گام سوم — ادغام در M1-M4 بدون کاشی جدا)

```
src/lib/tenants.ts                     ← رجیستری چهار دپارتمان (کلید/DB/برچسب/چیپ) + helperهای فیلتر
src/lib/integrations/jahat/
  departments.ts                       ← رجیستری سه دپارتمان (API/لهجه/پیشوند/وب‌سایت)
  client.ts                            ← کلاینت HTTP (مهلت+backoff+jitter — بدون رله)
  mappers.ts                           ← نگاشت آگهی/مشاور v2 و v1 → رکورد ملکا (قانون ۱۹/۴)
  sync.ts                              ← موتور سینک (قفل update:dept:* · وضعیت dept-* · عمق موازی)
src/app/api/crm/departments/{sync,status}/route.ts (+ آینهٔ v1)
src/core/runtime/jobs.ts               ← چرخهٔ Worker (پیش‌فرض ۶ ساعت · MELK_DEPARTMENTS_SYNC=disabled)
```

- **ستون «دپارتمان»** در هر چهار فهرست (M1-M4) بعد از ستون کد/تاریخ + چیپ رنگی از `TENANT_CHIP_CLASS`.
- **فیلتر «دپارتمان»** چندانتخابی چیپی در هر چهار فهرست — خالی = فهرست ادغامی هر چهار دپارتمان (غیبت = بدون شرط tenantId).
- **کدهای دپارتمانی** پیشونددار (`KSH-1805` · `RML-494` · `AZM-7115`) — محافظت از کلیدهای unique سراسری از تصادم با کدهای عددی ARM.
- **قانون ۱۹ (برنده در تصادم):** `updatedAt` مبدا → `armUpdatedAt` → دروازهٔ `runBulkUpsert.authority` — بروزرسانی کارشناس دپارتمان = بازنویسی معتبر + ثبت `fieldChanges` با `source:"expert_update"/confidence:1.0`.
- **قانون ۴ (داده مقدس):** merge non-null؛ مالک واقعی ملک در API نیست → `rawOwnerName/rawOwnerMobile=null` (هرگز موبایل کارشناس جا زده نمی‌شود).
- **برچسب اتمی:** v2 از تولد `ALL_DONE`؛ v1 فاز A `P0_DONE` → عمق `ALL_DONE`.
- **عمق آذرملک:** دسته‌های ۴همزمان + مکث ۲۰۰ms (۲۲۱۴ رکورد ≈ ۱۰ دقیقه) — وصلهٔ غیرتهی + کارشناس + مهر `lastSyncedAt`.

## ۵. رلهٔ ترموکس (گام پنجم — بند ب: غیرلازم)

هر سه API روی اینترنت عمومی از سرور مستقیماً در دسترس‌اند (شاهد: سینک واقعی ۵۹۷ ثانیه‌ای). رلهٔ ترموکس ویژهٔ شبکهٔ خصوصی ملک تبریز است — کد نصب رله دست‌نخورده ماند.

## ۶. وضعیت اتصال (گام ششم)

- سه چراغ جدید در نوار نشانگرها: `kalanshahrApi` · `royalmelkApi` · `azarmelkApi` (پروب سبک + کش ۶۰ث — `src/lib/indicators.ts`).
- بخش «دپارتمان‌های املاک» در تنظیمات (اولین جایگاه بعد از پیکرهٔ ملک تبریز): وضعیت/شمار/آخرین سینک + دکمهٔ سینک هر دپارتمان + راهنمای M2/M3 (اعتبارنامه).

## ۷. شاهد سینک واقعی (قانون ۱۶)

`download/PN-087/sync-run-report.json` — ۱۴۰۵/۰۹/۲۱:

| دپارتمان | آگهی (M1) | کارشناس (M4) | عمق | قانون ۴ |
|---|---|---|---|---|
| کلانشهر | ۶۰۹ (۶۰۹ جدید) | ۲۹ | — | ✔ |
| رویال ملک | ۱۹۵ (۱۹۵ جدید) | ۶ | — | ✔ |
| آذرملک | ۲۲۱۴ (۲۲۱۴ جدید) | ۳۴ | ۲۲۱۴/۲۲۱۴ غنی‌شده | ✔ |
| ملک تبریز | ۲۹٬۵۱۳ دست‌نخورده | ۱۶۶ | — | ✔ پیش=پس |

## ۸. مسیر آینده M2/M3

با اعتبارنامهٔ حساب مدیر هر دپارتمان (X-Site-Token یا Bearer) از سوی مالک:
- v2: اندپوینت‌های `account/*` (شاهد: `account/` با هدر X-Site-Token در باندل JS)
- v1: `admin/estate/getRequestList` (شاهد: نیازمند authorization — ۴۰۰ بدون هدر)
موتور سینک همان است؛ فاز درخواست/معامله با `source='kalanshahr'|'royalmelk'|'azarmelk'` و `requestCode` پیشونددار اضافه می‌شود (فیلتر M2 از پیش آماده است — `SYNC_SOURCES`).

---

## ۹. DIR-M1-DEPT-001 (دستور مالک ۱۴۰۵/۰۹/۲۲ — «تغییرات در کاشی‌ها») — KPI تفکیکی + آدرس آذرملک

- **اولاً:** چهار KPI کارت M1 (کل آگهی‌ها · مالک+آدرس تکمیل‌شده · آگهی امروز · کارشناسان فعال) آمار به تفکیک دپارتمان نشان می‌دهند — `departmentStats` در پاسخ `/api/crm/arm-catalog/listings` از متد `departmentCatalogStats` مخزن (COUNT واقعی SQL؛ «امروز» = نیمه‌شب تقویمی تهران). شاخص مالک+آدرس صادقانهٔ میدانی شد: ۲۵٬۵۸۷ از ۳۲٬۵۵۷ = ۷۹٪ (تبریز ۸۷٪ · کلانشهر/رویال‌ملک/آذرملک ۰٪ — مالک در API عمومی نیست).
- **ثانیاً:** آدرس آذرملک — کشف زنده: categoryTree آذرملک پنج‌سطحی است [دسته، دستهٔ اصلی، نوع ملک، منطقه، **محله**] و المان پنجم پیش‌تر دور ریخته می‌شد. مپر اکنون `lineName=t[4]` + آدرس «approximateAddress || منطقه، محله» را می‌گیرد؛ وصلهٔ عمق (estate/get) از allParents منطقه/محله/آدرس پر می‌کند. بک‌فیل زنده ۱۴۰۵/۰۹/۲۲: **۲٬۲۱۴/۲٬۲۱۴ آدرس (۱۰۰٪)** (پیش از این ۱۱ رکورد). شواهد: `scripts/dir-m1-dept/backfill-azarmelk-address.ts` + `download/DIR-M1-DEPT-001/`.
- **ثالثاً:** از کاشی M1 حذف شدند: بینش توزیع وضعیت ده‌حالته + جدول ۱۰ کارشناسان پرآگهی + جدول ۱۰ قطب‌های عرضه + جدول پوشش اطلاعات فهرست (و دامنه‌های TOP_EXPERTS/REGION/COVERAGE از ایجنت) — فیلتر وضعیت/اکسل/دادهٔ status ماندگارند.
- **گام اول همان دستور:** کاشی «تطبیق» + بخش «هشدار فرصت» تنظیمات حذف فراکامل شد (حذف نما — موتور/وزن‌ها/ردّها مقدس) — جزئیات: `AGENTS.md` §۸-ت. گارد: `tests/dir-m1-dept-001.test.ts`.

---

## ۱۰. PN-084 (حکم شورا ۱۴۰۵/۰۹/۲۳ — DIR-OWNER-EXTRACTION-SUPREME) — خزانهٔ اعتبارنامه + Worker استخراج اطلاعات مالک

> **گام اول همان دستور:** کارت «کشف زندهٔ موبایل مالک (DIR-OWNER-MOBILE-001)» از تنظیمات حذف فراکامل شد (موتور + روت‌ها + تست + اسناد `download/DIR-OWNER-MOBILE-001/`)؛ لایهٔ مشترک رجیستری در `owner-registry.ts` ماندگار شد. بخش ۸-ث `AGENTS.md` شرح کامل دارد.

- **دستور ۱ (خزانهٔ اعتبارنامه):** فرم تنظیمات ← جدول `DepartmentCredential` با راز رمزنگاری‌شده AES-256-GCM (دامنه‌جداشده `dept-cred-enc` از MELK_TOKEN_KEY) · روت‌های `/api/crm/departments/credentials` (GET ماسک‌شده · POST ذخیره · DELETE — فقط OWNER) · پشتیبان env `MELK_DEPT_{KSH,RML,AZM}_{PHONE,PASSWORD,CODE,TOKEN}`. کلانشهر/رویال‌ملک: موبایل + رمز/OTP · آذرملک: توکن authorization از پنل app.jahatcrm.ir.
- **دستور ۲ (موتور استخراج):** `owner-extractor.ts` — ورود خودکار (v2 JWT / v1 توکن خام) ← پیمایش رجیستری مالکین ۵۰/صفحه با تأخیر انسانی ۱–۳ث (قانون ۱۳) ← نگاشت و ذخیره rawOwnerName/ownerMobile با وصلهٔ غیرتهی (قانون ۴) + fieldChanges با kind=`owner_sync_from_department` و confidence=1.0. ۴۰۱/۴۰۳ → مارک auth_failed روی خزانه + هشدار پنل — نه توقف (قانون ۱۸). بی‌اعتبارنامه = صادقانه `auth_required` — صفر جعل (قانون ۱۶).
- **دستور ۳ (KPI + فیلتر):** کارت ششم M1 «اطلاعات مالک (دپارتمان‌های سه‌گانه)» — `ownerExtractionStats` مخزن (رکوردهای دارای موبایل مالک + مالکان متمایز groupBy tenantId×ownerMobile + آخرین Worker dept-extract-*) + فیلتر چندانتخابی «دپارتمان» (از PN-087).
- **دستور ۴ (Worker مستقل):** `scripts/run-department-extraction.ts` + روت `/api/crm/departments/owner-extraction` (POST = spawn bun detached/unref — قانون ۹). شواهد: `download/PN-084-OWNER-EXTRACTION-SUPREME/` (extraction-run.json · owners-extracted.md) + شاهد صداقت auth_required در `download/CONSTITUTION-2.2/`. **گارد:** `tests/dir-owner-extract-supreme-001.test.ts`.

---

## ۱۱. DIR-M2-REQ-EXTRACT-001 (دستور مالک ۱۴۰۵/۰۹/۲۶ «تغییرات کاشی‌ها/گام دوم-رابعاً» — شاهکار) — موتور کشف زندهٔ درخواست‌های دپارتمان‌ها

> ستون متقاضی (نام + شماره تماس درخواست‌دهنده) در کاشی M2 — عین دستور مالک.

- **کشف زندهٔ اندپوینت (شواهد ۲۰۲۶-۱۲-۱۰ — قانون ۱۶):** آذرملک (v1): `GET /api/v1/admin/estate/getRequestList?page&limit` — مسیر موجود: بدون هدر authorization پاسخ ۴۰۰ «headers must have required property 'authorization'» (خطای اعتبارسنجی روت ثبت‌شده — نه ۴۰۴) و با توکن نامعتبر ۴۰۱ «توکن نامعتبر است». کلانشهر/رویال‌ملک (v2): اندپوینت عمومی درخواست یافت نشد (۲۰+ مسیر کاندید همگی ۴۰۴ «Cannot GET» NestJS — رجیستری درخواست پشت پنل/احراز است)؛ موتور پس از ورود JWT فهرست کاندید را زنده پروب می‌کند و نخستین پاسخ‌گو را برمی‌گیرد؛ یافت نشد = `endpoint_not_found` صادقانه.
- **معماری (عین الگوی PN-084 owner-extractor):** `src/lib/integrations/jahat/request-extractor.ts` — ورود خودکار (خزانهٔ AES-256 → env) · پیمایش ۵۰/صفحه با تأخیر انسانی ۱–۳ث (قانون ۱۳) · تجزیهٔ دفاعی ستون متقاضی (requester/user/customer/client + نمای تخت + categoryTree مناطق/نوع ملک/قیمت) · نگاشت `ArmRequestBulkRow` (source = کلید دپارتمان · tenantId · requestCode پیشونددار KSH-/RML-/AZM- · armUpdatedAt = دروازهٔ قانون ۱۹) · `upsertArmBulk` با merge non-null (قانون ۴).
- **Worker مستقل (قانون ۹):** `scripts/run-department-request-extraction.ts` + روت `/api/crm/departments/request-extraction` (GET وضعیت/پوشش · POST spawn detached) + آینهٔ v1 (PN-012). SyncJobState: `dept-req-*` با jobKind `request-extraction`.
- **وضعیت زنده:** بی‌اعتبارنامه (خزانه/env تهی) = صادقانه `auth_required` — شاهد: `download/DIR-M2-REQ-EXTRACT-001/request-extraction-run.json`. با ذخیرهٔ اعتبارنامه در تنظیمات → دپارتمان‌ها، درخواست‌ها با ستون متقاضی در فهرست ادغامی M2 می‌نشینند (فیلتر دپارتمان + KPI تفکیکی از پیش آماده‌اند).
- **گارد رگرسیون:** `tests/dir-m1-m2-master-001.test.ts` (۲۸ تست — شامل تجزیهٔ دفاعی/نگاشت/قوانین آهنین).

---

## ۱۲. DIR-SYNERGY-MASTER (حکم شورا ۱۴۰۵/۰۹/۳۱ — «دروازهٔ یکپارچه‌سازی هوشمند») — اولاً + سه فاز

**اولاً — حروف اختصاری دپارتمان‌ها:** برچسب نمایشی هر دپارتمان از این پس اختصار است (منبع یگانه `tenants.ts`): ملک تبریز → **TBM** · کلانشهر → **KSH** · رویال ملک → **RLM** · آذر ملک → **AZM** — در «همهٔ بینش‌های کاشی‌ها» (KPI خرده‌آمارها + زیرنویس کارت‌های کل + نوار دپارتمان‌های بخش فوق پیشرفته + نوار فشردهٔ نشانگرها)، «ستون دپارتمان فهرست‌های چهارگانه» (چیپ ردیف‌ها — تولتیپ: `KSH — کلانشهر`) و «فیلتر دپارتمان» هر چهار فهرست (چیپ‌ها + راهنما). نام کامل در `TENANT_FA_FULL` برای تنظیمات/وضعیت سینک ماندگار است؛ `tenantFaToKey` هر دو گونه را می‌پذیرد.

**فاز اول — ارتقای موتور اتصال (`src/lib/integrations/jahat/owner-discovery.ts`):**
- **چرخه حیات سشن + Refresh Token:** پاسخ ۴۰۱/۴۰۰/۴۰۳ = قطع کار نیست → نشست ریست → ورود خودکار از خزانه → توکن تازه → «یک» تلاش مجدد همان مسیر (`authedGet`). خزانه = متغیرهای محیطی امن سرور `MELK_DEPT_{KSH,RML,AZM}_{PHONE,PASSWORD,TOKEN}` (عین نمونهٔ .env.example) — هیچ رازی در UI/گیت نیست.
- **استانداردهای HTTP عین Swagger:** v2 ورود `POST /api/v1/user/login` (phoneNumber/password → JWT) → هدر `Authorization: Bearer …` + `X-Site-Token` برای account/*؛ v1 آذرملک → `authorization` خام؛ کوکی نشست همراه.
- **Headless Integration آذرملک (`headless-azarmelk.ts`):** محیط ایزوله Playwright/Chromium — ورود «کاربر مجاز» با اعتبارنامهٔ خزانه → استخراج توکن از localStorage نشست زنده + کوکی‌ها. import تنبل؛ غیبت بسته/باینری = `headless_unavailable` صادقانه (قانون ۱۶). `serverExternalPackages` باندل را از Playwright پاک نگه می‌دارد.

**فاز دوم — تجربهٔ بدون اصطکاک:** کارت تنظیمات به «وضعیت همگام‌سازی دپارتمان‌ها» بازنویسی شد — صرفاً وضعیت (در حال اتصال… / دریافت N آگهی / همگام‌سازی موفق + وضعیت موتور یکپارچه‌سازی زیر هر دپارتمان)، صفر فرم رمز/توکن، پایش ۳۰ث. سینک خاموش: چرخهٔ Worker `departmentsCycle` پس از سینک عمومی، `runJahatDiscoveryAll` را خودمختار اجرا می‌کند (شکست/بی‌اعتبارنامه چرخه را نمی‌شکند — قانون ۱۸).

**فاز سوم — داده و UI:** کارت KPI «اطلاعات مالک» از کاشی M1 حذف شد (پنج→چهار کارت؛ دادهٔ ownerComplete ماندگار در API/نوار تکمیل خودکار). موبایل کارشناس زیر نام در M2 از قبل پابرجاست (DIR-EXPERT-PHONE-001). ثبت داده: اطلاعات مالک با وصلهٔ غیرتهی روی PropertyRecord (قانون ۴) و متقاضی با upsert درخواست — هر دو با برچسب دپارتمان (`tenantId` + `source` + پیشوند کد + `rawSourceVersion="jahat-owner-discovery"`).

**گاردها:** `tests/dir-synergy-master-001.test.ts` (۲۱ تست) — از جمله اجرای کاملِ کشف با fetch سرکش: ۴۰۱ → ورود مجدد → تلاش دیگر → ثبت مالک KSH-1805 و متقاضی KSH-901 با برچسب کلانشهر؛ صداقت auth_required بی‌اعتبارنامه.

---

## ۱۳. DIR-DEPT-OWNER-DEEP-001 (حکم شورا ۱۴۰۵/۰۹/۲۴) — کشف فراکامل نقشهٔ API سه سامانه + ارتقای موتور

> دستور: «سامانه‌های KSH/RLM/AZM را فراکامل و فراژرف تجزیه و تحلیل کن تا ستون مالک M1 و اطلاعات درخواست M2 آنها را استخراج کنی — از تمام توان آشکار و پنهان».

### ۱۳-۱) کشف زندهٔ ساختار سامانه‌ها (شواهد پروب — `scripts/dir-dept-owner-deep-001/`)

- **پنل‌های مدیریتی واقعی** (کشف نو): کلانشهر `panel.kalanshahr.com` · رویال‌ملک `panel.royalmelk.com` · آذرملک `app.jahatcrm.ir` (پلتفرم مادر جهات). همهٔ صفحات داده (dashboard/requests/files/files/owners/...) موجودند (۳۰۷ → auth). رجیستری دپارتمان اکنون `panelWebsite` دارد و موتور مرورگری همان‌جا تزریق/شکار می‌کند.
- **فرم ورود هر سه پنل** (کشف نو): موبایل ← «ادامه» ← **رمز عبور** («لطفا رمز عبور حساب کاربری خود را وارد کنید») — OTP فقط برای فراموشی رمز. یعنی ورود REST با `{phoneNumber, password}` عملاً ممکن است (بدون نیاز به OTP زنده).
- **نقشهٔ اندپوینت رجیستری مالک** (شاهد زندهٔ ۴۰۱/۴۰۰ = مسیر موجود):
  - v2 (KSH/RLM): `GET /api/v1/user/owner/getList` (روی api.kalanshahr/royalmelk — صدر کاندیدها؛ پیش‌تر هم بود)
  - v1 (AZM): `GET /api/v1/admin/owner/getList` + `GET /api/v1/admin/owner/getEstateList` (پیوند مالک←آگهی) + `GET /api/v1/crm/customer/getCustomerAndOwnerList` (کشف نو از باندل JS app.jahatcrm.ir)
- **نقشهٔ اندپوینت درخواست‌ها** (M2):
  - v2 (KSH/RLM): `GET /api/v1/clientEstateRequest/getList` + `admin/getList` + `get` + `customerSummary` (کشف نو — مسیر رسمی پنل) + `public/account/requests` (کشف نو — ۴۰۱ «اول وارد حساب شوید»)
  - v1 (AZM): `GET /api/v1/admin/estate/getRequestList` (شاهد‌دار) + `crm/customer/getEstateRequestList` + `client/dashboard/estate/getRequestList`
- **ورود REST لهجهٔ v1** (کشف نو): `POST /api/v1/client/iam/auth/login` `{phoneNumber, password}` (شکل بدنه با پروب زندهٔ ۴۰۰ تایید شد) — اکنون مسیر ب در `loginJahatDepartment` برای آذرملک هم هست.
- **صداقت کامل (قانون ۱۶):** APIهای عمومی هر سه سامانه فاقد نام/موبایل مالک‌اند — شواهد: `estate/search` + `estate/{uuid}` v2 (۱۶ customField = فقط ویژگی‌های ملک: پارکینگ/بالکن/…) · `estate/getList` + `estate/get` v1 (فیلد properties = وضعیت معماری؛ تنها تماس موجود = موبایل «مشاور»). هرگز موبایل کارشناس به‌جای مالک جا نمی‌زنیم (قانون دادهٔ مقدس).

### ۱۳-۲) ارتقاهای موتور (کامیت DIR-DEPT-OWNER-DEEP-001)

1. `departments.ts` — فیلد `panelWebsite` سه دپارتمان؛
2. `headless-jahat.ts` — الگوهای شکار مالک: `admin/owner/getList` + `admin/owner/getEstateList` + `crm/customer/getCustomerAndOwnerList`؛ الگوهای درخواست: `clientEstateRequest/(getList|admin/getList|get|customerSummary|pending)` + `public/account/requests` + `crm/customer/getEstateRequestList` + `admin/estate/getOwnRequestList` + `client/dashboard/estate/getRequestList`؛ هدف ناوبری = پنل واقعی (`/dashboard` · `/requests` · `/files`)؛
3. `owner-discovery.ts` — کاندیدهای کشف بر اساس لهجه (v1/v2 جدا)؛ پیمایش صفحه‌ای تا ۲۰ صفحه با «توقف هوشمند ردیف تکراری»؛ تجزیه‌گر رجیستری مالک سه‌شکلی (آگهی‌محور · مالک‌محور با `estates[]` تودرتو — رجیستری پنل · شکل `getEstateList`) + **قانون ایمنی: کلید `id` منبع هرگز کد آگهی نمی‌شود** (id مالک روی کد آگهیِ هم‌عددی تصادف می‌کرد = وصلهٔ غلط)؛
4. گارد رگرسیون: `tests/dir-dept-owner-deep-001.test.ts` (۱۶ تست) + رگرسیون کامل dir-synergy-master (۲۰) + dir-master-ecosystem (۲۰ — شامل اجرای واقعی مرورگر + پنل محلی با هدف پنل جدید) — همگی سبز.

### ۱۳-۳) وضعیت زنده پس از ارتقا (شاهد: `run-live-cycle.ts`)

سه دپارتمان صادقانه `auth_required` — بی‌اعتبارنامه، صفر جعل (قانون ۱۶). تنها کلید مفقود: اعتبارنامهٔ پنل مالک (موبایل+رمز یا توکن) در خزانهٔ env امن سرور — `MELK_DEPT_{KSH,RLM,AZM}_{PHONE,PASSWORD,TOKEN}`. به محض ثبت، همان چرخهٔ پس‌زمینهٔ موجود: ورود REST → سشن مادر خزانه → تزریق Context → شکار شبکه + REST پیمایش کامل → پرشدن ستون مالک M1 و فهرست درخواست M2 — بدون هیچ تغییر UI (فراکامل Frictionless).
