/**
 * match-engine.ts — موتور «شاهکار تطبیق» کاشی مشتریان (DIR-MATCH-MASTERPIECE-001)
 * ---------------------------------------------------------------------------
 * ارتقای فوق‌پیشرفته و فوق‌هوشمند موتور تطبیق ملک‌های مرتبط (فرمان مالک ۲۰۲۶-۱۲-۳۰):
 * «موتور تطبیق در کاشی مشتریان … به حد اعلای فوق پیشرفته و فوق هوشمند … درصد تطبیق
 * با سیستم امتیازدهی فوق پیشرفته؛ با کلیک روی درصد، دلایل و شرایط امتیاز به صورت
 * فراکامل و فراجامع و فراعمیق تعیین شده باشد».
 *
 * معماری دولایه:
 *   ── لایهٔ ۱ · شرایط ورود (چهار بند گام اول + نوع معامله) — شرط لازم:
 *       اولاً فایل‌های همهٔ دپارتمان‌ها (هیچ فیلتر tenantId نیست)
 *       ثانیاً فقط آگهی‌های ثبت‌شده در شش ماه اخیر (۱۸۳ روز)
 *       ثالثاً پنجرهٔ قیمت: حداکثر سقف مشتری ±۵٪
 *       رابعاً نمایش فقط با کدملک (propertyCode)
 *       + تلاقی منطقه (یکی از مناطق درخواستی) + هم‌خوانی نوع معامله (خرید→فروش)
 *     هر شرط با گواه ✓/✗ و شرح قابل نمایش (قانون ۰۳) در کارت امتیاز می‌نشیند.
 *
 *   ── لایهٔ ۲ · امتیازدهی چندوجهی ۹ بُعدی (۰ تا ۱۰۰) — شفاف و بدون ML (قانون ۰۶):
 *       ۱) سنخ قیمت (۲۴)      — جایگاه قیمت در بازهٔ بودجهٔ مشتری
 *       ۲) دقت مکان (۱۲)      — تطابق در سطح محله مقدم بر منطقه
 *       ۳) تناسب نوع ملک (۱۴) — هم‌خانوادگی نوع ساختاری/عنوانی (و لاغیر)
 *       ۴) تناسب متراژ (۱۴)   — بازهٔ ساختاری spaceFrom/To فرم ARM
 *       ۵) تناسب اتاق (۸)     — بازهٔ room_whole ARM
 *       ۶) تناسب طبقه (۵)     — بازهٔ floor ARM
 *       ۷) تناسب سال ساخت (۷) — بازهٔ year ARM (جلالی)
 *       ۸) تازگی فایل (۹)     — سن ثبت در پنجرهٔ شش‌ماهه (تازه‌تر = بهتر)
 *       ۹) هم‌خوانی نوع معامله (۷) — نگاشت خرید→فروش و مقایسهٔ دقیق
 *
 * هوشمندی تعدیل وزن (فوق هوشمند — قانون ۰۵: وزن‌های ثابت سیستمی، صفر تنظیم کاربر):
 *   · فوریت درخواست (urgent=true) → وزن تازگی ×۱٫۵ (مشتری فوری به فایل تازه نیاز دارد)
 *   · بازهٔ بودجهٔ تنگ (عرض <۱۰٪ سقف) → وزن قیمت ×۱٫۲۵ (دقت قیمت حیاتی می‌شود)
 *     پس از هر تعدیل، وزن‌ها همیشه به مجموع دقیق ۱۰۰ بازمی‌گردند.
 *
 * صداقت سیگنال: هر عامل dataStatus دارد (exact/missing)؛ پوشش سیگنال کل
 * (سهم وزنی عوامل با دادهٔ واقعی) در کارت امتیاز اعلام می‌شود — امتیاز عواملِ بی‌داده
 * خنثی ۰٫۵ است، نه صفر (تضییع ناعادلانه نمی‌کند).
 *
 * خلوص (عین قانون ماژول هوشمندی): همهٔ توابع خالص‌اند — بدون DB، بدون شبکه،
 * بدون ساعتِ پنهان (now همیشه پارامتر است) — آزمون‌پذیر یک‌به‌یک.
 */

import {
  parseRequestTitle,
  propertyTypesCompatible,
  listingEffectivePropertyType,
  resolveRequestMeterage,
} from "@/core/matching";

/* ───────────────────────── شرایط ورود — ثابت‌های چهار بند (عین گام اول) ───────────────────────── */

