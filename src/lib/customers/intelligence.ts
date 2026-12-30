/**
 * intelligence.ts — لایهٔ زیرساخت مشترک هوشمندی کاشی «مشتریان»
 * ---------------------------------------------------------------------------
 * DIR-CRM-INTELLIGENCE-001 · دستور ۰ (فاز ۰ · P0) — یک ماژول واحد برای همهٔ
 * محاسبات هوشمندی، بدون تکرار کد.
 *
 * قوانین حاکم (بخش ۱ فرمان):
 *   · قانون ۰۱ — صفر تغییر در ستون‌های اصلی DB؛ خروجی فقط در فیلد افزایشی
 *     derivedIntelligence (JSON) روی CustomerCaseRecord می‌نشیند.
 *   · قانون ۰۲ — هر مقدار محاسبه‌شده در ژورنال زنجیره‌هش با kind:
 *     "intelligence_snapshot" ذخیره می‌شود (journal_first = true).
 *   · قانون ۰۳ — هر عدد یک دلیل قابل نمایش دارد: خروجی هر تابع reasons[]
 *     با «برچسب + امتیاز + شرح» است (کلیک → دلیل).
 *   · قانون ۰۴ — صفر تایپ در مسیرهای اصلی (محاسبات کاملاً خودکار از داده‌ها).
 *   · قانون ۰۵ — صفر تنظیمات وزن‌دهی برای کاربر — وزن‌ها ثابت سیستمی‌اند.
 *   · قانون ۰۶ — صفر ML سیاه‌جعبه — فقط قواعد شفاف با ۴-۶ سیگنال، همین‌جا.
 *
 * همهٔ توابع «خالص» اند: ورودی/خروجی صریح، بدون DB، بدون شبکه، بدون ساعتِ
 * پنهان (now همیشه پارامتر است) — آزمون‌پذیرِ یک‌به‌یک (معیار پذیرش دستور ۰).
 */

import type { CaseStatus, FollowActionKind, FollowActionResult } from "@/lib/customer-follow/types";
import { bucketOf } from "@/lib/customer-follow/engine";

// ===================== انواع مشترک =====================

/** سطح اولویت — 🔴 بالا · 🟡 متوسط · ⚪ عادی (نمایش فقط با رنگ — صفر عدد) */
export type PriorityLevel = "high" | "medium" | "normal";

/** سطح احتمال تبدیل — 🟢 آمادهٔ تصمیم · 🟡 در حال پیشرفت · 🔴 سرد */
export type ConversionLevel = "ready" | "progressing" | "cold";

/** سطح ریسک سکوت — critical (≥۱۰ روز · قرمز) · warning (۷-۹ روز · زرد) · none */
export type SilenceLevel = "critical" | "warning" | "none";

/** دلیل قابل نمایش (قانون ۰۳) — هر عدد یک شرح شفاف دارد */
export interface IntelligenceReason {
  /** نام عامل/سیگنال — فارسی، کوتاه */
  label: string;
  /** سهم این عامل در امتیاز نهایی (مثبت یا منفی) */
  points: number;
  /** چرا این سهم؟ شرح شفاف و میدانی */
  detail: string;
}

export interface PriorityScore {
  score: number; // 0-100
  level: PriorityLevel;
  /** دقیقاً ۴ عامل: بودجه · سکوت · مرحله · فوریت */
  reasons: IntelligenceReason[];
}

export interface ConversionProbability {
  percent: number; // 0-100
  level: ConversionLevel;
  /** شش سیگنال شفاف (قانون ۰۶) — و عامل «نپسندید» هنگام وقوع */
  reasons: IntelligenceReason[];
}

export interface SilenceRisk {
  days: number;
  level: SilenceLevel;
}

/** ورودی «مشتری» برای محاسبات — نمای کمینه از CustomerCaseRecord */
export interface IntelligenceCustomer {
  mobile: string;
  name: string | null;
  status: CaseStatus;
  followUpAt: string | null;
  createdAt: string;
}

