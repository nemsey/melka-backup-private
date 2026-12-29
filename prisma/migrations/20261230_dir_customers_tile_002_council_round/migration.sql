-- DIR-CUSTOMERS-TILE-002 — بازخورد شورا ۲۰۲۶-۱۲-۳۰ (گام سوم · رابعاً)
-- ستون‌های «قیمت» و «منطقه» در جدول پرونده‌های کاشی مشتریان — اطلاعات از
-- فهرست درخواست (اسنپ‌شات هنگام ثبت مشتری؛ همان مقدار در ژورنال بقا).
-- افزودنی-تنها: دو ستون nullable — صفر تغییر روی دادهٔ موجود.
-- اعمال رسمی پروژه از مسیر prisma db push است (سنت db push، بدون migrations
-- table)؛ این پوشه شاهد SQL ممیزی است.

-- 1) برچسب بازهٔ قیمت متقاضی — عین قالب ستون قیمت M2 («از X تا Y تومان»)
ALTER TABLE "CustomerCaseRecord" ADD COLUMN "priceLabel" TEXT;

-- 2) نام مناطق درخواستی — اسنپ‌شات از areaNamesJson ردیف درخواست
ALTER TABLE "CustomerCaseRecord" ADD COLUMN "regionLabel" TEXT;
