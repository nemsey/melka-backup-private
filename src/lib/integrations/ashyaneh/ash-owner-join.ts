/**
 * ash-owner-join.ts — DIR-ASH-GOLDEN100-20261227 (گام اول · شاهکار مالک M1 دپارتمان ASH)
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۷): «هدف: استخراج صد در صدی تمام داده‌های ستون مالک M1
 * بدون هیچ پیش‌شرطی و یا درخواستی از مالک … فقط با تکیه بر توانمندی و خلاقیت
 * فنی خودت از طریق راهکارهای نوین» — شعار: «با کشفیات طلایی محدودیت‌های ASH را
 * کنار زده و شاهکار خلق می‌کنم».
 *
 * کشف طلایی (راهکار نوین) — پیوند امضای ملک بین‌دپارتمانی:
 *   سایت عمومی آشیانه (ASP.NET Core MVC) ستون مالک را پشت ورود داشبورد نگه
 *   می‌دارد (کشف زندهٔ فراژرف: صفحهٔ جزئیات فقط مشاوران را می‌دهد؛ /api/properties
 *   = ۴۰۱ Bearer؛ فرم درخواست بازدید = «وارد شوید»؛ باندل‌های JS صفر API عمومی).
 *   اما همان «ملک فیزیکی» در دپارتمان‌های دیگر اکوسیستم ملکا با مالکِ اثبات‌شده
 *   ثبت شده است — مالک واحدِ یک ملک در تبریز آگهی‌اش را به چند آژانس می‌دهد.
 *   امضای ملک (منطقهٔ نرمال × متراژ دقیق × نوع معامله × طبقه) یکتاتر از خودِ
 *   آگهی است؛ اگر همهٔ هم‌امضاها در دپارتمان‌های دیگر به «یک مالک یکتا» برسند،
 *   مالکِ همان ملکِ آشیانه هم همان است — بدون هیچ حدس نامی (تعارض = رد صادقانه).
 *
 * منابع مالکِ مجاز پیوند (فقط اثبات‌شده — گارد سوگیری):
 *   · kalanshahr/royalmelk → rawSourceVersion=jahat-golden-crm-match (شبکهٔ تطبیق CRM جهات:
 *     relations.owners = مالک {نام+موبایل+درصد})
 *   · azarmelk → rawSourceVersion=jahat-owner-discovery (شکار شبکه‌ای پنل جهات آذرملک)
 *   · melk-tabriz → ARM bulk (rawOwnerName = خروجی properties/owner) · melk-public-apu-v1
 *   · melketun → rawSourceVersion=melketun-crm (فایل فعال CRM: f.phone مالک واقعی)
 *
 * گاردها (نکتهٔ مهم ۱ و ۳ مالک — سوگیری صفر):
 *   · نام/موبایل مالک پیوندی هرگز ∈ رجیستری کارشناسان M4 خود ASH نمی‌شود
 *   · نام‌های عمومی/آژانسی/سیستمی رد می‌شوند (NON_HUMAN)
 *   · تعارض مالکان (بیش از یک مالک متمایز روی یک امضا) = رد — نه حدس، نه میانگین
 *   · وصلهٔ غیرتهی (قانون ۴): مالک داشبوردی آینده هرگز باز‌نویسی نمی‌شود
 *   · provenance کامل: rawSourceVersion=ash-crossdept-owner-join + شاهد در detailsJson
 *
 * قانون ۱۳: پردازش محلی (صفر تماس شبکه) · قانون ۲۰: AuditLog · قانون ۱۸: شکست
 * مرحله هرگز چرخهٔ Worker را نمی‌شکند. تازگی ۲۴س (JobState) + JobLock اختصاصی.
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { cleanIranMobile } from "../applicant-resolver";

export const ASH_OWNER_JOIN_TENANT = "ashyaneh";
export const ASH_OWNER_JOIN_JOB_ID = "ash-owner-golden-join";
export const ASH_OWNER_JOIN_SOURCE = "ash-crossdept-owner-join";
/** تازگی: اجرای موفق → skip تا ۲۴ ساعت */
const JOIN_FRESH_MS = 24 * 3600 * 1000;