/** ورودی «اقدام» — نمای کمینه از CustomerActionRecord */
export interface IntelligenceAction {
  kind: FollowActionKind;
  result: FollowActionResult | null;
  createdAt: string;
}

/** ورودی «درخواست» M2 — منبع بودجه/مناطق/نوع معامله */
export interface IntelligenceRequest {
  priceFrom: number | null;
  priceTo: number | null;
  areaNames?: string[];
  tradeTypeName?: string | null;
}

/** ملک مرتبط — نمای کمینه از ListingRecord (دستور ۶) */
export interface RelatedListingInput {
  id: string;
  /** کدآگهی ARM — کدملک یکتای فایل (گام اول · رابعاً — نمایش فقط با کدملک) */
  propertyCode?: string | null;
  areaName: string | null;
  /** قیمت فایل — تومان */
  price: number | null;
  tradeTypeName: string | null;
  propertyTypeName?: string | null;
  /** دپارتمان مبدأ فایل — tenantId (گام اول · اولاً: همهٔ دپارتمان‌ها) */
  tenantId?: string | null;
  /** تاریخ ثبت فایل (ISO) — برای قاعدهٔ شش‌ماهه (گام اول · ثانیاً) */
  createdAt?: string | null;
}

export interface RelatedListingView {
  id: string;
  /** کدملک — کلید نمایشی یکتا (گام اول · رابعاً: موارد تطبیقی فقط با کدملک نمایش داده می‌شوند) */
  propertyCode: string;
  areaName: string;
  price: number;
  tradeTypeName: string | null;
  propertyTypeName: string | null;
  /** دپارتمان مبدأ — فقط tooltip؛ نمایش اصلی کدملک است */
  tenantId: string | null;
}

// ===================== ثابت‌های شفاف (قانون ۰۵ — بدون تنظیم کاربر) =====================

/** مبنا بودجهٔ کامل امتیاز — ۱۰ میلیارد تومان = سقف کامل عامل بودجه (۳۰ امتیاز) */
export const BUDGET_FULL_TOMAN = 10_000_000_000;

/** امتیاز مرحله — از آخرین اقدام معنادار (بازدید پیشرفته‌ترین حالت است) */
const STAGE_POINTS: Record<FollowActionKind, number> = {
  visit: 25,
  offer: 15,
  negotiation: 15, // هم‌تراز پیشنهاد — پیشرفته اما در فرمول مالک نیامده بود
  call: 10,
  register: 5,
  sms: 5,
  reschedule: 5,
  reopen: 5,
};

/** امتیاز فوریت — از سطل پیگیری بعدی (معوق فوری‌ترین حالت است) */
const URGENCY_POINTS: Record<string, number> = {
  overdue: 20,
  today: 15,
  upcoming: 10, // «فردا» و تا ۷ روز آینده
  later: 5,
  none: 0, // بسته — بدون پیگیری
};

/** آستانه‌های سطح (شفاف و ثابت — قانون ۰۵) */
export const PRIORITY_HIGH_AT = 70;
export const PRIORITY_MEDIUM_AT = 40;
export const CONVERSION_READY_AT = 70;
export const CONVERSION_PROGRESSING_AT = 40;

const DAY_MS = 86_400_000;

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function faNum(n: number): string {
  return new Intl.NumberFormat("fa-IR").format(n);
}

// ===================== دستور ۵ — ریسک سکوت =====================

/**
 * ریسک سکوت — مشتریِ مدت‌طولانی بی‌پاسخ از دید پنهان نمی‌ماند:
 *   · ≥ ۱۰ روز → critical (قرمز) · ۷ تا ۹ روز → warning (زرد) · کمتر → none
 */
