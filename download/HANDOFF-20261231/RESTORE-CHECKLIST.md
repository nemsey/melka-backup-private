# RESTORE CHECKLIST — ملکا (PN-HANDOFF-001)

## شناسهٔ نشست قبلی
- Handoff ID: PN-HANDOFF-001
- Created At: 2026-12-31T21:47:00Z
- HEAD: 82e09ab035d3054dd261f1ea29f6462acdc53056
- Last Working Build: 0f41a38a-20261231-2107 (live) · c01119a3-20261231-0636 (vault snapshot)

## وضعیت در لحظهٔ انتقال
- اپ: سالم (داخل کانتینر — سلامت ok · صفحه ۲۰۰ · CSS ۲۰۰)
- دسترسی: قطع (لبهٔ پلتفرم — رجیستری مسیر کنترل‌پلن)
- داده: سالم (integrity_check=ok · ملک ۴۴٬۵۳۶ · درخواست ۳۲٬۵۱۶ · معامله ۱٬۱۷۹ · کارشناس ۴۰۲ · کاربر ۵)
- علت: خرابی کنترل‌پلن پلتفرم (خارج از کنترل — INC-CONTROL-PLANE-20261231)

## گام‌های بازیابی

### گام ۰ — بررسی اولیه
```bash
cd /home/z/my-project
git fetch --all
git log -1 --oneline
```

### گام ۱ — بررسی سلامت DB
```bash
sqlite3 db/custom.db "PRAGMA integrity_check;"
sqlite3 db/custom.db "SELECT 'PropertyRecord', COUNT(*) FROM PropertyRecord UNION ALL SELECT 'RequestRecord', COUNT(*) FROM RequestRecord UNION ALL SELECT 'TransactionRecord', COUNT(*) FROM TransactionRecord;"
```
انتظار: integrity=ok · PropertyRecord ≥ ۴۴٬۵۳۶ · RequestRecord ≥ ۳۲٬۵۱۶ · TransactionRecord ≥ ۱٬۱۷۹

### گام ۲ — همگام‌سازی با GitHub
```bash
git reset --hard origin/main
```
انتظار: HEAD = 82e09ab0 (یا کامیت جدیدتر handoff)

### گام ۳ — نصب وابستگی‌ها (اگر node_modules نبود)
```bash
bun install --frozen-lockfile
bun add playwright@1.57.0 --no-save
```

### گام ۴ — بوت رسمی
```bash
bash start.sh
```
(مسیر پایدار: گارد بازیابی → بیلد در صورت نبود → سرور production — حداقل ۹۰ ثانیه منتظر بمانید)

### گام ۵ — راستی‌آزمایی
```bash
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS http://127.0.0.1:3000/api/version
curl -I http://127.0.0.1:3000/
```
انتظار: ok:true · gitSha == HEAD · HTTP 200

## علائم توقف
- integrity_check ≠ ok → توقف
- شمارش‌ها مغایر انتظار → توقف
- git reset به sha متفاوت → توقف + گزارش

## وضعیت پس از بازیابی موفق
- اپلیکیشن روی پورت 3000
- BUILD_ID = HEAD (دکترین G3)
- داده‌ها سالم
- ماموریت‌ها همه زنده (شاهکار تطبیق ۹ بُعدی · رفع سوگیری الهه عبدلهی · متقاضی‌یاب طلایی KSH)

## نکات مهم برای نشست تازه
1. این حادثه هیچ ربطی به کد نداشت (رشتهٔ خطا در کد صفر occurrence · اثبات ناوردگی)
2. داده‌ها ۱۰۰٪ سالم‌اند (integrity ok · شمارش‌ها ثبت‌شده)
3. ماموریت‌های قبلی در تاریخ شاخه main محفوظ‌اند (کامیت‌های 1a6feeb9 · c951534a · d7dcbb50)
4. اگر مشکل دسترسی هنوز باقی بود، به مالک اطلاع دهید — عیب در کنترل‌پلن پلتفرم است
5. کانتینر امروز سه بار ریست شد؛ سیستم رستاخیز خودکار هر بار اپ را برگرداند — الگویDIR-RESURRECT-BUILD-001