/** ثانیاً — فقط آگهی‌های ثبت‌شده در شش ماه اخیر (۱۸۳ روز) */
export const RELATED_LISTING_MAX_AGE_DAYS = 183;
/** ثالثاً — پنجرهٔ قیمت: حداکثر سقف مشتری ±۵٪ (سقف ۱۰۰ میلیارد → بازهٔ [۹۵ ، ۱۰۵]) */
export const RELATED_LISTING_CEILING_BAND = 0.05;

/** آستانه‌های سطح تطبیق (شفاف و ثابت — قانون ۰۵) */
export const MATCH_EXCELLENT_AT = 70;
export const MATCH_NOTEWORTHY_AT = 40;

/** نسخهٔ قالب کارت امتیاز (ژورنال‌پذیر و نسخه‌پذیر) */
export const MATCH_SCORECARD_VERSION = 1;

const DAY_MS = 86_400_000;

/* ───────────────────────── انواع ───────────────────────── */

/** پروفایل درخواست مشتری — ورودی موتور (از ردیف M2 + اسنپ‌شات پرونده) */
export interface MatchCustomerInput {
  regionNames: string[];
  /** محله‌های درخواستی — JSON lineNames ردیف M2 (سیگنال دقیق‌تر از منطقه) */
  lineNames?: string[];
  budgetFrom: number | null;
  budgetTo: number | null;
  /** نوع معاملهٔ درخواست (خرید/پیش خرید/رهن و اجاره/…) — خام؛ نگاشت خرید→فروش این‌جاست */
  tradeTypeName?: string | null;
  /** نوع ملک ساختاری فرم ARM درخواست (مقدم بر کلیدواژه‌های عنوان) */
  wantedPropertyTypeName?: string | null;
  /** عنوان درخواست — استخراج نوع ملک در فقدان ستون ساختاری */
  title?: string | null;
  meterageFrom?: number | null;
  meterageTo?: number | null;
  roomsFrom?: number | null;
  roomsTo?: number | null;
  floorFrom?: number | null;
  floorTo?: number | null;
  buildYearFrom?: number | null;
  buildYearTo?: number | null;
  /** فوریت درخواست (ستون urgent فرم ARM) — فعال‌کنندهٔ تعدیل وزن تازگی */
  urgent?: boolean | null;
}

/** پروفایل آگهی — ورودی موتور (از ردیف M1 با فیلدهای ساختاری) */
export interface MatchListingInput {
  id: string;
  /** کدملک — کدآگهی یکتای فایل (نمایشی — رابعاً) */
  propertyCode?: string | null;
  areaName: string | null;
  /** محلهٔ فایل — سیگنال دقت مکان */
  lineName?: string | null;
  price: number | null;
  tradeTypeName: string | null;
  propertyTypeName?: string | null;
  title?: string | null;
  meterage?: number | null;
  rooms?: number | null;
  floor?: number | null;
  buildYear?: number | null;
  /** دپارتمان مبدأ فایل (فقط نمایشی — اولاً: هیچ فیلتری نیست) */
  tenantId?: string | null;
  createdAt?: string | null;
}

/** عامل امتیاز — یک بُعد از ۹ بُعد چندوجهی (قانون ۰۳: هر عدد یک شرح دارد) */
export interface MatchFactorResult {
  /** کلید پایدار عامل (budget/location/…) */
  key: string;
  /** نام فارسی عامل */
  label: string;
  /** مقدار خام عامل — ۰ تا ۱ */
  value: number;
  /** وزن نهایی عامل پس از تعدیل هوشمند (جمع وزن‌ها = ۱۰۰) */
  weight: number;
  /** سهم نهایی عامل در درصد تطبیق = value × weight */
  points: number;
  /** چرا این امتیاز؟ شرح شفاف و میدانی */
  note: string;
  /** صداقت سیگنال: exact = دادهٔ واقعی هر دو طرف · missing = خنثی (۰٫۵) */
  dataStatus: "exact" | "missing";
}

/** شرط ورود — یکی از بندهای شش‌گانهٔ لایهٔ ۱ */
export interface MatchHardCheck {
  key: "departments" | "age" | "priceBand" | "region" | "trade" | "budgetSignal";
  label: string;
  passed: boolean;
  detail: string;
}

/** تعدیل وزن هوشمند — ثبت شفاف هر تغییر وزن در کارت امتیاز */
export interface MatchWeightModulation {
  label: string;
  detail: string;
}

export type MatchLevel = "excellent" | "noteworthy" | "weak";

