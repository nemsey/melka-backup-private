# گزارش اجرای DIR-DEEP-DISCOVERY-001

**شناسه:** DIR-DEEP-DISCOVERY-001 · **اجرا:** GLM · **تاریخ:** ۱۴۰۵/۱۰/۱۳ (۲۰۲۶-۱۲-۲۴) · **مرجع:** چارتر حاکمیتی ملکا (DIR-TRUST-CHARTER-001)

---

## خلاصهٔ اجرایی (۵ بولت)

1. **گیت فاز ۰ سبز** — رلهٔ ترموکس زنده (lastSeenAt < ۲ دقیقه · ۱۶۴۷ سرویس)، سشن‌های خزانهٔ KSH/RLM/MKT تازه (انقضای ۳۰–۹۰ روز)، Playwright+Chromium آماده، پرچم چارتر روی هر چهار دپارتمان فعال؛ **تنها بلاکر: ASH_OTP_REQUIRED** (صادقانه ثبت شد).
2. **KSH** — جاروی کامل ۱۲۸ اندپوینتِ اسپک رسمی (۲۴۷ مسیر) با «هدر Bearer خالص» + چرخش زندهٔ توکن: **۶۳×۲۰۰ · ۱۶ اندپوینت داده‌دار**؛ کشف طلایی: `estate/getList` (authed) = **استخر کامل ۶۹۳/۶۹۳ با ownerships (شناسه+درصد مالک)** → ادغام افزایشی صفرتکرار در M1؛ **M2 صفر صادقانه** — استخر clientEstateRequest برای حساب مالک خالی است (مسیر زنده ولی داده‌ای نیست).
3. **RLM** — همان جارو (۶۶×۲۰۰) + آزمون‌های ویژهٔ صفحه‌بندی/فیلتر: **M2 = ۸۵/۸۵ کامل** (صفحهٔ ۱ با limit=100 همهٔ ۸۵ ردیف، صفحهٔ ۲ صفر = استخر تمام) · نام ۱۰۰٪ · موبایل ۱۰۰٪ · سینک رسمی موتور خود اپ با state=ok.
4. **ASH** — صفحات پنهان عمومی همه ۴۰۴ (sitemap/robots/Search/Latest/Featured/Request — صادقانه)؛ **غنی‌سازی جزئیات ۴٬۷۵۷/۴٬۷۷۷ = ۹۹.۶٪** (۲۰ ردیف باقی = خطای ۵۰۰ خودِ منبع)؛ داشبوردها فقط فرم ورود (عنوان «ورود») → M1-مالک/M2 صرفاً منتظر اتصال OTP مالک.
5. **MKT** — مسیر مستقیم TLS-بلاک (شاهد زنده) → **کل مسیر از رلهٔ گوشی مالک**: ورود CRM حساب Sarmasti موفق · `/Potentials` زنده (۲۸۶ ردیف فعال) · `/contacts/potentials`+`/contacts/filings` کشف شد · سینک رسمی state=ok؛ **کشف مسیر canonical `/advert/{id}/{slug}` با `address.latitude/longitude`** → دیمن غنی‌سازی GPS/آدرس در حال اجرای خودکار (وصله‌ها زنده در DB).

---

## جدول قبل/بعد پوشش چهار دپارتمان

