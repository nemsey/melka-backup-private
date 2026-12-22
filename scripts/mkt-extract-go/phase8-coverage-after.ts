/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۸ — coverage-after.json
 * سنجه‌ها عیناً همان کوئری‌های مرجع coverage-report.py (DIR-MKT-LIVE-EXTRACTION)
 * تا مقایسهٔ قبل/بعد درست باشد — بدون هیچ تغییر تعریف.
 */
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";

const db = new PrismaClient();

async function q(sql: string): Promise<number> {
  const r = (await db.$queryRawUnsafe(sql)) as Array<{ c: number | bigint }>;
  return Number(r[0]?.c ?? 0);
}

async function main() {
  const [m1Total, m1RealOwner, m1OwnerMobile, m1Address, m1Gps, m1Expert, m1PublicUrl] = await Promise.all([
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun'"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND rawOwnerName IS NOT NULL AND rawOwnerName!=''"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND ownerMobile IS NOT NULL AND ownerMobile!=''"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND address IS NOT NULL AND address!=''"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND detailsJson LIKE '%\"lat\"%'"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND ownerName IS NOT NULL AND ownerName!=''"),
    q("SELECT COUNT(*) AS c FROM PropertyRecord WHERE tenantId='melketun' AND publicUrl IS NOT NULL AND publicUrl!=''"),
  ]);
  const [m2Total, m2Name, m2Mobile, m4Total] = await Promise.all([
    q("SELECT COUNT(*) AS c FROM RequestRecord WHERE tenantId='melketun'"),
    q("SELECT COUNT(*) AS c FROM RequestRecord WHERE tenantId='melketun' AND customerName IS NOT NULL AND customerName!=''"),
    q("SELECT COUNT(*) AS c FROM RequestRecord WHERE tenantId='melketun' AND customerMobile IS NOT NULL AND customerMobile!=''"),
    q("SELECT COUNT(*) AS c FROM ExpertProfile WHERE tenantId='melketun'"),
  ]);

  const after = {
    generatedAt: new Date().toISOString(),
    tenant: "melketun",
    m1: { total: m1Total, realOwner: m1RealOwner, ownerMobile: m1OwnerMobile, address: m1Address, gps: m1Gps, expert: m1Expert, publicUrl: m1PublicUrl },
    m2: { total: m2Total, customerName: m2Name, customerMobile: m2Mobile },
    m4: { total: m4Total },
    honestNotes: [
      "DIR-MKT-EXTRACT-GO-003 · فاز ۵ (تنها فاز داده‌ایِ اجراشده): +۲ نام از عنوان (۵۶۸ → ۵۷۰) — بقیهٔ عنوان‌های M2 عمومی‌اند (قانون ۱۶: صفر جعل)",
      "فازهای ۲/۳/۴/۶ اجرا نشد — خارج از مرز مصوب (توضیح کامل در FINAL-REPORT.md)",
      "سقف RBAC حساب (is_admin=0): نمای خصوصی CRM = ۵۰ آگهی/۱۹ درخواست — ستون‌های خالی = «محدود به سیاست CRM»",
    ],
  };

  writeFileSync("/home/z/my-project/download/DIR-MKT-EXTRACT-GO-003/coverage-after.json", JSON.stringify(after, null, 2));
  console.log(JSON.stringify(after, null, 2));
}

main().catch((e) => { console.error("FAIL:", e); process.exit(1); }).finally(() => db.$disconnect());
