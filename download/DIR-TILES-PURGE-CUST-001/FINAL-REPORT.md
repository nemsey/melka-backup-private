# DIR-TILES-PURGE-CUST-001 — گزارش نهایی گام اول مالک (۱۴۰۵/۱۰/۰۴)

## فرمان
«کاشی مدیریت مشتری و ستون ثبت در فهرست درخواست به صورت فراکامل و فراجامع و فراعمیق و چندوجهی و حرفه‌ای و فراژرف حذف شود (به طورکلی بی کم و کاست)»

## شناسه‌ها
- Commit حذف: `317f27ba` — commit ترمیم گارد: `b198c8b8` (هر دو push شده به origin/main)
- BUILD_ID زنده: `b198c8b8-20261222-1853` == HEAD (قانون طلایی برقرار)
- سرور: پورت 3000 = 200 · chunk نخست = 200 · healthz = alive

## دامنهٔ حذف (۱۴ فایل حذف‌شده + پاکسازی کامل ارجاعات)

### حذف‌شده به‌کلی
| گروه | فایل‌ها |
|---|---|
| کاشی | `src/core/tiles/tiles/customer-mgmt/` (index.ts + CustomerMgmtPage.tsx) |
| ستون ثبت | سرستون + سلول + دیالوگ `arm-request/CustomerLogDialog.tsx` + فیلدهای Row + state + callback |
| API | `src/app/api/customer-log/route.ts` + `src/app/api/v1/customer-log/route.ts` (آینهٔ v1) |
| کتابخانه‌ها | `src/lib/request/customer-log.ts` + `customer-log-journal.ts` + `customer-log-types.ts` |
| تست ویژگی | `tests/dir-cust-log-001.test.ts` + `dir-cust-log-002.test.ts` + `dir-cust-list-002.test.ts` |
| ابزار | `scripts/dir-cust-log-002/` (۲ اسکریپت) + `db/custlog-journal.jsonl` (خالی — ۰ بایت) |

### پاکسازی ارجاعات (۱۵ فایل ویرایش‌شده)
- رجیستری کاشی‌ها (`bootstrap.ts`) — هوم **هفت‌تایی** شد (فایل‌یابی · آگهی · درخواست · معاملات · کارشناسان · تغییرات · تنظیمات)
- ناوبری پایین (`BottomNav.tsx`) — **شش آیتم** شد
- دسترسی‌ها (`personnel-access.ts` + `user-model.ts`) — رجیستری **پنج‌تایی**؛ EXPERT پنج کاشی
- کانال SSE `customer-log` از `bus.ts` + `events/route.ts` + `use-live-events.ts` حذف شد
- بازپخش ژورنال بقا از `instrumentation.ts` حذف شد
- تجمع ثبت‌ها از روت M2 (`crm/arm-catalog/requests`) حذف شد — پاسخ سبک‌تر شد
- ۲۱ فایل تست گارد به‌روز شدند + گارد تازه «۲-۰ بازنشستی» در قانون اساسی ۲.۱

## شاهد صادقانهٔ قانون دادهٔ مقدس (قانون ۱۶)
- **ژورنال بقا در لحظهٔ حذف خالی بود**: `wc -l db/custlog-journal.jsonl` = **۰ خط** (۰ بایت)
- **صفر ردیف ثبت در DB**: `SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'` = **۰**
- یعنی ویژگی هرگز استفاده نشده بود و **هیچ نوشتهٔ مالکی** از بین نرفت — حذف بدون خطرِ داده.

## حوادث حین کار و بازیابی
1. **حادثهٔ reset-guard (PN-015/K3)**: در حین اجرای تست‌ها (۱۸:۳۰:۳۹)، گارد پلتفرم وضعیت BUILD-STALE (بیلد زنده 4689ec48 ≠ HEAD 1bd83c16 — وضعیت به‌جامانده از حلقهٔ هوش) را تشخیص داد و `reset --hard` زد → کل کارِ uncommitted پاک شد.
   - **بازیابی**: کامیت stash دوم (8c07aee6) از reflog بازیابی و apply شد؛ ۸ ترمیم تستی پس از stash با اسکریپت `scripts/dir-tiles-purge-cust-001/reapply-test-fixes.py` دوباره اعمال شد.
   - **درس**: قانون تثبیت (commit پس از هر گام) از این پس بی‌وقفه رعایت شد (دو commit سریع + push).
2. **سه خطای تایپ به‌جامانده از نسل U رله** (relay-ws setNoDelay · relayOverview.ws · logWs status) ترمیم شد — tsc اکنون **صفر خطا**.

## راستی‌آزمایی نهایی
- `npx tsc --noEmit` → **صفر خطا**
- `bun test tests/` → **۳۸۸۱ pass / ۲۵ fail** (baseline قبل از تغییر: ۲۶ fail — همهٔ خطاها محیطی/قدیمی: آرتیفکت‌های APK/QR غایب، نشست‌های کهنهٔ live DB، race با کرون‌های Worker)
- همگرایی: disk BUILD_ID == live buildId == git HEAD == `b198c8b8` ✓
- تست‌های ویژهٔ حذف (گارد ۲-۰ قانون اساسی ۲.۱): **سبز** — «هیچ اثر زنده‌ای نماند»