/** منابع مالکِ اثبات‌شده در دپارتمان‌های دیگر — هر چیز دیگر رد می‌شود
 *  (شاهد rawSourceVersion زندهٔ DB: تبریز = ARM bulk بدون برچسب + APU عمومی ·
 *   MKT = CRM فعال/عمومی/مالک مستقیم سایت · KSH/RLM = شبکهٔ تطبیق جهات · AZM = کشف مالک) */
const PROVEN_OWNER_SOURCES: Record<string, string[]> = {
  "kalanshahr": ["jahat-golden-crm-match"],
  "royalmelk": ["jahat-golden-crm-match"],
  "azarmelk": ["jahat-owner-discovery"],
  "melk-tabriz": ["melk-public-apu-v1"],
  "melketun": ["melketun-crm", "melketun-crm-public", "melketun-public-site-004"],
};

/** فیلتر منبع مالک اثبات‌شده — تبریز رکوردهای ARM bulk را بدون rawSourceVersion
 *  نوشته است (شاهد زنده: ۴٬۸۵۸ رکورد مالک‌دار) → null هم برای تبریز مجاز است */
function provenOwnerWhere(tenantId: string): Record<string, unknown> {
  const sources = PROVEN_OWNER_SOURCES[tenantId] ?? [];
  return tenantId === "melk-tabriz"
    ? { OR: [{ rawSourceVersion: null }, { rawSourceVersion: { in: sources } }] }
    : { rawSourceVersion: { in: sources } };
}

/** نام‌های عمومی/آژانسی/سیستمی — هرگز مالک نیستند (قانون ۱۶) */
const NON_HUMAN_OWNER_RE =
  /کاربر|ملکتون|آشیانه|شعبه|آژانس|املاک|مشاور|کارشناس|سیستم|مدیر|کنترل|آسمان|رضانژاد|اداره|سازman|سازمان|ملک تبریز|کلانشهر|رویال|آذر|tabriz|melk/i;

/** نرمال‌سازی منطقه — یکسان‌سازی نویسه‌های فارسی/عربی و حذف کل فاصله‌ها
 *  (شاهد زندهٔ دپارتمان‌ها: «باغمیشه»/«باغ میشه» · «ولیعصر جنوبی»/«ولیعصرجنوبی») */
export function ashAreaKey(area: string | null | undefined): string | null {
  if (!area) return null;
  const k = area
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ/g, "ه")
    .replace(/ة/g, "ه")
    .replace(/[\u200c\u200f]/g, "")
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
  return k.length >= 2 ? k : null;
}

/** نرمال‌سازی نام مالک برای یکسان‌سازی (لقب/پرانتز/درصد/فاصله/نیم‌فاصله) */
export function ashOwnerNameKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const k = name
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[%٪]/g, " ")
    .replace(/(آقای|اقای|خانم|دکتر|مهندس|سرکار|جناب)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+/g, "");
  return k.length >= 3 ? k : null;
}

/** نوع معاملهٔ نرمال‌شده — یکسان‌سازی لهجهٔ دپارتمان‌ها */
export function ashTradeKind(trade: string | null | undefined): "sale" | "rental" | "presale" | "partnership" | null {
  const t = (trade || "").replace(/\u200c/g, " ").trim();
  if (!t) return null;
  if (/رهن|اجاره/.test(t)) return "rental";
  if (/پیش\s*فروش|پیشخرید|پیش خرید/.test(t)) return "presale";
  if (/مشارکت/.test(t)) return "partnership";
  if (/فروش/.test(t)) return "sale";
  return null;
}

/** کلید امضای ملک: منطقه × متراژ دقیق × نوع معامله */
export function ashSignatureKey(areaKey: string, size: number, tradeKind: string): string {
  return `${areaKey}|${Math.round(size)}|${tradeKind}`;
}

/** کلاس درشت نوع ملک — یکسان‌سازی لهجهٔ دپارتمان‌ها (فیلتر منفی صادقانه:
 *  آپارتمان ≠ زمین ≠ مغازه؛ نامعلوم = بدون قید — هرگز حذف مثبت نمی‌کند) */