export function computeSilenceRisk(actions: IntelligenceAction[], now: Date = new Date()): SilenceRisk {
  if (actions.length === 0) return { days: 0, level: "none" };
  const last = actions.reduce((acc, a) => {
    const t = new Date(a.createdAt).getTime();
    return Number.isNaN(t) ? acc : Math.max(acc, t);
  }, 0);
  if (!last) return { days: 0, level: "none" };
  const days = Math.max(0, Math.floor((now.getTime() - last) / DAY_MS));
  const level: SilenceLevel = days >= 10 ? "critical" : days >= 7 ? "warning" : "none";
  return { days, level };
}

// ===================== دستور ۱ — امتیاز اولویت =====================

/**
 * «اول با کی تماس بگیرم؟» — چهار عامل شفاف با وزن ثابت (جمع سقف = ۱۰۰):
 *   · بودجه  (۳۰ امتیاز سقف): ۳۰ × (بودجه ÷ ۱۰ میلیارد) — سهم خطی تا سقف
 *   · سکوت   (۲۵ امتیاز سقف): ۰٫۲۵ × روز × ۳ — فشار ملایمِ فزاینده
 *   · مرحله  (۲۵ امتیاز سقف): بازدید ۲۵ · پیشنهاد/مذاکره ۱۵ · تماس ۱۰ · ثبت ۵
 *   · فوریت  (۲۰ امتیاز سقف): معوق ۲۰ · امروز ۱۵ · پیش‌رو ۱۰ · بعد ۵ · بسته ۰
 * سطح: ≥۷۰ بالا · ۴۰-۶۹ متوسط · <۴۰ عادی — نمایش فقط با رنگ (صفر عدد).
 */
export function computePriorityScore(
  customer: IntelligenceCustomer,
  actions: IntelligenceAction[],
  request?: IntelligenceRequest | null,
  now: Date = new Date(),
): PriorityScore {
  const budget = request?.priceTo ?? request?.priceFrom ?? 0;
  const budgetPoints = Math.min(30, round1((budget / BUDGET_FULL_TOMAN) * 30));

  const silence = computeSilenceRisk(actions, now);
  const silencePoints = Math.min(25, round1(0.75 * silence.days));

  const lastSubstantive = [...actions]
    .filter((a) => a.kind !== "reschedule" && a.kind !== "reopen")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  const stageKind: FollowActionKind = lastSubstantive?.kind ?? "register";
  const stagePoints = STAGE_POINTS[stageKind] ?? 5;
  const stageFa: Record<string, string> = {
    register: "ثبت مشتری (تازه)",
    visit: "بازدید",
    offer: "پیشنهاد",
    negotiation: "مذاکره",
    call: "تماس",
    sms: "پیام",
    reschedule: "جابه‌جایی",
    reopen: "احیا",
  };

  const urgencyKey = bucketOf(customer.followUpAt, now);
  const urgencyPoints = URGENCY_POINTS[urgencyKey] ?? 0;

  const score = round1(Math.min(100, Math.max(0, budgetPoints + silencePoints + stagePoints + urgencyPoints)));
  const level: PriorityLevel = score >= PRIORITY_HIGH_AT ? "high" : score >= PRIORITY_MEDIUM_AT ? "medium" : "normal";

  const reasons: IntelligenceReason[] = [
    {
      label: "بودجه",
      points: budgetPoints,
      detail:
        budget > 0
          ? `بودجهٔ درخواست تا ${round1(budget / 1_000_000_000)} میلیارد تومان — ${round1((budget / BUDGET_FULL_TOMAN) * 100)}٪ از مبنأ ۱۰ میلیارد`
          : "درخواست این مشتری هنوز قیمت ثبت‌شده ندارد",
    },
    {
      label: "سکوت",
      points: silencePoints,
      detail: silence.days > 0 ? `${faNum(silence.days)} روز از آخرین اقدام گذشته است` : "همین امروز اقدام شده است",
    },
    {
      label: "مرحله",
      points: stagePoints,
      detail: `آخرین اقدام معنادار: ${stageFa[stageKind] ?? stageKind}`,
    },
    {
      label: "فوریت",
      points: urgencyPoints,
      detail:
        urgencyKey === "overdue"
          ? "پیگیری معوق است — عقب‌افتاده"
          : urgencyKey === "today"
            ? "پیگیری امروز است"
            : urgencyKey === "upcoming"
              ? "پیگیری در روزهای آینده است"
              : urgencyKey === "later"
                ? "پیگیری در آیندهٔ دورتر است"
                : "پرونده بسته است — بدون پیگیری",
    },
  ];

  return { score, level, reasons };
}

