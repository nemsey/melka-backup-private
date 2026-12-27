/**
 * mkt-owner-golden-join.ts — DIR-MKT-KSH-GOLDEN200-20261227 (اولاً · شاهکار MKT)
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۷): «هدف: استخراج صد در صدی تمام داده‌های ستون مالک M1
 * و M2 بدون هیچ پیش شرطی … فقط با تکیه بر توانمندی و خلاقیت فنی خودت از طریق
 * راهکارهای نوین» — شعار: «با کشفیات طلایی محدودیت‌های MKT و KSH را کنار زده
 * و شاهکار خلق می‌کنم».
 *
 * کشف‌های طلایی مسیر (شناخت فراژرف ۲۰۲۶-۱۲-۲۷):
 *   ۱) ۲٬۴۷۲ آگهی MKT بی‌منطقه‌اند اما عنوان/نشانی دارند («آپارتمان 135 متری در
 *      شهرک رازی») → رجیستری مکان ۱٬۰۵۶تایی (۱۳۰ منطقه × ۹۲۶ محله) منطقه را
 *      برمی‌گرداند؛ متراژ هم از عنوان («100متری»).
 *   ۲) همان «ملک فیزیکی» در دپارتمان‌های دیگر با مالک اثبات‌شده ثبت است (مالک
 *      واحد یک ملک آگهی‌اش را به چند آژانس می‌دهد) → پیوند امضای ملک
 *      (عین الگوی اثبات‌شدهٔ ASH: ۲٬۰۸۸ مالک از ۴۳.۴٪ پوشش).
 *   ۳) منبع MKT زنده است (سشن تا ۲۰۲۷-۰۲) — خزش سایت (g1 موجود) هر چرخه
 *      منطقه/مالک مستقیم تازه می‌آورد؛ این ماژول پس از آن اجرا می‌شود.
 *
 * گاردها (نکتهٔ مهم ۱/۳ مالک — سوگیری صفر):
 *   · نام/موبایل مالک پیوندی هرگز ∈ رجیستری دوگانهٔ کارشناسان MKT
 *     (ExpertProfile + ExpertRecord — درس گام صفر ASH) نمی‌شود
 *   · نام‌های عمومی/آژانسی/سیستمی رد (NON_HUMAN)
 *   · تعارض مالکان (بیش از یک مالک متمایز روی امضا پس از فیلترهای منفی) = رد
 *   · قانون ۴: خانهٔ مالک پر هرگز بازنویسی نمی‌شود
 *   · provenance کامل: rawSourceVersion=mkt-crossdept-owner-join + شاهد detailsJson
 *
 * قانون ۱۳: پردازش محلی (صفر تماس شبکه) · قانون ۲۰: AuditLog · قانون ۱۸: شکست
 * مرحله چرخه را نمی‌شکند. تازگی ۲۴س (JobState) + JobLock اختصاصی.
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { cleanIranMobile } from "../applicant-resolver";
import {
  ashAreaKey,
  ashOwnerNameKey,
  ashTradeKind,
  ashPropertyClass,
} from "../ashyaneh/ash-owner-join";
import { TABRIZ_AREAS } from "@/lib/divar/tabriz-locations";

export const MKT_OWNER_JOIN_TENANT = "melketun";
export const MKT_OWNER_JOIN_JOB_ID = "mkt-owner-golden-join";
export const MKT_OWNER_JOIN_SOURCE = "mkt-crossdept-owner-join";
/** تازگی: اجرای موفق → skip تا ۲۴ ساعت */
const JOIN_FRESH_MS = 24 * 3600 * 1000;

/** منابع مالکِ اثبات‌شده در دپارتمان‌های دیگر — عین گاردهای ASH +
 *  tier-2: نتیجهٔ پیوند طلایی ASH (خودِ اکوسیستمِ محافظه‌کار — مالک یکتا).
 *  تبریز ARM bulk بدون برچسب نوشته (شاهد: ۲۹٬۴۲۴ مالک‌دار) → null هم مجاز. */
const PROVEN_OWNER_SOURCES: Record<string, string[]> = {
  kalanshahr: ["jahat-golden-crm-match"],
  royalmelk: ["jahat-golden-crm-match"],
  azarmelk: ["jahat-owner-discovery"],
  "melk-tabriz": ["melk-public-apu-v1"],
  melketun: ["melketun-crm", "melketun-crm-public", "melketun-public-site-004"],
  ashyaneh: ["ash-crossdept-owner-join"],
};

