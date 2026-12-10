# DIR-OWNER-MOBILE-001 — شاهکار: کشف زندهٔ موبایل مالک دپارتمان‌ها

> دستور مالک ۱۴۰۵/۰۹/۲۲: «کشف زندهٔ موبایل مالک دپارتمان‌های کلانشهر و رویال ملک و آذرملک —
> سامانه دپارتمان‌های فوق را فراکامل و فراجامع و فراعمیق و چندوجهی و حرفه‌ای و فراژرف تجزیه و
> تحلیل کن و به صورت فوق پیشرفته و با نهایت دقت اطلاعات مالک را استخراج کن.»

## ۱. گام اول — تفکیک بینش (اجرایی شد)

بینش «اطلاعات مالک و آدرس تکمیل‌شده» به دو بینش مستقل تبدیل شد؛ کاشی M1 اکنون **پنج KPI کارت** دارد:

| بینش | شمارش صادقانه | زنده (۱۴۰۵/۰۹/۲۲) |
|---|---|---|
| کل آگهی‌ها (چهار دپارتمان) | total | ۳۲٬۵۶۹ |
| **اطلاعات مالک** (نام + موبایل) | rawOwnerName + ownerMobile | **۸۹٪ — ۲۹٬۰۳۲** (تبریز ۲۹٬۰۳۲/۲۹٬۵۳۹ · کلانشهر ۰/۶۱۳ · رویال‌ملک ۰/۲۰۰ · آذرملک ۰/۲٬۲۱۷) |
| **آدرس تکمیل‌شده** (آدرس ملک) | address | **۸۹٪ — ۲۹٬۰۴۷** (تبریز ۲۶٬۰۱۷ · کلانشهر ۶۱۳/۶۱۳ · رویال‌ملک ۲۰۰/۲۰۰ · آذرملک ۲٬۲۱۷/۲٬۲۱۷) |
| آگهی امروز | نیمه‌شب تهران | ۴۳ |
| کارشناسان فعال | realtor متمایز | ۳۳۰ |

- صفحه: `src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx` (`lg:grid-cols-5` · چیپ‌های تفکیکی `deptOwnerInfoBreakdown`/`deptAddressBreakdown`)
- ایجنت مولتی‌بینش: `arm-listing-agent.ts` — متن و سنجه‌های دو بینش مستقل
- روت API: `arm-catalog/listings` — `dataSource.layer2` دو بُعد مستقل
- شاهد زندهٔ DOM: `m1-kpi-live-dom.json` · تصویر: `screens/03-m1-top.png`

## ۲. گام دوم — کشف فراکامل سامانه‌ها (شواهد زنده)

### ۲.۱. نقشهٔ کامل API از Swagger زنده

- **کشف بزرگ:** هر دو API کلانشهر و رویال‌ملک Swagger UI عمومی دارند: `api.{kalanshahr,royalmelk}.com/api/docs`
  (مشخصهٔ `swagger-ui-init.js` — ۵۵۹٬۰۶۷ بایت — **۲۴۷ اندپوینت · ۲۱۲ اسکیما**؛ هر دو بایت‌به‌بایت یکسان = همکدبیس).
  مشخصات استخراج‌شده: `ksh-swagger-spec.json` · `rml-swagger-init.js`
- آذرملک (لهجهٔ v1 · Fastify) Swagger ندارد — اندپوینت‌های مدیریتی با brute-force زنده کشف شدند.

### ۲.۲. موبایل مالک دقیقاً کجاست (کشف‌شده از اسکیما + curl زنده)

| مسیر | لهجه | امنیت |
|---|---|---|
| `GET /api/v1/estate/get?estateId={uuid}` → `data.estate.relations.owners[]` → **UserBaseDto{firstName, lastName, phoneNumber, ownershipPercentage}** | v2 | Bearer JWT |
| `GET /api/v1/user/owner/getList?page&limit&search` → `data[]{user: UserProfileDto(phoneNumber), estates}` — **رجیستری کامل مالکین** | v2 | Bearer JWT |
| `GET /api/v1/admin/owner/getList?page&limit` — رجیستری مالکین | v1 (آذرملک) | هدر authorization خام |
| `GET /api/v1/admin/estate/get?id={uuid}` | v1 (آذرملک) | هدر authorization خام |

