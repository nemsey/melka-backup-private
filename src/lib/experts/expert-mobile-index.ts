/**
 * شاخص موبایل کارشناسان — منبع یگانهٔ تطبیق نام → موبایل (DIR-MASTER-ECOSYSTEM-ORCHESTRATOR · اولاً)
 * ---------------------------------------------------------------------------
 * دستور مالک (۱۴۰۵/۱۰/۰۳): «در فهرست آگهی و فهرست درخواست از دیتابیس ملکا، زیر نام
 * کارشناسان دپارتمان‌های کلانشهر و آذرملک و رویال ملک شماره موبایل آنان را ثبت کن.»
 *
 * دو رجیستری دیتابیس ملکا تغذیه‌کنندهٔ این شاخص‌اند:
 *   · ExpertRecord (PM ملک تبریز) — mobile درون همان رکورد
 *   · ExpertProfile (کاشی M4 — کارشناسان «هر چهار دپارتمان»: MTB · KSH · RLM · AZM)
 *
 * تطبیق دو-سطحی (شواهد زندهٔ DB: ۲٬۰۴۸ ردیف با تطبیق دقیق + ۹۱۱ ردیف با نرمال‌سازی
 * فاصله/ی/ک → پوشش ۲٬۹۵۹ از ۳٬۰۶۵ ردیف دپارتمان‌ها = ٹ97٪):
 *   ۱) تطبیق دقیق نام (اولویت رجیستری نخست — ExpertRecord بر ExpertProfile)
 *   ۲) تطبیق نرمال‌شده (فشرده‌سازی فاصله‌ها + یکسان‌سازی ي/ک عربی — عین روح P6525)
 *
 * صداقت (قانون ۱۶): کارشناس بدون موبایل در هیچ رجیستری → null («موبایل ثبت‌نشده» در UI).
 */

/** سطر رجیستری کارشناس با موبایل (هر دو رجیستری ExpertRecord/ExpertProfile شکل‌پذیرند) */
export interface ExpertMobileSourceRow {
  fullName: string | null;
  mobile: string | null;
}

/** شاخص دوسطحی نام → موبایل (دقیق + نرمال‌شده) */
export interface ExpertMobileIndex {
  exact: Map<string, string>;
  norm: Map<string, string>;
}

/** نرمال‌سازی نام برای تطبیق — ي/ک عربی → ی/ک فارسی + نیم‌فاصله → فاصله + فشرده‌سازی فاصله‌ها + trim */
export function normalizeExpertName(name: string): string {
  return name
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200C/g, " ") // نیم‌فاصله → فاصله (رجیستری‌های جهات ترکیب‌بندی دارند)
    .replace(/\s+/g, " ") // پس از تبدیل نیم‌فاصله — همهٔ فاصله‌ها فشرده می‌شوند
    .trim();
}

/**
 * ساخت شاخص موبایل کارشناسان از دو رجیستری — اولویت: ردیف‌های نخست (ExpertRecord)
 * بر ردیف‌های بعدی (ExpertProfile) در «هر دو سطح» تطبیق.
 */
export function buildExpertMobileIndex(...sources: ExpertMobileSourceRow[][]): ExpertMobileIndex {
  const exact = new Map<string, string>();
  const norm = new Map<string, string>();
  const put = (name: string | null, mobile: string | null): void => {
    if (!name || !mobile || mobile.trim() === "") return;
    if (!exact.has(name)) exact.set(name, mobile);
    const n = normalizeExpertName(name);
    if (n !== "" && !norm.has(n)) norm.set(n, mobile);
  };
  for (const rows of sources) {
    for (const r of rows) put(r.fullName, r.mobile);
  }
  return { exact, norm };
}

/** موبایل کارشناس با تطبیق دو-سطحی — دقیق، سپس نرمال‌شده؛ نبود = null (صدقانه) */
export function expertMobileFor(index: ExpertMobileIndex, name: string | null | undefined): string | null {
  if (!name) return null;
  const hit = index.exact.get(name);
  if (hit) return hit;
  return index.norm.get(normalizeExpertName(name)) ?? null;
}
