/**
 * رجیستری تجمیع انواع ملک — DIR-M1-PROPTYPE-001 (ثالثاً · دستور مالک)
 * ---------------------------------------------------------------------------
 * حکم (گام اول-ثالثاً): «در فیلدر فهرست آگهی در بخش فیلتر نوع ملک، گزینه‌های
 * تکراری وجود دارد لذا با بررسی فراکامل و فراجامع و فراعمیق و چندوجهی و حرفه‌ای
 * موارد تکراری حذف گردد.»
 *
 * شواهد زندهٔ DB (۱۴۰۵/۰۹/۲۶ — ۴۲ مقدار خام): انواع «تکراری» سه دسته‌اند:
 *   ۱) پیش/پس‌فضای خام منبع: «زمین » و «ساختمان » (با فاصلهٔ انتهایی) در برابر «زمین»/«ساختمان».
 *   ۲) املای مرکب: «زیر زمین»/«زیرزمین» · «دفتر کار / مطب»/«دفترکار».
 *   ۳) هم‌معناهای ثبت‌شده: «خانه،حیاط،ویلایی»/«خانه،حیاط» · «انبار / سوله»/«سوله»/«انباری» ·
 *      «مستغلات / زمین»/«مستغلات» · «قطعه زمین(کلنگی…)»/«زمین یا ملک کلنگی» ·
 *      «باغ (کاربری زراعی)»/«باغ» · «ویلا (کاربری ویلایی)»/«ویلا» · «حیاط»/«حیاط مسکونی» ·
 *      «کارخانه / کارخونه»/«کارخانه» · «قطعه»/«زمین».
 * ۴۲ مقدار خام → ۲۷ برچسب تجمیع‌شده (هر برچسب = چیپ واحد فیلتر + ستون فهرست).
 *
 * قانون ۱۶ (صدقانه): هیچ مقدار حذف نمی‌شود — فقط «برچسب نمایشی» تجمیع می‌شود؛
 * دادهٔ خام رکورد دست‌نخورده می‌ماند (قانون دادهٔ مقدس). فیلتر سرور با گسترش
 * برچسب تجمیعی به همهٔ متغیرهای خامِ همان گروه کار می‌کند (expandPropertyTypeFilter).
 */

/** نرمال‌سازی کلید مقایسه: trim + فشرده‌سازی فاصله‌ها + حذف نیم‌فاصله + ي/ك عربی → ی/ک فارسی */
function propertyTypeKey(raw: string): string {
  return raw
    .replace(/\u200c/g, "")
    .replace(/[ي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/\s+/g, " ")
    .trim();
}

/** نگاشت متغیر خام → برچسب تجمیعی (کلید = مقدار خام نرمال‌شدهٔ DB — شواهد زنده) */
const PROPERTY_TYPE_VARIANTS: Readonly<Record<string, string>> = {
  // دستهٔ ۱ — فاصله‌های خام منبع
  "زمین ": "زمین",
  "ساختمان ": "ساختمان",
  // دستهٔ ۲ — املای مرکب
  "زیر زمین": "زیرزمین",
  "دفترکار": "دفتر کار",
  "دفتر کار / مطب": "دفتر کار",
  // دستهٔ ۳ — هم‌معناها
  "خانه،حیاط،ویلایی": "خانه،حیاط",
  "انبار / سوله": "انبار و سوله",
  "سوله": "انبار و سوله",
  "انباری": "انبار و سوله",
  "مستغلات / زمین": "مستغلات",
  "قطعه زمین(کلنگی مناسب ساخت و ساز)": "زمین یا ملک کلنگی",
  "قطعه زمین(کلنگی مناسب ساخت و ساخت)": "زمین یا ملک کلنگی",
  "باغ (کاربری زراعی)": "باغ",
  "ویلا (کاربری ویلایی)": "ویلا",
  "حیاط": "حیاط مسکونی",
  "کارخانه / کارخونه": "کارخانه",
  "کارخونه": "کارخانه",
  "قطعه": "زمین",
};

/** برچسب تجمیعی یک مقدار خام — خروجی همان مقدار تمیزشده برای ناشناخته‌ها (صفر اختراع) */
export function canonicalPropertyType(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = propertyTypeKey(raw);
  if (!key) return null;
  return PROPERTY_TYPE_VARIANTS[key] ?? key;
}

/** همهٔ متغیرهای خام یک برچسب تجمیعی — برای WHERE propertyTypeName IN (...) سرور
 *  (کلیدهای خام عین DB + خود برچسب — فاصله‌های خام منبع هم می‌گیرند) */
export function rawVariantsOfCanonical(canonical: string): string[] {
  const out = new Set<string>([canonical]);
  for (const [raw, target] of Object.entries(PROPERTY_TYPE_VARIANTS)) {
    if (target === canonical) out.add(raw);
  }
  return [...out];
}

/** گسترش برچسب‌های تجمیعی انتخابی فیلتر → فهرست خام برای SQL IN
 *  (ورودی UI = برچسب تجمیعی چیپ؛ خروجی = همهٔ متغیرهای خام همان گروه + خود برچسب) */
export function expandPropertyTypeFilter(canonicals: readonly string[]): string[] {
  const out = new Set<string>();
  for (const c of canonicals) {
    if (!c.trim()) continue;
    for (const v of rawVariantsOfCanonical(c)) out.add(v);
    // مقدار خام خود ورودی هم (اگر کاربر از URL مقدار خام فرستاده) پوشیده می‌شود
    out.add(c);
    out.add(c.trim());
  }
  return [...out];
}

/** وجه فیلتر نوع ملک — گروه‌بندی ردیف‌های بارخورده برچسب تجمیعی (چیپ واحد) */
export function propertyTypeFacetList(
  rows: ReadonlyArray<{ propertyTypeName: string | null }>,
  selected: readonly string[],
): Array<{ label: string; raw: string | null }> {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const canonical = canonicalPropertyType(r.propertyTypeName);
    if (canonical) counts.set(canonical, (counts.get(canonical) ?? 0) + 1);
  }
  const selectedSet = new Set(selected);
  const out: Array<{ label: string; raw: string | null }> = [];
  for (const label of [...selectedSet, ...counts.keys()]) {
    if (!out.some((o) => o.label === label)) out.push({ label, raw: label });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "fa"));
}