- ورود v2: `POST /api/v1/user/login` {phoneNumber, code, password, token} → `{accessToken, refreshToken}` (JWT)
- آذرملک v1: مسیر REST ورود ندارد (۴۰۴ همهٔ کاندیدها) — ورود از پنل پلتفرم `app.jahatcrm.ir` (Server Action؛ APIهای کشف‌شده: `signup/otp`، `auth/agencies`، `auth/switch`) → توکن authorization از پنل گرفته می‌شود.
- API عمومی عمداً مالک را پنهان می‌کند: PublicEstateDto هیچ فیلد مالک ندارد؛ صفحهٔ وب‌سایت فایل فقط موبایلِ **کارشناس** را دارد (شاهد curl: 412KB HTML تنها شمارهٔ 09144367127 = کارشناس)؛ customFields فقط ویژگی‌های ملکی است.
- شواهد 401/400 زندهٔ همهٔ اندپوینت‌های احرازشده: `discovery-evidence.json` → `live_401_probes`.

### ۲.۳. اعتبارنامه

در .env/env.escrow/اسناد پروژه هیچ اعتبارنامهٔ دپارتمانی نیست (جست‌وجو شد). نتیجهٔ صادقانه:
**فعال‌سازی استخراج زنده نیازمند اعتبارنامهٔ مالک است** — موبایل+رمز یا کد OTP برای کلانشهر/رویال‌ملک، و توکن authorization پنل برای آذرملک.

## ۳. موتور کشف زنده (پیاده‌سازی فوق پیشرفته)

```
src/lib/integrations/jahat/owner-discovery.ts   ← موتور کامل (login · رجیستری · جزئیات · نوشتن قانون ۴/۱۹)
src/app/api/crm/departments/owner-discovery      ← GET وضعیت · POST اجرا (فقط OWNER) + آینهٔ v1
src/core/tiles/tiles/settings/DepartmentsSection.tsx ← کارت «کشف زندهٔ موبایل مالک» (فرم اعتبارنامه — هرگز ذخیره نمی‌شود)
src/lib/melk-api/job-state.ts                    ← SyncJobKind «owner-discovery» + JOB_IDS dept-owner-*
```

- جریان: ورود (phone+password/OTP) → Bearer → پیمایش رجیستری مالکین (۵۰/صفحه) → برای هر مالکِ دارای موبایل، آگهی‌هایش به کاتالوگ M1 ما نگاشت می‌شود → نوشتن `rawOwnerName + ownerMobile + ownerSearchNorm` با وصلهٔ غیرتهی (قانون ۴) + مدخل‌های `fieldChanges` با kind=`owner_discovery` + مهرهای `lastModifiedBy/At` (عین قرارداد PN-050).
- صداقت داده (قانون ۱۶): بی‌اعتبارنامه → `ran:false` + `reason: credentials-missing` — عدد جعل نمی‌شود. موبایل کارشناس هرگز به‌جای مالک جا زده نمی‌شود (مپرها دست‌نخورده: `ownerMobile: null`).
- محرک‌ها: دکمهٔ «کشف زندهٔ موبایل مالک» در تنظیمات (بدنهٔ درخواست اعتبارنامه می‌گیرد) یا env: `MELK_DEPT_{KSH,RML,AZM}_{PHONE,PASSWORD,CODE,TOKEN}`.
- پس از اولین اجرا با اعتبارنامه، «بینش اطلاعات مالک» برای سه دپارتمان از ۰٪ واقعی بالا می‌رود و ستون «مالک» فهرست M1 نام+موبایل مالک واقعی را نشان می‌دهد.

## ۴. گارد رگرسیون و شواهد

- تست: `tests/dir-owner-mobile-001.test.ts` — **۱۶/۱۶ موفق** (تفکیک بینش · اندپوینت‌های کشف‌شده · روابط واحد نرمال‌سازی/تجزیه · صداقت بی‌اعتبارنامه)
- تست‌های قبلی: `dir-m1-dept-001` (۱۸) + `pn087-departments` (۲۴) — همه موفق پس از هم‌سازی
- typecheck کامل پروژه: موفق (صفر خطا)
- بیلد production: موفق (Compiled successfully) · سرور standalone با بیلد جدید بالا آمد · `preview-check` → `{"status":"ready"}`
- شواهد بصری: `screens/03-m1-top.png` (پنج KPI) · `screens/07-owner-discovery-card.png` (کارت کشف زنده)
- شواهد DOM زنده: `m1-kpi-live-dom.json` (مقادیر واقعی پنج کارت از نشست مالک)

## ۵. فعال‌سازی توسط مالک (یک‌بار)

1. تنظیمات → «دپارتمان‌های املاک» → کارت «کشف زندهٔ موبایل مالک»
2. کلانشهر/رویال‌ملک: موبایل حساب مدیر + رمز (یا کد OTP) → «کشف زنده» — موتور وارد سامانهٔ خود دپارتمان می‌شود، رجیستری مالکین را می‌پیماید و نام+موبایل هر مالک را روی آگهی‌هایش می‌نویسد.
3. آذرملک: توکن authorization از پنل پلتفرم (app.jahatcrm.ir) در فیلد «توکن» — یا env `MELK_DEPT_AZM_TOKEN`.
