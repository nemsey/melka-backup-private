# DIR-MKT-LIVE-EXTRACTION — گزارش اجرای زنده

**تاریخ:** ۱۴۰۵/۰۹/۲۷ (۲۰۲۶-۱۲-۱۷) · **مخاطب:** مالک محترم · **طبقه:** راهبردی

---

## خلاصهٔ یک‌نگاه

| فاز | وضعیت | نتیجهٔ زنده (شاهد AuditLog) |
|---|---|---|
| فاز ۱ — پل WebFetch روی melketun.app | ✅ پل کار می‌کند · ⛔ داده پشت ورود | ۸/۸ مسیر = ۲۰۰ واقعی (نه 404) اما همه به /login ریدایرکت — session لازم؛ ابزار WebFetch کوکی تزریق نمی‌کند |
| فاز ۴ — Vtiger webservice.php | ✅ کامل | **۴۰۴ قطعی «Router resource does not exist»** — API استاندارد Vtiger نصب نیست (معیار پذیرش: کشف یا تأیید ۴۰۴) |
| فاز ۲ — melketun.com سایت عمومی | 🔶 زنده و خزنده‌پذیر از پل | مجموع **۲٬۱۱۲ آگهی در ۲۱۲ صفحه** (رشد از ۱٬۳۱۳ PN-047) + متقاضیان ۱۲ · کارت‌ها: نوع/متراژ/محله/قیمت — ME و GPS در کارت نیست؛ الگوی جزئیات = /آگهی/{id}/{slug} (۱٬۲۶۴ نشانی در DB) |
| فاز ۳ — Relay گوشی مالک | 🔶 زیرساخت کامل ساخته و تست شد | گوشی مالک **آنلاین** (ضربان ~۲۰ دقیقه پیش · ۷۶۴ کار) اما نسل قدیمی فقط ملک‌تبریز را می‌پذیرد → **یک اقدام مالک** برای فعال‌سازی (OWNER-ONE-STEP.md) |
| فاز ۵ — تطبیق و تکمیل | ✅ موتور ساخته شد | رانر run-mkt-live.ts: پوشش قبل/بعد + additive-only + صفر ساختگی |
| صداقت (قانون ۱۶) | ✅ | صفر داده ساختگی — همهٔ مسیرهای ناموفق صادقانه در AuditLog (۶ رکورد DIR_MKT_LIVE_*) |

---

## ۱) فاز ۱ — پل WebFetch (۸ مسیر) — جزئیات

**تست انسداد پایه (شاهد):** curl مستقیم روی هر دو IP (45.135.241.131 + 185.173.129.53) = ECONNRESET؛ با --tls-max 1.2 و 1.3 و ciphers متفاوت و node:fetch هم همین — انسداد **IP-level** است نه TLS-fingerprint (R4 رد شد).

**نتیجهٔ پل WebFetch (egress متفاوت — R1):**

| مسیر | وضعیت | محتوا |
|---|---|---|
| GET /login | ۲۰۰ | صفحهٔ ورود واقعی فارسی (خوش‌آمدید + نام‌کاربری/رمز + آموزش) — پل زنده است |
| GET /contacts/potentials | ۲۰۰ | ریدایرکت به /login — session لازم |
| GET /contacts/filings | ۲۰۰ | ریدایرکت به /login |
| GET /supports/valuations/create | ۲۰۰ | ریدایرکت به /login |
| GET /Melketunfilingplus/1 | ۲۰۰ | ریدایرکت به /login |
| GET /Potentials/1 | ۲۰۰ | ریدایرکت به /login |
| GET /MelketunPublicFilingPlus/1 | ۲۰۰ | ریدایرکت به /login |
| GET /PublicPotentials/1 | ۲۰۰ | ریدایرکت به /login |

**حکم صادقانه:** مسیرها همه موجودند (صفر 404) و پل عبور می‌کند — اما دادهٔ پشت آن‌ها بدون session cookie قابل‌دسترس نیست و ابزار WebFetch کوکی تزریق نمی‌کند؛ طبق فرمان: «به فاز ۳ (Relay) برو». مسیر نشست مطمئن: POST /login-store (فیلدهای دقیق Username/Password از کشف تاریخی ۴۲۲).

