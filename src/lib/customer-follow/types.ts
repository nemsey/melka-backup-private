/**
 * customer-follow/types.ts — انواع مشترک موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001)
 * ---------------------------------------------------------------------------
 * سه‌لایهٔ مدل داده (تحلیل CRM املاک — دستور مالک ۲۰۲۶-۱۲-۲۹):
 *   · اقدام (رویداد خدمت/تماس/پیام) — هر تعامل یک رکوردِ فقط-افزوده
 *   · نتیجهٔ اقدام — پسندید/نپسندید/مشروط/پیشنهاد جدید/بدون بازخورد/انصراف/معامله شد
 *   · وضعیت پرونده — مشتق از اقدام‌ها (فعال/در انتظار/مشروط/منصرف/تبدیل‌شده)
 *   · پیگیری بعدی — قلب موتور «امروز» (تاریخ + نوع + برچسب اقدام بعدی)
 */

// ===================== انواع =====================

/** نوع اقدام — هر تعامل با مشتری (مذاکره: DIR ۲۰۲۶-۱۲-۳۰ · گام اول بند ۵) */
export type FollowActionKind = "register" | "offer" | "visit" | "call" | "sms" | "negotiation" | "reschedule" | "reopen";

/** نتیجهٔ اقدام — نتیجهٔ همان رویداد، نه کل پرونده */
export type FollowActionResult =
  | "liked" // پسندید
  | "disliked" // نپسندید
  | "conditional" // مشروط (شرط فروش ملک برای خرید)
  | "new_offer" // نیاز به پیشنهاد جدید
  | "no_feedback" // بدون بازخورد
  | "withdrawn" // انصراف
  | "converted"; // معامله شد (تبدیل‌شده)

/** نام جایگزین برای مسیرهای API (ریشهٔ مشترک: FollowActionResult) */
export type CustomerActionResult = FollowActionResult;

/** وضعیت پرونده — نگاه کلان مشتری */
export type CaseStatus = "active" | "waiting" | "conditional" | "lost" | "converted";

/** نوع پیگیری بعدی */
export type FollowUpType = "call" | "sms" | "visit";

/** قاعدهٔ موتور: هر نتیجه یک پیگیری زمان‌بندی‌شده تولید می‌کند */
export interface FollowUpRule {
  type: FollowUpType;
  days: number;
  /** برچسب اقدام بعدی — همان چیزی که کاربر باید انجام دهد */
  nextLabel: string;
}

// ===================== برچسب‌های فارسی (تک‌منبع حقیقت) =====================

export const KIND_FA: Record<FollowActionKind, string> = {
  register: "ثبت مشتری",
  offer: "پیشنهاد",
  visit: "بازدید",
  call: "تماس",
  sms: "پیام",
  negotiation: "مذاکره",
  reschedule: "جابه‌جایی پیگیری",
  reopen: "احیای پرونده",
};

export const RESULT_FA: Record<FollowActionResult, string> = {
  liked: "پسندید",
  disliked: "نپسندید",
  conditional: "مشروط (شرط فروش)",
  new_offer: "نیاز به پیشنهاد جدید",
  no_feedback: "بدون بازخورد",
  withdrawn: "انصراف",
  converted: "معامله شد",
};

export const STATUS_FA: Record<CaseStatus, string> = {
  active: "فعال",
  waiting: "در انتظار",
  conditional: "مشروط",
  lost: "منصرف",
  converted: "تبدیل‌شده",
};

/** کلاس‌های رنگی وضعیت پرونده (هماهنگ با پالت ملکا) */
export const STATUS_CLASS: Record<CaseStatus, string> = {
  active: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border-teal-300",
  waiting: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300",
  conditional: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border-sky-300",
  lost: "bg-muted text-muted-foreground border-border",
  converted: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300",
};

export const FOLLOW_TYPE_FA: Record<FollowUpType, string> = {
  call: "تماس",
  sms: "پیام",
  visit: "بازدید",
};

/**
 * رنگ ثابت هر نتیجه — تک‌منبع حقیقت (هارمونی رنگی ثابت · گام اول بند ۱۰ دستور ۲۰۲۶-۱۲-۳۰):
 * «چنانچه رنگ گزینه پسندید سبز باشد، پسندید در همهٔ بخش‌های کاشی با همان سبز دیده می‌شود» —
 * همین نگاشت در دیالوگ ثبت نتیجه، جدول پرونده‌ها و خط زمانی استفاده می‌شود و هرگز جایی
 * با رنگ دیگری رندر نمی‌شود. پسندید = سبز زمردی (مثال مالک)، نپسندید = رز، مشروط = آسمانی،
 * پیشنهاد جدید = کهربایی، بدون بازخورد = خنثی، انصراف = سنگی، معامله شد = ارغوانی (میراث).
 */
export const RESULT_CLASS: Record<FollowActionResult, string> = {
  liked: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  disliked: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  conditional: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  new_offer: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  no_feedback: "bg-muted text-muted-foreground",
  withdrawn: "bg-stone-200 text-stone-700 dark:bg-stone-900 dark:text-stone-300",
  converted: "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-300",
};

