-- DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور دوم · حکم شورا) — رجیستری دینامیک دپارتمان‌ها
-- «ما نمی‌توانیم کدها را برای هر دپارتمان جدیدی که اضافه می‌شود، دستی تغییر دهیم.
--   سیستم باید خودش با دپارتمان‌های جدید هم‌زیست شود.»
-- افزودن دپارتمان جدید = فقط یک رکورد در این جدول (Auto-Registration): خزانه سشن
-- خودکار ساخته می‌شود، موتور Playwright فعال می‌شود و داده در M1/M2 می‌نشیند.

-- CreateTable
CREATE TABLE "DepartmentRegistry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "syncInterval" INTEGER NOT NULL DEFAULT 360,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentRegistry_code_key" ON "DepartmentRegistry"("code");

-- CreateIndex
CREATE INDEX "DepartmentRegistry_isActive_idx" ON "DepartmentRegistry"("isActive");