**سقف پروکسی‌های عمومی برنامه‌نویسی‌پذیر (کلاس همان R1):** allorigins خودش down (520 حتی روی example.com) · codetabs 521 · jina 401 (IP reputation) · corsproxy 401 (کلید لازم) — گزارش شد، مسیر بسته.

## ۲) فاز ۴ — Vtiger webservice.php — قطعی

GET `https://melketun.app/webservice.php?operation=getchallenge&username=Sarmasti` (از پل):

```
404 Not Found — Router resource does not exist
صفحهٔ ۴۰۴ فارسی ملکتون («از بخش جستجوی پنل ملکتون استفاده نمایید»)
```

**معیار پذیرش فرمان («کشف قابل دسترس یا تأیید ۴۰۴») → تأیید ۴۰۴ ✓ فاز ۴ کامل.**

## ۳) فاز ۲ — سایت عمومی melketun.com — کشف‌های زنده

از پل WebFetch:
- `/adverts/Tabriz` = ۲۰۰ با ۱۰ آگهی/صفحه — «صفحه ۱ از ۲۱۲ · مجموع: ۲٬۱۱۲» (رشد از ۱٬۳۱۳ PN-047)
- بخش «متقاضیان ملک = ۱۲» (صفحهٔ متقاضیان سایت — هدف بعدی پس از فعال‌سازی رله)
- کارت‌ها: نوع معامله، وضعیت (فروخته‌شد)، نوع ملک، متراژ، محله، قیمت/رهن‌اجاره، زمان — **ME code و GPS در کارت نیست** (در props/جزئیات است)
- الگوی URL جزئیات (از DB تاریخی + خزندهٔ PN-055): `/آگهی/{id}/{slug}` — ۱٬۲۶۴ نشانی آماده در DB؛ هر صفحه آبجکت owner = **کارشناس ثبت‌کننده {name, mobile}** (کشف PN-055: ۱٬۲۱۹/۱٬۲۷۳ موفق با موبایل ۱۰۰٪)

**رشد سایت ۱٬۳۱۳ → ۲٬۱۱۲ (۶۰٪+) یعنی ارزش تازهٔ خزش فاز ۲ برای M1.**

## ۴) R3 — Worker موقت Cloudflare

مستقر شد (`wrangler deploy --temporary` → mkt-bridge.lime-donut.workers.dev · whitelist فقط melketun) اما:
- چالش ربات Cloudflare روی workers.dev حساب موقت (۴۰۳ Just a moment)
- خطای **1042** (حساب موقت CloudFetcher خروجی fetch به IP مقصد را ممنوع می‌کند)

**حکم صادقانه:** R3 با حساب موقت ممکن نیست؛ Worker دائمی melka-proxy فقط ملک‌تبریز را می‌پذیرد و بدون OAuth مالک قابل‌تغییر نیست → مسیر مؤثر: فاز ۳ (رلهٔ گوشی).

## ۵) فاز ۳ — زیرساخت رلهٔ ملکتون (ساخته شد · یک اقدام تا فعال)

تغییرات افزایشی (قانون دادهٔ مقدس · صفر auto-execute):

