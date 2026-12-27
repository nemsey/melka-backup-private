/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · گام صفر v2 — ستون‌های صحیح
 * ---------------------------------------------------------------------------
 * M1: مالک = rawOwnerName + ownerMobile (ownerName = کارشناس است — by design)
 * M2: متقاضی = customerName + customerMobile
 */
import { PrismaClient } from "@prisma/client";

function normName(s: string | null | undefined): string {
  return (s ?? "").replace(/[\u200c\u200f\s]+/g, " ").replace(/[ىي]/g, "ی").replace(/ك/g, "ک").trim().toLowerCase();
}
function cleanMobile(s: string | null | undefined): string | null {
  const d = (s ?? "").replace(/[^\d]/g, "");
  if (!d) return null;
  if (d.startsWith("98") && d.length === 12) return "0" + d.slice(2);
  if (d.length === 10 && d.startsWith("9")) return "0" + d;
  return d.length === 11 && d.startsWith("09") ? d : null;
}

async function main() {
  const db = new PrismaClient();
  const [mktProfiles, mktRecords, kshProfiles, kshRecords] = await Promise.all([
    db.expertProfile.findMany({ where: { tenantId: "melketun" }, select: { fullName: true, mobile: true } }).catch(() => []),
    db.expertRecord.findMany({ where: { tenantId: "melketun" }, select: { fullName: true, mobile: true } }).catch(() => []),
    db.expertProfile.findMany({ where: { tenantId: "kalanshahr" }, select: { fullName: true, mobile: true } }).catch(() => []),
    db.expertRecord.findMany({ where: { tenantId: "kalanshahr" }, select: { fullName: true, mobile: true } }).catch(() => []),
  ]);
  const buildReg = (rows: Array<{ fullName: string | null; mobile: string | null }>) => {
    const names = new Set<string>(), mobiles = new Set<string>();
    for (const r of rows) {
      const k = normName(r.fullName);
      if (k) names.add(k);
      const m = cleanMobile(r.mobile);
      if (m) mobiles.add(m);
    }
    return { names, mobiles };
  };
  const mktReg = buildReg([...mktProfiles, ...mktRecords]);
  const kshReg = buildReg([...kshProfiles, ...kshRecords]);

  console.log("════ M1 مالک (rawOwnerName + ownerMobile) ════");
  for (const [tenant, reg] of [["melketun", mktReg], ["kalanshahr", kshReg]] as const) {
    const rows = await db.propertyRecord.findMany({
      where: { tenantId: tenant },
      select: { rawOwnerName: true, ownerMobile: true },
    });
    let ownerNamed = 0, ownerMobiled = 0, nameHit = 0, mobHit = 0;
    const nameSamples: string[] = [], mobSamples: string[] = [];
    for (const r of rows) {
      if (r.rawOwnerName && r.rawOwnerName.trim()) ownerNamed++;
      if (r.ownerMobile && r.ownerMobile.trim()) ownerMobiled++;
      const k = normName(r.rawOwnerName);
      if (k && reg.names.has(k)) { nameHit++; if (nameSamples.length < 5) nameSamples.push(r.rawOwnerName!); }
      const m = cleanMobile(r.ownerMobile);
      if (m && reg.mobiles.has(m)) { mobHit++; if (mobSamples.length < 5) mobSamples.push(r.ownerMobile!); }
    }
    console.log(`[M1 ${tenant}] total=${rows.length} ownerNamed=${ownerNamed} ownerMobiled=${ownerMobiled} · BIAS: expertNameInOwner=${nameHit} expertMobileInOwner=${mobHit}` + (nameHit ? ` samples: ${nameSamples.join("، ")}` : "") + (mobHit ? ` mob: ${mobSamples.join("،")}` : ""));
  }

  console.log("════ M2 متقاضی (customerName + customerMobile) ════");
  for (const [tenant, sources, reg] of [
    ["melketun", ["melketun", "melketun-website-public"], mktReg],
    ["kalanshahr", ["kalanshahr"], kshReg],
  ] as const) {
    const rows = await db.requestRecord.findMany({
      where: { source: { in: [...sources] } },
      select: { customerName: true, customerMobile: true },
    });
    let named = 0, mobiled = 0, nameHit = 0, mobHit = 0;
    const nameSamples: string[] = [], mobSamples: string[] = [];
    for (const r of rows) {
      if (r.customerName && r.customerName.trim()) named++;
      if (r.customerMobile && r.customerMobile.trim()) mobiled++;
      const k = normName(r.customerName);
      if (k && reg.names.has(k)) { nameHit++; if (nameSamples.length < 5) nameSamples.push(r.customerName!); }
      const m = cleanMobile(r.customerMobile);
      if (m && reg.mobiles.has(m)) { mobHit++; if (mobSamples.length < 5) mobSamples.push(r.customerMobile!); }
    }
    console.log(`[M2 ${tenant}] total=${rows.length} applicantNamed=${named} applicantMobiled=${mobiled} · BIAS: expertNameInApplicant=${nameHit} expertMobileInApplicant=${mobHit}` + (nameHit ? ` samples: ${nameSamples.join("، ")}` : "") + (mobHit ? ` mob: ${mobSamples.join("،")}` : ""));
  }

  // نمای کلی همه دپارتمان‌ها برای مالک M1 (rawOwnerName)
  const byTenant = await db.propertyRecord.groupBy({
    by: ["tenantId"],
    _count: { _all: true },
  });
  console.log("════ baseline M1 per tenant ════");
  for (const t of byTenant) {
    const rows = await db.propertyRecord.findMany({ where: { tenantId: t.tenantId }, select: { rawOwnerName: true, ownerMobile: true } });
    const named = rows.filter((r) => r.rawOwnerName && r.rawOwnerName.trim()).length;
    const mob = rows.filter((r) => r.ownerMobile && r.ownerMobile.trim()).length;
    console.log(`M1 ${t.tenantId}: total=${t._count._all} ownerNamed=${named} ownerMobiled=${mob} (${((mob / t._count._all) * 100).toFixed(1)}%)`);
  }
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
