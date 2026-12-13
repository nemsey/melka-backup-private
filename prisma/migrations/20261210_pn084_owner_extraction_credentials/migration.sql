-- PN-084 (DIR-OWNER-EXTRACTION-SUPREME · ۱۴۰۵/۰۹/۲۳ · «دستور ۱») — خزانهٔ اعتبارنامهٔ دپارتمان‌ها
-- راز (رمز عبور/توکن) فقط رمزنگاری‌شده AES-256-GCM ذخیره می‌شود — هرگز متن‌ساده.

-- CreateTable
CREATE TABLE "DepartmentCredential" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "department" TEXT NOT NULL,
    "username" TEXT,
    "encSecret" TEXT NOT NULL,
    "secretKind" TEXT NOT NULL DEFAULT 'password',
    "loginMode" TEXT,
    "lastStatus" TEXT,
    "lastError" TEXT,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentCredential_department_key" ON "DepartmentCredential"("department");