/** کارت امتیاز تطبیق — خروجی کامل موتور (کلیک روی درصد → همین نمایش داده می‌شود) */
export interface MatchScorecard {
  v: number;
  /** درصد تطبیق ۰ تا ۱۰۰ — جمع دقیق امتیاز عوامل */
  percent: number;
  /** عالی ≥۷۰ · قابل توجه ۴۰-۶۹ · ضعیف <۴۰ */
  level: MatchLevel;
  /** ۹ عامل چندوجهی — همیشه با ترتیب پایدار */
  factors: MatchFactorResult[];
  /** شرایط ورود لایهٔ ۱ — با گواه ✓/✗ و شرح */
  hardChecks: MatchHardCheck[];
  /** پوشش سیگنال — سهم وزنی عوامل با دادهٔ واقعی (۰ تا ۱) */
  signalCoverage: number;
  /** تعدیل‌های وزن فعال در این ارزیابی */
  modulations: MatchWeightModulation[];
  /** خلاصهٔ یک‌خطی — نوع/متراژ/منطقه + جایگاه قیمت + تازگی */
  summary: string;
}

/** آگهی تطبیقی با کارت امتیاز — خروجی findBestMatches (عین RelatedListingView کاشی) */
export interface MatchedListingView {
  id: string;
  propertyCode: string;
  areaName: string;
  price: number;
  tradeTypeName: string | null;
  propertyTypeName: string | null;
  tenantId: string | null;
  match: MatchScorecard;
}

/* ───────────────────────── وزن‌های پایه — ۹ بُعد (جمع = ۱۰۰) ───────────────────────── */

/** وزن‌های پایهٔ عوامل — ثابت سیستمی (قانون ۰۵ — صفر تنظیم کاربر) */
export const BASE_MATCH_FACTOR_WEIGHTS: Record<string, number> = {
  budget: 24,
  location: 12,
  propertyType: 14,
  meterage: 14,
  rooms: 8,
  floor: 5,
  buildYear: 7,
  freshness: 9,
  trade: 7,
};

/** برچسب فارسی عوامل — تک‌منبع حقیقت نمایش */
export const MATCH_FACTOR_FA: Record<string, string> = {
  budget: "سنخ قیمت",
  location: "دقت مکان",
  propertyType: "تناسب نوع ملک",
  meterage: "تناسب متراژ",
  rooms: "تناسب اتاق",
  floor: "تناسب طبقه",
  buildYear: "تناسب سال ساخت",
  freshness: "تازگی فایل",
  trade: "هم‌خوانی نوع معامله",
};

/** سطح فارسی — تک‌منبع حقیقت نمایش */
export const MATCH_LEVEL_FA: Record<MatchLevel, string> = {
  excellent: "عالی",
  noteworthy: "قابل توجه",
  weak: "ضعیف",
};

/* ───────────────────────── کمکی‌های خالص ───────────────────────── */

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function faNum(n: number): string {
  return new Intl.NumberFormat("fa-IR").format(n);
}

/** نرمال‌سازی نام مکان (منطقه/محله) — مقایسهٔ مقاوم: فاصله/نیم‌فاصله/آأإ */
function normPlace(s: string | null | undefined): string {
  return (s ?? "").replace(/[\u200c\s]+/g, " ").replace(/[آأإ]/g, "ا").trim();
}

/** نگاشت نوع معاملهٔ درخواست → سمت آگهی (خرید→فروش · پیش خرید→فروش · بقیه عین) */
export function requestTradeToListingTrade(tradeTypeName: string | null | undefined): string | null {
  if (!tradeTypeName) return null;
  if (tradeTypeName === "خرید" || tradeTypeName === "پیش خرید") return "فروش";
  return tradeTypeName;
}

/** سقف تعیین‌شدهٔ مشتری = حداکثر بودجه (priceTo مقدم بر priceFrom) */
export function matchCeiling(customer: Pick<MatchCustomerInput, "budgetFrom" | "budgetTo">): number | null {
  const c = customer.budgetTo ?? customer.budgetFrom ?? null;
  return c != null && c > 0 ? c : null;
}

/* ───────────────────────── لایهٔ ۱ — شرایط ورود ───────────────────────── */

/**
 * ارزیابی هر شش شرط ورود — خروجی همیشه شش گواه است (حتی رد‌شده‌ها، با شرح علت رد)
 * تا کارت امتیاز فراکامل باشد: کاربر می‌بیند چرا هر فایل وارد/نشده است.
 */