// ===================== دستور ۴ — احتمال تبدیل =====================

/**
 * «کدام مشتری نزدیک به تصمیم است؟» — شش سیگنال شفاف (قانون ۰۶ — نه ML):
 *   پایه ۲۰ · بازدید انجام‌شده +۳۰ · آخرین نتیجه پسندید +۲۵ · پاسخ در ۲۴ ساعت
 *   اول +۱۵ · بودجه ≥ ۱۰ میلیارد +۲۰ · سکوت بیش از ۷ روز −۲۰ · آخرین نتیجه
 *   نپسندید −۳۰ — جمع در بازهٔ ۰ تا ۱۰۰ محدود می‌شود.
 * سطح: ≥۷۰ آمادهٔ تصمیم · ۴۰-۶۹ در حال پیشرفت · <۴۰ سرد.
 */
export function computeConversionProbability(
  customer: IntelligenceCustomer,
  actions: IntelligenceAction[],
  request?: IntelligenceRequest | null,
  now: Date = new Date(),
): ConversionProbability {
  const BASE = 20;
  const budget = request?.priceTo ?? request?.priceFrom ?? 0;

  const anyVisit = actions.some((a) => a.kind === "visit");
  const lastResult =
    [...actions]
      .filter((a) => a.result !== null)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]?.result ?? null;
  const liked = lastResult === "liked";
  const disliked = lastResult === "disliked";

  // پاسخ در ۲۴ ساعت اول: هر جفت اقدام پیاپی که دومی نتیجه‌دار و فاصله ≤ ۲۴ ساعت است
  const sorted = [...actions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  let fastResponse = false;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = new Date(sorted[i].createdAt).getTime() - new Date(sorted[i - 1].createdAt).getTime();
    if (sorted[i].result !== null && gap >= 0 && gap <= DAY_MS) {
      fastResponse = true;
      break;
    }
  }

  const silence = computeSilenceRisk(actions, now);
  const silencePenalty = silence.days > 7;
  const budgetHigh = budget >= BUDGET_FULL_TOMAN;

  const pVisit = anyVisit ? 30 : 0;
  const pLiked = liked ? 25 : 0;
  const pFast = fastResponse ? 15 : 0;
  const pBudget = budgetHigh ? 20 : 0;
  const pSilence = silencePenalty ? -20 : 0;
  const pDisliked = disliked ? -30 : 0;
  const percent = Math.min(
    100,
    Math.max(0, round1(BASE + pVisit + pLiked + pFast + pBudget + pSilence + pDisliked)),
  );
  const level: ConversionLevel =
    percent >= CONVERSION_READY_AT ? "ready" : percent >= CONVERSION_PROGRESSING_AT ? "progressing" : "cold";

  const reasons: IntelligenceReason[] = [
    { label: "پایه", points: BASE, detail: "نقطهٔ شروع هر پروندهٔ فعال" },
    {
      label: "بازدید انجام‌شده",
      points: pVisit,
      detail: anyVisit ? "مشتری حداقل یک بازدید داشته است" : "هنوز بازدیدی ثبت نشده است",
    },
    {
      label: "نتیجهٔ پسندید",
      points: pLiked,
      detail: liked ? "آخرین نتیجهٔ ثبت‌شده «پسندید» است" : "آخرین نتیجه «پسندید» نیست",
    },
    {
      label: "پاسخ در ۲۴ ساعت",
      points: pFast,
      detail: fastResponse ? "در همان روز اول پاسخ داده است" : "پاسخ سریع ۲۴ ساعته ثبت نشده است",
    },
    {
      label: "بودجه ≥ ۱۰ میلیارد",
      points: pBudget,
      detail: budgetHigh
        ? `بودجهٔ ${round1(budget / 1_000_000_000)} میلیارد تومان — بالای مبنا`
        : `بودجه ${budget > 0 ? `${round1(budget / 1_000_000_000)} میلیارد` : "ثبت‌نشده"} — زیر مبنا`,
    },
    {
      label: "سکوت بیش از ۷ روز",
      points: pSilence,
      detail: silencePenalty ? `${faNum(silence.days)} روز بی‌پاسخ مانده است` : `${faNum(silence.days)} روز از آخرین اقدام — طبیعی`,
    },
  ];
  if (disliked) {
    reasons.push({
      label: "نتیجهٔ نپسندید",
      points: pDisliked,
      detail: "آخرین نتیجهٔ ثبت‌شده «نپسندید» است",
    });
  }

  return { percent, level, reasons };
}

