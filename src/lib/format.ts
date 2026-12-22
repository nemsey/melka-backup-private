/**
 * قالب‌بندی فارسی — اعداد، مبالغ، تاریخ (هجری شمسی)
 * ------------------------------------------------------
 * تمام نمایش عددی اپلیکیشن با ارقام فارسی است (تک‌زبانه: فارسی).
 * تمام تاریخ‌ها با تقویم هجری شمسی (جلالی) نمایش داده می‌شوند؛
 * محاسبات تقویم در «src/lib/jalali.ts» (تک‌منبع حقیقت) انجام می‌شود.
 */

import { dateToJalali, enDigits, faDigits, formatJalaliLong, formatJalaliLongDateTime, formatJalaliShort, formatJalaliShortDateTime } from "./jalali";
import { toLatinDigits } from "./listing/types";

export { enDigits, faDigits };

/** تاریخ شمسی خوانا از ISO/Date: «۲۱ شهریور ۱۴۰۵» */
export function faDate(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return formatJalaliLong(dateToJalali(d));
}

/** تاریخ شمسی کوتاه: «۱۴۰۵/۰۶/۲۱» — مناسب جدول‌ها */
export function faJalaliShort(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return formatJalaliShort(dateToJalali(d));
}

/** تاریخ + ساعت شمسی خوانا: «۲۱ شهریور ۱۴۰۵ — ساعت ۱۴:۳۰» */
export function faDateTime(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return formatJalaliLongDateTime(d);
}

/** تاریخ + ساعت شمسی فشرده: «۱۴۰۵/۰۶/۲۱ — ۱۴:۳۰» */
export function faJalaliShortDateTime(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return formatJalaliShortDateTime(d);
}

/** برچسب ماه شمسی از کلید ماه جلالی «yyyy-mm»: «شهریور ۱۴۰۵» */
export function faMonthLabel(jalaliMonthKey: string): string {
  const [y, m] = jalaliMonthKey.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return jalaliMonthKey;
  return `${["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"][m - 1]} ${faDigits(y)}`;
}

// ===================== قالب‌بندی قیمت (میراث DIR-IG-PURGE-001) =====================
// نقل‌مکان از lib/instagram/content.ts پس از حذف فراکامل اتصال اینستاگرام —
// این دو کمکی نمایش عمومی قیمت‌اند و به اینستاگرام مربوط نیستند.

/** عدد با جداکنندهٔ ممی فارسی — بدون صفرهای اضافی */
function fmtPriceNumber(n: number, maxDecimals: number): string {
  const text = String(Math.round(n * 10 ** maxDecimals) / 10 ** maxDecimals);
  const trimmed = text.replace(/\.?0+$/, (m) => (m.startsWith(".") ? "" : m));
  return trimmed.replace(".", "٫");
}

/** ۳۵۰۰۰۰۴۵۰۰ → «۳٫۵ میلیارد تومان» / «۴۵۰ میلیون تومان» / «۷۵ میلیون تومان» */
export function faPriceText(tomons: number): string {
  const fa = (n: number | string): string => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  if (tomons >= 1_000_000_000) {
    const b = tomons / 1_000_000_000;
    const text = fmtPriceNumber(b, 2);
    return `${fa(text)} میلیارد تومان`;
  }
  if (tomons >= 1_000_000) {
    const m = tomons / 1_000_000;
    const text = fmtPriceNumber(m, 1);
    return `${fa(text)} میلیون تومان`;
  }
  if (tomons >= 1000) {
    return `${fa(new Intl.NumberFormat("en-US").format(Math.round(tomons / 1000) * 1000))} تومان`;
  }
  return `${fa(tomons)} تومان`;
}