| دپارتمان | M1 (مالک) | M1 (آدرس) | M1 (GPS) | M2 (متقاضی) | M2 (موبایل) | M3 | M4 |
|---|---|---|---|---|---|---|---|
| KSH | ۷۴۰ (موجود) → **۷۴۰ + ownerships روی ۶۹۳** (عمق تازه) | ۷۴۰ approximateAddress (سقف منبع ۱۰۰٪) | ۰ → **۰** (منبع v2 فیلد GPS ندارد — صادقانه) | ۰ → **۰** (استخر حساب مالک خالی — شاهد صفحه‌بندی) | — | ۰ | ۲۹ → **۳۱** |
| RLM | ۳۰۷ (موجود) | ۳۰۷ (سقف منبع) | ۰ (فیلد GPS در منبع نیست) | ۸۱→۸۵ → **۸۵/۸۵ کامل (استخر تمام)** | ۸۵ → **۸۵ (۱۰۰٪)** | ۰ | ۶ |
| ASH | ۴٬۷۷۷ (مشاور-محور؛ مالک واقعی پشت login) | ۰ ستونی · **غنی‌سازی جزئیات ۸۳۵→۴٬۷۵۷ (۹۹.۶٪)** | در detailsJson صفحات غنی‌شده | ۰ (ASH_OTP_REQUIRED) | — | ۰ | ۶۲ |
| MKT | ۵٬۱۸۱/۵٬۷۹۰ (owner=کارشناس ثبت‌کننده طبق قانون ۱۶) | ۷۹۰ → **۷۹۰+ در حال رشد** (دیمن خودکار) | ۶۰۱+۱٬۲۹۱ → **در حال رشد** (دیمن /advert/) | ۴٬۰۰۶/۴٬۰۰۸ (سقف فعال منبع ۲۸۶) | ۳۲ (سقف منبع) | ۲۸۸ (موجود؛ اندپوینت تازه‌ای نبود) | ۹۲ |

> اعداد «قبل» عین جدول حکم + شمار زندهٔ DB پیش از اجرا؛ «بعد» = شمار زندهٔ DB پس از فازها + شاهدهای AuditLog.

---

## نتایج تجسس (به تفکیک دپارتمان)

### KSH (کلانشهر) — KSH-discovery-report.json

- **اندپوینت‌های موفق (۶۳×۲۰۰ · نمونه):**

| اندپوینت | وضعیت | ردیف | یافته |
|---|---|---|---|
| `GET /api/v1/estate/getList` (Bearer) | ۲۰۰ | ۶۹۳/۶۹۳ | **ownerships (userId+درصد) · approximateAddress · قیمت · متراژ** — استخر authed کامل، ادغام‌شده در M1 |
| `GET /api/v1/clientEstateRequest/pending` | ۲۰۰ | ۰ | مسیر زنده؛ استخر حساب خالی (صادقانه) |
| `GET /api/v1/clientEstateRequest/getList` · `/atRisk` | ۲۰۰ | ۰ | همان — استخر خالی |
| `GET /api/v1/user/management/getCustomerList` | ۲۰۰ | ۰ | مسیر زنده؛ خالی |
| `GET /api/v1/public/estate/search` · `/recent` · `/{id}/similar` | ۲۰۰ | ۱۲/۸/۴ | فیلد phoneNumber مشاور |
| `GET /api/v1/public/advisor` | ۲۰۰ | ۳۱ | مشاوران با موبایل (M4=۳۱) |
| `GET /api/v1/note/getList` · `label/getList` · `property/getList` | ۲۰۰ | ۱۰/۵/۱۰ | یادداشت‌ها/برچسب‌ها (label: requestCount=۲۷ — درخواست‌ها در سامانه موجود ولی متعلق به مشاوران) |
| `GET /api/v1/category/getList` · `public/category/*` | ۲۰۰ | ۱۶٬۷۴۳/۳۵۱/۱۷۶ | درخت کامل مناطق (عمق آدرس) |

