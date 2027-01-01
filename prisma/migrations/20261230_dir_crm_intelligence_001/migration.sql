-- DIR-CRM-INTELLIGENCE-001 (حکم شورا ۱۴۰۵/۱۰/۱۱ — فاز ۰)
-- فیلد افزایشی هوشمندی مشتق روی جدول پرونده‌های کاشی مشتریان.
-- قانون ۰۱ (Sacred Data): افزودنی-تنها — یک ستون nullable؛ صفر تغییر روی دادهٔ موجود.
-- قانون ۰۲: مقدار این فیلد هم‌زمان با kind: "intelligence_snapshot" در ژورنال
-- زنجیره‌هش ثبت می‌شود (journal_first) تا پس از ریست عیناً بازگردد.
-- اعمال رسمی پروژه از مسیر prisma db push است (سنت پروژه)؛ این پوشه شاهد SQL ممیزی است.

ALTER TABLE "CustomerCaseRecord" ADD COLUMN "derivedIntelligence" TEXT;
