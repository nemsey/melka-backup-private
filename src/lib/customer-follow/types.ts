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

/** نوع اقدام — هر تعامل با مشتری */
export type FollowActionKind = "register" | "offer" | "visit" | "call" | "sms" | "reschedule" | "reopen";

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
  offer: "پیشنهاد ملک",
  visit: "بازدید",
  call: "تماس",
  sms: "پیام",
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
