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

/**
 * PN-083 (بند ۳-۳ · دستور مالک ۱۴۰۵/۰۹/۱۷) — کش سروری unstable_cache(revalidate: 60)
 * ---------------------------------------------------------------------------
 * حکم مالک: «برای KPIهای بالای کاشی‌ها از unstable_cache استفاده کنید و تگ
 * revalidate: 60 بگذارید — هزار کاربر همزمان فقط یک بار کوئری COUNT را می‌زنند.»
 *
 * ریشهٔ شکست پیشین (سنجش PN-082): unstable_cache روی closureِ تازهٔ هر درخواست
 * بسته می‌شد → هویت تابع هر بار تغییر می‌کرد → MISS همیشگی. درمان اینجا:
 * رجیستری درون-ماژولی — برای هر «کلید یگانه» فقط یک تابعِ unstable_cache
 * ساخته و برای عمر پروسه بازاستفاده می‌شود (هویت پایدار → HIT واقعی).
 *
 * · revalidate=60 → همان پنجرهٔ کش ۶۰ثانیه‌ای m2AggCache/kpi-cache.
 * · compute فقط در نخستین ساخت دیم می‌شود؛ برای کلید یکسان منطق محاسبه
 *   قطعی است (شمار COUNT با همان فیلترها) — پس بازاستفاده امن است.
 * · در ران‌تایم بدون دیتاکش (تست/اسکریپت) به cachedKpi درون‌فرایندی برمی‌گردد
 *   (fallback صادقانه — سنجش‌پذیر و هرگز خطا نمی‌سازد).
 */
const unstableKpiFns = new Map<string, () => Promise<unknown>>();

type UnstableCacheFn = typeof import("next/cache").unstable_cache;

export async function cachedKpiServer<T>(keyParts: string[], compute: () => Promise<T>): Promise<T> {
  const key = ["pn083-kpi", ...keyParts].join("\u241F");
  // ران‌تایم غیر-Next (تست/اسکریپت) — fallback درون‌فرایندی (عین m2AggCache)
  let unstableCache: UnstableCacheFn | undefined;
  try {
    ({ unstable_cache: unstableCache } = await import("next/cache"));
  } catch {
    unstableCache = undefined;
  }
  if (typeof unstableCache !== "function") {
    return cachedKpi(keyParts, compute);
  }
  let fn = unstableKpiFns.get(key) as (() => Promise<T>) | undefined;
  if (!fn) {
    // نخستین دیده‌شدن کلید → ساخت یک‌بارهٔ تابع unstable_cache (هویت پایدار از این‌جا)
    try {
      const wrapped = unstableCache(compute, [key], { revalidate: 60, tags: ["pn083-kpi"] });
      fn = wrapped as unknown as () => Promise<T>;
      unstableKpiFns.set(key, fn as () => Promise<unknown>);
    } catch {
      // زمینهٔ رندر در دسترس نیست — fallback صادقانه
      return cachedKpi(keyParts, compute);
    }
  }
  try {
    return await fn();
  } catch {
    return cachedKpi(keyParts, compute);
  }
}