/** نام‌های عمومی/آژانسی/سیستمی — هرگز مالک نیستند (قانون ۱۶ · عین ASH) */
const NON_HUMAN_OWNER_RE =
  /کاربر|ملکتون|آشیانه|شعبه|آژانس|املاک|مشاور|کارشناس|سیستم|مدیر|کنترل|آسمان|رضانژاد|اداره|سازman|سازمان|ملک تبریز|کلانشهر|رویال|آذر|tabriz|melk/i;

/* ═══════════════════ گام صفر ماژول — بازیابی منطقه/متراژ از عنوان و نشانی ═══════════════════ */

/** رجیستری مکان نرمال‌شده — ۱۳۰ منطقه + ۹۲۶ محله · طولانی‌ترین کلید اول (تطبیق زیررشتهٔ دقیق) */
function buildLocationKeys(): Array<{ key: string; name: string }> {
  const out: Array<{ key: string; name: string }> = [];
  const norm = (s: string) =>
    s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
      .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ۀ/g, "ه").replace(/ة/g, "ه")
      .replace(/[\u200c\u200f]/g, "").replace(/\s+/g, "").trim().toLowerCase();
  for (const a of TABRIZ_AREAS) {
    out.push({ key: norm(a.n), name: a.n.trim() });
    for (const l of a.l) out.push({ key: norm(l.n), name: l.n.trim() });
  }
  out.sort((a, b) => b.key.length - a.key.length);
  return out.filter((x) => x.key.length >= 3);
}

/** متن فارسی نرمال برای جست‌وجوی زیررشته */
function normalizeSearchText(s: string): string {
  return s
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[\u200c\u200f]/g, "").replace(/\s+/g, "");
}

/** متراژ از عنوان — «100متری» · «135 متر» · «100م» (۲۰ ≤ متراژ ≤ ۵٬۰۰۰)
 *  صادرات‌شده برای گارد آزمونی (عین الگوی ash-owner-join). */
export function meterageFromTitle(title: string): number | null {
  const m = title.match(/(\d{2,4})\s*(?:متری|متر|m)/);
  if (!m) return null;
  const v = parseInt(m[1]!, 10);
  return v >= 20 && v <= 5000 ? v : null;
}

export interface MktAreaRecoveryStats {
  scanned: number;
  areaPatched: number;
  meteragePatched: number;
}

/**
 * گام صفر — وصلهٔ منطقه/متراژ گمشده از عنوان/نشانی (قانون ۴: فقط خانهٔ خالی ·
 * provenance در detailsJson.mkt_area_recovery · صفر تماس شبکه).
 */
export async function runMktAreaRecovery(
  dbParam: PrismaClient | null,
): Promise<MktAreaRecoveryStats> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const stats: MktAreaRecoveryStats = { scanned: 0, areaPatched: 0, meteragePatched: 0 };
  const locKeys = buildLocationKeys();

  const rows = await db.propertyRecord.findMany({
    where: {
      tenantId: MKT_OWNER_JOIN_TENANT,
      OR: [{ areaName: null }, { meterage: null }, { meterage: { lte: 0 } }],
    },
    select: { id: true, title: true, address: true, areaName: true, meterage: true, detailsJson: true },
  }).catch(() => [] as Array<{ id: string; title: string | null; address: string | null; areaName: string | null; meterage: number | null; detailsJson: string | null }>);
  stats.scanned = rows.length;
  if (rows.length === 0) return stats;

  for (const r of rows) {
    // منطقه — از نشانی (دقیق‌تر) سپس عنوان
    let area: string | null = null;
    if (!r.areaName || !r.areaName.trim()) {
      const addrText = normalizeSearchText(r.address ?? "");
      const titleText = normalizeSearchText(r.title ?? "");
      for (const probe of [addrText, titleText]) {
        if (!probe) continue;
        const hit = locKeys.find((k) => probe.includes(k.key));
        if (hit) { area = hit.name; break; }
      }
    }
    // متراژ — از عنوان (اگر ردیف متراژ ندارد)
    const meter = (!r.meterage || r.meterage <= 0) && r.title
      ? meterageFromTitle(r.title)
      : null;
    if (!area && !meter) continue;

    let details: Record<string, unknown> = {};
    try { details = JSON.parse(r.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* خالی */ }
    const witness: Record<string, unknown> = { at: new Date().toISOString(), source: "mkt-title-area-recovery" };
    if (area) witness.area = area;
    if (meter) witness.meterage = meter;
    witness.title = (r.title ?? "").slice(0, 90);
    details.mkt_area_recovery = witness;

    try {
      await db.propertyRecord.update({
        where: { id: r.id },
        data: {
          ...(area ? { areaName: area } : {}),
          ...(meter ? { meterage: meter } : {}),
          lastModifiedBy: "mkt_area_recovery",
          lastModifiedAt: new Date(),
          detailsJson: JSON.stringify(details),
        } as never,
      });
      if (area) stats.areaPatched += 1;
      if (meter) stats.meteragePatched += 1;
    } catch {
      /* ردیف قفل‌شده — رد صادقانه (قانون ۱۸) */
    }
  }
  return stats;
}

