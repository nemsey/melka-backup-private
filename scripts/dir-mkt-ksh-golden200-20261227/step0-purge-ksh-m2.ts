/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · گام صفر — پاک‌سازی سوگیری KSH M2
 * ---------------------------------------------------------------------------
 * ۳ ردیف M2 کلانشهر نام کارشناس (خانم امامی ×۲ · رضا نقش ×۱) در ستون متقاضی
 * دارند (الگوی تاریخی پیش از ستون actorName). قانون ۱۶: تهی صادقانه بهتر از
 * نام نادرست. actorName ثبت‌کنندهٔ واقعی را نگه می‌دارد.
 * KSH-1466 مالک واقعی (رضا نقش · سهم ۱۰۰٪ از CRM خود کلانشهر · تنها یک رکورد)
 * دادهٔ اثبات‌شدهٔ منبع است — حذف نمی‌شود (خود-آگهی کارشناس؛ سند در گزارش).
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const db = new PrismaClient();
  const targets = [
    { id: "6d3088e5-319f-4238-99bb-3782d4767fd2", name: "خانم امامی" },
    { id: "18fd40e8-2ab1-4523-8625-ea89adb6c113", name: "خانم امامی" },
    { id: "4d8fc0dc-f2c8-490d-b029-a85f150d591b", name: "رضا   نقش" },
  ];
  for (const t of targets) {
    const r = await db.requestRecord.update({
      where: { id: t.id },
      data: {
        customerName: null,
        rawCustomerName: null,
        fieldChanges: JSON.stringify([
          {
            at: new Date().toISOString(),
            kind: "purge",
            field: "customerName",
            reason: "expert-name-in-applicant-column",
            directive: "DIR-MKT-KSH-GOLDEN200-20261227",
            witness: t.name,
            law: "L16-honest-empty",
          },
        ]),
      },
      select: { id: true, customerName: true, actorName: true },
    });
    console.log(`purged ${t.id.slice(0, 8)} → customerName=${r.customerName} (registrar kept: ${r.actorName})`);
  }
  // راستی‌آزمایی نهایی
  const ksh = await db.requestRecord.findMany({ where: { source: "kalanshahr" }, select: { customerName: true, customerMobile: true } });
  const profiles = await db.expertProfile.findMany({ where: { tenantId: "kalanshahr" }, select: { fullName: true } });
  const norm = (s: string) => s.replace(/[\u200c\s]+/g, " ").replace(/[ىي]/g, "ی").replace(/ك/g, "ک").trim().toLowerCase();
  const names = new Set(profiles.map((p) => norm(p.fullName)));
  const hits = ksh.filter((r) => r.customerName && names.has(norm(r.customerName))).length;
  console.log(`post-purge verification: expertNameInApplicant=${hits} (expect 0) · named=${ksh.filter((r) => r.customerName?.trim()).length}/${ksh.length}`);
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