// ===================== دستور ۲ — خلاصهٔ یک‌خطی =====================

/** انواع اقدام معنادار برای شمارش در خلاصه */
const COUNTED_KINDS: FollowActionKind[] = ["visit", "offer", "call", "sms", "negotiation"];
const COUNT_FA: Record<string, string> = {
  visit: "بازدید",
  offer: "پیشنهاد",
  call: "تماس",
  sms: "پیام",
  negotiation: "مذاکره",
};

/**
 * «در یک خط، تاریخچه را بفهم بدون باز کردن پرونده» — قواعد فرمان (دستور ۲):
 *   ۱. نوع‌های اقدام بر اساس فراوانی نزولی (پرتکرارترین اول)
 *   ۲. سکوت ≥ ۷ روز → برچسب «N روز سکوت»
 *   ۳. وضعیت مشروط → «منتظر فروش ملک»
 *   ۴. آخرین اقدام بازدید + پسندید → «منتظر تصمیم»
 *   ۵. در غیر این صورت → «در حال پیگیری»
 */
export function computeOneLineSummary(
  customer: IntelligenceCustomer,
  actions: IntelligenceAction[],
  now: Date = new Date(),
): string {
  const name = customer.name?.trim() || "مشتری";
  const silence = computeSilenceRisk(actions, now);

  // شمارش انواع معنادار — مرتب بر اساس فراوانی نزولی (قاعدهٔ ۱)
  const counts = new Map<FollowActionKind, number>();
  for (const a of actions) {
    if (COUNTED_KINDS.includes(a.kind)) counts.set(a.kind, (counts.get(a.kind) ?? 0) + 1);
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([kind, n]) => `${faNum(n)} ${COUNT_FA[kind]}`)
    .join("، ");
  const head = top ? `${name} — ${top}` : name;

  // قاعدهٔ ۳ — مشروط (خاص‌ترین حالت — اول نمایش)
  if (customer.status === "conditional") {
    return `${head}، مشروط از ${faNum(silence.days)} روز پیش، منتظر فروش ملک`;
  }

  // قاعدهٔ ۴ — آخرین اقدام بازدید + پسندید → منتظر تصمیم
  const lastSubstantive = [...actions]
    .filter((a) => a.kind !== "reschedule" && a.kind !== "reopen")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  // قاعدهٔ ۲ — سکوت ≥ ۷ روز
  if (silence.days >= 7) {
    return `${head}، ⚠️ ${faNum(silence.days)} روز سکوت`;
  }
  if (lastSubstantive?.kind === "visit" && lastSubstantive?.result === "liked") {
    return `${head}، منتظر تصمیم`;
  }
  return `${head}، در حال پیگیری`;
}

// ===================== متن پیشنهادی تماس =====================

/**
 * متن شروع پیشنهادی برای مرحلهٔ بعد — قالب آماده و میدانی (صفر تایپ برای کاربر).
 * ورودی: stage — یکی از انواع اقدام یا کلید نتیجه/وضعیت.
 */
