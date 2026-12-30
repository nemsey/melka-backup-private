/**
 * customer-follow/engine.ts — موتور پیگیری: قواعد خودکار + وضعیت پرونده + سطل‌های زمان
 * -------------------------------------------------------------------------------------------------
 * DIR-CUSTOMERS-TILE-001 (دستور مالک ۲۰۲۶-۱۲-۲۹) — قلب کاشی «مشتریان».
 *
 * قاعدهٔ طلایی (تحلیل CRM املاک): «هر نتیجه باید یک اقدام بعدی تولید کند؛
 * اگر نتیجه‌ای اقدام بعدی ندارد، آن نتیجه در عمل بسته است (انصراف قطعی/معامله).»
 * این قاعده جریان کار را از «ثبت منفعل» به «سیستم فعال» تبدیل می‌کند.
 *
 * توابع این ماژول «خالص» اند (صفر DB · صفر شبکه) — آزمون‌پذیرِ یک‌به‌یک.
 */

import type {
  CaseStatus,
  FollowActionKind,
  FollowActionResult,
  FollowUpRule,
  FollowUpType,
  TimelineItemView,
} from "./types";

// ===================== قواعد پیگیری (موتور «امروز») =====================

/**
 * جدول قواعد — پیش‌فرض‌های حرفه‌ای CRM املاک:
 *   · ثبت مشتری → تماس پیگیری ۱ روز بعد
 *   · پیشنهاد/بدون بازخورد → تماس پیگیری ۱ روز بعد
 *   · پسندید → تماس برای تصمیم‌گیری ۲ روز بعد
 *   · نپسندید → ارائهٔ پیشنهاد جدید ۳ روز بعد
 *   · مشروط (شرط فروش) → پیگیری وضعیت فروش ملک مشتری ۷ روز بعد
 *   · انصراف → بسته (بدون پیگیری)
 *   · معامله شد → بستهٔ موفق (بدون پیگیری)
 * نتیجه‌محور است: قاعده بر «نتیجه» اعمال می‌شود (نوع اقدام فقط پیش‌فرض می‌سازد).
 */
const RESULT_RULES: Record<FollowActionResult, FollowUpRule | null> = {
  liked: { type: "call", days: 2, nextLabel: "تماس برای تصمیم‌گیری" },
  disliked: { type: "call", days: 3, nextLabel: "ارائهٔ پیشنهاد جدید" },
  conditional: { type: "call", days: 7, nextLabel: "پیگیری فروش ملک مشتری" },
  new_offer: { type: "call", days: 3, nextLabel: "ارائهٔ پیشنهاد جدید" },
  no_feedback: { type: "call", days: 1, nextLabel: "تماس پیگیری" },
  withdrawn: null,
  converted: null,
};

/** پیش‌فرضِ اقدام بدون نتیجه (اقدام انجام شد — بدون نتیجهٔ مشخص) */
const NO_RESULT_RULES: Partial<Record<FollowActionKind, FollowUpRule | null>> = {
  register: { type: "call", days: 1, nextLabel: "تماس آشنایی و نیازسنجی" },
  offer: { type: "call", days: 1, nextLabel: "تماس پیگیری پیشنهاد" },
  visit: { type: "call", days: 1, nextLabel: "تماس پیگیری بازدید" },
  call: { type: "call", days: 3, nextLabel: "تماس بعدی" },
  sms: { type: "call", days: 3, nextLabel: "تماس بعدی" },
  // مذاکره (گام اول بند ۵ — ۲۰۲۶-۱۲-۳۰): شتاب مذاکره حفظ شود — تماس ادامهٔ مذاکره فردا
  negotiation: { type: "call", days: 1, nextLabel: "ادامهٔ مذاکره" },
  reopen: { type: "call", days: 1, nextLabel: "تماس احیا" },
  reschedule: null, // جابه‌جایی خودش تاریخ را می‌آورد — قاعده ندارد
};

