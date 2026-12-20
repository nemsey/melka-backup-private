/**
 * title-name-extract.ts — DIR-MKT-EXTRACT-GO-003 · فاز ۵ — استخراج نام متقاضی از عنوان درخواست
 * ---------------------------------------------------------------------------
 * هدف: افزایش پوشش M2 (نام متقاضی) از رکوردهای موجود خودِ دیتابیس — بدون هیچ تماس
 * شبکه‌ای. منبع: ستون title رکوردهای ملکتون که گاهی نامِ دارندهٔ لقب را در خود دارد
 * (مثل «آقای احمدی» یا «تماس با خانم رضایی»).
 *
 * قانون ۱۶ (صداقت) — سه اصل این ماژول:
 *   ۱. فقط لقب‌های قوی (آقای/آقا/خانم/تماس با) + واژه‌های الفبایی فارسی معتبرند؛
 *      «خریدار واحد…» و «متقاضی مغازه…» هرگز نام نیستند (فهرست سیاه واژه‌های ملکی).
 *   ۲. هر استخراج با confidence=0.5 · source="title_extract" · verified=false برچسب
 *      می‌خورد (در lastSyncedValue + fieldChanges) — قابل بازپس‌گیری و قابل تفکیک
 *      از نام‌های تأییدشدهٔ منبع اصلی.
 *   ۳. موبایل هرگز حدس زده نمی‌شود؛ فقط ستون نام و فقط روی خانهٔ خالی (null روی پر نمی‌نشیند).
 */

/** برچسب منبع/اطمینان — عین مصوبهٔ فاز ۵ */
export const TITLE_EXTRACT_SOURCE = "title_extract";
export const TITLE_EXTRACT_CONFIDENCE = 0.5;

/** نتیجهٔ استخراج */
export interface TitleNameExtraction {
  /** نام کامل شامل لقب — مثل «آقای احمدی» */
  name: string;
  /** الگوی برنده — برای شفافیت شاهد */
  pattern: "honorific" | "contact";
}

/**
 * فهرست سیاه واژه‌هایی که پس از لقب/عبارت تماس می‌آیند اما هرگز نامِ شخص نیستند —
 * استخراج‌شده از عنوان‌های واقعی M2 ملکتون (نمونهٔ زندهٔ ۴۰تایی، ۲۰۲۶-۱۲-۲۰):
 * «خریدار واحد…»، «خواهان خرید…»، «تا ۱۳ تومن»، «در منطقهٔ پاستور» و…
 */
const NON_NAME_WORDS: ReadonlySet<string> = new Set([
  // انواع ملک و واحد
  "واحد", "وحد", "آپارتمان", "اپارتمان", "مغازه", "زمین", "حیاط", "سوله", "ملک", "کلنگی",
  "خانه", "ویلایی", "ویلا", "برج", "مجتمع", "خانه‌ای", "مستقل", "زمینهای", "دستگاهی",
  // واژگان معامله
  "خرید", "فروش", "اجاره", "رهن", "خریدار", "فروشنده", "متقاضی", "خواهان", "مشتری", "مالک",
  "رهنی", "مباشرت", "معاوضه", "معامله", "پیشخرید", "پیشخرید",
  // پول و متراژ
  "تومان", "تومن", "میلیون", "میلیارد", "متر", "متری", "مربع", "تا", "تومانی", "میلیونی", "میلیاردی",
  // مکان و توصیف
  "منطقه", "محله", "کوی", "خیابان", "کوچه", "بازار", "طبقه", "بام", "دو", "سه", "چهار", "پنج",
  "فوری", "نقد", "اقساطی", "تازه", "سازه", "ساخت", "کل", "دست", "نقدی", "خالی", "مسکونی",
  "خدماتی", "اداری", "تجاری", "شمالی", "جنوبی", "شرقی", "غربی", "مرزداران", "نصری", "پاستور",
  "ابرسان", "منصور", "بهارستان", "لاله", "میدان", "امام", "حسین", "باغمیشه", "ولنجک",
  // عمومی
  "تست", "و", "به", "با", "در", "از", "را", "که", "ای", "است", "بود", "شد", "برای", "سری",
]);

/** واژهٔ فارسی خالص (حروف الفبای فارسی + نیم‌فاصلهٔ داخل‌واژه‌ای نه) — ۲ تا ۲۴ حرف */
const FA_WORD = "[\\u0621-\\u0624\\u0626-\\u063A\\u0641-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC]{2,24}";

/** آیا واژهٔ ضمیمه می‌تواند بخشی از نام شخص باشد؟ */
const NAME_WORD_RE = new RegExp(`^${FA_WORD}$`, "u");
function isNameLikeWord(word: string): boolean {
  if (!NAME_WORD_RE.test(word)) return false;
  if (NON_NAME_WORDS.has(word)) return false;
  return true;
}

/**
 * نام چندواژه‌ای — بلندترین پیشوندِ کاملاً نام‌مانند (۱ تا ۳ واژه):
 * اگر واژهٔ چهارم/دوم عمومی بود («آقای احمدی در منطقه…») فقط پیشوند نامی برمی‌گردد؛
 * اگر واژهٔ اول خودش عمومی بود («آقای واحد مسکونی») → null (هیچ نامی در کار نیست).
 */
function validNameWords(rest: string): string[] | null {
  const parts = rest.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (!isNameLikeWord(parts[0]!)) return null;
  const take: string[] = [parts[0]!];
  for (let i = 1; i < parts.length && i < 3; i++) {
    if (isNameLikeWord(parts[i]!)) take.push(parts[i]!);
    else break;
  }
  return take;
}

/**
 * استخراج نام متقاضی از عنوان — تابع خالص (قانون ۱۶).
 * فقط دو الگوی قوی؛ هر عنوان دیگری → null صادقانه.
 */
export function extractCustomerNameFromTitle(title: string | null | undefined): TitleNameExtraction | null {
  if (!title || typeof title !== "string") return null;
  const t = title.replace(/[\u200c]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 220) return null;

  // الگوی ۱ — لقب محترمانه: آقای/آقا/خانم + نام (۱ تا ۳ واژه)
  const honorific = new RegExp(`(آقای|آقا|خانم)\\s+(${FA_WORD}(?:\\s+${FA_WORD}){0,2})`, "u");
  const h = honorific.exec(t);
  if (h) {
    const words = validNameWords(h[2]!);
    if (words) return { name: `${h[1]} ${words.join(" ")}`, pattern: "honorific" };
  }

  // الگوی ۲ — عبارت تماس: «تماس با» + نام (۱ تا ۳ واژه)
  const contact = new RegExp(`تماس\\s+با\\s+(${FA_WORD}(?:\\s+${FA_WORD}){0,2})`, "u");
  const c = contact.exec(t);
  if (c) {
    const words = validNameWords(c[1]!);
    if (words) return { name: words.join(" "), pattern: "contact" };
  }

  return null;
}

/** ساخت مدخل fieldChanges مطابق قرارداد ExpertFieldChange (سقف ۱۰۰ مدخل) */
export function titleExtractChange(
  name: string,
  runId: string,
  at: string = new Date().toISOString(),
): { field: string; from: unknown; to: unknown; kind: string; source: string; confidence: number; at: string; runId: string } {
  return {
    field: "customerName",
    from: null,
    to: name,
    kind: "derive",
    source: TITLE_EXTRACT_SOURCE,
    confidence: TITLE_EXTRACT_CONFIDENCE,
    at,
    runId,
  };
}