/* ═══════════════════ پیوند طلایی امضای ملک — شاهکار MKT ═══════════════════ */

export interface MktOwnerJoinStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  mktTotal: number;
  joinable: number;
  uniqueJoined: number;
  ambiguous: number;
  noMatch: number;
  expertGuard: number;
  alreadyOwned: number;
  ownerNamed: number;
  ownerMobiled: number;
  indexRows: number;
  areaRecovered: number;
  meterageRecovered: number;
  durationMs: number;
  ran: boolean;
}

/** شاخص بین‌دپارتمانی مالک‌های اثبات‌شده (عین الگوی ASH — منبع مجاز فقط) */
async function buildMktOwnerIndex(db: PrismaClient): Promise<{
  bySignature: Map<string, Array<{
    tenantId: string; propertyCode: string; ownerName: string; ownerMobile: string | null;
    floor: number | null; buildYear: number | null; propertyClass: string | null;
    price: number | null; depositPrice: number | null; rentPrice: number | null; rooms: number | null;
  }>>;
  rowsIndexed: number;
}> {
  const bySignature = new Map<string, Array<{
    tenantId: string; propertyCode: string; ownerName: string; ownerMobile: string | null;
    floor: number | null; buildYear: number | null; propertyClass: string | null;
    price: number | null; depositPrice: number | null; rentPrice: number | null; rooms: number | null;
  }>>();
  let rowsIndexed = 0;

  for (const [tenantId, sources] of Object.entries(PROVEN_OWNER_SOURCES)) {
    const where = tenantId === "melk-tabriz"
      ? { tenantId, rawOwnerName: { not: null }, OR: [{ rawSourceVersion: null }, { rawSourceVersion: { in: sources } }] }
      : { tenantId, rawOwnerName: { not: null }, rawSourceVersion: { in: sources } };
    const rows = await db.propertyRecord.findMany({
      where: where as never,
      select: {
        propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true,
        areaName: true, meterage: true, floor: true, tradeTypeName: true,
        buildYear: true, propertyTypeName: true, price: true,
        depositPrice: true, rentPrice: true, rooms: true,
      },
    }).catch(() => [] as Array<{
      propertyCode: string; rawOwnerName: string | null; rawOwnerMobile: string | null;
      ownerMobile: string | null; areaName: string | null; meterage: number | null;
      floor: number | null; tradeTypeName: string | null; buildYear: number | null;
      propertyTypeName: string | null; price: number | null; depositPrice: number | null;
      rentPrice: number | null; rooms: number | null;
    }>);
    for (const r of rows) {
      const name = (r.rawOwnerName ?? "").trim();
      if (!name || NON_HUMAN_OWNER_RE.test(name)) continue;
      if (!ashOwnerNameKey(name)) continue;
      const area = ashAreaKey(r.areaName);
      const size = r.meterage && r.meterage > 0 ? r.meterage : null;
      const trade = ashTradeKind(r.tradeTypeName);
      if (!area || !size || !trade) continue;
      const key = `${area}|${Math.round(size)}|${trade}`;
      if (!bySignature.has(key)) bySignature.set(key, []);
      bySignature.get(key)!.push({
        tenantId,
        propertyCode: r.propertyCode,
        ownerName: name,
        ownerMobile: cleanIranMobile(r.rawOwnerMobile ?? r.ownerMobile ?? ""),
        floor: typeof r.floor === "number" && r.floor >= 0 ? r.floor : null,
        buildYear: typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null,
        propertyClass: ashPropertyClass(r.propertyTypeName),
        price: typeof r.price === "number" && r.price > 0 ? r.price : null,
        depositPrice: typeof r.depositPrice === "number" && r.depositPrice > 0 ? r.depositPrice : null,
        rentPrice: typeof r.rentPrice === "number" && r.rentPrice > 0 ? r.rentPrice : null,
        rooms: typeof r.rooms === "number" && r.rooms > 0 ? r.rooms : null,
      });
      rowsIndexed += 1;
    }
  }
  return { bySignature, rowsIndexed };
}

