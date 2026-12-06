/**
 * kpi-cache.ts — PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶)
 * ------------------------------------------------------
 * کش سروری ۶۰ ثانیه‌ای برای KPIهای بالای کاشی‌ها (آمارهایی که هر ثانیه
 * تغییر نمی‌کنند): طبق حکم مالک با تایم‌اوت ۱ دقیقه.
 *
 * الگو: عین الگوی درون-فرایندی m2AggCache (روت درخواست‌ها · PN-046) —
 * Map با انقضای ۶۰s و کلید = اثر انگشت پارامترها. چرا نه unstable_cache؟
 * هر فراخوانی closure جدید می‌سازد و کلید تابع هویت بستگی دارد — در عمل
 * هر درخواست MISS می‌شود (سنجش زندهٔ PN-082) و فقط سربار سریالایز می‌افزاید.
 * این الگو: hit تضمینی در همان فرایند + کار در هر ران‌تایم (تست/سرور).
 *
 * · شمارش با همان فیلترها زنده اجرا می‌شود، فقط «نتیجه» تا ۶۰s کش می‌شود
 *   (صفر Drift منطقی: KPI پس از هر پنجرهٔ کش دوباره از COUNT واقعی تغذیه می‌شود).
 * · داده‌ای که در کش می‌نشیند فقط اعداد/توزیع‌هاست — هرگز ردیف کاربر.
 * · قانون ایمنی: هر کلید بیش از TTL گذشته با هر نوشتن هرس می‌شود (سقف رشد Map).
 */

export const KPI_REVALIDATE_MS = 60_000;

const KPI_CACHE_MAX = 64;

type Entry = { data: unknown; expiresAt: number };
const store = new Map<string, Entry>();

/** اجرای محاسبه با کش ۶۰ثانیه‌ای — کلید = اثر انگشت آرگومان‌ها */
export async function cachedKpi<T>(keyParts: string[], compute: () => Promise<T>): Promise<T> {
  const key = keyParts.join("\u241F");
  const hit = store.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data as T;
  const data = await compute();
  // هرس ساده: اگر پر شده، نوشتن‌های منقضی حذف می‌شوند
  if (store.size >= KPI_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of store) if (v.expiresAt <= now) store.delete(k);
    if (store.size >= KPI_CACHE_MAX) store.clear(); // سقف ایمنی حافظه — بازسازی ارزان
  }
  store.set(key, { data, expiresAt: Date.now() + KPI_REVALIDATE_MS });
  return data;
}

/** اثر انگشت پایدار فیلتر کاتالوگ برای کلید کش (کلید‌ها مرتب + مقادیر تهی حذف) */
export function stableFilterKey(obj: Record<string, unknown>): string {
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return JSON.stringify(keys.map((k) => [k, obj[k]]));
}
