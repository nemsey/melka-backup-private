-- DIR-CUSTOMERS-TILE-001 — موتور پیگیری مشتریان (احیای ستون «ثبت» + کاشی «مشتریان»)
-- دستور مالک (۲۰۲۶-۱۲-۲۹): ستون ثبت فهرست درخواست M2 + کاشی مشتریان + بقای مطلق در برابر ریست.
-- افزودنی-تنها: دو جدول تازه — صفر تغییر روی جداول موجود. اعمال رسمی پروژه از مسیر
-- prisma db push است (سنت db push، بدون migrations table)؛ این پوشه شاهد SQL ممیزی است.

CREATE TABLE "CustomerCaseRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "mobile" TEXT NOT NULL,
    "name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "sourceRequestId" TEXT,
    "linkedRequestIds" TEXT,
    "creatorCode" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "CustomerCaseRecord_mobile_key" ON "CustomerCaseRecord"("mobile");
CREATE INDEX "CustomerCaseRecord_status_idx" ON "CustomerCaseRecord"("status");
CREATE INDEX "CustomerCaseRecord_updatedAt_idx" ON "CustomerCaseRecord"("updatedAt");
CREATE INDEX "CustomerCaseRecord_creatorCode_idx" ON "CustomerCaseRecord"("creatorCode");

CREATE TABLE "CustomerActionRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseMobile" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "result" TEXT,
    "propertyCode" TEXT,
    "note" TEXT,
    "followUpAt" DATETIME,
    "followUpType" TEXT,
    "requestId" TEXT,
    "actorCode" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CustomerActionRecord_caseMobile_createdAt_idx" ON "CustomerActionRecord"("caseMobile", "createdAt");
CREATE INDEX "CustomerActionRecord_followUpAt_idx" ON "CustomerActionRecord"("followUpAt");
CREATE INDEX "CustomerActionRecord_kind_idx" ON "CustomerActionRecord"("kind");