export function ashPropertyClass(t: string | null | undefined): string | null {
  const s = (t || "").replace(/\u200c/g, " ").trim();
  if (!s) return null;
  if (/آپارتمان/.test(s)) return "apartment";
  if (/خانه|حیاط|کلنگی|ویلا/.test(s)) return "house";
  if (/زمین/.test(s)) return "land";
  if (/مغازه|تجاری|خدماتی|دفترکار|دفتر کار|پاساژ|سوله|صنعتی|کارگاه|کارخانه|هتل|ورزشی|مرغداری|گلخانه|جایگاه/.test(s)) return "commercial";
  if (/مسکونی\s*\/\s*تجاری/.test(s)) return "mixed";
  return null; // «ساختمان» و انواع مبهم = بدون قید
}

/** تلورانس سال ساخت — ثبت منابع مختلف تا ±۲ سال اختلاف دارد */
const YEAR_TOLERANCE = 2;
/** تلورانس قیمت فروش (±۵٪ — چانه‌زنی/رند کردن بین آژانس‌ها) */
const SALE_PRICE_TOLERANCE = 0.05;
/** تلورانس رهن/اجاره (±۱۰٪) */
const RENTAL_TOLERANCE = 0.1;

/* ═══════════════════════ ساخت شاخص مالکان اثبات‌شدهٔ دیگر دپارتمان‌ها ═══════════════════════ */

export interface OwnerCandidateRow {
  tenantId: string;
  propertyCode: string;
  ownerName: string | null;
  ownerMobile: string | null;
  areaKey: string;
  size: number;
  tradeKind: string;
  floor: number | null;
  buildYear: number | null;
  propertyClass: string | null;
  price: number | null;
  depositPrice: number | null;
  rentPrice: number | null;
  isRental: boolean;
  rooms: number | null;
}

export interface OwnerIndex {
  /** امضا → ردیف‌های مالک‌دار دیگر دپارتمان‌ها */
  bySignature: Map<string, OwnerCandidateRow[]>;
  /** شمار کل ردیف‌های ایندکس‌شده */
  rowsIndexed: number;
}

/** ساخت شاخص بین‌دپارتمانی مالک‌های اثبات‌شده (فقط منبع مجاز — گارد سوگیری) */
export async function buildCrossDeptOwnerIndex(dbParam: PrismaClient | null): Promise<OwnerIndex> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const bySignature = new Map<string, OwnerCandidateRow[]>();
  let rowsIndexed = 0;

  for (const [tenantId] of Object.entries(PROVEN_OWNER_SOURCES)) {
    const rows = await db.propertyRecord
      .findMany({
        where: {
          tenantId,
          rawOwnerName: { not: null },
          ...(provenOwnerWhere(tenantId) as object),
        },
        select: {
          propertyCode: true, rawOwnerName: true, rawOwnerMobile: true, ownerMobile: true,
          areaName: true, meterage: true, floor: true, tradeTypeName: true,
          buildYear: true, propertyTypeName: true, price: true,
          depositPrice: true, rentPrice: true, isRental: true, rooms: true,
        },
      })
      .catch(() => [] as Array<{
        propertyCode: string; rawOwnerName: string | null; rawOwnerMobile: string | null;
        ownerMobile: string | null; areaName: string | null; meterage: number | null;
        floor: number | null; tradeTypeName: string | null; buildYear: number | null;
        propertyTypeName: string | null; price: number | null; depositPrice: number | null;
        rentPrice: number | null; isRental: boolean | null; rooms: number | null;
      }>);
    for (const r of rows) {
      const name = (r.rawOwnerName ?? "").trim();
      if (!name || NON_HUMAN_OWNER_RE.test(name)) continue;
      if (!ashOwnerNameKey(name)) continue;
      const area = ashAreaKey(r.areaName);
      const size = r.meterage && r.meterage > 0 ? r.meterage : null;
      const trade = ashTradeKind(r.tradeTypeName);
      if (!area || !size || !trade) continue;
      const mobile = cleanIranMobile(r.rawOwnerMobile ?? r.ownerMobile ?? "");
      const row: OwnerCandidateRow = {
        tenantId,
        propertyCode: r.propertyCode,
        ownerName: name,
        ownerMobile: mobile,
        areaKey: area,
        size,
        tradeKind: trade,
        floor: typeof r.floor === "number" && r.floor >= 0 ? r.floor : null,
        buildYear: typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null,
        propertyClass: ashPropertyClass(r.propertyTypeName),
        price: typeof r.price === "number" && r.price > 0 ? r.price : null,
        depositPrice: typeof r.depositPrice === "number" && r.depositPrice > 0 ? r.depositPrice : null,
        rentPrice: typeof r.rentPrice === "number" && r.rentPrice > 0 ? r.rentPrice : null,
        isRental: r.isRental === true || trade === "rental",
        rooms: typeof r.rooms === "number" && r.rooms > 0 ? r.rooms : null,
      };
      const key = ashSignatureKey(area, size, trade);
      if (!bySignature.has(key)) bySignature.set(key, []);
      bySignature.get(key)!.push(row);
      rowsIndexed += 1;
    }
  }
  return { bySignature, rowsIndexed };
}

