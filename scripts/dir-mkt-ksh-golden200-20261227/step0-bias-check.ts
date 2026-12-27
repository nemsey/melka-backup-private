/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · گام صفر — راستی‌آزمایی سوگیری ستون‌ها
 * ---------------------------------------------------------------------------
 * کنترل شود نام/موبایل کارشناس به اشتباه در ستون مالک M1 یا ستون متقاضی M2
 * دپارتمان‌های MKT و KSH جای‌گذاری نشده باشد (الگوی دوگانه رجیستری گام صفر:
 * ExpertProfile + ExpertRecord).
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
  // ── رجیستری دوگانهٔ کارشناسان هر دو دپارتمان (الگوی گام صفر ASH) ──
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
  console.log(`registry MKT: names=${mktReg.names.size} mobiles=${mktReg.mobiles.size} · KSH: names=${kshReg.names.size} mobiles=${kshReg.mobiles.size}`);

  // ── M1 مالک: نام/موبایل کارشناس در ستون مالک ──
  for (const [tenant, reg] of [["melketun", mktReg], ["kalanshahr", kshReg]] as const) {
    const rows = await db.propertyRecord.findMany({
      where: { tenantId: tenant },
      select: { ownerName: true, ownerMobile: true },
    });
    let nameHit = 0, mobHit = 0;
    const nameSamples: string[] = [], mobSamples: string[] = [];
    for (const r of rows) {
      const k = normName(r.ownerName);
      if (k && reg.names.has(k)) { nameHit++; if (nameSamples.length < 5) nameSamples.push(r.ownerName!); }
      const m = cleanMobile(r.ownerMobile);
      if (m && reg.mobiles.has(m)) { mobHit++; if (mobSamples.length < 5) mobSamples.push(r.ownerMobile!); }
    }
    console.log(`[M1 ${tenant}] total=${rows.length} expertNameInOwner=${nameHit} expertMobileInOwner=${mobHit}` + (nameSamples.length ? ` · samples: ${nameSamples.join("، ")}` : "") + (mobSamples.length ? ` · mob: ${mobSamples.join("،")}` : ""));
  }

  // ── M2 متقاضی: نام/موبایل کارشناس در ستون متقاضی ──
  for (const [tenant, sources, reg] of [
    ["melketun", ["melketun", "melketun-website-public"], mktReg],
    ["kalanshahr", ["kalanshahr"], kshReg],
  ] as const) {
    const rows = await db.requestRecord.findMany({
      where: { source: { in: [...sources] } },
      select: { customerName: true, customerMobile: true },
    });
    let nameHit = 0, mobHit = 0;
    const nameSamples: string[] = [], mobSamples: string[] = [];
    for (const r of rows) {
      const k = normName(r.customerName);
      if (k && reg.names.has(k)) { nameHit++; if (nameSamples.length < 5) nameSamples.push(r.customerName!); }
      const m = cleanMobile(r.customerMobile);
      if (m && reg.mobiles.has(m)) { mobHit++; if (mobSamples.length < 5) mobSamples.push(r.customerMobile!); }
    }
    console.log(`[M2 ${tenant}] total=${rows.length} expertNameInApplicant=${nameHit} expertMobileInApplicant=${mobHit}` + (nameSamples.length ? ` · samples: ${nameSamples.join("، ")}` : "") + (mobSamples.length ? ` · mob: ${mobSamples.join("،")}` : ""));
  }
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
