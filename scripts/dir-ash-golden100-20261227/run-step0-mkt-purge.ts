/**
 * اجرای واقعی شاهکار — گام صفر (پاک‌سازی MKT) + گام اول (پیوند طلایی ASH)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function pct(n: number, d: number) {
  return d === 0 ? "0%" : `${((n / d) * 100).toFixed(1)}%`;
}
function normMobile(m: string | null | undefined): string {
  return (m || "").replace(/\D/g, "");
}
function normName(n: string | null | undefined): string {
  return (n || "").trim().replace(/\s+/g, " ").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, "");
}

async function main() {
  /* ═══════════ گام صفر — MKT: پاک‌سازی ۴۴ موبایل کارشناسی + نام‌های حساب آژانسی ═══════════ */
  const [profile, record] = await Promise.all([
    db.expertProfile.findMany({ where: { tenantId: "melketun" }, select: { fullName: true, mobile: true } }),
    db.expertRecord.findMany({ where: { tenantId: "melketun" }, select: { fullName: true, mobile: true } }),
  ]);
  const expertMobiles = new Set<string>();
  const expertNames = new Set<string>();
  for (const e of [...profile, ...record]) {
    const m = normMobile(e.mobile);
    if (m.length >= 10) expertMobiles.add(m.slice(-10));
    const n = normName(e.fullName);
    if (n) expertNames.add(n);
  }

  // M1: موبایل کارشناسی در ستون مالک (بدون rawOwnerName اثبات‌شده)
  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "melketun", ownerMobile: { not: null }, rawOwnerName: null },
    select: { id: true, propertyCode: true, ownerName: true, ownerMobile: true, rawSourceVersion: true, detailsJson: true },
  });
  const m1Purge: string[] = [];
  for (const r of m1) {
    const m = normMobile(r.ownerMobile);
    if (!m) continue;
    const key = m.length > 10 ? m.slice(-10) : m;
    // مصون‌های اثبات‌شدهٔ مالک واقعی
    if (r.rawSourceVersion === "melketun-crm" || r.rawSourceVersion === "melketun-crm-public") continue;
    let details: Record<string, unknown> = {};
    try { details = JSON.parse(r.detailsJson ?? "{}"); } catch { /* */ }
    if (details.owner_kind === "مالک (کاربر مستقیم سایت)") continue;
    if (expertMobiles.has(key)) m1Purge.push(r.id);
  }
  for (let i = 0; i < m1Purge.length; i += 200) {
    await db.propertyRecord.updateMany({
      where: { id: { in: m1Purge.slice(i, i + 200) } },
      data: { ownerMobile: null, lastModifiedBy: "owner_purge_filer", lastModifiedAt: new Date() },
    });
  }
  console.log(`[گام صفر] MKT M1: ${m1Purge.length} موبایل کارشناسی باقی‌مانده از ستون مالک پاک شد (ریشه: رجیستری تک‌منبعی → دوگانه شد)`);

  // M2: نام/موبایل کارشناسی + نام حساب آژانسی در ستون متقاضی
  const m2 = await db.requestRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, requestCode: true, customerName: true, customerMobile: true, rawCustomerName: true },
  });
  const bothPurge: string[] = [];
  const mobilePurge: string[] = [];
  const namePurge: string[] = [];
  const ACCOUNT_RE = /کاربر ملکتون|ملکتون/;
  for (const r of m2) {
    const nameKey = normName(r.customerName).replace(/\s+/g, "");
    const mob = normMobile(r.customerMobile);
    const mobileIsExpert = !!mob && mob.length >= 10 && expertMobiles.has(mob.slice(-10));
    const nameIsExpert = !!nameKey && [...expertNames].some((n) => n.replace(/\s+/g, "") === nameKey);
    const nameIsAccount = ACCOUNT_RE.test(r.customerName ?? "");
    if (mobileIsExpert) {
      if (nameIsExpert || nameIsAccount) bothPurge.push(r.id);
      else mobilePurge.push(r.id);
      continue;
    }
    if (nameIsAccount || (nameIsExpert && !mob)) {
      if ((r.customerName ?? "").trim() !== "") namePurge.push(r.id);
    }
  }
  for (let i = 0; i < bothPurge.length; i += 200) {
    await db.requestRecord.updateMany({
      where: { id: { in: bothPurge.slice(i, i + 200) } },
      data: { customerName: null, rawCustomerName: null, customerMobile: null, rawCustomerMobile: null, lastModifiedBy: "applicant_purge_expert", lastModifiedAt: new Date() },
    });
  }
  for (let i = 0; i < mobilePurge.length; i += 200) {
    await db.requestRecord.updateMany({
      where: { id: { in: mobilePurge.slice(i, i + 200) } },
      data: { customerMobile: null, rawCustomerMobile: null, lastModifiedBy: "applicant_purge_expert", lastModifiedAt: new Date() },
    });
  }
  for (let i = 0; i < namePurge.length; i += 200) {
    await db.requestRecord.updateMany({
      where: { id: { in: namePurge.slice(i, i + 200) } },
      data: { customerName: null, rawCustomerName: null, lastModifiedBy: "applicant_purge_account", lastModifiedAt: new Date() },
    });
  }
  console.log(`[گام صفر] MKT M2: ${bothPurge.length} نام+موبایل کارشناسی · ${mobilePurge.length} موبایل کارشناسی · ${namePurge.length} نام حساب آژانسی پاک شد (موبایل واقعی متقاضی محفوظ)`);

  // همچنین رکوردهای تاریخی M1 که نام «کاربر ملکتون» را در ستون مالک دارند؟
  const m1AccountName = await db.propertyRecord.count({
    where: { tenantId: "melketun", rawOwnerName: { not: null } },
  });
  console.log(`[گام صفر] MKT M1 rawOwnerName (مالک اثبات‌شده): ${m1AccountName} — دست‌نخورده ✓`);

  await db.auditLog.create({
    data: {
      action: "MKT_APPLICANT_FILER_PURGE", actor: "dir-ash-golden100-step0",
      detail: `melketun:m1_owner_mobiles=${m1Purge.length}:m2_both=${bothPurge.length}:m2_mobiles=${mobilePurge.length}:m2_names=${namePurge.length}`,
      createdAt: new Date(),
    },
  });

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