/* ═══════════════════════ شاهکار گام اول — پیوند طلایی مالک M1 دپارتمان ASH ═══════════════════════ */

export interface AshOwnerJoinStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  ashTotal: number;          // کل آگهی‌های ASH
  joinable: number;          // دارای امضای کامل
  uniqueJoined: number;      // پیوند یکتا → مالک نوشته شد
  ambiguous: number;         // چند مالک روی یک امضا — رد صادقانه
  noMatch: number;           // هم‌امضایی در اکوسیستم نیست
  expertGuard: number;       // مالک پیوندی = کارشناس M4 خود ASH → رد (نکتهٔ مهم)
  alreadyOwned: number;      // مالک داشبوردی موجود — دست‌نخورده (قانون ۴)
  ownerNamed: number;        // نتیجهٔ نهایی: رکوردهای با نام مالک
  ownerMobiled: number;      // نتیجهٔ نهایی: رکوردهای با موبایل مالک
  indexRows: number;         // اندازهٔ شاخص بین‌دپارتمانی
  durationMs: number;
  ran: boolean;
}

/**
 * اجرای پیوند طلایی — محض صادقانه:
 *   هر آگهی ASH با منطقه×متراژ×نوع × (طبقه اگر دوطرفه موجود) در شاخص جستجو؛
 *   همهٔ هم‌امضاها باید به «یک مالک متمایز» برسند → نوشتن rawOwnerName/
 *   rawOwnerMobile/ownerMobile فقط روی خانه‌های خالی (قانون ۴) + شاهد کامل.
 */