export function evaluateHardChecks(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
  now: Date,
): MatchHardCheck[] {
  const ceiling = matchCeiling(customer);
  const lo = ceiling != null ? ceiling * (1 - RELATED_LISTING_CEILING_BAND) : null;
  const hi = ceiling != null ? ceiling * (1 + RELATED_LISTING_CEILING_BAND) : null;
  const regions = new Set(customer.regionNames.map((r) => normPlace(r)).filter(Boolean));
  const listingArea = normPlace(listing.areaName);

  // اولاً — همهٔ دپارتمان‌ها: هیچ فیلتری نیست؛ دپارتمان فقط در tooltip نمایش می‌شود
  const departments: MatchHardCheck = {
    key: "departments",
    label: "همهٔ دپارتمان‌ها",
    passed: true,
    detail: `فایل‌های هر شش دپارتمان داوطلب‌اند — فایل فعلی: ${listing.tenantId ?? "نامشخص"}`,
  };

  // ثانیاً — شش‌ماهه
  let ageDays: number | null = null;
  let agePassed = true;
  if (listing.createdAt) {
    const t = new Date(listing.createdAt).getTime();
    if (!Number.isNaN(t)) {
      ageDays = Math.max(0, Math.floor((now.getTime() - t) / DAY_MS));
      agePassed = ageDays <= RELATED_LISTING_MAX_AGE_DAYS;
    }
  }
  const age: MatchHardCheck = {
    key: "age",
    label: "ثبت در شش ماه اخیر",
    passed: agePassed,
    detail:
      ageDays == null
        ? "بدون تاریخ ثبت — پرس‌وجوی DB پیش‌فیلتر کرده (معیار شش‌ماهه رعایت شده)"
        : `${faNum(ageDays)} روز از ثبت فایل (سقف ${faNum(RELATED_LISTING_MAX_AGE_DAYS)} روز)`,
  };

  // ثالثاً — پنجرهٔ سقف ±۵٪
  const priceNum = listing.price ?? null;
  const pricePassed =
    ceiling != null && priceNum != null && priceNum > 0 && lo != null && hi != null
      ? priceNum >= lo && priceNum <= hi
      : false;
  const priceBand: MatchHardCheck = {
    key: "priceBand",
    label: "پنجرهٔ سقف ±۵٪",
    passed: pricePassed,
    detail:
      ceiling == null
        ? "درخواست بدون سقف بودجه — تطبیق ممکن نیست"
        : priceNum == null || priceNum <= 0
          ? "فایل بدون قیمت — قابل ارزیابی نیست"
          : `قیمت ${faNum(Math.round(priceNum))} در بازهٔ [${faNum(Math.round(lo!))} تا ${faNum(Math.round(hi!))}] (سقف ${faNum(Math.round(ceiling))} ±۵٪)`,
  };

  // تلاقی منطقه
  const regionPassed = regions.size > 0 && regions.has(listingArea) && !!listing.areaName;
  const region: MatchHardCheck = {
    key: "region",
    label: "تلاقی منطقه",
    passed: regionPassed,
    detail: regionPassed
      ? `منطقهٔ فایل (${listing.areaName}) در مناطق درخواستی مشتری است`
      : `منطقهٔ فایل (${listing.areaName ?? "نامشخص"}) در مناطق درخواستی (${customer.regionNames.join("، ") || "بدون منطقه"}) نیست`,
  };

  // هم‌خوانی نوع معامله (نگاشت خرید→فروش — مقایسهٔ دقیق عین گام اول)
  const wantedTrade = requestTradeToListingTrade(customer.tradeTypeName);
  const tradePassed = !(wantedTrade && listing.tradeTypeName && wantedTrade !== listing.tradeTypeName);
  const trade: MatchHardCheck = {
    key: "trade",
    label: "هم‌خوانی نوع معامله",
    passed: tradePassed,
    detail: !customer.tradeTypeName
      ? "درخواست بدون نوع معامله — شرط فعال نیست"
      : !listing.tradeTypeName
        ? "فایل بدون نوع معامله — شرط فعال نیست"
        : tradePassed
          ? `${listing.tradeTypeName} مطابق نوع معاملهٔ مورد انتظار (${wantedTrade})`
          : `${listing.tradeTypeName} ≠ ${wantedTrade} — ناسازگار`,
  };

  // سیگنال بودجه — شرط امکان‌سنجی کل موتور (بدون سقف، هیچ فایلی تطبیق نمی‌خورد)
  const budgetSignal: MatchHardCheck = {
    key: "budgetSignal",
    label: "سیگنال بودجه",
    passed: ceiling != null,
    detail:
      ceiling != null
        ? `سقف بودجهٔ مشتری: ${faNum(Math.round(ceiling))} تومان`
        : "درخواست مشتری بدون قیمت — سقفی برای پنجرهٔ ±۵٪ وجود ندارد",
  };

  return [departments, age, priceBand, region, trade, budgetSignal];
}

/* ───────────────────────── عوامل لایهٔ ۲ — توابع خالص تک‌عاملی ───────────────────────── */