export function suggestCallText(stage: string): string {
  const T: Record<string, string> = {
    register: "سلام، از ملکا تماس می‌گیرم — دربارهٔ درخواست ملک شما؛ چند گزینهٔ تازه در محدودهٔ شما آماده کرده‌ام، الان مناسب صحبت است؟",
    offer: "سلام، پیگیری پیشنهاد ملک — پیشنهاد را دیدید؟ اگر دربارهٔ ملک سوالی دارید در خدمتم.",
    visit: "سلام، پیگیری بازدید — نظرتان دربارهٔ ملکی که بازدید کردید چیست؟ اگر شرط یا سوالی دارد بگویید.",
    negotiation: "سلام، ادامهٔ مذاکره — از نظر شما چه شرطی قابل قبول است تا نزدیک‌ترین گزینه را آماده کنم؟",
    call: "سلام، پیگیری درخواست ملک شما — فرصت یک گفتگوی کوتاه داریم؟",
    sms: "سلام، پیگیری پیام — اگر فرصت پاسخ کردید ممنون می‌شوم بدانم.",
    liked: "سلام، برای تصمیم‌گیری دربارهٔ ملکی که پسندیدید — کدام زمان این هفته برای گفتگو مناسب است؟",
    conditional: "سلام، پیگیری وضعیت فروش ملک شما — اگر پیشرفتی بوده، آمادهٔ هماهنگی مرحلهٔ بعد هستیم.",
  };
  return T[stage] ?? T.call;
}

// ===================== دستور ۶ — ملک‌های مرتبط (به‌روزشده گام اول · ۲۰۲۶-۱۲-۳۰) =====================

/** ثانیاً — فقط آگهی‌های ثبت‌شده در شش ماه اخیر (۱۸۳ روز) */
export const RELATED_LISTING_MAX_AGE_DAYS = 183;
/** ثالثاً — پنجرهٔ قیمت: حداکثر سقف مشتری ±۵٪ (سقف ۱۰۰ میلیارد → بازهٔ ۹۵ تا ۱۰۵) */
export const RELATED_LISTING_CEILING_BAND = 0.05;

/**
 * پیوند کاشی مشتریان (CRM) با کاشی آگهی‌ها (M1) — منطق تطبیق چهاربندی گام اول:
 *   · اولاً — فایل‌های «همهٔ دپارتمان‌ها» داوطلب‌اند؛ هیچ فیلتر دپارتمانی نیست
 *     (پرس‌وجوی store هم tenant را محدود نمی‌کند — شش دپارتمان زیر یک چتر).
 *   · ثانیاً — فقط آگهی‌های «ثبت‌شده در شش ماه اخیر»؛ فایل کهنه تطبیق نمی‌شود.
 *   · ثالثاً — پنجرهٔ قیمت: «حداکثر سقف تعیین‌شدهٔ مشتری ±۵٪» — سقف ۱۰۰ میلیارد
 *     تومان → بازهٔ [۹۵ ، ۱۰۵] میلیارد (به جای بازهٔ قدیمی ۰٫۷ تا ۱٫۲ برابر).
 *   · رابعاً — نمایش فقط با کدملک (در لایهٔ UI؛ این‌جا propertyCode حمل می‌شود).
 *   · منطقه و نوع معامله عین قبل: تطابق کامل با یکی از مناطق درخواستی + نوع معامله.
 * مرتب‌سازی: نزدیک‌ترین قیمت به سقف اول — حداکثر max مورد (پیش‌فرض ۳).
 */