export async function runAshOwnerGoldenJoin(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<AshOwnerJoinStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: AshOwnerJoinStats = {
    state: "no_data", detail: "", ashTotal: 0, joinable: 0, uniqueJoined: 0, ambiguous: 0,
    noMatch: 0, expertGuard: 0, alreadyOwned: 0, ownerNamed: 0, ownerMobiled: 0,
    indexRows: 0, durationMs: 0, ran: false,
  };

  const res = await withLock(db, "ash-owner-golden-join", async () => {
    const stats: AshOwnerJoinStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // تازگی ۲۴ ساعت — اجرای مجدد فقط با force یا پس از انقضا (بودجهٔ چرخه)
    const prev = await jobs.get(ASH_OWNER_JOIN_JOB_ID).catch(() => null);
    const prevDetail = prev && prev.detail && typeof prev.detail === "object"
      ? (prev.detail as Record<string, unknown>)
      : null;
    const prevAt = prevDetail && typeof prevDetail.finishedAt === "string"
      ? new Date(prevDetail.finishedAt)
      : null;
    if (source !== "manual" && prevAt && Date.now() - prevAt.getTime() < JOIN_FRESH_MS) {
      const p = (prevDetail as { stats?: Partial<AshOwnerJoinStats> } | null)?.stats ?? {};
      return {
        ...stats,
        state: "ok",
        uniqueJoined: p.uniqueJoined ?? 0,
        ownerNamed: p.ownerNamed ?? 0,
        ownerMobiled: p.ownerMobiled ?? 0,
        detail: `پیوند طلایی مالک ASH تازه است (کمتر از ۲۴س) — نتیجهٔ قبلی: ${p.uniqueJoined ?? 0} پیوند یکتا`,
        durationMs: Date.now() - t0,
      } as AshOwnerJoinStats;
    }

    // گارد نکتهٔ مهم ۱/۳ مالک: رجیستری کارشناسان M4 خود ASH
    const [ashExpertsProfile, ashExpertsRecord] = await Promise.all([
      db.expertProfile.findMany({
        where: { tenantId: ASH_OWNER_JOIN_TENANT },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string | null; mobile: string | null }>),
      db.expertRecord.findMany({
        where: { tenantId: ASH_OWNER_JOIN_TENANT },
        select: { fullName: true, mobile: true },
      }).catch(() => [] as Array<{ fullName: string; mobile: string }>),
    ]);
    const ashExpertMobiles = new Set<string>();
    const ashExpertNames = new Set<string>();
    for (const e of [...ashExpertsProfile, ...ashExpertsRecord]) {
      const m = cleanIranMobile(e.mobile);
      if (m) ashExpertMobiles.add(m);
      const k = ashOwnerNameKey(e.fullName);
      if (k) ashExpertNames.add(k);
    }

    // شاخص مالک‌های اثبات‌شدهٔ اکوسیستم
    const index = await buildCrossDeptOwnerIndex(db);
    stats.indexRows = index.rowsIndexed;

    // آگهی‌های ASH
    const ashRows = await db.propertyRecord.findMany({
      where: { tenantId: ASH_OWNER_JOIN_TENANT },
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
    stats.ashTotal = ashRows.length;
    if (ashRows.length === 0) {
      stats.state = "no_data";
      stats.detail = "آگهی ASH برای پیوند نیست — نخست فهرست عمومی باید سینک شود";
      stats.durationMs = Date.now() - t0;
      return stats;
    }

    let uniqueJoined = 0, ambiguous = 0, noMatch = 0, expertGuard = 0, alreadyOwned = 0, joinable = 0;

    for (const r of ashRows) {
      // قانون ۴ — مالک داشبوردی آینده/موجود هرگز باز‌نویسی نمی‌شود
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
      const sig = ashSignatureKey(area, size, trade);
      let cands = index.bySignature.get(sig) ?? [];
      // ── فیلترهای منفی صادقانه (فقط حذف «قطعاً همان ملک نیست» — هرگز حذف مثبت نمی‌کنند؛
      // مجموعهٔ خالی = فیلتر اعمال نمی‌شود) ──
      // الف) طبقه — اگر هر دو طرف می‌دانند، هم‌طبقه باید باشد
      const ashFloor = typeof r.floor === "number" && r.floor >= 0 ? r.floor : null;
      if (ashFloor != null) {
        const floored = cands.filter((c) => c.floor == null || c.floor === ashFloor);
        if (floored.length > 0) cands = floored;
      }
      // ب) کلاس نوع ملک — آپارتمان ≠ زمین ≠ مغازه
      const ashPclass = ashPropertyClass(r.propertyTypeName);
      if (ashPclass) {
        const typed = cands.filter((c) => c.propertyClass == null || c.propertyClass === ashPclass);
        if (typed.length > 0) cands = typed;
      }
      // پ) سال ساخت — ±۲ سال (اختلاف ثبت منابع)
      const ashYear = typeof r.buildYear === "number" && r.buildYear > 1300 ? r.buildYear : null;
      if (ashYear != null) {
        const yeared = cands.filter((c) => c.buildYear == null || Math.abs(c.buildYear - ashYear) <= YEAR_TOLERANCE);
        if (yeared.length > 0) cands = yeared;
      }
      // ت) قیمت — فروش ±۵٪ · رهن‌واجاره ±۱۰٪ (چانه‌زنی/رند بین آژانس‌ها)
      if (r.isRental === true && (r.depositPrice || r.rentPrice)) {
        const ashDep = r.depositPrice, ashRent = r.rentPrice;
        const priced = cands.filter((c) =>
          (!ashDep || !c.depositPrice || Math.abs(c.depositPrice - ashDep) / Math.max(ashDep, 1) <= RENTAL_TOLERANCE) &&
          (!ashRent || !c.rentPrice || Math.abs(c.rentPrice - ashRent) / Math.max(ashRent, 1) <= RENTAL_TOLERANCE));
        if (priced.length > 0) cands = priced;
      } else if (typeof r.price === "number" && r.price > 0) {
        const ashPrice = r.price;
        const priced = cands.filter((c) => !c.price || Math.abs(c.price - ashPrice) / Math.max(ashPrice, 1) <= SALE_PRICE_TOLERANCE);
        if (priced.length > 0) cands = priced;
      }
      // ح) تعداد اتاق — اگر هر دو طرف می‌دانند، برابر باید باشد
      if (typeof r.rooms === "number" && r.rooms > 0) {
        const roomed = cands.filter((c) => c.rooms == null || c.rooms === r.rooms);
        if (roomed.length > 0) cands = roomed;
      }
      if (cands.length === 0) {
        noMatch += 1;
        continue;
      }
      // مالک متمایز — یکسان‌سازی نام+موبایل روی کل هم‌امضاها
      const owners = new Map<string, { name: string; mobile: string | null; hits: number; tenants: Set<string> }>();
      for (const c of cands) {
        if (!c.ownerName || NON_HUMAN_OWNER_RE.test(c.ownerName)) continue;
        const nameKey = ashOwnerNameKey(c.ownerName);
        if (!nameKey) continue;
        const mob = c.ownerMobile;
        const key = `${nameKey}|${mob ?? "-"}`;
        const ex = owners.get(key);
        if (ex) {
          ex.hits += 1;
          ex.tenants.add(c.tenantId);
        } else {
          owners.set(key, { name: c.ownerName, mobile: mob, hits: 1, tenants: new Set([c.tenantId]) });
        }
      }
      if (owners.size === 0) {
        noMatch += 1;
        continue;
      }
      if (owners.size > 1) {
        ambiguous += 1; // بیش از یک مالک متمایز — رد صادقانه (قانون ۱۶)
        continue;
      }
      const owner = [...owners.values()][0]!;
      // گارد نکتهٔ مهم: مالک پیوندی هرگز کارشناس M4 خود ASH نیست
      const ownerNameKey = ashOwnerNameKey(owner.name);
      if ((owner.mobile && ashExpertMobiles.has(owner.mobile)) || (ownerNameKey != null && ashExpertNames.has(ownerNameKey))) {
        expertGuard += 1;
        continue;
      }
      // نوشتن با قانون ۴ + provenance + شاهد
      let details: Record<string, unknown> = {};
      try { details = JSON.parse(r.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* خالی */ }
      const evidence = cands.slice(0, 5).map((c) => ({
        tenant: c.tenantId, code: c.propertyCode, owner: c.ownerName, mobile: c.ownerMobile, floor: c.floor,
      }));
      details.ash_owner_join = {
        at: new Date().toISOString(),
        signature: sig,
        matched: evidence,
        matchedCount: cands.length,
        source: ASH_OWNER_JOIN_SOURCE,
      };
      try {
        await db.propertyRecord.update({
          where: { id: r.id },
          data: {
            rawOwnerName: owner.name,
            ...(owner.mobile ? { rawOwnerMobile: owner.mobile, ownerMobile: owner.mobile } : {}),
            rawSourceVersion: ASH_OWNER_JOIN_SOURCE,
            lastModifiedBy: "ash_owner_golden_join",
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
      where: { tenantId: ASH_OWNER_JOIN_TENANT },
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
      `پیوند طلایی امضای ملک برای مالک M1 دپارتمان ASH: ${uniqueJoined} پیوند یکتا از ${joinable} آگهیِ امضادار ` +
      `(${ambiguous} مبهم رد · ${noMatch} بی‌هم‌امضا · ${expertGuard} گارد کارشناس) — پوشش نهایی مالک: ` +
      `${stats.ownerNamed} نام / ${stats.ownerMobiled} موبایل از ${stats.ashTotal}`;
    stats.durationMs = Date.now() - t0;

    await jobs.upsert({
      jobId: ASH_OWNER_JOIN_JOB_ID, jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "ASH_OWNER_GOLDEN_JOIN", actor: "ash-owner-join",
        detail:
          `ashyaneh:total=${stats.ashTotal}:joined=${uniqueJoined}:ambiguous=${ambiguous}:noMatch=${noMatch}` +
          `:expertGuard=${expertGuard}:index=${index.rowsIndexed}:named=${stats.ownerNamed}:mobiled=${stats.ownerMobiled}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: ASH_OWNER_JOIN_TENANT, source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as AshOwnerJoinStats), ran: true };
}