// ===================== نمای API =====================

/** ردیف خط زمانی — یک اقدام */
export interface TimelineItemView {
  id: string;
  kind: FollowActionKind;
  result: FollowActionResult | null;
  propertyCode: string | null;
  note: string | null;
  followUpAt: string | null;
  followUpType: FollowUpType | null;
  createdAt: string;
  actorCode: string;
}

/** نگاه یک‌نگاهِ هر مشتری (نمای جدول «پرونده‌ها») */
export interface CaseView {
  mobile: string;
  name: string | null;
  status: CaseStatus;
  /** برچسب بازهٔ قیمت متقاضی — اسنپ‌شات از درخواست M2 هنگام ثبت (شورا · گام سوم · رابعاً) */
  priceLabel: string | null;
  /** نام مناطق درخواستی — اسنپ‌شات از درخواست M2 هنگام ثبت (شورا · رابعاً) */
  regionLabel: string | null;
  lastKind: FollowActionKind | null;
  lastResult: FollowActionResult | null;
  lastActionAt: string | null;
  /** پیگیری بعدی — ISO (موتور قواعد یا کاربر) */
  followUpAt: string | null;
  followUpType: FollowUpType | null;
  /** برچسب اقدام بعدی — «تماس برای تصمیم»، «پیشنهاد جدید»، … */
  nextLabel: string | null;
  actionCount: number;
  requestCount: number;
  createdAt: string;
  timeline: TimelineItemView[];
  /** هوشمندی مشتق (DIR-CRM-INTELLIGENCE-001) — اولویت/تبدیل/سکوت/خلاصه با دلایل قابل نمایش */
  intelligence: CaseIntelligenceView | null;
  /** ملک‌های مرتبط با درخواست مشتری (دستور ۶ — حداکثر ۳) */
  relatedListings: RelatedListingView[];
}

/** KPI زندهٔ بالای کاشی */
export interface CustomerFollowKpis {
  today: number;
  overdue: number;
  upcoming: number;
  conditional: number;
  active: number;
  total: number;
  lost: number;
  converted: number;
}

// ===================== هوشمندی مشتق (DIR-CRM-INTELLIGENCE-001) =====================

/** سطح اولویت — نمایش فقط با رنگ (صفر عدد در UI) */
export type CasePriorityLevel = "high" | "medium" | "normal";
/** سطح احتمال تبدیل — 🟢 آمادهٔ تصمیم · 🟡 در حال پیشرفت · 🔴 سرد */
export type CaseConversionLevel = "ready" | "progressing" | "cold";
/** سطح ریسک سکوت — قرمز (≥۱۰ روز) · زرد (۷-۹ روز) · بدون برچسب */
export type CaseSilenceLevel = "critical" | "warning" | "none";

/** دلیل قابل نمایش (قانون ۰۳ — هر عدد یک شرح دارد: کلیک → دلیل) */
export interface IntelligenceReasonView {
  label: string;
  points: number;
  detail: string;
}

/** هوشمندی هر پرونده — محاسبهٔ شفاف با ۴-۶ سیگنال (قانون ۰۶ — نه ML) */
export interface CaseIntelligenceView {
  priority: {
    score: number;
    level: CasePriorityLevel;
    reasons: IntelligenceReasonView[];
  };
  conversion: {
    percent: number;
    level: CaseConversionLevel;
    reasons: IntelligenceReasonView[];
  };
  silence: { days: number; level: CaseSilenceLevel };
  /** خلاصهٔ یک‌خطی — تاریخچهٔ مشتری در یک نگاه (دستور ۲) */
  summary: string;
}

/** ملک مرتبط با درخواست مشتری — پیوند کاشی مشتریان ↔ آگهی‌ها M1 (دستور ۶ · گام اول ۲۰۲۶-۱۲-۳۰)
 *  رابعاً: نمایش فقط با کدملک — propertyCode کلید نمایشی است؛ tenantId فقط برای tooltip دپارتمان */
export interface RelatedListingView {
  id: string;
  /** کدملک — کدآگهی یکتای فایل (نمایشی) */
  propertyCode: string;
  areaName: string;
  price: number;
  tradeTypeName: string | null;
  propertyTypeName: string | null;
  /** دپارتمان مبدأ فایل (اولاً — همهٔ دپارتمان‌ها) */
  tenantId: string | null;
}

/** پاسخ GET /api/customer-follow */
export interface CustomerFollowSummary {
  ok: boolean;
  cases: CaseView[];
  kpis: CustomerFollowKpis;
  /** سطل‌های نمای «امروز» — معوق/امروز/پیش‌رو (۷ روز) */
  buckets: { overdue: CaseView[]; today: CaseView[]; upcoming: CaseView[] };
  /** مجموعهٔ موبایل‌های ثبت‌شده — برای ستون «ثبت» فهرست درخواست M2 */
  registeredMobiles: string[];
}