/**
 * بُعد ۱ · سنخ قیمت — جایگاه قیمت آگهی در بازهٔ بودجهٔ مشتری:
 *   داخل بازهٔ [از ، تا] → ۱ (راحت) · بالای سقف (تا لبهٔ +۵٪) → افت خطی تا ۰٫۵ (مذاکره)
 *   زیر کف بودجه (تا لبهٔ −۵٪ سقف) → افت خطی تا ۰٫۵ (ارزان‌تر از انتظار)
 */
function budgetFactor(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  const from = customer.budgetFrom;
  const to = customer.budgetTo;
  const ceiling = matchCeiling(customer);
  const price = listing.price ?? null;
  if (price == null || price <= 0 || ceiling == null || (from == null && to == null)) {
    return { value: 0.5, note: "بدون سیگنال کامل قیمت/بودجه (خنثی)", dataStatus: "missing" };
  }
  const lo = ceiling * (1 - RELATED_LISTING_CEILING_BAND);
  const hi = ceiling * (1 + RELATED_LISTING_CEILING_BAND);
  const fmt = (n: number) => faNum(Math.round(n));
  if (from != null && price >= from && (to == null || price <= to)) {
    return { value: 1, note: `قیمت ${fmt(price)} داخل بازهٔ بودجهٔ [${fmt(from)} تا ${fmt(to ?? from)}] — راحت`, dataStatus: "exact" };
  }
  if (to != null && price > to) {
    const ratio = Math.min(1, (price - to) / Math.max(hi - to, 1));
    const pct = round1(((price - to) / to) * 100);
    return {
      value: round2(1 - 0.5 * ratio),
      note: `${fmt(price)} — ${faNum(pct)}٪ بالای سقف بودجه (${fmt(to)}) — نیازمند مذاکره`,
      dataStatus: "exact",
    };
  }
  if (from != null && price < from) {
    const denom = from - lo;
    const ratio = denom > 0 ? Math.min(1, (from - price) / denom) : 0;
    return {
      value: round2(1 - 0.5 * ratio),
      note: `${fmt(price)} — زیر کف بودجه (${fmt(from)})؛ ارزان‌تر از انتظار`,
      dataStatus: "exact",
    };
  }
  return { value: 1, note: `قیمت ${fmt(price)} — در محدودهٔ بودجه`, dataStatus: "exact" };
}

/**
 * بُعد ۲ · دقت مکان — تطابق در سطح «محله» مقدم بر «منطقه»:
 *   محلهٔ فایل در محله‌های درخواستی → ۱ · محلهٔ متفاوت → ۰٫۶
 *   بدون سیگنال محله (هر طرف) → ۰٫۸ / ۰٫۹ — منطقه از قبل هم‌خوان است (شرط سخت)
 */
function locationFactor(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  const wantedLines = (customer.lineNames ?? []).map(normPlace).filter(Boolean);
  const listingLine = normPlace(listing.lineName);
  if (wantedLines.length > 0) {
    if (listingLine && wantedLines.includes(listingLine)) {
      return { value: 1, note: `محلهٔ ${listing.lineName} در محله‌های درخواستی مشتری`, dataStatus: "exact" };
    }
    if (listingLine) {
      return { value: 0.6, note: `محلهٔ ${listing.lineName} در محله‌های درخواستی نیست — فقط منطقه هم‌خوان`, dataStatus: "exact" };
    }
    return { value: 0.8, note: "تطابق در سطح منطقه — فایل بدون سیگنال محله", dataStatus: "exact" };
  }
  return {
    value: 0.9,
    note: `تطابق منطقهٔ ${listing.areaName ?? "نامشخص"} — درخواست بدون محلهٔ مشخص`,
    dataStatus: "exact",
  };
}

/**
 * بُعد ۳ · تناسب نوع ملک — نوع مؤثر هر طرف: ستون ساختاری مقدم، در فقدانش عنوان
 * (عین الگوی PN-028 «و لاغیر»): هم‌خانواده = ۱ · ناهم‌خانواده = ۰ · سیگنال ناقص = خنثی.
 */
function propertyTypeFactor(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  const requestTypes: string[] = [];
  const structural = (customer.wantedPropertyTypeName ?? "").trim();
  if (structural) requestTypes.push(structural);
  const parsed = parseRequestTitle(customer.title ?? null);
  for (const t of parsed.wantedPropertyTypes) {
    if (!requestTypes.some((x) => propertyTypesCompatible(x, t))) requestTypes.push(t);
  }
  const listingType = listingEffectivePropertyType(listing.propertyTypeName ?? null, listing.title ?? null);
  if (requestTypes.length === 0 || !listingType) {
    return { value: 0.5, note: `سیگنال نوع ناقص (درخواست: ${requestTypes[0] ?? "نامشخص"} · فایل: ${listingType ?? "نامشخص"}) — خنثی`, dataStatus: "missing" };
  }
  const ok = requestTypes.some((t) => propertyTypesCompatible(t, listingType));
  return {
    value: ok ? 1 : 0,
    note: ok
      ? `نوع ${listingType} هم‌خانوادهٔ ${requestTypes.join("/")} است`
      : `نوع ${listingType} ≠ ${requestTypes.join("/")} — ناهم‌خانواده`,
    dataStatus: "exact",
  };
}