| لایه | تغییر | تست |
|---|---|---|
| `prisma/schema.prisma` | ستون `RelayQueue.responseSetCookie` (افزودنی) | db push روی هر دو DB ✓ |
| `src/lib/melk-api/relay.ts` | `MKT_RELAY_ALLOWED_HOSTS` + `enqueueMktRelayRequest` + `relayMktCall` (صف‌گذاری/انتظار/دی‌داپ) + `completeRelayRequest(setCookieB64)` | ۲۴ تست رله سبز |
| `src/app/api/mobile-relay/result/route.ts` | پذیرش فیلد `setCookieB64` از گوشی | tsc ✓ |
| `src/lib/melk-api/relay-script.ts` (نسل تازهٔ گوشی) | whitelist ملکتون + خواب قانون ۱۳ (۳ث/۲ث) + عبور Cookie/XSRF/Inertia/UA + اسیر Set-Cookie | تولید ۷۴٬۵۳۴ بایت · `bash -n` ✓ |
| `src/lib/integrations/melketun/mkt-relay-transport.ts` (جدید) | mktFetch دولایه: مستقیم → رله با مدار بازکننده | گارد ۸تایی سبز |
| `src/lib/integrations/melketun/mkt-connector.ts` | ترنسپورت mktFetch + تاخیر ۳ث (قانون ۱۳) + جذب کوکی رله + ترمیم باگ نحوی قدیمی | tsc ✓ |
| `src/lib/integrations/melketun/mkt-public-site.ts` (جدید) | خزندهٔ فاز ۲: فهرست + جزئیات + درج افزایشی ME-keyed | گارد سبز |
| `scripts/mkt-live-extraction/run-mkt-live.ts` (جدید) | رانر فاز ۲+۳+۵ + AuditLog + جدول قبل/بعد | آماده |
| `tests/dir-mkt-live-extraction.test.ts` (جدید) | ۸ گارد (میزبان/کوکی/regex/تاخیرها/whitelist) | ۸/۸ سبز |

**وضعیت دستگاه مالک:** `poco-f3-04863a` در زمان کشف زنده (ضربان ~۲۰ دقیقه پیش) آنلاین بود؛ در لحظهٔ ثبت این گزارش ضربانش به ~۸۰ دقیقه رسیده (MIUI/Termux خوابیده) — طبیعی و درمان‌پذیر: باز کردن Termux توسط مالک نگهبان را بیدار می‌کند؛ دستور نصبِ نسل تازه این را هم خودکار انجام می‌دهد.

## ۶) فاز ۵ — پوشش «قبل» (شاهد coverage-before.json)

| شاخص | شمار | پوشش |
|---|---|---|
| M1 کل آگهی | ۵٬۱۸۱ | ۱۰۰٪ |
| M1 مالک واقعی | ۵۳ | ۱.۰٪ (سقف RBAC) |
| M1 موبایل مالک | ۵۳ | ۱.۰٪ |
| M1 آدرس | ۷۷۳ | ۱۴.۹٪ |
| M1 GPS | ۰ | ۰٪ |
| M1 کارشناس (فایلر) | ۵٬۱۸۱ | ۱۰۰٪ |
| M1 نشانی عمومی | ۱٬۲۶۴ | ۲۴.۴٪ |
| M2 کل درخواست | ۴٬۰۰۶ | — |
| M2 نام متقاضی | ۴۴۷ | ۱۱.۲٪ |
| M2 موبایل متقاضی | ۲۹ | ۰.۷٪ |
| M4 کارشناس | ۹۲ | — |

هدف پس از فعال‌سازی: +۵۰۰ رکورد مالک/کارشناس و +۱۰۰ متقاضی (معیار فرمان) از منابع زندهٔ ۲٬۱۱۲ عمومی + ۵۰/۱۹ خصوصی + کارشناسان.

## ۷) کارهای باقی‌مانده (شفاف)

1. **تایید ساختار props سایت عمومی** (کلید دقیق فهرست در data-page) — سقف ۱۵ فراخوانی WebFetch این پیام پر شد؛ در پیام بعدی با ۱-۲ فراخوانی تایید می‌شود (خزنده با استخراج دفاعی نوشته شده و خودش کلید را می‌کاود و گزارش می‌کند).
2. **اجرای کامل پس از اقدام مالک** (نصب نسل تازهٔ رله) — رانر آماده است.

## ۸) زنجیرهٔ شواهد (قانون ۲۰)

۶ رکورد AuditLog: `DIR_MKT_LIVE_PHASE1` · `DIR_MKT_LIVE_PHASE4` · `DIR_MKT_LIVE_PHASE2` · `DIR_MKT_LIVE_R3_WORKER` · `DIR_MKT_LIVE_PUBLIC_PROXIES` · `DIR_MKT_LIVE_RELAY_STATUS` — هرکدام با `endpoint:status:row_count:duration_ms` کامل.
