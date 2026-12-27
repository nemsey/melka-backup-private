/**
 * گام صفر (نسخهٔ نهایی) — کنترل با ستون‌های صحیح UI:
 *   M1 مالک = rawOwnerName + ownerMobile  (ownerName دیتابیسی = ستون کارشناس — درست)
 *   M2 متقاضی = customerName ?? rawCustomerName + customerMobile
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
    if (m.length >= 10) expertMobiles.add(m.slice(-10));
    const n = normName(e.fullName);
    if (n) expertNames.add(n);
  }

  // ===== MKT M1 — ستون مالک واقعی UI =====
  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, propertyCode: true, ownerName: true, rawOwnerName: true, ownerMobile: true, rawSourceVersion: true, detailsJson: true },
  });
  let m1OwnerNameHit = 0, m1OwnerMobileHit = 0;
  const samples: string[] = [];
  for (const r of m1) {
    const rn = normName(r.rawOwnerName);
    const rm = normMobile(r.ownerMobile);
    let hit = false;
    if (rn && expertNames.has(rn)) { m1OwnerNameHit++; hit = true; }
    if (rm && expertMobiles.has(rm.slice(-10))) { m1OwnerMobileHit++; hit = true; }
    if (hit && samples.length < 12) samples.push(`${r.propertyCode}: rawOwnerName=${r.rawOwnerName} · ownerMobile=${r.ownerMobile} · src=${r.rawSourceVersion}`);
  }
  const rawNameCount = m1.filter((r) => (r.rawOwnerName || "").trim()).length;
  const ownerMobileCount = m1.filter((r) => (r.ownerMobile || "").trim()).length;
  console.log(`[MKT] M1 کل=${m1.length}`);
  console.log(`[MKT] M1 ستون مالک (rawOwnerName): نام=${rawNameCount} (${pct(rawNameCount, m1.length)}) · موبایل=${ownerMobileCount} (${pct(ownerMobileCount, m1.length)})`);
  console.log(`[MKT] M1 مالک=نام کارشناس: ${m1OwnerNameHit} ${m1OwnerNameHit > 0 ? "⛔" : "✅"}`);
  console.log(`[MKT] M1 مالک=موبایل کارشناس: ${m1OwnerMobileHit} ${m1OwnerMobileHit > 0 ? "⛔" : "✅"}`);
  samples.forEach((s) => console.log(`   ⛔ ${s}`));

  // ===== MKT M2 — ستون متقاضی UI =====
  const m2 = await db.requestRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, requestCode: true, customerName: true, rawCustomerName: true, customerMobile: true },
  });
  let m2NameHit = 0, m2MobileHit = 0;
  const s2: string[] = [];
  for (const r of m2) {
    const n = normName(r.customerName || r.rawCustomerName);
    const m = normMobile(r.customerMobile);
    let hit = false;
    if (n && expertNames.has(n)) { m2NameHit++; hit = true; }
    if (m && expertMobiles.has(m.slice(-10))) { m2MobileHit++; hit = true; }
    if (hit && s2.length < 12) s2.push(`${r.requestCode || r.id}: name=${r.customerName || r.rawCustomerName} · mobile=${r.customerMobile}`);
  }
  const m2NameCount = m2.filter((r) => ((r.customerName || r.rawCustomerName) || "").trim()).length;
  const m2MobileCount = m2.filter((r) => (r.customerMobile || "").trim()).length;
  console.log(`\n[MKT] M2 کل=${m2.length}`);
  console.log(`[MKT] M2 ستون متقاضی: نام=${m2NameCount} (${pct(m2NameCount, m2.length)}) · موبایل=${m2MobileCount} (${pct(m2MobileCount, m2.length)})`);
  console.log(`[MKT] M2 متقاضی=نام کارشناس: ${m2NameHit} ${m2NameHit > 0 ? "⛔" : "✅"}`);
  console.log(`[MKT] M2 متقاضی=موبایل کارشناس: ${m2MobileHit} ${m2MobileHit > 0 ? "⛔" : "✅"}`);
  s2.forEach((s) => console.log(`   ⛔ ${s}`));

  // ===== ASH — وضعیت فعلی M1/M2 =====
  const ash1 = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh" },
    select: { id: true, propertyCode: true, ownerName: true, rawOwnerName: true, ownerMobile: true },
  });
  const ashRawName = ash1.filter((r) => (r.rawOwnerName || "").trim()).length;
  const ashOwnerMobile = ash1.filter((r) => (r.ownerMobile || "").trim()).length;
  console.log(`\n[ASH] M1 کل=${ash1.length} · مالک نام=${ashRawName} (${pct(ashRawName, ash1.length)}) · موبایل=${ashOwnerMobile} (${pct(ashOwnerMobile, ash1.length)})`);

  const ash2 = await db.requestRecord.findMany({
    where: { tenantId: "ashyaneh" },
    select: { id: true, requestCode: true, customerName: true, rawCustomerName: true, customerMobile: true },
  });
  const ash2Name = ash2.filter((r) => ((r.customerName || r.rawCustomerName) || "").trim()).length;
  const ash2Mobile = ash2.filter((r) => (r.customerMobile || "").trim()).length;
  console.log(`[ASH] M2 کل=${ash2.length} · متقاضی نام=${ash2Name} (${pct(ash2Name, ash2.length)}) · موبایل=${ash2Mobile} (${pct(ash2Mobile, ash2.length)})`);

  // ===== ASH سوگیری کنترل =====
  const ashExpertsProfile = await db.expertProfile.findMany({ where: { tenantId: "ashyaneh" }, select: { fullName: true, mobile: true } });
  const ashExpertsRecord = await db.expertRecord.findMany({ where: { tenantId: "ashyaneh" }, select: { fullName: true, mobile: true } });
  const ashExpertMobiles = new Set<string>();
  const ashExpertNames = new Set<string>();
  for (const e of [...ashExpertsProfile, ...ashExpertsRecord]) {
    const m = normMobile(e.mobile);
    if (m.length >= 10) ashExpertMobiles.add(m.slice(-10));
    const n = normName(e.fullName);
    if (n) ashExpertNames.add(n);
  }
  console.log(`\n[ASH] M4 کارشناسان: ExpertProfile=${ashExpertsProfile.length} · ExpertRecord=${ashExpertsRecord.length} · موبایل یکتا=${ashExpertMobiles.size} · نام یکتا=${ashExpertNames.size}`);
  let a1n = 0, a1m = 0;
  const a1s: string[] = [];
  for (const r of ash1) {
    const rn = normName(r.rawOwnerName);
    const rm = normMobile(r.ownerMobile);
    let hit = false;
    if (rn && ashExpertNames.has(rn)) { a1n++; hit = true; }
    if (rm && ashExpertMobiles.has(rm.slice(-10))) { a1m++; hit = true; }
    if (hit && a1s.length < 12) a1s.push(`${r.propertyCode}: ${r.rawOwnerName} · ${r.ownerMobile}`);
  }
  console.log(`[ASH] M1 مالک=نام کارشناس: ${a1n} ${a1n > 0 ? "⛔" : "✅"} · مالک=موبایل کارشناس: ${a1m} ${a1m > 0 ? "⛔" : "✅"}`);
  a1s.forEach((s) => console.log(`   ⛔ ${s}`));
  let a2n = 0, a2m = 0;
  for (const r of ash2) {
    const n = normName(r.customerName || r.rawCustomerName);
    const m = normMobile(r.customerMobile);
    if (n && ashExpertNames.has(n)) a2n++;
    if (m && ashExpertMobiles.has(m.slice(-10))) a2m++;
  }
  console.log(`[ASH] M2 متقاضی=نام کارشناس: ${a2n} ${a2n > 0 ? "⛔" : "✅"} · متقاضی=موبایل کارشناس: ${a2m} ${a2m > 0 ? "⛔" : "✅"}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
