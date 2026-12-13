-- DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (ثانیاً · حکم شورا ۱۴۰۵/۱۰/۰۳) — خزانه سشن مادر
-- به‌جای رمز عبور، سشن مرورگر مالک (Cookies + LocalStorage) هر دپارتمان ذخیره می‌شود —
-- AES-256-GCM با MELK_TOKEN_KEY؛ تزریق مستقیم به Context مرورگر (Mother Session Injection).

-- CreateTable
CREATE TABLE "DepartmentSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "department" TEXT NOT NULL,
    "payloadEnc" TEXT NOT NULL,
    "via" TEXT NOT NULL DEFAULT 'owner-bootstrap',
    "obtainedAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentSession_department_key" ON "DepartmentSession"("department");

-- CreateIndex
CREATE INDEX "DepartmentSession_expiresAt_idx" ON "DepartmentSession"("expiresAt");
