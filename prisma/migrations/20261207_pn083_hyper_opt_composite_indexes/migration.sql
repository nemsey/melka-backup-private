-- PN-083 (Hyper-Optimization · دستور مالک ۱۴۰۵/۰۹/۱۷) — ایندکس‌های ترکیبی مسیر داغ کاتالوگ‌ها
-- قانون ۱۴ (افزایشی-تنها): صفر تغییر ستون · صفر حذف — فقط CREATE INDEX (IF NOT EXISTS اضافه شد تا ایدمپوتنت)
-- هدف (بند ۱-۲): حذف «USE TEMP B-TREE FOR ORDER BY» از کوئری داغ M1/M2 —
--   EXPLAIN پیش از ایندکس: SCAN + USE TEMP B-TREE FOR ORDER BY (مرتب‌سازی ۲۹k/۲۶k ردیف در هر خواندن)
--   EXPLAIN پس از ایندکس: SEARCH PropertyRecord USING INDEX (tenantId, createdAt DESC, id)
-- سنجش زنده (کپی آزمایشگاهی همان DB): M1-full ۲۴۶→۱۸۷ms (-۲۴٪) · M2-full ۴۴۵→۳۴۹ms (-۲۱٪) · صفحهٔ اول <۲ms
CREATE INDEX IF NOT EXISTS "PropertyRecord_tenantId_createdAt_id_idx" ON "PropertyRecord"("tenantId", "createdAt" DESC, "id");
CREATE INDEX IF NOT EXISTS "RequestRecord_tenantId_source_createdAt_id_idx" ON "RequestRecord"("tenantId", "source", "createdAt" DESC, "id");