/** قاعدهٔ پیگیری برای یک اقدام — null یعنی «بسته» (بدون پیگیری) */
export function ruleForAction(kind: FollowActionKind, result: FollowActionResult | null): FollowUpRule | null {
  if (result && RESULT_RULES[result]) return RESULT_RULES[result];
  if (result) return null; // withdrawn/converted — بسته
  return NO_RESULT_RULES[kind] ?? null;
}

// ===================== وضعیت پرونده (مشتق از اقدام‌ها) =====================

/**
 * وضعیت پرونده پس از یک اقدام — نتیجه‌محور:
 *   پسندید/معامله‌شده → active/converted · بدون‌بازخورد/نپسندید/پیشنهاد جدید → waiting
 *   مشروط → conditional · انصراف → lost · احیا → active (تاریخچه حفظ می‌شود)
 * اقدام بدون نتیجه (تماس/پیام/جابه‌جایی) وضعیت را عوض نمی‌کند.
 */
export function deriveCaseStatus(kind: FollowActionKind, result: FollowActionResult | null): CaseStatus | null {
  if (kind === "reopen") return "active";
  if (!result) return null;
  switch (result) {
    case "liked":
      return "active";
    case "no_feedback":
      return "waiting";
    case "disliked":
      return "waiting";
    case "new_offer":
      return "waiting";
    case "conditional":
      return "conditional";
    case "withdrawn":
      return "lost";
    case "converted":
      return "converted";
    default:
      return null;
  }
}

// ===================== سطل‌های زمان (نمای «امروز») =====================

export type TimeBucket = "overdue" | "today" | "upcoming" | "later" | "none";

/** پنجرهٔ «پیش‌رو» — ۷ روز آینده (تحلیل CRM: فقط برای آگاهی) */
export const UPCOMING_DAYS = 7;

/** روزِ تهران — مرزِ روزِ جاری برای سطل‌بندی «امروز/معوق» (عین الگوی DIR-TODAY-DROP-001) */
export function tehranDayStart(now: Date = new Date()): number {
  // ۳:۳۰ صبح به وقت تهران = مرز رسمی روز در پروژه (تقویم کاری دفتر)
  const offMin = 3 * 60 + 30;
  return new Date(now.getTime() - offMin * 60_000).setHours(0, 0, 0, 0);
}

/**
 * سطل زمانی یک پیگیری — بر پایهٔ مرز روزِ تهران:
 *   overdue (گذشته) · today (امروز) · upcoming (≤۷ روز) · later · none (بدون پیگیری)
 */
export function bucketOf(followUpAt: string | Date | null, now: Date = new Date()): TimeBucket {
  if (!followUpAt) return "none";
  const t = typeof followUpAt === "string" ? new Date(followUpAt).getTime() : followUpAt.getTime();
  if (Number.isNaN(t)) return "none";
  const dayStart = tehranDayStart(now);
  const nextDay = dayStart + 86_400_000;
  if (t < dayStart) return "overdue";
  if (t < nextDay) return "today";
  if (t < nextDay + (UPCOMING_DAYS - 1) * 86_400_000) return "upcoming";
  return "later";
}

// ===================== خط زمانی (تاریخچهٔ کامل مشتری) =====================

/** مرتب‌سازی خط زمانی — قدیمی→تازه (خط زمانی هر مشتری رعایت می‌شود) */
export function sortTimeline(items: TimelineItemView[]): TimelineItemView[] {
  return [...items].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

/** محاسبهٔ پیگیری بعدی از آخرین اقدامِ دارای پیگیری (نه هر اقدامی آن را بازنویسی کند) */
export function latestFollowUp(items: TimelineItemView[]): { at: string; type: FollowUpType | null } | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const it = items[i];
    if (it.followUpAt) return { at: it.followUpAt, type: it.followUpType };
  }
  return null;
}

// ===================== تاریخ‌محور (میلادی ذخیره، شمسی نمایش) =====================

/** امروز + N روز — ISO (مبنای پیگیری‌های قاعده‌محور و انتخاب‌های سریع) */
export function daysFromNow(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + days * 86_400_000);
}
