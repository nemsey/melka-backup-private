/**
 * تحلیل تقویتی — آیا متمایزکنندهٔ «نوع ملک» و «سال ساخت» موارد مبهم را حل می‌کند؟
 * (بدون نوشتن — فقط سنجش)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function ashAreaKey(area: string | null | undefined): string | null {
  if (!area) return null;
  const k = area.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ۀ/g, "ه").replace(/ة/g, "ه")
    .replace(/[\u200c\u200f]/g, "").replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/\s+/g, "").trim().toLowerCase();
  return k.length >= 2 ? k : null;
}
function ashTradeKind(trade: string | null | undefined): string | null {
  const t = (trade || "").replace(/\u200c/g, " ").trim();
  if (!t) return null;
  if (/رهن|اجاره/.test(t)) return "rental";
  if (/پیش\s*فروش|پیشخرید|پیش خرید/.test(t)) return "presale";
  if (/مشارکت/.test(t)) return "partnership";
  if (/فروش/.test(t)) return "sale";
  return null;
}
/** کلاس درشت نوع ملک — یکسان‌سازی لهجهٔ دپارتمان‌ها */
function ashPropertyClass(t: string | null | undefined): string | null {
  const s = (t || "").replace(/\u200c/g, " ").trim();
  if (!s) return null;
  if (/آپارتمان/.test(s)) return "apartment";
  if (/خانه|حیاط|کلنگی|ویلا|ویلایی/.test(s)) return "house";
  if (/زمین/.test(s)) return "land";
  if (/مغازه|تجاری|خدماتی|دفتر|پاساژ|سوله|صنعتی|کارگاه|کارخانه|هتل|ورزشی|مرغداری|گلخانه|جایگاه/.test(s)) return "commercial";
  if (/مسکونی\/تجاری|مسکونی-تجاری/.test(s)) return "mixed";
  if (/ساختمان/.test(s)) return null; // ساختمان = مبهم (ممکن است آپارتمان باشد)
  return null;
}

async function main() {
  const PROVEN: Record<string, string[]> = {
    kalanshahr: ["jahat-golden-crm-match"],
    royalmelk: ["jahat-golden-crm-match"],
    azarmelk: ["jahat-owner-discovery"],
    "melk-tabriz": ["melk-public-apu-v1"],
    melketun: ["melketun-crm", "melketun-crm-public", "melketun-public-site-004"],
  };
  // شاخص با متمایزکننده‌های اضافی
  type Cand = { tenant: string; code: string; name: string; mobile: string | null; floor: number | null; year: number | null; pclass: string | null };
  const bySig = new Map<string, Cand[]>();
  let indexed = 0;
  for (const [tenant, sources] of Object.entries(PROVEN)) {
    const where = tenant === "melk-tabriz"
      ? { OR: [{ rawSourceVersion: null }, { rawSourceVersion: { in: sources } }] }
      : { rawSourceVersion: { in: sources } };
    const rows = await db.propertyRecord.findMany({
      where: { tenantId: tenant, rawOwnerName: { not: null }, ...where },
      select: { propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, areaName: true, meterage: true, floor: true, buildYear: true, tradeTypeName: true, propertyTypeName: true },
    });
    for (const r of rows) {
      const area = ashAreaKey(r.areaName);
      const size = r.meterage && r.meterage > 0 ? r.meterage : null;
      const trade = ashTradeKind(r.tradeTypeName);
      if (!area || !size || !trade) continue;
      const key = `${area}|${Math.round(size)}|${trade}`;
      const c: Cand = {
        tenant, code: r.propertyCode, name: (r.rawOwnerName || "").trim(), mobile: r.rawOwnerMobile || r.ownerMobile || null,
        floor: r.floor, year: r.buildYear, pclass: ashPropertyClass(r.propertyTypeName),
      };
      if (!bySig.has(key)) bySig.set(key, []);
      bySig.get(key)!.push(c);
      indexed++;
    }
  }
  console.log("شاخص: " + indexed + " ردیف");

  const ash = await db.propertyRecord.findMany({
    where: { tenantId: "ashyaneh", rawOwnerName: null },
    select: { propertyCode: true, areaName: true, meterage: true, floor: true, buildYear: true, tradeTypeName: true, propertyTypeName: true },
  });
  let baseAmb = 0, ambAfterType = 0, ambAfterTypeYear = 0, resolvedByType = 0, resolvedByTypeYear = 0, noCand = 0;
  for (const r of ash) {
    const area = ashAreaKey(r.areaName);
    const size = r.meterage && r.meterage > 0 ? r.meterage : null;
    const trade = ashTradeKind(r.tradeTypeName);
    if (!area || !size || !trade) { noCand++; continue; }
    const key = `${area}|${Math.round(size)}|${trade}`;
    let cands = bySig.get(key) ?? [];
    if (cands.length === 0) { noCand++; continue; }

    const ownerSet = (cs: Cand[]) => {
      const s = new Map<string, string>();
      for (const c of cs) if (c.name) s.set(c.name, c.mobile || "");
      return s.size;
    };
    if (ownerSet(cands) > 1) baseAmb++;

    // مرحلهٔ ۱: نوع ملک
    const ashPclass = ashPropertyClass(r.propertyTypeName);
    let filtered = cands;
    if (ashPclass) {
      const byType = cands.filter((c) => c.pclass == null || c.pclass === ashPclass);
      if (byType.length > 0) filtered = byType;
    }
    if (ownerSet(filtered) === 1) resolvedByType++;
    else if (ownerSet(filtered) > 1) ambAfterType++;

    // مرحلهٔ ۲: سال ساخت (±۲ سال)
    let filtered2 = filtered;
    if (r.buildYear) {
      const byYear = filtered.filter((c) => c.year == null || Math.abs(c.year - r.buildYear!) <= 2);
      if (byYear.length > 0) filtered2 = byYear;
    }
    if (ownerSet(filtered2) === 1) resolvedByTypeYear++;
    else if (ownerSet(filtered2) > 1) ambAfterTypeYear++;
  }
  console.log(`ASH بدون مالک: ${ash.length} · بی‌کاندیدات: ${noCand}`);
  console.log(`مبهمِ پایه: ${baseAmb}`);
  console.log(`پس از فیلتر نوع ملک: حل‌شده ${resolvedByType} · هنوز مبهم ${ambAfterType}`);
  console.log(`پس از فیلتر نوع+سال ساخت: حل‌شده ${resolvedByTypeYear} · هنوز مبهم ${ambAfterTypeYear}`);
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
