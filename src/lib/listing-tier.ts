/**
 * رجیستری «دسته‌بندی فرصت فروش» فایل‌ها — DIR-M1-TIER-001 (ثانیاً · دستور مالک)
 * ---------------------------------------------------------------------------
 * سه وضعیت افزوده‌شده به بخش فیلتر «وضعیت آگهی» فهرست M1 (عین برچسب دستور مالک):
 *   · فروش فوری زیر قیمت  | فایل طلایی 🥇
 *   · فرصت خرید مزیت رقابتی | فایل نقره‌ای 🥈
 *   · فروش عادی            | فایل برنزی 🥉
 *
 * قانون ۱۶ (صدقانه): طبقه‌بندی از دادهٔ واقعی رکورد محاسبه می‌شود — نه برچسب دستی:
 *   · معیار = نسبت «قیمت هر متر» ردیف به میانهٔ گروه همتای خودش
 *     (دپارتمان × منطقه × نوع ملک — فقط آگهی‌های فروش با قیمت هر متر معتبر).
 *   · طلایی: ≤ ۵۰٪ میانه (≥۵۰٪ زیر قیمت همتاها — دهمک پایین توزیع زندهٔ
 *     ۱۴۰۵/۰۹/۲۶: ~۱۳٪ فروش‌ها — امضای میدانیِ «فروش فوری زیر قیمت»).
 *   · نقره‌ای: ≤ ۷۰٪ میانه (~۲۴٪ فروش‌ها — «فرصت خرید با مزیت رقابتی»).
 *   · برنزی: مابقی آگهی‌های فروش (شامل بدون قیمت‌هرمتر/گروه کم‌نمونه = «فروش عادی»).
 *   · آگهی‌های غیرفروش (رهن و اجاره و…) در این نظام طبقه نمی‌گیرند (null).
 * حداقل نمونهٔ معتبر گروه همتا = ۵ رکورد؛ کمتر از آن میانه حسابی معتبر نیست → برنزی.
 *
 * کاربرد: فیلتر چندانتخابی چیپی در فیلتر «وضعیت آگهی» (عین ده‌حالتهٔ ARM — اعمال خودکار).
 */

/** کلیدهای سه طبقه — پایدار برای API/UI */
export type ListingTierKey = "gold" | "silver" | "bronze";

export interface ListingTierDef {
  key: ListingTierKey;
  /** برچسب عین دستور مالک (با نشان مدال) */
  label: string;
  /** نام کوتاه چیپ */
  shortLabel: string;
  /** توضیح معیار برای tooltip — صدقانه (قانون ۱۶) */
  hint: string;
}

/** رجیستری سه طبقه — عین ترتیب دستور مالک (طلایی → نقره‌ای → برنزی) */
export const LISTING_TIERS: readonly ListingTierDef[] = [
  {
    key: "gold",
    label: "فروش فوری زیر قیمت | فایل طلایی 🥇",
    shortLabel: "فایل طلایی 🥇",
    hint: "قیمت هر متر ≤۵۰٪ میانهٔ گروه همتا (دپارتمان × منطقه × نوع ملک) — دهمک پایین توزیع، امضای میدانی فروش فوری زیر قیمت",
  },
  {
    key: "silver",
    label: "فرصت خرید مزیت رقابتی | فایل نقره‌ای 🥈",
    shortLabel: "فایل نقره‌ای 🥈",
    hint: "قیمت هر متر ≤۷۰٪ میانهٔ گروه همتا — فرصت خرید با مزیت رقابتی",
  },
  {
    key: "bronze",
    label: "فروش عادی | فایل برنزی 🥉",
    shortLabel: "فایل برنزی 🥉",
    hint: "فروش عادی — قیمت در محدودهٔ میانهٔ گروه همتا یا بالاتر (پیش‌فرض آگهی‌های فروش)",
  },
] as const;

export const LISTING_TIER_BY_KEY: ReadonlyMap<ListingTierKey, ListingTierDef> = new Map(
  LISTING_TIERS.map((t) => [t.key, t]),
);

export const ListingTierKeyValues: readonly ListingTierKey[] = LISTING_TIERS.map((t) => t.key);

/** تجزیهٔ پارامتر API «tier» — کلیدهای جداشده با کاما؛ مقادیر ناشناخته نادیده */
export function parseListingTierFilter(param: string | null | undefined): ListingTierKey[] {
  if (!param) return [];
  const wanted = param.split(",").map((s) => s.trim()).filter(Boolean);
  const valid = new Set(ListingTierKeyValues);
  return wanted.filter((w): w is ListingTierKey => valid.has(w as ListingTierKey));
}

/* ═══════════════════════════ میانهٔ گروه همتا (Segment Median) ═══════════════════════════ */

