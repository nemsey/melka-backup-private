/**
 * نکتهٔ ۳ مالک — کنترل نهایی سوگیری ASH پس از پیوند طلایی
 * + راستی‌آزمایی نمونهٔ پیوندها (شواهد کامل)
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
  // رجیستری کارشناسان ASH (هر دو رجیستری)
  const [p, rec] = await Promise.all([
    db.expertProfile.findMany({ where: { tenantId: "ashyaneh" }, select: { fullName: true, mobile: true } }),
    db.expertRecord.findMany({ where: { tenantId: "ashyaneh" }, select: { fullName: true, mobile: true } }),
  ]);
  const expertMobiles = new Set<string>();
  const expertNames = new Set<string>();
  for (const e of [...p, ...rec]) {
    const m = normMobile(e.mobile);
    if (m.length >= 10) expertMobiles.add(m.slice(-10));
    const n = normName(e.fullName);
    if (n) expertNames.add(n);
  }
  console.log(`[ASH] M4 کارشناسان: ${p.length + rec.length} رکورد · موبایل یکتا=${expertMobiles.size} · نام یکتا=${expertNames.size}`);

  const m1 = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh" },
    select: { propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, ownerName: true, detailsJson: true, areaName: true, meterage: true, tradeTypeName: true },
  });
  const named = m1.filter((r) => (r.rawOwnerName || "").trim());
  const mobiled = m1.filter((r) => (r.ownerMobile || "").trim());
  console.log(`\n[ASH] M1 کل=${m1.length} · مالک نام=${named.length} (${pct(named.length, m1.length)}) · موبایل=${mobiled.length} (${pct(mobiled.length, m1.length)})`);

  let nameHit = 0, mobileHit = 0;
  const samples: string[] = [];
  for (const r of m1) {
    const n = normName(r.rawOwnerName);
    const m = normMobile(r.ownerMobile);
    let hit = false;
    if (n && expertNames.has(n)) { nameHit++; hit = true; }
    if (m && m.length >= 10 && expertMobiles.has(m.slice(-10))) { mobileHit++; hit = true; }
    if (hit && samples.length < 10) samples.push(`${r.propertyCode}: ${r.rawOwnerName} · ${r.ownerMobile}`);
  }
  console.log(`[ASH] مالک=نام کارشناس: ${nameHit} ${nameHit > 0 ? "⛔" : "✅"} · مالک=موبایل کارشناس: ${mobileHit} ${mobileHit > 0 ? "⛔" : "✅"}`);
  samples.forEach((s) => console.log(`   ⛔ ${s}`));

  // ستون کارشناس M1 ASH (ownerName دیتابیسی) — درست اینجاست؟
  const realtor = m1.filter((r) => (r.ownerName || "").trim());
  console.log(`[ASH] ستون کارشناس M1: ${realtor.length} (${pct(realtor.length, m1.length)}) — کارشناس‌ها در جای خود`);

  // نمونهٔ کامل پیوندها با شاهد
  console.log(`\n[ASH] نمونهٔ پیوندهای طلایی (۵ اول با شاهد کامل):`);
  const joined = m1.filter((r) => r.detailsJson && r.detailsJson.includes("ash_owner_join")).slice(0, 5);
  for (const r of joined) {
    let d: Record<string, unknown> = {};
    try { d = JSON.parse(r.detailsJson ?? "{}"); } catch { /* */ }
    const j = d.ash_owner_join as { matched?: Array<{ tenant: string; code: string; owner: string; mobile: string | null }> } | undefined;
    console.log(`   ${r.propertyCode} (${r.areaName} ${r.meterage}م ${r.tradeTypeName}) → مالک: ${r.rawOwnerName} · ${r.ownerMobile}`);
    for (const m of j?.matched ?? []) {
      console.log(`      شاهد: ${m.tenant}:${m.code} → ${m.owner} · ${m.mobile ?? "—"}`);
    }
  }

  // توزیع دپارتمانِ منبع پیوندها
  const srcTenant = new Map<string, number>();
  for (const r of m1) {
    if (!r.detailsJson || !r.detailsJson.includes("ash_owner_join")) continue;
    try {
      const d = JSON.parse(r.detailsJson) as { ash_owner_join?: { matched?: Array<{ tenant: string }> } };
      for (const m of d.ash_owner_join?.matched ?? []) srcTenant.set(m.tenant, (srcTenant.get(m.tenant) || 0) + 1);
    } catch { /* */ }
  }
  console.log(`\n[ASH] توزیع منبع شواهد پیوند: ${JSON.stringify(Object.fromEntries(srcTenant))}`);

  // مالکان یکتا
  const uniqOwners = new Set(named.map((r) => `${normName(r.rawOwnerName)}|${normMobile(r.ownerMobile).slice(-10)}`));
  console.log(`[ASH] مالکان یکتا: ${uniqOwners.size}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