export function findRelatedListings(
  customer: {
    regionNames: string[];
    budgetFrom: number | null;
    budgetTo: number | null;
    tradeTypeName?: string | null;
  },
  listings: RelatedListingInput[],
  max = 3,
  opts?: { now?: Date },
): RelatedListingView[] {
  // سقف تعیین‌شدهٔ مشتری = priceTo و در نبودش priceFrom درخواست مبدأ
  const ceiling = customer.budgetTo ?? customer.budgetFrom ?? null;
  if (ceiling == null || ceiling <= 0 || customer.regionNames.length === 0) return [];
  const lo = ceiling * (1 - RELATED_LISTING_CEILING_BAND); // ۹۵٪ سقف
  const hi = ceiling * (1 + RELATED_LISTING_CEILING_BAND); // ۱۰۵٪ سقف
  const regions = new Set(customer.regionNames.map((r) => r.trim()).filter(Boolean));
  const now = opts?.now ?? new Date();
  const minCreatedAt = now.getTime() - RELATED_LISTING_MAX_AGE_DAYS * 24 * 3600 * 1000;

  return listings
    .filter((l) => {
      if (!l.areaName || !regions.has(l.areaName.trim())) return false;
      if (l.price == null || l.price <= 0 || l.price < lo || l.price > hi) return false;
      if (customer.tradeTypeName && l.tradeTypeName && customer.tradeTypeName !== l.tradeTypeName) return false;
      // ثانیاً — سن فایل: فقط آگهی‌های ثبت‌شده در شش ماه اخیر
      if (l.createdAt) {
        const t = new Date(l.createdAt).getTime();
        if (!Number.isNaN(t) && t < minCreatedAt) return false;
      }
      return true;
    })
    .map((l) => ({
      id: l.id,
      propertyCode: l.propertyCode?.trim() || l.id, // کدملک — کلید نمایشی (رابعاً)
      areaName: l.areaName!.trim(),
      price: l.price!,
      tradeTypeName: l.tradeTypeName,
      propertyTypeName: l.propertyTypeName ?? null,
      tenantId: l.tenantId ?? null,
    }))
    .sort((a, b) => Math.abs(a.price - ceiling) - Math.abs(b.price - ceiling))
    .slice(0, Math.max(0, max));
}

// ===================== اسنپ‌شات (قانون ۰۲ — ژورنال‌پذیر) =====================

/** نسخهٔ قالب اسنپ‌شات هوشمندی */
export const INTELLIGENCE_SNAPSHOT_VERSION = 1;

/** اسنپ‌شات هوشمندی — همان چیزی که با kind: "intelligence_snapshot" در ژورنال بقا می‌نشیند */
export interface IntelligenceSnapshot {
  v: number;
  mobile: string;
  computedAt: string;
  priority: { score: number; level: PriorityLevel };
  conversion: { percent: number; level: ConversionLevel };
  silence: { days: number; level: SilenceLevel };
  summary: string;
}

/** ساخت اسنپ‌شات کامل از داده‌های خام — برای ذخیره در ژورنال و derivedIntelligence */
export function buildIntelligenceSnapshot(
  customer: IntelligenceCustomer,
  actions: IntelligenceAction[],
  request?: IntelligenceRequest | null,
  now: Date = new Date(),
): IntelligenceSnapshot {
  const priority = computePriorityScore(customer, actions, request, now);
  const conversion = computeConversionProbability(customer, actions, request, now);
  const silence = computeSilenceRisk(actions, now);
  const summary = computeOneLineSummary(customer, actions, now);
  return {
    v: INTELLIGENCE_SNAPSHOT_VERSION,
    mobile: customer.mobile,
    computedAt: now.toISOString(),
    priority: { score: priority.score, level: priority.level },
    conversion: { percent: conversion.percent, level: conversion.level },
    silence: { days: silence.days, level: silence.level },
    summary,
  };
}

/** پارس ایمن derivedIntelligence — رشتهٔ خراب/خالی = null (هرگز نمی‌اندازد) */
export function parseIntelligenceSnapshot(raw: string | null | undefined): IntelligenceSnapshot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as IntelligenceSnapshot;
    if (v && v.v === INTELLIGENCE_SNAPSHOT_VERSION && typeof v.mobile === "string" && v.priority && v.conversion) {
      return v;
    }
    return null;
  } catch {
    return null;
  }
}