/** کلید گروه همتا: دپارتمان (tenant DB) | منطقه | نوع ملک — تهی = «-» */
export function saleSegmentKey(
  tenantId: string | null | undefined,
  areaName: string | null | undefined,
  propertyTypeName: string | null | undefined,
): string {
  return `${tenantId ?? "-"}|${(areaName ?? "").trim() || "-"}|${(propertyTypeName ?? "").trim() || "-"}`;
}

/** ورودی خام برای محاسبهٔ میانهٔ گروه‌ها (خروجی مخزن — saleTierSegments) */
export interface SaleTierSegmentInput {
  tenantId: string | null;
  areaName: string | null;
  propertyTypeName: string | null;
  pricePerMeter: number | null;
}

/** خروجی گروه همتا با میانهٔ محاسبه‌شده */
export interface SaleTierSegment {
  key: string;
  median: number;
  count: number;
}

/** حداقل نمونهٔ معتبر گروه — کمتر از آن میانه معتبر نیست (پیش‌فرض ۵) */
export const SALE_TIER_MIN_SAMPLE = 5;

/** آستانهٔ طلایی — نسبت قیمت هر متر به میانه (≤ ۰٫۵۰ = دهمک پایین؛ ~۱۳٪ فروش‌ها — شاهد توزیع زنده) */
export const SALE_TIER_GOLD_RATIO = 0.5;
/** آستانهٔ نقره‌ای — نسبت قیمت هر متر به میانه (≤ ۰٫۷۰؛ ~۲۴٪ فروش‌ها — شاهد توزیع زنده) */
export const SALE_TIER_SILVER_RATIO = 0.7;

/** محاسبهٔ میانهٔ هر گروه همتا از رکوردهای فروش (ایزوله و خالص — قابل تست) */
export function computeSaleSegmentMedians(
  rows: readonly SaleTierSegmentInput[],
): Map<string, SaleTierSegment> {
  const buckets = new Map<string, number[]>();
  for (const r of rows) {
    if (typeof r.pricePerMeter !== "number" || !(r.pricePerMeter > 0)) continue;
    const key = saleSegmentKey(r.tenantId, r.areaName, r.propertyTypeName);
    const arr = buckets.get(key);
    if (arr) arr.push(r.pricePerMeter);
    else buckets.set(key, [r.pricePerMeter]);
  }
  const out = new Map<string, SaleTierSegment>();
  for (const [key, values] of buckets) {
    if (values.length < SALE_TIER_MIN_SAMPLE) continue; // گروه کم‌نمونه — میانه حسابی معتبر نیست
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    out.set(key, { key, median, count: sorted.length });
  }
  return out;
}

/** وجه عمومی ردیف برای طبقه‌بندی (route از ردیف‌های کاتالوگ همین شکل را می‌سازد) */
export interface ListingTierRowInput {
  department: string | null;
  areaName: string | null;
  propertyTypeName: string | null;
  tradeTypeName: string | null;
  pricePerMeter: number | null;
}

/**
 * طبقه‌بندی یک ردیف فهرست:
 *   · فقط آگهی‌های فروش (tradeTypeName === «فروش») طبقه می‌گیرند.
 *   · برچسب دپارتمان فارسی ردیف به کلید tenant نگاشت می‌شود (منبع tenants.ts).
 * خروجی null = خارج از نظام فروش (رهن و اجاره و…) — صادقانه.
 */
export function classifyListingTier(
  row: ListingTierRowInput,
  medians: ReadonlyMap<string, SaleTierSegment>,
  departmentToTenantDb: (fa: string | null) => string | null,
): ListingTierKey | null {
  const trade = (row.tradeTypeName ?? "").trim();
  if (trade !== "فروش") return null; // نظام طبقه‌بندی مختص فروش است
  const key = saleSegmentKey(departmentToTenantDb(row.department), row.areaName, row.propertyTypeName);
  const seg = medians.get(key);
  if (!seg || typeof row.pricePerMeter !== "number" || !(row.pricePerMeter > 0)) {
    return "bronze"; // فروش بدون معیار مقایسه = فروش عادی (صدقانه — نه تهی جعلی)
  }
  const ratio = row.pricePerMeter / seg.median;
  if (ratio <= SALE_TIER_GOLD_RATIO) return "gold";
  if (ratio <= SALE_TIER_SILVER_RATIO) return "silver";
  return "bronze";
}

/** فیلتر ردیف‌ها بر مجموعهٔ طبقات انتخابی (اجتماع OR — عین الگوی شعبه در روت) */
export function filterRowsByTier<T extends ListingTierRowInput>(
  rows: readonly T[],
  tiers: readonly ListingTierKey[],
  medians: ReadonlyMap<string, SaleTierSegment>,
  departmentToTenantDb: (fa: string | null) => string | null,
): T[] {
  if (tiers.length === 0) return rows as T[];
  const wanted = new Set(tiers);
  return (rows as T[]).filter((r) => {
    const t = classifyListingTier(r, medians, departmentToTenantDb);
    return t !== null && wanted.has(t);
  });
}
