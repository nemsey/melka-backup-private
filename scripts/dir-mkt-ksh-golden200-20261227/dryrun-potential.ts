/**
 * DIR-MKT-KSH-GOLDEN200-20261227 · شناخت فراژرف — پروب اندازه‌گیری بالقوه (dry-run)
 * ---------------------------------------------------------------------------
 * سنجه‌های بدون-نوشتن:
 *  A) MKT M1: بازیابی منطقه از عنوان («آپارتمان 135 متری در شهرک رازی») +
 *     متراژ از عنوان («100متری») → سپس پیوند امضای ملک بین‌دپارتمانی.
 *  B) KSH+MKT M2: حل‌گر مثلثاتی — نام متقاضی × منطقه هدف درخواست × ردپای
 *     منطقه‌ای مالکان اکوسیستم.
 */
import { PrismaClient } from "@prisma/client";

/* ── نرمال‌سازها (عین ash-owner-join + applicant-resolver) ── */
function faDigits(s: string): string {
  return s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
}
function normAreaKey(area: string | null | undefined): string | null {
  if (!area) return null;
  const k = faDigits(area).replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ۀ/g, "ه").replace(/ة/g, "ه").replace(/[\u200c\u200f]/g, "").replace(/\s+/g, "").trim().toLowerCase();
  return k.length >= 2 ? k : null;
}
function normName(name: string | null | undefined): string {
  return faDigits(name ?? "").replace(/[\u200c\u200e\u200f]/g, " ").replace(/[ي]/g, "ی").replace(/[ك]/g, "ک").replace(/[أإآ]/g, "ا").replace(/[ة]/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();
}
const HONORIFICS = ["آقای", "اقای", "خانم", "دکتر", "مهندس", "سرکار", "جناب", "استاد"];
function nameKey(name: string | null | undefined): string {
  let out = normName(name);
  for (const h of HONORIFICS) { if (out.startsWith(normName(h) + " ")) { out = out.slice(normName(h).length + 1); break; } }
  return out.trim();
}
function ownerNameKey(name: string | null | undefined): string | null {
  const k = faDigits(name ?? "").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, "").replace(/\([^)]*\)/g, " ").replace(/[%٪]/g, " ").replace(/(آقای|اقای|خانم|دکتر|مهندس|سرکار|جناب)/g, " ").replace(/\s+/g, " ").trim().replace(/\s+/g, "");
  return k.length >= 3 ? k : null;
}
function cleanMobile(v: unknown): string | null {
  const d = faDigits(String(v ?? "")).replace(/\D/g, "").replace(/^98(?=9\d{9}$)/, "0").replace(/^0*(?=9\d{9}$)/, "0");
  return /^09\d{9}$/.test(d) ? d : null;
}
function tradeKind(trade: string | null | undefined): "sale" | "rental" | "presale" | "partnership" | null {
  const t = (trade || "").replace(/\u200c/g, " ").trim();
  if (!t) return null;
  if (/رهن|اجاره/.test(t)) return "rental";
  if (/پیش\s*فروش|پیشخرید|پیش خرید/.test(t)) return "presale";
  if (/مشارکت/.test(t)) return "partnership";
  if (/فروش/.test(t)) return "sale";
  return null;
}
function propertyClass(t: string | null | undefined): string | null {
  const s = (t || "").replace(/\u200c/g, " ").trim();
  if (!s) return null;
  if (/آپارتمان/.test(s)) return "apartment";
  if (/خانه|حیاط|کلنگی|ویلا/.test(s)) return "house";
  if (/زمین/.test(s)) return "land";
  if (/مغازه|تجاری|خدماتی|دفترکار|دفتر کار|پاساژ|سوله|صنعتی|کارگاه|کارخانه|هتل|ورزشی|مرغداری|گلخانه|جایگاه/.test(s)) return "commercial";
  if (/مسکونی\s*\/\s*تجاری/.test(s)) return "mixed";
  return null;
}
const NON_HUMAN = /کاربر|ملکتون|آشیانه|شعبه|آژانس|املاک|مشاور|کارشناس|سیستم|مدیر|کنترل|اداره|سازمان|ملک تبریز|کلانشهر|رویال|آذر|tabriz|melk/i;

