-- PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶) — ایندکس‌های افزودنی ستون‌های پرکاربرد فیلترها
-- قانون ۱۴ (افزایشی-تنها): صفر تغییر ستون · صفر حذف — فقط CREATE INDEX IF NOT EXISTS
-- هدف: فیلترهای پرمصرف فهرست‌های M1/M2 (دسته‌بندی/نوع ملک/نوع ساختمان/متراژ/منطقه)
-- بدون این ایندکس‌ها فیلترِ tradeTypeName فهرست ۲۹k ردیفی را Table-scan می‌کند.
CREATE INDEX IF NOT EXISTS "PropertyRecord_tradeTypeName_idx" ON "PropertyRecord"("tradeTypeName");
CREATE INDEX IF NOT EXISTS "PropertyRecord_areaName_idx" ON "PropertyRecord"("areaName");
CREATE INDEX IF NOT EXISTS "PropertyRecord_propertyTypeName_idx" ON "PropertyRecord"("propertyTypeName");
CREATE INDEX IF NOT EXISTS "PropertyRecord_meterage_idx" ON "PropertyRecord"("meterage");
CREATE INDEX IF NOT EXISTS "RequestRecord_tradeTypeName_idx" ON "RequestRecord"("tradeTypeName");
CREATE INDEX IF NOT EXISTS "RequestRecord_propertyTypeName_idx" ON "RequestRecord"("propertyTypeName");
CREATE INDEX IF NOT EXISTS "RequestRecord_buildingTypeName_idx" ON "RequestRecord"("buildingTypeName");
