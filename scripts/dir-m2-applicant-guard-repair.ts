/**
 * DIR-M2-APPLICANT-GUARD-001 — ترمیم دادهٔ ستون متقاضی (گام دوم مالک · نکتهٔ مهم)
 * «در ستون متقاضی به اشتباه نام و موبایل کارشناس ثبت نشود و فقط نام درخواست‌دهنده+موبایل ثبت گردد»
 * ردیف‌های M2 که نام+موبایل متقاضی‌شان دقیقاً با هویت یک کارشناس همان دپارتمان
 * (رجیستری M4 ملکا) یکی است → ستون متقاضی صادقانه تهی می‌شود.
 */
import { PrismaClient } from "@prisma/client";

function normalizeName(name: string): string {
  return name.replace(/[\u200c\s]+/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک").trim();
}
function normalizeMobile(mobile: string): string {
  return mobile.replace(/\D/g, "").replace(/^(98|0098)/, "0");
}

async function main() {
  const db = new PrismaClient();
  const experts = await db.expertProfile.findMany({
    where: { fullName: { not: null }, mobile: { not: null } },
    select: { tenantId: true, fullName: true, mobile: true },
  });
  // نگاشت: tenant → Set<کلید نام|موبایل>
  const guards = new Map<string, Set<string>>();
  for (const e of experts) {
    if (!e.tenantId || !e.fullName || !e.mobile) continue;
    const set = guards.get(e.tenantId) ?? new Set<string>();
    set.add(`${normalizeName(e.fullName)}|${normalizeMobile(e.mobile)}`);
    guards.set(e.tenantId, set);
  }
  console.log(`expert identities loaded: ${[...guards.entries()].map(([t, s]) => `${t}=${s.size}`).join(" · ")}`);

  const requests = await db.requestRecord.findMany({
    where: { customerName: { not: null }, customerMobile: { not: null } },
    select: { id: true, requestCode: true, tenantId: true, customerName: true, customerMobile: true, rawCustomerName: true, rawCustomerMobile: true },
  });
  let repaired = 0;
  const witnesses: string[] = [];
  for (const r of requests) {
    const guard = guards.get(r.tenantId ?? "");
    if (!guard) continue;
    const key = `${normalizeName(r.customerName ?? "")}|${normalizeMobile(r.customerMobile ?? "")}`;
    if (!guard.has(key)) continue;
    await db.requestRecord.update({
      where: { id: r.id },
      data: {
        customerName: null,
        customerMobile: null,
        rawCustomerName: null,
        rawCustomerMobile: null,
        customerNameNorm: null,
        lastModifiedAt: new Date(),
        lastModifiedBy: "dir-m2-applicant-guard-001",
      },
    });
    repaired++;
    if (witnesses.length < 15) witnesses.push(`${r.tenantId}/${r.requestCode}: ${r.customerName} ${r.customerMobile} → تهی`);
  }
  console.log(`\nREPAIRED ${repaired} rows (expert identity in applicant column → null):`);
  for (const w of witnesses) console.log("  ", w);
  await db.$disconnect();
}
main();