/**
 * تناسب بازهٔ عمومی — داخل بازه ۱ · خارج بازه افت خطی (نصف‌عرض به ازای هر نصف‌بازه) ·
 * سیگنال ناقص خنثی ۰٫۵ — عین ریاضیات موتور تطبیق مرکزی (تک‌منبع حقیقت فرمول).
 */
function rangeFit(
  from: number | null,
  to: number | null,
  actual: number | null,
  fmt: (n: number) => string,
  unitFa: string,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  if (from == null || to == null || actual == null) {
    return { value: 0.5, note: `بدون سیگنال بازهٔ ${unitFa} (خنثی)`, dataStatus: "missing" };
  }
  const a = Math.min(from, to);
  const b = Math.max(from, to);
  if (actual >= a && actual <= b) {
    return { value: 1, note: `${fmt(actual)} ${unitFa} — داخل بازهٔ [${fmt(a)} تا ${fmt(b)}]`, dataStatus: "exact" };
  }
  const span = Math.max(b - a, 1);
  const dist = actual < a ? a - actual : actual - b;
  return {
    value: round2(Math.max(0, 1 - dist / (span * 2))),
    note: `${fmt(actual)} ${unitFa} — خارج از بازهٔ [${fmt(a)} تا ${fmt(b)}]`,
    dataStatus: "exact",
  };
}

/**
 * بُعد ۸ · تازگی فایل — سن ثبت در پنجرهٔ شش‌ماهه:
 *   ≤۳۰ روز → ۱ · ۳۰ تا ۱۸۳ روز → افت خطی تا ۰٫۵ (تازه‌تر همیشه بهتر)
 */
function freshnessFactor(
  listing: MatchListingInput,
  now: Date,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  if (!listing.createdAt) {
    return { value: 0.5, note: "بدون تاریخ ثبت (خنثی)", dataStatus: "missing" };
  }
  const t = new Date(listing.createdAt).getTime();
  if (Number.isNaN(t)) return { value: 0.5, note: "تاریخ ثبت نامعتبر (خنثی)", dataStatus: "missing" };
  const ageDays = Math.max(0, (now.getTime() - t) / DAY_MS);
  if (ageDays <= 30) {
    return { value: 1, note: `${faNum(Math.round(ageDays))} روز از ثبت — کاملاً تازه`, dataStatus: "exact" };
  }
  const over = Math.min(ageDays - 30, RELATED_LISTING_MAX_AGE_DAYS - 30);
  const value = round2(1 - (0.5 * over) / (RELATED_LISTING_MAX_AGE_DAYS - 30));
  return { value, note: `${faNum(Math.round(ageDays))} روز از ثبت — در پنجرهٔ شش‌ماهه`, dataStatus: "exact" };
}

/**
 * بُعد ۹ · هم‌خوانی نوع معامله — نگاشت خرید→فروش + مقایسهٔ دقیق:
 *   هر دو طرف معلوم و برابر → ۱ · یک طرف بی‌سیگنال → خنثی ۰٫۵
 */
function tradeFactor(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
): { value: number; note: string; dataStatus: "exact" | "missing" } {
  const wanted = requestTradeToListingTrade(customer.tradeTypeName);
  if (!wanted) return { value: 0.5, note: "درخواست بدون نوع معامله (خنثی)", dataStatus: "missing" };
  if (!listing.tradeTypeName) return { value: 0.5, note: "فایل بدون نوع معامله (خنثی)", dataStatus: "missing" };
  const ok = listing.tradeTypeName === wanted;
  return {
    value: ok ? 1 : 0,
    note: ok ? `${listing.tradeTypeName} — دقیقاً نوع معاملهٔ مورد انتظار` : `${listing.tradeTypeName} ≠ ${wanted}`,
    dataStatus: "exact",
  };
}

/* ───────────────────────── تعدیل وزن هوشمند ───────────────────────── */

/**
 * وزن‌های مؤثر پس از تعدیل هوشمند (فوریت → تازگی ×۱٫۵ · بودجهٔ تنگ → قیمت ×۱٫۲۵) —
 * همیشه بازنرمال‌شده به مجموع دقیق ۱۰۰ و گردشده به یک رقم اعشار.
 */
