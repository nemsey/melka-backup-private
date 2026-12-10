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

## ۱۰. DIR-OWNER-MOBILE-001 (دستور مالک ۱۴۰۵/۰۹/۲۲ — «شاهکار») — تفکیک بینش + کشف زندهٔ موبایل مالک

- **گام اول:** بینش «اطلاعات مالک و آدرس تکمیل‌شده» به دو بینش مستقل تبدیل شد — «اطلاعات مالک» (نام+موبایل ← ownerComplete) و «آدرس تکمیل‌شده» (← addressComplete). کاشی M1: پنج KPI کارت (`lg:grid-cols-5`) با چیپ‌های تفکیکی هر دپارتمان. شاهد زنده: اطلاعات مالک ۸۹٪ (۲۹٬۰۳۲/۳۲٬۵۶۹) · آدرس ۸۹٪ (۲۹٬۰۴۷) — کلانشهر/رویال‌ملک/آذرملک: آدرس ۱۰۰٪، مالک ۰٪ صادقانه.
- **گام دوم (کشف فراکامل):** Swagger زندهٔ کلانشهر/رویال‌ملک کشف شد (`api.{…}.com/api/docs` — ۲۴۷ اندپوینت/۲۱۲ اسکیما · همکدبیس عین هم) + آذرملک brute-force. **موبایل مالک مکانیابی شد**: v2 `GET estate/get?estateId=` → `relations.owners[].phoneNumber` (UserBaseDto) و رجیستری `GET user/owner/getList` (Bearer) · v1 `GET admin/owner/getList` + `admin/estate/get?id=` (authorization). ورود v2: `POST user/login` {phoneNumber, code|password} → JWT. آذرملک ورود REST ندارد (پنل app.jahatcrm.ir — Server Action) → توکن مستقیم.
- **موتور:** `src/lib/integrations/jahat/owner-discovery.ts` + روت `/api/crm/departments/owner-discovery` (GET/POST) + کارت «کشف زندهٔ موبایل مالک» در تنظیمات + SyncJobKind `owner-discovery`. نوشتن با وصلهٔ غیرتهی (قانون ۴) + fieldChanges با kind=`owner_discovery`. بی‌اعتبارنامه = صادقانه ran:false (قانون ۱۶). اعتبارنامه فقط فرم/env (`MELK_DEPT_{KSH,RML,AZM}_*`) — هرگز DB.
- **شواهد:** `download/DIR-OWNER-MOBILE-001/` (REPORT.md · discovery-evidence.json · ksh-swagger-spec.json · m1-kpi-live-dom.json · screens/) · **گارد:** `tests/dir-owner-mobile-001.test.ts` (۱۶ تست).
