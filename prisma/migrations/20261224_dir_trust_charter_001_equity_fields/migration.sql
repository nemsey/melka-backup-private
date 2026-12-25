-- DIR-TRUST-CHARTER-001 (اقدام ۲) — فیلدهای ساختار مالکیتی/شورایی DepartmentRegistry
-- چارتر حاکمیتی ملکا (Melka Equity Charter) — صاحبان شش دپارتمان: سهامدار + عضو شورای متخصصین
-- اعمال رسمی پروژه از مسیر prisma db push است (سنت db push، بدون migrations table)؛
-- این پوشه شاهد SQL مهاجرت برای ممیزی است.

ALTER TABLE "DepartmentRegistry" ADD COLUMN "shareholderSince" DATETIME;
ALTER TABLE "DepartmentRegistry" ADD COLUMN "councilMemberSince" DATETIME;
ALTER TABLE "DepartmentRegistry" ADD COLUMN "equityPercentage" REAL;
ALTER TABLE "DepartmentRegistry" ADD COLUMN "authorizationStatus" TEXT;

-- ثبت پرچم چارتر برای شش دپارتمان سهامدار (کلید جاودانه — ماده ۵):
-- MTB (ملک تبریز) · KSH (کلانشهر) · RLM (رویال‌ملک) · AZM (آذرملک) · ASH (آشیانه) · MKT (ملکتون)
-- تاریخ پیوستن: ۱۴۰۵/۱۰/۱۱ (تاریخ اعتبار چارتر) = 2027-01-01 — قابل ویرایش توسط مالک
UPDATE "DepartmentRegistry"
SET "authorizationStatus" = 'owner_shareholder_council_member',
    "shareholderSince" = '2027-01-01 00:00:00',
    "councilMemberSince" = '2027-01-01 00:00:00'
WHERE "code" IN ('MTB', 'KSH', 'RLM', 'AZM', 'ASH', 'MKT');