export function effectiveMatchWeights(
  customer: MatchCustomerInput,
): { weights: Record<string, number>; modulations: MatchWeightModulation[] } {
  const w: Record<string, number> = { ...BASE_MATCH_FACTOR_WEIGHTS };
  const modulations: MatchWeightModulation[] = [];
  const ceiling = matchCeiling(customer);

  if (customer.urgent === true) {
    w.freshness = w.freshness * 1.5;
    modulations.push({
      label: "فوریت درخواست",
      detail: "درخواست فوری است — وزن تازگی فایل ×۱٫۵ شد (مشتری فوری به فایل تازه نیاز دارد)",
    });
  }
  if (ceiling != null && customer.budgetFrom != null && customer.budgetTo != null && customer.budgetTo > 0) {
    const widthPct = (customer.budgetTo - customer.budgetFrom) / customer.budgetTo;
    if (widthPct < 0.1) {
      w.budget = w.budget * 1.25;
      modulations.push({
        label: "بازهٔ بودجهٔ تنگ",
        detail: `عرض بازهٔ بودجه ${faNum(round1(widthPct * 100))}٪ سقف است (<۱۰٪) — وزن سنخ قیمت ×۱٫۲۵ شد`,
      });
    }
  }

  // بازنرمال‌سازی به مجموع دقیق ۱۰۰ + گرد کردن یک‌رقمی (صداقت ریاضی کارت)
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  for (const k of Object.keys(w)) w[k] = round1((w[k] / sum) * 100);
  // اصلاح گردشده‌ها تا مجموع دقیقاً ۱۰۰ بماند (بزرگ‌ترین عامل جاذبهٔ خطای گرد است)
  const drift = round1(100 - Object.values(w).reduce((a, b) => a + b, 0));
  if (drift !== 0) {
    const top = Object.keys(w).sort((a, b) => w[b] - w[a])[0];
    w[top] = round1(w[top] + drift);
  }
  return { weights: w, modulations };
}

/* ───────────────────────── لایهٔ ۲ — کارت امتیاز کامل ───────────────────────── */

/** خلاصهٔ یک‌خطی کارت — نوع/متراژ/منطقه + جایگاه قیمت + تازگی (قطعی و بدون ساعت پنهان) */
function scorecardSummary(
  listing: MatchListingInput,
  budget: { value: number },
  freshness: { value: number },
): string {
  const typeFa = (listing.propertyTypeName ?? "ملک").trim() || "ملک";
  const meter = listing.meterage != null && listing.meterage > 0 ? ` ${faNum(Math.round(listing.meterage))} متری` : "";
  const area = listing.areaName ?? "";
  const budgetPhrase = budget.value >= 1 ? "داخل بودجه" : budget.value >= 0.75 ? "نزدیک سقف بودجه" : "خارج از بازهٔ راحت";
  const freshPhrase = freshness.value >= 1 ? "تازه‌ثبت" : freshness.value >= 0.75 ? "نیمه‌تازه" : "سه‌ماهه به بعد";
  return `${typeFa}${meter} ${area} — ${budgetPhrase} · ${freshPhrase}`;
}

/**
 * امتیازدهی کامل یک آگهی — قلب موتور شاهکار.
 * خروجی null = حداقل یکی از شرایط ورود رد شده (فایل در کاندیداها نمی‌آید).
 */