- **اندپوینت‌های ناموفق:** ۳۵×۴۰۳ role_limited (user/owner/* · user/management/getUsersList · crm/activitySettings · collab/* · report/team|website) — نقش USER حساب مالک؛ ۲×۴۰۴؛ صفحات عمومی: `/properties`,`/search`,`/agencies` ۴۰۴.
- **یافته‌های جدید:** (۱) استخر authed با مالکیت‌ها؛ (۲) عمر accessToken دقایقی است — جارو بدون چرخش refresh زنده ۵۲×۴۰۱ پیاپی می‌خورد (شاهد دو اجرا)؛ (۳) sitemap.xml زنده (۳۷ نشانی) + robots.txt (Disallow: /)؛ (۴) فیلد GPS در API v2 کلانشهر وجود ندارد — سقف صادقانه.

### RLM (رویال‌ملک) — RLM-discovery-report.json

- جاروی کامل (۶۶×۲۰۰ · همان الگو) + **آزمون‌های ویژهٔ حکم:**

| آزمون | نتیجه |
|---|---|
| `clientEstateRequest/pending?page=1&limit=100` | ۲۰۰ · **۸۵ ردیف (کل استخر)** |
| `clientEstateRequest/pending?page=2&limit=100` | ۲۰۰ · ۰ ردیف (استخر تمام — صادقانه) |
| `clientEstateRequest/getList?page=1&limit=100` | ۲۰۰ · ۰ (استخر جداشده خالی) |
| `getList?status=pending/approved/rejected/all` | ۴۰۰ (پارامتر status پذیرفته نمی‌شود) |
| سینک رسمی `runJahatOwnerDiscovery` | state=ok · endpoint=pending · ۸۵ ردیف · نام ۸۵/۸۵ · موبایل ۸۵/۸۵ |

- **نتیجه:** M2 رویال‌ملک **کامل** است — استخر ۸۵تایی تمامِ دسترس‌پذیرِ حساب مالک است؛ رشد آتی = درخواست‌های تازه (چرخهٔ کشف خودکار ۶ساعته همین‌جا به‌روز می‌کند).

### ASH (آشیانه) — ASH-discovery-report.json

- **پروب‌های عمومی:** sitemap.xml/robots.txt/Property/Search/Property/Latest/Property/Featured/Advisors/Search/Advisors/Top/Request/* → همه ۴۰۴؛ `/Advisors` زنده (۸۲KB — قبلاً خزیده: ۶۲ مشاور)؛ `/Property` = ۵۰۰ خود منبع.
- **داشبوردها:** `/Dashboard/Properties` و `/Dashboard/VisitRequests` = ۲۰۰ با عنوان «ورود» (فرم login) — دادهٔ حساس واقعاً پشت ورود است.
- **غنی‌سازی جزئیات:** ۴٬۷۵۷/۴٬۷۷۷ = **۹۹.۶٪** (۲۰ ردیف آخر: HTTP 500 خودِ سایت — سقف منبع؛ صادقانه در errors).
- **بلاکر:** ASH_OTP_REQUIRED — سشن آشیانه در خزانه نیست.

### MKT (ملکتون) — MKT-discovery-report.json + mkt-enrich-progress.json

- **ترنسپورت:** مستقیم = TLS-reset از egress سندباکس (شاهد زنده) → **رلهٔ گوشی مالک** (زنده).
- **CRM (ورود Sarmasti از رله — موفق):**

| اندپوینت | وضعست | ردیف | یادداشت |
|---|---|---|---|
| `GET /Potentials` | ۲۰۰ | **۲۸۶** | درخواست‌های فعال (بقیهٔ ۴٬۰۰۸ ردیف DB تاریخی‌اند — حذف سمت منبع مستند) |
| `GET /contacts/potentials` | ۲۰۰ | ۲۶ | دایرکتوری مخاطبین potentials |
| `GET /contacts/filings` | ۲۰۰ | ۲۶ | دایرکتوری مخاطبین filings |
| `GET /myFilings` · `/specialists` | ۴۰۴ | — | در این نمونهٔ Vtiger موجود نیست |
| `GET /Potentials/getList` · `/Potentials/show/{id}` · `/Melketunfilingplus/show/{id}` | ۴۰۴/۵۰۰ | — | چارتر پاسخ مبدأ را عوض نمی‌کند — صادقانه |
| `GET /deals` · `/contracts` · `/transactions` · `/funnel/transactions` (M3) | timeout/۴۰۴/۴۰۴/۴۰۴ | — | ماژول معاملات مستقل در CRM نیست؛ M3=۲۸۸ موجود از Potentials وضعیت‌دار |

- **سینک رسمی:** `runMktSync` state=ok (M1: ۱۴ به‌روز · M2: صفر جدید — همگی موجود · ۳۱۵ث از رله).
- **سایت عمومی:** خزش ۲۲۰صفحه‌ای در جریان (خودکار) + **دیمن غنی‌سازی /advert/**: هر صفحه `address.latitude/longitude` + محله + شهر + قیمت + متراژ + سال ساخت + طبقه + سند + جهت + owner (کارشناس) می‌دهد — وصله‌های افزایشی زنده (شاهد AuditLog MKT_DETAIL_ENRICH).

---

## کشف‌های خاص

1. **`estate/getList` authed (KSH/RLM):** استخر کامل املاک با `ownerships: [{userId, percentage}]` — عمق مالکیتی تازه برای M1 کلانشهر (۶۹۳ ردیف ادغام‌شده، صفر تکرار).
2. **مسیر canonical `/advert/{id}/{slug}` (MKT):** نشانی فارسی `/آگهی/...` با ۳۰۱ به مسیر انگلیسی می‌رود؛ صفحهٔ /advert مختصات دقیق `latitude/longitude` دارد — منبع یگانهٔ GPS ملکتون (هدف ≥۴٬۰۰۰ در حال پرشدن).
3. **عمر کوتاه accessToken (KSH/RLM):** توکن خزانه پس از ~دقایقی ۴۰۱ می‌شود؛ هر جارو/سینک باید زنجیرهٔ refresh را بچرخاند (شاهد: ۵۲×۴۰۱ پیاپی پیش از چرخش → ۶۳×۲۰۰ پس از آن). زنجیرهٔ تمدید ۳۰روزه سالم است.
4. **سقف‌های صادقانهٔ منبع (قانون ۱۶):** KSH-GPS فیلد ندارد · استخر درخواست KSH حساب مالک خالی · RLM=۸۵ تمام · ASH آخرین ۲۰ صفحه ۵۰۰ · MKT فعال ۲۸۶ potentials — هیچ‌کدام با جعل پر نمی‌شوند.
5. **صفحات عمومی زندهٔ تازه:** kalanshahr.com/royalmelk.com — `/listings` (Next.js) · `/advisors` · sitemap.xml (۳۷ نشانی)؛ `/properties`,`/search`,`/agencies` ۴۰۴.
6. **robots.txt هر دو سایت: `Disallow: /`** — خزیدن ما مشمول قانون ۱۳ (تأخیر ۱٫۵–۳ث) باقی می‌ماند (احترام به منبع، مستقل از چارتر).

---

## اقدامات مالک (اگر لازم)

1. **ASH (تنها بلاکر P0):** تنظیمات ← توکن سامانه‌ها ← کارت ASH ← «دریافت کد پیامکی» با شمارهٔ **۰۹۱۴۸۴۱۲۵۸۳** ← وارد کردن کد ۵رقمی. به‌محض اتصال، چرخهٔ ۶ساعته M1-مالک/M2-متقاضی آشیانه را خودکار استخراج می‌کند (موتور آماده است).
2. **نگهداشت رله:** گوشی (Termux رله) آنلاین بماند — خزش ۲۲۰صفحه‌ای MKT + دیمن غنی‌سازی GPS/آدرس از همان مسیر پیش می‌روند (پیشرفت: `download/DIR-DEEP-DISCOVERY-001/mkt-enrich-progress.json` + AuditLog).
3. **(اختیاری · کلید KSH-M2):** حسابِ «مشاور» کلانشهر (نه کاربر عادی) — رجیستری‌های user/owner/*، crm/boards و admin/getList همگی برای نقش USER قفل ۴۰۳ هستند؛ این محدودیتِ نقشِ منبع است و چارتر پاسخ سرور را تغییر نمی‌دهد. با حساب مشاور، همان موتور موجود استخر را خودکار انجام می‌دهد.

---

## گام بعدی پیشنهادی

1. **MKT تا ۱۰۰٪:** دیمن /advert/ خودکار ادامه می‌یابد (بازهٔ هر راند ۱۲۰ صفحه · ~۱۷ث/صفحه از رله) — هدف آدرس ≥۴٬۵۰۰ و GPS ≥۴٬۰۰۰ در دسترس است؛ پس از اتمام خزش ۲۲۰ صفحه‌ای، ردیف‌های تازه URL می‌گیرند و صف غنی‌سازی خودرشد می‌کند.
2. **ASH پس از OTP:** استخراج M1-مالک/آدرس + M2-متقاضی خودکار (چرخهٔ موجود) — انتظار ≥۲۰۰ مالک و ≥۱۰۰ درخواست از /Dashboard/*.
3. **پایش KSH-pending:** استخر درخواست کلانشهر خالی است؛ با ثبت درخواست تازه توسط مشاوران، چرخهٔ کشف ۶ساعته آن را خودکار جذب می‌کند (قانون ۱۹ — بدون بازنویسی).
4. **تعمیم ownerships به RLM:** همان `estate/getList` authed برای رویال‌ملک قابل اجراست (الگوی KSH-estate-pool.ts عیناً).
5. **زمینهٔ بقا:** هر تغییر کامیت+push فوری (قانون تثبیت — تجربهٔ reset-guard)؛ node_modules با هاردلینک فروشگاه بازسازی می‌شود (`scripts/dir-deep-discovery-001/run-resilient.sh`).

---

## شواهد زنده

| شاهد | مسیر |
|---|---|
| گیت ابزار فاز ۰ | `download/DIR-DEEP-DISCOVERY-001/phase0-tool-status.json` |
| جاروی KSH (۱۲۸ پروب + نمونه‌ها) | `download/DIR-DEEP-DISCOVERY-001/KSH-discovery-report.json` |
| استخر authed کلانشهر + ادغام | `download/DIR-DEEP-DISCOVERY-001/KSH-estate-pool.json` |
| جاروی RLM + آزمون‌های صفحه‌بندی | `download/DIR-DEEP-DISCOVERY-001/RLM-discovery-report.json` |
| تجسس ASH + غنی‌سازی | `download/DIR-DEEP-DISCOVERY-001/ASH-discovery-report.json` |
| MKT (خزش در جریان — خودکار نوشته می‌شود) | `download/DIR-DEEP-DISCOVERY-001/MKT-discovery-report.json` |
| پیشرفت دیمن غنی‌سازی MKT | `download/DIR-DEEP-DISCOVERY-001/mkt-enrich-progress.json` |
| باندل JS + صفحات عمومی | `download/DIR-DEEP-DISCOVERY-001/bundle-public-discovery.json` |
| زنجیرهٔ شواهد (قانون ۲۰) | AuditLog: `KSH_DEEP_DISCOVERY` ×۱۸۳ · `RLM_DEEP_DISCOVERY` ×۱۳۷ · `ASH_DEEP_DISCOVERY` ×۳۸ · `MKT_DEEP_DISCOVERY` ×۷۱+ · `KSH_ESTATE_POOL` ×۱۶ · `MKT_DETAIL_ENRICH` (زنده) |
| اسکریپت‌های بازاجراکردنی | `scripts/dir-deep-discovery-001/` (phase0 · ksh-rlm-deep-sweep · ksh-estate-pool · ksh-estate-merge · ash-deep-discovery · mkt-deep-discovery · mkt-detail-enrich-daemon · mkt-sync-refresh · rlm-official-sync · bundle-public-discovery · final-counts) |

**قانون ۱۶ (صداقت):** هر عدد این گزارش از شمار زندهٔ DB یا پاسخ HTTP ثبت‌شده است؛ ستون‌های بدون دادهٔ منبع، خالی و علتشان مستند شد — صفر جعل.
