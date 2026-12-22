-- DIR-IG-PURGE-001 (دستور مالک ۲۰۲۶-۱۲-۲۳ · گام اول): حذف فراکامل «اتصال به اینستاگرام»
-- طبق دستور مالک: بخش تنظیمات + چراغ وضعیت اتصال + روت‌های API + lib/instagram حذف فراکامل شدند؛
-- جداول اختصاصی این قابلیت نیز می‌افتند. شاهد صادقانه (قانون ۱۶):
--   InstagramConnection = ۰ ردیف · InstagramPostLog = ۰ ردیف (پیش از حذف — هیچ دادهٔ مقدسی حذف نشد).
-- ستون‌های دادهٔ مقدس PropertyRecord.addedToInsta (۱۳۴ پرچم تاریخی) و
-- ListingRecord.instagram* عیناً محفوظ ماندند (قانون دادهٔ مقدس — صفر حذف).

-- DropTable
DROP TABLE IF EXISTS "InstagramConnection";

-- DropTable
DROP TABLE IF EXISTS "InstagramPostLog";