export function scoreListingMatch(
  customer: MatchCustomerInput,
  listing: MatchListingInput,
  opts?: { now?: Date },
): MatchScorecard | null {
  const now = opts?.now ?? new Date();
  const hardChecks = evaluateHardChecks(customer, listing, now);
  if (hardChecks.some((h) => !h.passed)) return null;

  // وزن‌های مؤثر (تعدیل هوشمند + بازنرمال به ۱۰۰)
  const { weights, modulations } = effectiveMatchWeights(customer);

  // ۹ بُعد چندوجهی — همیشه با ترتیب پایدار
  const budget = budgetFactor(customer, listing);
  const location = locationFactor(customer, listing);
  const propertyType = propertyTypeFactor(customer, listing);
  const meterage = rangeFit(customer.meterageFrom ?? null, customer.meterageTo ?? null, listing.meterage ?? null, (n) => faNum(Math.round(n)), "متر");
  const rooms = rangeFit(customer.roomsFrom ?? null, customer.roomsTo ?? null, listing.rooms ?? null, (n) => faNum(n), "خواب");
  const floor = rangeFit(customer.floorFrom ?? null, customer.floorTo ?? null, listing.floor ?? null, (n) => faNum(n), "طبقه");
  const buildYear = rangeFit(customer.buildYearFrom ?? null, customer.buildYearTo ?? null, listing.buildYear ?? null, (n) => faNum(n), "سال ساخت");
  const freshness = freshnessFactor(listing, now);
  const trade = tradeFactor(customer, listing);

  const raw: Array<{ key: string; r: typeof budget }> = [
    { key: "budget", r: budget },
    { key: "location", r: location },
    { key: "propertyType", r: propertyType },
    { key: "meterage", r: meterage },
    { key: "rooms", r: rooms },
    { key: "floor", r: floor },
    { key: "buildYear", r: buildYear },
    { key: "freshness", r: freshness },
    { key: "trade", r: trade },
  ];

  const factors: MatchFactorResult[] = raw.map(({ key, r }) => {
    const weight = weights[key] ?? 0;
    return {
      key,
      label: MATCH_FACTOR_FA[key] ?? key,
      value: round2(r.value),
      weight,
      points: round1(round2(r.value) * weight),
      note: r.note,
      dataStatus: r.dataStatus,
    };
  });

  // درصد تطبیق = جمع دقیق امتیاز عوامل (۰ تا ۱۰۰)
  const percent = Math.min(100, Math.max(0, round1(factors.reduce((s, f) => s + f.points, 0))));
  const level: MatchLevel = percent >= MATCH_EXCELLENT_AT ? "excellent" : percent >= MATCH_NOTEWORTHY_AT ? "noteworthy" : "weak";

  // پوشش سیگنال — سهم وزنی عوامل با دادهٔ واقعی (صداقت سیگنال)
  const coverageWeight = factors.filter((f) => f.dataStatus === "exact").reduce((s, f) => s + f.weight, 0);
  const signalCoverage = round2(Math.min(1, coverageWeight / 100));

  return {
    v: MATCH_SCORECARD_VERSION,
    percent,
    level,
    factors,
    hardChecks,
    signalCoverage,
    modulations,
    summary: scorecardSummary(listing, budget, freshness),
  };
}

/* ───────────────────────── دروازهٔ اصلی — کاندیداها + کارت ───────────────────────── */

/**
 * موتور شاهکار تطبیق — سقف N فایل برتر برای یک مشتری:
 *   لایهٔ ۱ (شرایط ورود) → لایهٔ ۲ (کارت امتیاز ۹ بُعدی) → مرتب‌سازی:
 *   ۱) درصد تطبیق نزولی  ۲) نزدیکی قیمت به سقف  ۳) شناسه (قطعیت کامل)
 * خروجی فقط کدملک‌محور است (رابعاً) — کارت امتیاز کامل هر فایل ضمیمه می‌شود.
 */
export function findBestMatches(
  customer: MatchCustomerInput,
  listings: MatchListingInput[],
  max = 3,
  opts?: { now?: Date },
): MatchedListingView[] {
  const now = opts?.now ?? new Date();
  const ceiling = matchCeiling(customer);
  if (ceiling == null || customer.regionNames.length === 0) return [];

  const scored: Array<{ view: Omit<MatchedListingView, "match">; sc: MatchScorecard }> = [];
  for (const l of listings) {
    const sc = scoreListingMatch(customer, l, { now });
    if (!sc) continue;
    scored.push({
      view: {
        id: l.id,
        propertyCode: l.propertyCode?.trim() || l.id, // کدملک — کلید نمایشی (رابعاً)
        areaName: (l.areaName ?? "").trim(),
        price: l.price ?? 0,
        tradeTypeName: l.tradeTypeName,
        propertyTypeName: l.propertyTypeName ?? null,
        tenantId: l.tenantId ?? null,
      },
      sc,
    });
  }

  scored.sort(
    (a, b) =>
      b.sc.percent - a.sc.percent ||
      Math.abs((a.view.price || 0) - ceiling) - Math.abs((b.view.price || 0) - ceiling) ||
      a.view.id.localeCompare(b.view.id),
  );
  return scored.slice(0, Math.max(0, max)).map(({ view, sc }) => ({ ...view, match: sc }));
}

/* ───────────────────────── حل متراژ درخواست — تک‌منبع حقیقت ───────────────────────── */

/**
 * حل متراژ درخواست با اولویت دادهٔ ساختاری — پل به موتور مرکزی
 * (ستون‌های spaceFrom/To مقدم بر inputsJson و حدس عنوان؛ عین PN-084).
 */
export function resolveCustomerMeterage(r: {
  spaceFrom?: number | null;
  spaceTo?: number | null;
  inputsJson?: string | null;
  title?: string | null;
}): { meterageFrom: number | null; meterageTo: number | null; source: string } {
  const m = resolveRequestMeterage(r);
  return { meterageFrom: m.meterageFrom, meterageTo: m.meterageTo, source: m.source };
}
