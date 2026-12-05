/**
 * customer-log-types.ts — DIR-CUST-LOG-001 · انواع و ثابت‌های ثبت ستون «ثبت»
 * ---------------------------------------------------------------------------
 * ماژول خالص مشترک UI/سرور (الگوی customer-lifecycle.ts) — صفر وابستگی سرور
 * (بدون @/lib/db و بدون @prisma/client) — ایمن برای import در کامپوننت‌های کلاینت
 * (Prisma هرگز وارد باندل کلاینت نمی‌شود).
 */

/** پیشوند شناسهٔ رویداد ثبتِ ستون ثبت — مرز جداشدگی از رویدادهای عادی ARM */
export const CUST_LOG_PREFIX = "custlog:";

/** سه گزینهٔ پیش‌فرض ثبت (به ترتیب دستور مالک: پیشنهاد / مذاکره / بازدید) */
export const CUST_LOG_ACTIONS = ["پیشنهاد", "مذاکره", "بازدید"] as const;
export type CustLogAction = (typeof CUST_LOG_ACTIONS)[number];

/** پیش‌فرض انتخاب — اولین گزینه (پیشنهاد) */
export const CUST_LOG_DEFAULT_ACTION: CustLogAction = "پیشنهاد";

export function isCustLogAction(v: unknown): v is CustLogAction {
  return typeof v === "string" && (CUST_LOG_ACTIONS as readonly string[]).includes(v);
}

/** یک ثبت ستون ثبت — نمای ساده‌شده برای UI (کلاینت‌امن) */
export interface CustLogEntry {
  id: string;
  requestId: string;
  action: CustLogAction;
  /** تاریخ رخداد (عین قرارداد رویدادها: ISO میلادی ذخیره — نمایش همیشه جلالی) */
  date: string | null;
  /** ساعت رخداد HH:mm */
  hour: string | null;
  /** کدملک واردشده — آزاد؛ بدون اعتبارسنجی دیتابیسی (اصلاح اولاً) */
  propertyCode: string | null;
  /** توضیحات قابل ثبت (اختیاری) */
  note: string | null;
  /** لحظهٔ دقیق ثبت (ISO) — پایهٔ خط زمانی شمسی کاشی مدیریت مشتری */
  createdAt: string;
}

/** آخرین ثبت هر ردیف فهرست — نمای ستون ثبت فهرست درخواست */
export interface CustLogRowAggregate {
  count: number;
  latest: Pick<CustLogEntry, "action" | "date" | "hour" | "propertyCode" | "createdAt">;
}

export interface CreateCustomerLogInput {
  requestId: string;
  action: CustLogAction;
  /** ISO تاریخ رخداد (نمایش جلالی؛ ذخیره ISO عین رویدادهای موجود) */
  date?: string | null;
  /** ساعت HH:mm */
  hour?: string | null;
  /** کدملک — آزاد، بدون اعتبارسنجی (اصلاح اولاً) */
  propertyCode?: string | null;
  /** توضیحات اختیاری */
  note?: string | null;
}

/** اطلاعات کارت درخواست (از فهرست درخواست) برای کاشی مدیریت مشتری */
export interface CustLogRequestInfo {
  requestId: string;
  requestCode: string | null;
  customerName: string | null;
  customerMobile: string | null;
  priceFrom: number | null;
  priceTo: number | null;
}

/** اطلاعات کارت کدملک (از فهرست آگهی) — found=false ⟵ هنوز در دیتابیس ملکا نیست (اصلاح اولاً) */
export interface CustLogPropertyInfo {
  propertyCode: string;
  ownerName: string | null;
  ownerMobile: string | null;
  price: number | null;
  found: boolean;
}

/** پاسخ GET /api/customer-log — کاشی هوشمند مدیریت مشتری */
export interface CustomerLogResponse {
  ok: boolean;
  entries: CustLogEntry[];
  requests: CustLogRequestInfo[];
  properties: CustLogPropertyInfo[];
  stats: {
    totalEntries: number;
    uniqueRequests: number;
    uniquePropertyCodes: number;
    thisWeek: number;
  };
}