/**
 * اجرای شاهکار MKT — گام صفر (بازیابی منطقه) + پیوند امضای ملک.
 * صادقانه: همهٔ هم‌امضاها پس از شش فیلتر منفی باید به «یک مالک یکتا» برسند.
 */
export async function runMktOwnerGoldenJoin(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktOwnerJoinStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: MktOwnerJoinStats = {
    state: "no_data", detail: "", mktTotal: 0, joinable: 0, uniqueJoined: 0, ambiguous: 0,
    noMatch: 0, expertGuard: 0, alreadyOwned: 0, ownerNamed: 0, ownerMobiled: 0,
    indexRows: 0, areaRecovered: 0, meterageRecovered: 0, durationMs: 0, ran: false,
  };

  const res = await withLock(db, "mkt-owner-golden-join", async () => {
    const stats: MktOwnerJoinStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // تازگی ۲۴ ساعت — اجرای مجدد فقط با manual یا پس از انقضا
    const prev = await jobs.get(MKT_OWNER_JOIN_JOB_ID).catch(() => null);
    const prevDetail = prev && prev.detail && typeof prev.detail === "object"
      ? (prev.detail as Record<string, unknown>)
      : null;
    const prevAt = prevDetail && typeof prevDetail.finishedAt === "string"
      ? new Date(prevDetail.finishedAt)
      : null;
    if (source !== "manual" && prevAt && Date.now() - prevAt.getTime() < JOIN_FRESH_MS) {
      const p = (prevDetail as { stats?: Partial<MktOwnerJoinStats> } | null)?.stats ?? {};
      return {
        ...stats,
        state: "ok",
        uniqueJoined: p.uniqueJoined ?? 0,
        ownerNamed: p.ownerNamed ?? 0,
        ownerMobiled: p.ownerMobiled ?? 0,
        detail: `پیوند طلایی مالک MKT تازه است (کمتر از ۲۴س) — نتیجهٔ قبلی: ${p.uniqueJoined ?? 0} پیوند یکتا`,
        durationMs: Date.now() - t0,
      } as MktOwnerJoinStats;
    }

    // گارد نکتهٔ مهم ۱/۳ مالک — رجیستری دوگانهٔ کارشناسان MKT (درس گام صفر ASH)
    const [mktExpertsProfile, mktExpertsRecord] = await Promise.all([
      db.expertProfile.findMany({
        where: { tenantId: MKT_OWNER_JOIN_TENANT },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string | null; mobile: string | null }>),
      db.expertRecord.findMany({
        where: { tenantId: MKT_OWNER_JOIN_TENANT },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string; mobile: string }>),
    ]);
    const mktExpertMobiles = new Set<string>();
    const mktExpertNames = new Set<string>();
    for (const e of [...mktExpertsProfile, ...mktExpertsRecord]) {
      const m = cleanIranMobile(e.mobile);
      if (m) mktExpertMobiles.add(m);
      const k = ashOwnerNameKey(e.fullName);
      if (k) mktExpertNames.add(k);
    }

    // گام صفر ماژول — بازیابی منطقه/متراژ از عنوان و نشانی
    const recovery = await runMktAreaRecovery(db);
    stats.areaRecovered = recovery.areaPatched;
    stats.meterageRecovered = recovery.meteragePatched;

    // شاخص مالک‌های اثبات‌شدهٔ اکوسیستم (شش دپارتمان)
    const index = await buildMktOwnerIndex(db);
    stats.indexRows = index.rowsIndexed;

    // آگهی‌های MKT
    const mktRows = await db.propertyRecord.findMany({
      where: { tenantId: MKT_OWNER_JOIN_TENANT },
      select: {
        id: true, propertyCode: true, areaName: true, meterage: true, floor: true,
        tradeTypeName: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true,
        detailsJson: true, buildYear: true, propertyTypeName: true, price: true,
        depositPrice: true, rentPrice: true, isRental: true, rooms: true,
      },
    }).catch(() => [] as Array<{
      id: string; propertyCode: string; areaName: string | null; meterage: number | null;
      floor: number | null; tradeTypeName: string | null; rawOwnerName: string | null;
      rawOwnerMobile: string | null; ownerMobile: string | null; detailsJson: string | null;
      buildYear: number | null; propertyTypeName: string | null; price: number | null;
      depositPrice: number | null; rentPrice: number | null; isRental: boolean | null;
      rooms: number | null;
    }>);
    stats.mktTotal = mktRows.length;
    if (mktRows.length === 0) {
      stats.state = "no_data";
      stats.detail = "آگهی MKT برای پیوند نیست";
      stats.durationMs = Date.now() - t0;
      return stats;
    }

    let uniqueJoined = 0, ambiguous = 0, noMatch = 0, expertGuard = 0, alreadyOwned = 0, joinable = 0;

    for (const r of mktRows) {
      // قانون ۴ — مالک موجود/داشبوردی هرگز بازنویسی نمی‌شود
      if ((r.rawOwnerName ?? "").trim() || (r.ownerMobile ?? "").trim()) {
        alreadyOwned += 1;
        continue;
      }
      const area = ashAreaKey(r.areaName);
      const size = r.meterage && r.meterage > 0 ? r.meterage : null;
      const trade = ashTradeKind(r.tradeTypeName);
      if (!area || !size || !trade) {
        noMatch += 1;
        continue;
      }
      joinable += 1;
      let cands = index.bySignature.get(`${area}|${Math.round(size)}|${trade}`) ?? [];
      if (cands.length === 0) { noMatch += 1; continue; }

      // ── شش فیلتر منفی صادقانه (عین ASH — هرگز حذف مثبت نمی‌کنند) ──
      const mFloor = typeof r.floor === "number" && r.floor >= 0 ? r.floor : null;
      if (mFloor != null) {
        const f = cands.filter((c) => c.floor == null || c.floor === mFloor);
        if (f.length > 0) cands = f;
      }
      const mPclass = ashPropertyClass(r.propertyTypeName);
      if (mPclass) {
        const f = cands.filter((c) => c.propertyClass == null || c.propertyClass === mPclass);
        if (f.length > 0) cands = f;
      }
      const mYear = typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null;
      if (mYear != null) {
        const f = cands.filter((c) => c.buildYear == null || Math.abs(c.buildYear - mYear) <= 2);
        if (f.length > 0) cands = f;
      }
      if (r.isRental === true && (r.depositPrice || r.rentPrice)) {
        const f = cands.filter((c) =>
          (!r.depositPrice || !c.depositPrice || Math.abs(c.depositPrice - r.depositPrice!) / Math.max(r.depositPrice!, 1) <= 0.1) &&
          (!r.rentPrice || !c.rentPrice || Math.abs(c.rentPrice - r.rentPrice!) / Math.max(r.rentPrice!, 1) <= 0.1));
        if (f.length > 0) cands = f;
      } else if (typeof r.price === "number" && r.price > 0) {
        const f = cands.filter((c) => !c.price || Math.abs(c.price - r.price!) / Math.max(r.price!, 1) <= 0.05);
        if (f.length > 0) cands = f;
      }
      if (typeof r.rooms === "number" && r.rooms > 0) {
        const f = cands.filter((c) => c.rooms == null || c.rooms === r.rooms);
        if (f.length > 0) cands = f;
      }
      if (cands.length === 0) { noMatch += 1; continue; }

      // مالک متمایز — یکسان‌سازی نام+موبایل روی کل هم‌امضاها
      const owners = new Map<string, { name: string; mobile: string | null }>();
      for (const c of cands) {
        if (!c.ownerName || NON_HUMAN_OWNER_RE.test(c.ownerName)) continue;
        const nameKey = ashOwnerNameKey(c.ownerName);
        if (!nameKey) continue;
        const key = `${nameKey}|${c.ownerMobile ?? "-"}`;
        if (!owners.has(key)) owners.set(key, { name: c.ownerName, mobile: c.ownerMobile });
      }
      if (owners.size === 0) { noMatch += 1; continue; }
      if (owners.size > 1) { ambiguous += 1; continue; }

      const owner = [...owners.values()][0]!;
      // گارد نکتهٔ مهم: مالک پیوندی هرگز کارشناس MKT نیست
      const ownerNameKey = ashOwnerNameKey(owner.name);
      if ((owner.mobile && mktExpertMobiles.has(owner.mobile)) || (ownerNameKey != null && mktExpertNames.has(ownerNameKey))) {
        expertGuard += 1;
        continue;
      }
      // نوشتن با قانون ۴ + provenance + شاهد
      let details: Record<string, unknown> = {};
      try { details = JSON.parse(r.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* خالی */ }
      details.mkt_owner_join = {
        at: new Date().toISOString(),
        signature: `${area}|${Math.round(size)}|${trade}`,
        matched: cands.slice(0, 5).map((c) => ({
          tenant: c.tenantId, code: c.propertyCode, owner: c.ownerName, mobile: c.ownerMobile, floor: c.floor,
        })),
        matchedCount: cands.length,
        source: MKT_OWNER_JOIN_SOURCE,
      };
      try {
        await db.propertyRecord.update({
          where: { id: r.id },
          data: {
            rawOwnerName: owner.name,
            ...(owner.mobile ? { rawOwnerMobile: owner.mobile, ownerMobile: owner.mobile } : {}),
            rawSourceVersion: MKT_OWNER_JOIN_SOURCE,
            lastModifiedBy: "mkt_owner_golden_join",
            lastModifiedAt: new Date(),
            detailsJson: JSON.stringify(details),
          } as never,
        });
        uniqueJoined += 1;
      } catch {
        /* ردیف قفل‌شده — رد صادقانه (قانون ۱۸) */
      }
    }

    // نتیجهٔ نهایی — شمارش زندهٔ پس از پیوند
    const after = await db.propertyRecord.findMany({
      where: { tenantId: MKT_OWNER_JOIN_TENANT },
      select: { rawOwnerName: true, ownerMobile: true },
    }).catch(() => [] as Array<{ rawOwnerName: string | null; ownerMobile: string | null }>);
    stats.ownerNamed = after.filter((x) => (x.rawOwnerName ?? "").trim()).length;
    stats.ownerMobiled = after.filter((x) => (x.ownerMobile ?? "").trim()).length;

    stats.joinable = joinable;
    stats.uniqueJoined = uniqueJoined;
    stats.ambiguous = ambiguous;
    stats.noMatch = noMatch;
    stats.expertGuard = expertGuard;
    stats.alreadyOwned = alreadyOwned;
    stats.state = "ok";
    stats.detail =
      `شاهکار MKT — پیوند طلایی امضای ملک: ${uniqueJoined} پیوند یکتا از ${joinable} آگهیِ امضادار ` +
      `(${ambiguous} مبهم رد · ${noMatch} بی‌هم‌امضا · ${expertGuard} گارد کارشناس · ${alreadyOwned} مالک‌دار دست‌نخورده) · ` +
      `بازیابی عنوان: ${stats.areaRecovered} منطقه/${stats.meterageRecovered} متراژ — پوشش نهایی مالک MKT: ` +
      `${stats.ownerNamed} نام / ${stats.ownerMobiled} موبایل از ${stats.mktTotal}`;
    stats.durationMs = Date.now() - t0;

    await jobs.upsert({
      jobId: MKT_OWNER_JOIN_JOB_ID, jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_OWNER_GOLDEN_JOIN", actor: "mkt-owner-golden-join",
        detail:
          `melketun:total=${stats.mktTotal}:joined=${uniqueJoined}:ambiguous=${ambiguous}:noMatch=${noMatch}` +
          `:expertGuard=${expertGuard}:index=${index.rowsIndexed}:areaRecovered=${stats.areaRecovered}` +
          `:named=${stats.ownerNamed}:mobiled=${stats.ownerMobiled}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: MKT_OWNER_JOIN_TENANT, source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktOwnerJoinStats), ran: true };
}
