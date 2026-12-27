/**
 * شناخت فراژرف — امکان‌سنجی پیوند امضای ملک بین‌دپارتمانی برای مالک M1 دپارتمان ASH
 * + وضعیت ستون کارشناس M1 و منابع مالک اثبات‌شدهٔ دیگر دپارتمان‌ها
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

interface Sig {
  area: string;
  size: number | null;
  trade: string;
  floor: number | null;
}

function normArea(a: string | null | undefined): string {
  return (a || "").trim().replace(/\s+/g, " ").replace(/[یي]/g, "ی").replace(/[كک]/g, "ک");
}

async function main() {
  // ۱) وضعیت ستون کارشناس M1 ASH (ownerName دیتابیسی)
  const ash = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh" },
    select: {
      id: true, propertyCode: true, title: true, ownerName: true, rawOwnerName: true, ownerMobile: true,
      areaName: true, lineName: true, meterage: true, floor: true, tradeTypeName: true, price: true,
      depositPrice: true, rentPrice: true, isRental: true, detailsJson: true,
    },
  });
  const withRealtor = ash.filter((r) => (r.ownerName || "").trim()).length;
  console.log(`[ASH] M1 کل=${ash.length} · ستون کارشناس (ownerName دیتابیسی) پر=${withRealtor}`);
  const withArea = ash.filter((r) => (r.areaName || "").trim()).length;
  const withSize = ash.filter((r) => r.meterage && r.meterage > 0).length;
  const withPrice = ash.filter((r) => (r.price && r.price > 0) || (r.depositPrice && r.depositPrice > 0)).length;
  console.log(`[ASH] M1 منطقه=${withArea} · متراژ=${withSize} · قیمت=${withPrice}`);

  // نام مشاور از detailsJson (advisorId) — چند رکورد مشاور دارند؟
  let advNamed = 0;
  const advisorIdCount = new Map<string, number>();
  for (const r of ash) {
    if (!r.detailsJson) continue;
    try {
      const d = JSON.parse(r.detailsJson) as Record<string, unknown>;
      const aid = typeof d.advisorId === "string" ? d.advisorId : null;
      if (aid) {
        advNamed++;
        advisorIdCount.set(aid, (advisorIdCount.get(aid) || 0) + 1);
      }
    } catch { /* skip */ }
  }
  console.log(`[ASH] M1 دارای advisorId در detailsJson: ${advNamed} · مشاور یکتا: ${advisorIdCount.size}`);

  // ۲) منابع مالک اثبات‌شدهٔ دیگر دپارتمان‌ها (rawOwnerName + rawOwnerMobile)
  const others = await db.propertyRecord.findMany({
    where: { tenantId: { not: "ashyaneh" }, rawOwnerName: { not: null } },
    select: { tenantId: true, propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, areaName: true, meterage: true, floor: true, tradeTypeName: true, price: true, depositPrice: true, rentPrice: true, isRental: true, title: true },
    take: 40000,
  });
  const byTenant = new Map<string, number>();
  for (const o of others) byTenant.set(o.tenantId || "?", (byTenant.get(o.tenantId || "?") || 0) + 1);
  console.log(`\n[JOIN] رکوردهای مالک‌دار دیگر دپارتمان‌ها (rawOwnerName پر): ${JSON.stringify(Object.fromEntries(byTenant))}`);

  // ۳) امکان‌سنجی پیوند امضا: (منطقه نرمال × متراژ دقیق × نوع معامله)
  const othersBySig = new Map<string, typeof others>();
  for (const o of others) {
    if (!o.areaName || !o.meterage) continue;
    const sig: Sig = { area: normArea(o.areaName), size: o.meterage, trade: o.isRental ? "رهن و اجاره" : "فروش", floor: o.floor };
    const key = `${sig.area}|${sig.size}|${sig.trade}`;
    if (!othersBySig.has(key)) othersBySig.set(key, []);
    othersBySig.get(key)!.push(o);
  }
  console.log(`[JOIN] امضاهای یکتای دیگر دپارتمان‌ها: ${othersBySig.size}`);

  let joined = 0, ambiguous = 0, noMatch = 0;
  const joinSamples: string[] = [];
  const ownerUniqueness = new Map<string, Set<string>>();
  for (const r of ash) {
    if (!r.areaName || !r.meterage) { noMatch++; continue; }
    const trade = r.isRental ? "رهن و اجاره" : "فروش";
    const key = `${normArea(r.areaName)}|${r.meterage}|${trade}`;
    const cands = othersBySig.get(key);
    if (!cands || cands.length === 0) { noMatch++; continue; }
    const owners = new Set(cands.filter((c) => c.rawOwnerName).map((c) => `${c.rawOwnerName}|${c.rawOwnerMobile || c.ownerMobile}`));
    if (owners.size === 0) { noMatch++; continue; }
    if (owners.size === 1) {
      joined++;
      const owner = [...owners][0];
      ownerUniqueness.set(owner, (ownerUniqueness.get(owner) || new Set()).add(r.propertyCode));
      if (joinSamples.length < 12) joinSamples.push(`${r.propertyCode} (${r.areaName} ${r.meterage}م ${trade}) ← ${cands[0].tenantId}:${cands[0].propertyCode} → ${owner}`);
    } else {
      ambiguous++;
    }
  }
  console.log(`\n[JOIN] نتیجهٔ امکان‌سنجی: پیوند یکتا=${joined} · مبهم (رد)=${ambiguous} · بدون تطبیق=${noMatch}`);
  joinSamples.forEach((s) => console.log(`   ${s}`));

  // ۴) موبایل‌دار بودن مالکان پیوندی
  const withMobile = [...ownerUniqueness.entries()].filter(([k]) => k.split("|")[1] && k.split("|")[1] !== "null" && k.split("|")[1] !== "");
  console.log(`\n[JOIN] مالکان یکتای پیوندی: ${ownerUniqueness.size} · با موبایل: ${withMobile.length}`);

  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
