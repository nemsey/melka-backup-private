/**
 * گام صفر — راستی‌آزمایی MKT (پس از DIR-MKT-GOLDEN100-20261226)
 * ۱) آیا نام/موبایل کارشناس به اشتباه در ستون مالک M1 یا متقاضی M2 نشسته؟
 * ۲) آیا نتایج گزارش واقعاً در DB اعمال شده‌اند؟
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
  return (n || "").trim().replace(/\s+/g, " ");
}

async function main() {
  // ===== موبایل/نام کارشناسان MKT (M4 دپارتمان melketun) =====
  const expProfile = await db.expertProfile.findMany({
    where: { tenantId: "melketun" },
    select: { fullName: true, mobile: true },
  });
  const expRecord = await db.expertRecord.findMany({
    where: { tenantId: "melketun" },
    select: { fullName: true, mobile: true },
  });
  const expertMobiles = new Set<string>();
  const expertNames = new Set<string>();
  for (const e of [...expProfile, ...expRecord]) {
    const m = normMobile(e.mobile);
    if (m.length >= 10) expertMobiles.add(m.length > 10 ? m.slice(-10) : m);
    const n = normName(e.fullName);
    if (n) expertNames.add(n);
  }
  console.log(`[MKT] M4 کارشناسان: ExpertProfile=${expProfile.length} · ExpertRecord=${expRecord.length} · موبایل یکتا=${expertMobiles.size} · نام یکتا=${expertNames.size}`);

  // ===== ۱) MKT M1 — سوگیری مالک =====
  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, propertyCode: true, ownerName: true, ownerMobile: true },
  });
  let m1HitMobile = 0;
  const m1MobileSamples: string[] = [];
  let m1HitName = 0;
  const m1NameSamples: string[] = [];
  for (const r of m1) {
    const m = normMobile(r.ownerMobile);
    if (m) {
      const key = m.length > 10 ? m.slice(-10) : m;
      if (expertMobiles.has(key)) {
        m1HitMobile++;
        if (m1MobileSamples.length < 12) m1MobileSamples.push(`${r.propertyCode}: ${r.ownerMobile} (${r.ownerName})`);
      }
    }
    const n = normName(r.ownerName);
    if (n && expertNames.has(n)) {
      m1HitName++;
      if (m1NameSamples.length < 12) m1NameSamples.push(`${r.propertyCode}: ${r.ownerName} (${r.ownerMobile})`);
    }
  }
  console.log(`\n[MKT] M1 کل=${m1.length}`);
  console.log(`[MKT] M1 مالک=موبایل کارشناس: ${m1HitMobile} ${m1HitMobile > 0 ? "⛔ آلودگی" : "✅ صفر"}`);
  m1MobileSamples.forEach((s) => console.log(`   ⛔ ${s}`));
  console.log(`[MKT] M1 مالک=نام کارشناس(دقیق): ${m1HitName} ${m1HitName > 0 ? "⚠️ بازبینی" : "✅ صفر"}`);
  m1NameSamples.forEach((s) => console.log(`   ⚠️ ${s}`));

  const withName = m1.filter((r) => (r.ownerName || "").trim()).length;
  const withMobile = m1.filter((r) => (r.ownerMobile || "").trim()).length;
  console.log(`[MKT] M1 پوشش مالک: نام=${withName} (${pct(withName, m1.length)}) · موبایل=${withMobile} (${pct(withMobile, m1.length)}) — انتظار گزارش: نام=۶۶ · موبایل=۱۱۰`);

  // ===== ۲) MKT M2 — سوگیری متقاضی =====
  const m2 = await db.requestRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, armRequestId: true, customerName: true, customerMobile: true },
  });
  let m2HitMobile = 0;
  const m2MobileSamples: string[] = [];
  let m2HitName = 0;
  const m2NameSamples: string[] = [];
  for (const r of m2) {
    const m = normMobile(r.customerMobile);
    if (m) {
      const key = m.length > 10 ? m.slice(-10) : m;
      if (expertMobiles.has(key)) {
        m2HitMobile++;
        if (m2MobileSamples.length < 12) m2MobileSamples.push(`${r.armRequestId || r.id}: ${r.customerMobile} (${r.customerName})`);
      }
    }
    const n = normName(r.customerName);
    if (n && expertNames.has(n)) {
      m2HitName++;
      if (m2NameSamples.length < 12) m2NameSamples.push(`${r.armRequestId || r.id}: ${r.customerName} (${r.customerMobile})`);
    }
  }
  console.log(`\n[MKT] M2 کل=${m2.length}`);
  console.log(`[MKT] M2 متقاضی=موبایل کارشناس: ${m2HitMobile} ${m2HitMobile > 0 ? "⛔ آلودگی" : "✅ صفر"}`);
  m2MobileSamples.forEach((s) => console.log(`   ⛔ ${s}`));
  console.log(`[MKT] M2 متقاضی=نام کارشناس(دقیق): ${m2HitName} ${m2HitName > 0 ? "⚠️ بازبینی" : "✅ صفر"}`);
  m2NameSamples.forEach((s) => console.log(`   ⚠️ ${s}`));

  const m2Name = m2.filter((r) => (r.customerName || "").trim()).length;
  const m2Mobile = m2.filter((r) => (r.customerMobile || "").trim()).length;
  console.log(`[MKT] M2 پوشش متقاضی: نام=${m2Name} (${pct(m2Name, m2.length)}) · موبایل=${m2Mobile} (${pct(m2Mobile, m2.length)}) — انتظار گزارش: نام=۵۷۷ · موبایل=۱۸۱`);

  // ===== ۳) AuditLog — شواهد اجرا =====
  const logs = await db.auditLog.findMany({
    where: {
      action: { in: ["MKT_OWNER_GOLDEN_CRAWL", "MKT_OWNER_FILER_PURGE", "MKT_OWNER_INDEX_RESOLVE", "MKT_SITE_REQUESTS_GOLDEN"] },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { action: true, detail: true, createdAt: true },
  });
  console.log(`\n[MKT] AuditLog (${logs.length} آخر):`);
  for (const l of logs) console.log(`   ${l.createdAt.toISOString()} · ${l.action} · ${(l.detail || "").slice(0, 140)}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