/** قیمت کل فایل از فرم پویا (کلید «قیمت») */
export function extractPriceToman(inputs?: Record<string, string>): number | null {
  if (!inputs) return null;
  const raw = inputs["قیمت"] ?? inputs["قیمت کل"] ?? inputs["مبلغ"] ?? null;
  if (!raw) return null;
  const digits = toLatinDigits(String(raw)).replace(/[^\d.]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// ===================== DIR-MKT-EXPAND-002 · گام اول — نمایش کد درخواست دپارتمانی =====================

/**
 * الگوی کد درخواست «UUID-پایه» دپارتمان‌ها: پیشوند اختصاری + UUID منبع
 * (نمونهٔ زندهٔ آذرملک: AZM-4ff95080-6a6a-4986-b930-4fc677bb6b0e).
 * ریشهٔ زنده: سامانهٔ آذرملک برای درخواست‌های مشتری «کد عددی» ندارد — شناسهٔ
 * یگانهٔ منبع UUID است (پروب فراژرف: getClientRequestList · getClientRequest ·
 * getRequestInfo · CRM/getEstateRequestList · getOwnRequestList · پنل کاربری
 * خودشان و اسکیمای Swagger — در هیچ‌کدام فیلد کد عددی وجود ندارد). رکورد کامل
 * عین منبع در پایگاه داده ثبت می‌شود و «کد کامل» همیشه در تولتیپ سلول دیده
 * می‌شود؛ این تابع فقط نمایشِ فهرست را فشرده و خوانا می‌کند:
 * AZM-4ff95080-6a6a-… → AZM-4ff95080 (پیشوند + هشت هگزِ نخست عین منبع).
 * حروف هگز عین منبع می‌مانند (بدون تبدیل ارقام فارسی — UUID ذاتاً لاتین است
 * و تبدیل نیمه‌کارهٔ ارقام آن ناخوانا می‌شود). کدهای عددی (مانند ARM) بی‌تغییر
 * برمی‌گردند تا مسیر نمایش ارقام فارسیِ هر فراخواننده دست‌نخورده بماند.
 */
export function compactRequestCode(code: string | null | undefined): string {
  if (!code) return "";
  const m = code.match(/^([A-Z]{2,4})-([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-/);
  return m ? `${m[1]}-${m[2]}` : code;
}

/** آیا کد درخواست UUID-پایه است؟ (نمایش فشرده لازم دارد) */
export function isUuidRequestCode(code: string | null | undefined): boolean {
  return /^[A-Z]{2,4}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(String(code ?? ""));
}

// ===================== ورودی فیلتر قیمت (کاما-گذاری زنده — PN-058) =====================

/** فقط ارقام لاتین از ورودی (ارقام فارسی/عربی هم پذیرفته می‌شوند) */
export function priceDigits(input: string): string {
  return enDigits(String(input ?? "")).replace(/\D+/g, "");
}

/** کاما-گذاری سه‌رقمی زنده برای نمایش در فیلد قیمت: 9000000000 → 9,000,000,000 */
export function formatPriceInput(input: string): string {
  const d = priceDigits(input);
  if (!d) return "";
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** مقدار خام برای ارسال به API: کاما و ارقام غیرلاتین حذف می‌شوند */
export function parsePriceInput(input: string): string {
  return priceDigits(input);
}

// ===================== اعداد و مبالغ =====================

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

function faDigitsLocal(input: string | number): string {
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

/** مبلغ تومانی خوانا: ۲٫۵ میلیارد تومان */
export function faToman(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const faDec = (s: string) => faDigitsLocal(s).replace(".", "٫");
  if (n >= 1_000_000_000_000) return `${faDec((n / 1_000_000_000_000).toFixed(1))} همت`;
  if (n >= 1_000_000_000) return `${faDec((n / 1_000_000_000).toFixed(1).replace(/\.0$/, ""))} میلیارد تومان`;
  if (n >= 1_000_000) return `${faNumber(Math.round(n / 1_000_000))} میلیون تومان`;
  return `${faNumber(n)} تومان`;
}

/** عدد با جداکننده هزارگان فارسی
 *  P6.5-12 (نکتهٔ ۱ دستور مالک): جداکننده در کل اپ «،» است — عین نمونهٔ دستور:
 *  ۲۰۰،۰۰۰،۰۰۰،۰۰۰ تومان */
export function faNumber(n: number): string {
  return faDigitsLocal(Math.round(n).toLocaleString("en-US")).replace(/,/g, "،");
}

/** P6.5-12 — مبلغ با تمام ارقام و جداکنندهٔ «،»: «۱۹،۳۰۰،۰۰۰،۰۰۰ تومان»
 *  (بدون خلاصه‌سازی میلیارد/میلیون — عین نمونهٔ دستور مالک) */
export function faAmountFull(n: number | null | undefined, unit = " تومان"): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${faNumber(n)}${unit}`;
}

/** درصد فارسی */
export function faPercent(n: number): string {
  return `${faDigitsLocal(n.toLocaleString("en-US"))}٪`;
}

// ===================== فاصله زمانی نسبی =====================

/** فاصله زمانی نسبی فارسی: «امروز»، «۱۲ روز پیش» */
export function faRelative(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days < 1) return "امروز";
  if (days < 30) return `${faDigitsLocal(days)} روز پیش`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${faDigitsLocal(months)} ماه پیش`;
  return `${faDigitsLocal(Math.floor(months / 12))} سال پیش`;
}

/** مبلغ تومانی دقیق با جداکننده هزارگان: «۶٬۷۵۰٬۰۰۰ تومان» — مناسب قبض کمیسیون */
export function faTomanExact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return `${faNumber(n)} تومان`;
}