async function main() {
  const db = new PrismaClient();
  const t0 = Date.now();

  /* ═══ A) MKT M1 — بازیابی عنوان + پیوند امضا ═══ */
  // ۱. رجیستری مناطق اکوسیستم (نام اصلی + کلید نرمال) — طولانی‌ترین نام اول برای تطبیق زیررشته
  const areaRows = await db.propertyRecord.findMany({ select: { areaName: true }, distinct: ["areaName"] });
  const areaKeyToName = new Map<string, string>();
  for (const r of areaRows) {
    if (!r.areaName) continue;
    const k = normAreaKey(r.areaName);
    if (k && k.length >= 3 && !areaKeyToName.has(k)) areaKeyToName.set(k, r.areaName);
  }
  console.log(`[A] ecosystem area registry: ${areaKeyToName.size} distinct keys`);

  const mktRows = await db.propertyRecord.findMany({
    where: { tenantId: "melketun" },
    select: { id: true, propertyCode: true, title: true, areaName: true, meterage: true, tradeTypeName: true, propertyTypeName: true, price: true, depositPrice: true, rentPrice: true, isRental: true, floor: true, buildYear: true, rooms: true, rawOwnerName: true, ownerMobile: true, address: true },
  });
  // بازیابی منطقه از عنوان + متراژ از عنوان
  const areaCandidates = [...areaKeyToName.keys()].sort((a, b) => b.length - a.length);
  let areaRecovered = 0, meterRecovered = 0;
  for (const r of mktRows) {
    if (!r.areaName && r.title) {
      const t = faDigits(r.title).replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c]/g, "").replace(/\s+/g, "");
      for (const k of areaCandidates) {
        if (t.includes(k)) { r.areaName = areaKeyToName.get(k)!; areaRecovered++; break; }
      }
    }
    if ((!r.meterage || r.meterage <= 0) && r.title) {
      const m = faDigits(r.title).match(/(\d{2,4})\s*(?:متر|m)/);
      if (m) { const v = parseInt(m[1]!, 10); if (v >= 20 && v <= 5000) { r.meterage = v; meterRecovered++; } }
    }
  }
  console.log(`[A] MKT M1: area recovered from title: ${areaRecovered} · meterage recovered: ${meterRecovered}`);

  // شاخص مالک‌های اثبات‌شده (عین ash-owner-join)
  const PROVEN_SOURCES: Record<string, string[]> = {
    kalanshahr: ["jahat-golden-crm-match"],
    royalmelk: ["jahat-golden-crm-match"],
    azarmelk: ["jahat-owner-discovery"],
    "melk-tabriz": ["melk-public-apu-v1"],
    melketun: ["melketun-crm", "melketun-crm-public", "melketun-public-site-004"],
  };
  const sigIndex = new Map<string, Array<{
    tenantId: string; propertyCode: string; ownerName: string; ownerMobile: string | null;
    floor: number | null; buildYear: number | null; propertyClass: string | null;
    price: number | null; depositPrice: number | null; rentPrice: number | null; rooms: number | null;
  }>>();
  let indexRows = 0;
  for (const [tenantId, sources] of Object.entries(PROVEN_SOURCES)) {
    const where = tenantId === "melk-tabriz"
      ? { tenantId, rawOwnerName: { not: null }, OR: [{ rawSourceVersion: null }, { rawSourceVersion: { in: sources } }] }
      : { tenantId, rawOwnerName: { not: null }, rawSourceVersion: { in: sources } };
    const rows = await db.propertyRecord.findMany({
      where: where as never,
      select: { propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, areaName: true, meterage: true, floor: true, tradeTypeName: true, buildYear: true, propertyTypeName: true, price: true, depositPrice: true, rentPrice: true, isRental: true, rooms: true },
    }).catch(() => []);
    for (const r of rows) {
      const name = (r.rawOwnerName ?? "").trim();
      if (!name || NON_HUMAN.test(name) || !ownerNameKey(name)) continue;
      const area = normAreaKey(r.areaName);
      const size = r.meterage && r.meterage > 0 ? r.meterage : null;
      const trade = tradeKind(r.tradeTypeName);
      if (!area || !size || !trade) continue;
      const key = `${area}|${Math.round(size)}|${trade}`;
      if (!sigIndex.has(key)) sigIndex.set(key, []);
      sigIndex.get(key)!.push({
        tenantId, propertyCode: r.propertyCode, ownerName: name, ownerMobile: cleanMobile(r.rawOwnerMobile ?? r.ownerMobile ?? ""),
        floor: typeof r.floor === "number" && r.floor >= 0 ? r.floor : null,
        buildYear: typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null,
        propertyClass: propertyClass(r.propertyTypeName),
        price: typeof r.price === "number" && r.price > 0 ? r.price : null,
        depositPrice: typeof r.depositPrice === "number" && r.depositPrice > 0 ? r.depositPrice : null,
        rentPrice: typeof r.rentPrice === "number" && r.rentPrice > 0 ? r.rentPrice : null,
        rooms: typeof r.rooms === "number" && r.rooms > 0 ? r.rooms : null,
      });
      indexRows++;
    }
  }
  console.log(`[A] proven-owner signature index: ${indexRows} rows · ${sigIndex.size} signatures`);

  // پیمایش MKT M1 — شبیه‌سازی پیوند (بدون نوشتن)
  let joinable = 0, uniqueJoin = 0, ambiguous = 0, noMatch = 0, alreadyOwned = 0, noSignature = 0;
  const joinSamples: string[] = [];
  for (const r of mktRows) {
    if ((r.rawOwnerName ?? "").trim() || (r.ownerMobile ?? "").trim()) { alreadyOwned++; continue; }
    const area = normAreaKey(r.areaName);
    const size = r.meterage && r.meterage > 0 ? r.meterage : null;
    const trade = tradeKind(r.tradeTypeName);
    if (!area || !size || !trade) { noSignature++; continue; }
    joinable++;
    let cands = sigIndex.get(`${area}|${Math.round(size)}|${trade}`) ?? [];
    if (cands.length === 0) { noMatch++; continue; }
    const rFloor = typeof r.floor === "number" && r.floor >= 0 ? r.floor : null;
    if (rFloor != null) { const f = cands.filter((c) => c.floor == null || c.floor === rFloor); if (f.length) cands = f; }
    const rPclass = propertyClass(r.propertyTypeName);
    if (rPclass) { const f = cands.filter((c) => c.propertyClass == null || c.propertyClass === rPclass); if (f.length) cands = f; }
    const rYear = typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null;
    if (rYear != null) { const f = cands.filter((c) => c.buildYear == null || Math.abs(c.buildYear - rYear) <= 2); if (f.length) cands = f; }
    if (r.isRental === true && (r.depositPrice || r.rentPrice)) {
      const f = cands.filter((c) =>
        (!r.depositPrice || !c.depositPrice || Math.abs(c.depositPrice - r.depositPrice) / Math.max(r.depositPrice, 1) <= 0.1) &&
        (!r.rentPrice || !c.rentPrice || Math.abs(c.rentPrice - r.rentPrice) / Math.max(r.rentPrice, 1) <= 0.1));
      if (f.length) cands = f;
    } else if (typeof r.price === "number" && r.price > 0) {
      const f = cands.filter((c) => !c.price || Math.abs(c.price - r.price) / Math.max(r.price, 1) <= 0.05);
      if (f.length) cands = f;
    }
    if (typeof r.rooms === "number" && r.rooms > 0) { const f = cands.filter((c) => c.rooms == null || c.rooms === r.rooms); if (f.length) cands = f; }
    if (cands.length === 0) { noMatch++; continue; }
    const owners = new Set<string>();
    for (const c of cands) {
      if (!c.ownerName || NON_HUMAN.test(c.ownerName)) continue;
      const k = ownerNameKey(c.ownerName);
      if (k) owners.add(`${k}|${c.ownerMobile ?? "-"}`);
    }
    if (owners.size === 0) { noMatch++; continue; }
    if (owners.size > 1) { ambiguous++; continue; }
    uniqueJoin++;
    if (joinSamples.length < 5) joinSamples.push(`${r.propertyCode}(${r.areaName}·${size}م·${trade}) ← ${[...owners][0]!.slice(0, 40)}`);
  }
  const mkTotal = mktRows.length;
  console.log(`[A] MKT M1 JOIN SIM: total=${mkTotal} alreadyOwned=${alreadyOwned} noSignature=${noSignature} joinable=${joinable} → uniqueJoin=${uniqueJoin} ambiguous=${ambiguous} noMatch=${noMatch}`);
  console.log(`[A] potential coverage: ${(66 + uniqueJoin)}/${mkTotal} = ${(((66 + uniqueJoin) / mkTotal) * 100).toFixed(1)}%`);
  console.log(`[A] samples: ${joinSamples.join(" · ")}`);

  /* ═══ B) KSH+MKT M2 — حل‌گر مثلثاتی منطقه ═══ */
  // نمای نام متقاضی/مالک → موبایل → ردپای منطقه‌ای (از M1 دارای نام+موبایل)
  const ownerFootprint = new Map<string, Map<string, Set<string>>>(); // nameKey → mobile → set(areaKey)
  const ownerRows = await db.propertyRecord.findMany({
    where: { rawOwnerName: { not: null } },
    select: { rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true, areaName: true },
  }).catch(() => []);
  let fpRows = 0;
  for (const r of ownerRows) {
    const mob = cleanMobile(r.rawOwnerMobile ?? r.ownerMobile ?? "");
    const k = nameKey(r.rawOwnerName ?? "");
    const area = normAreaKey(r.areaName);
    if (!mob || !k || k.length < 5 || !area) continue;
    if (!ownerFootprint.has(k)) ownerFootprint.set(k, new Map());
    if (!ownerFootprint.get(k)!.has(mob)) ownerFootprint.get(k)!.set(mob, new Set());
    ownerFootprint.get(k)!.get(mob)!.add(area);
    fpRows++;
  }
  // دفترچهٔ متقاضیان M2 (بدون ردپای منطقه — فقط برای موبایل یکتا)
  const reqBook = new Map<string, Set<string>>();
  const reqRows = await db.requestRecord.findMany({
    where: { source: { in: ["arm", "azarmelk", "royalmelk", "melketun", "melketun-website-public", "kalanshahr", "ashyaneh"] } },
    select: { customerName: true, customerMobile: true },
  }).catch(() => []);
  for (const r of reqRows) {
    const mob = cleanMobile(r.customerMobile);
    const k = nameKey(r.customerName ?? "");
    if (!mob || !k || k.length < 5) continue;
    if (!reqBook.has(k)) reqBook.set(k, new Set());
    reqBook.get(k)!.add(mob);
  }
  console.log(`[B] footprint index: ${ownerFootprint.size} names · ${fpRows} rows · request book: ${reqBook.size} names`);

  for (const [label, source, areasField] of [["KSH", "kalanshahr", "areaNamesJson"], ["MKT", "melketun", null]] as const) {
    const rows = await db.requestRecord.findMany({
      where: { source, customerName: { not: null }, customerMobile: null },
      select: { id: true, customerName: true, areaNamesJson: true, areaIdsJson: true },
    }).catch(() => []);
    let unique = 0, triangulated = 0, stillAmbiguous = 0, noKey = 0, noFootprint = 0;
    const triSamples: string[] = [];
    for (const r of rows) {
      const k = nameKey(r.customerName ?? "");
      if (!k || k.length < 5) { noKey++; continue; }
      // گام ۱: موبایل یکتا از دفترچهٔ متقاضیان
      const book = reqBook.get(k);
      if (book && book.size === 1) { unique++; continue; }
      // گام ۲: مثلث‌بندی — ردپای منطقه‌ای مالکان هم‌نام × منطقهٔ هدف درخواست
      const fp = ownerFootprint.get(k);
      if (!fp || fp.size === 0) { noFootprint++; continue; }
      // مناطق هدف درخواست
      let targets = new Set<string>();
      try {
        if (areasField) {
          const arr = JSON.parse((r as Record<string, unknown>)[areasField] as string ?? "[]");
          for (const a of arr) { const key = normAreaKey(String(a)); if (key) targets.add(key); }
        }
      } catch { /* خالی */ }
      if (targets.size === 0) {
        if (fp.size === 1) { triangulated++; if (triSamples.length < 3) triSamples.push(`${r.customerName} → بدون منطقه هدف اما ردپای یکتا`); }
        else stillAmbiguous++;
        continue;
      }
      // کاندیدهایی که ردپایشان با منطقهٔ هدف درخواست تقاطع دارد
      const intersected = new Map<string, Set<string>>();
      for (const [mob, areas] of fp) {
        for (const t of targets) {
          if (areas.has(t)) { intersected.set(mob, areas); break; }
        }
      }
      if (intersected.size === 1) { triangulated++; if (triSamples.length < 3) triSamples.push(`${r.customerName} @${[...targets][0]} → ${[...intersected.keys()][0]}`); }
      else if (intersected.size === 0) {
        if (fp.size === 1) triangulated++; else stillAmbiguous++;
      } else stillAmbiguous++;
    }
    console.log(`[B] ${label} M2: candidates=${rows.length} → unique-book=${unique} triangulated=${triangulated} stillAmbiguous=${stillAmbiguous} noKey=${noKey} noFootprint=${noFootprint}`);
    if (triSamples.length) console.log(`[B] ${label} samples: ${triSamples.join(" · ")}`);
  }
  console.log(`[probe] done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await db.$disconnect();
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
