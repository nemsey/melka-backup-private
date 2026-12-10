/**
 * کلاینت HTTP سامانه‌های دپارتمانی جهات — PN-087 (گام چهارم: اندپوینت‌های استخراج)
 * ---------------------------------------------------------------------------
 * دو لهجهٔ API (کشف گام دوم — شواهد زنده):
 *   · v2-public  (کلانشهر/رویال‌ملک): /api/v1/public/{estate/search, estate/{uuid}, advisor}
 *   · v1-client  (آذرملک):              /api/v1/client/{estate/getList, estate/get}
 *
 * پوشهٔ پاسخ NestJS: { message, data, meta? } — عین پوشهٔ ARM (types.ts NestEnvelope).
 * ویژگی‌ها: مهلت AbortController + تلاش مجدد نمایی (۱=تلاش مجدد؛ 429/5xx و خطای شبکه)
 * + jitter — اینترنت عمومی، بدون رلهٔ ترموکس (گام پنجم/ب: دسترسی مستقیم).
 */

import type { JahatDepartment } from "./departments";

/** مهلت پیش‌فرض هر فراخوانی (اینترنت عمومی — آذرملک getList کامل ~۴MB) */
export const JAHAT_TIMEOUT_MS_DEFAULT = 30_000;

/** خطای اختصاصی کلاینت جهات (غیر MelkApiError — بی‌ارتباط با فیوز/رلهٔ تبریز) */
export class JahatApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly department: string,
    message?: string,
  ) {
    super(message ?? `jahat ${department} ${path}: HTTP ${status}`);
    this.name = "JahatApiError";
  }
}

/** پوشهٔ NestJS سامانه‌های جهات */
interface JahatEnvelope<T> {
  message?: string;
  data: T;
  meta?: { total?: number; page?: number; limit?: number; totalPages?: number };
}

/** یک GET با مهلت + تلاش مجدد نمایی (۴xx = قطعی، تکرار نمی‌شود) */
async function jahatGet<T>(
  dept: JahatDepartment,
  path: string,
  opts: { timeoutMs?: number; retries?: number; query?: Record<string, string | number> } = {},
): Promise<JahatEnvelope<T>> {
  const timeoutMs = opts.timeoutMs ?? JAHAT_TIMEOUT_MS_DEFAULT;
  const retries = opts.retries ?? 2;
  const qs = opts.query
    ? "?" +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const url = `${dept.apiBase}${path}${qs}`;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (res.ok) return (await res.json()) as JahatEnvelope<T>;
      // 4xx = خطای قطعی این مسیر (مثل 404 رکورد حذف‌شده) — تکرار بی‌فایده
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        throw new JahatApiError(res.status, path, dept.key, `پاسخ ${res.status} از ${dept.fa}`);
      }
      throw new JahatApiError(res.status, path, dept.key, `پاسخ ${res.status} از ${dept.fa}`);
    } catch (err) {
      lastErr = err;
      if (err instanceof JahatApiError && err.status >= 400 && err.status < 500 && err.status !== 429) throw err;
      if (attempt === retries) break;
      // backoff نمایی + jitter — مؤدب با API عمومی دپارتمان
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt + Math.random() * 300));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new JahatApiError(0, path, dept.key, `شبکهٔ ${dept.fa} بی‌پاسخ`);
}

/* ═══════════════════════════ شکل داده‌های خام (عین API — لایه ۱ حقیقت) ═══════════════════════════ */

/** مشاور فایل — رکورد advisers داخل آگهی (هر دو لهجه) */
export interface JahatAdviserRef {
  id?: string;
  userCode?: number | string;
  firstName?: string | null;
  lastName?: string | null;
  phoneNumber?: string | null;
  avatar?: string | null | { url?: string | null };
}

/** رکورد آگهی — لهجهٔ v2 (estate/search | estate/{uuid}) */
export interface JahatEstateV2 {
  id: string;
  estateCode: number | string;
  title?: string | null;
  description?: string | null;
  approximateAddress?: string | null;
  metrage?: number | null;
  buildYear?: number | null;
  floor?: string | number | null;
  roomCount?: number | null;
  unitCount?: number | null;
  floorCount?: number | null;
  floorUnitCount?: number | null;
  parkingCount?: number | null;
  totalPrice?: string | number | null;
  rahnPrice?: string | number | null;
  ejarePrice?: string | number | null;
  metragePrice?: string | number | null;
  direction?: string[] | null;
  isExchangeable?: boolean | null;
  files?: Array<{ url?: string | null; isPoster?: boolean } | string> | null;
  defaultImage?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  advisers?: JahatAdviserRef[] | null;
  location?: string[] | null;
  category?: JahatCategoryNodeV2 | null;
  customFields?: Array<{ value?: unknown; property?: { name?: string | null } | null }> | null;
}

/** گرهٔ دستهٔ v2 — زنجیرهٔ والدان با isRegion */
export interface JahatCategoryNodeV2 {
  id?: string;
  name?: string | null;
  level?: number;
  dealType?: string | null;
  mainCategory?: string | null;
  propertyType?: string | null;
  isRegion?: boolean | null;
  parents?: JahatCategoryNodeV2[] | null;
}

/** رکورد آگهی — لهجهٔ v1 (client/estate/getList | get) */
export interface JahatEstateV1 {
  id: string;
  estateCode: number | string;
  title?: string | null;
  description?: string | null;
  approximateAddress?: string | null;
  metrage?: number | null;
  buildYear?: number | null;
  floor?: string | number | null;
  roomCount?: number | null;
  unitCount?: number | null;
  floorCount?: number | null;
  floorUnitCount?: number | null;
  parkingCount?: number | null;
  viewCount?: number | null;
  status?: string | null;
  totalPrice?: number | string | null;
  rahnPrice?: number | string | null;
  ejarePrice?: number | string | null;
  metragePrice?: number | string | null;
  location?: string[] | null;
  files?: Array<unknown> | null;
  isPinned?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  adviser?: JahatAdviserRef | null;
  category?: { id?: string; name?: string | null; mainCategory?: string | null; propertyType?: string | null; dealType?: string | null } | null;
  categoryTree?: Array<{ id?: string; name?: string | null; propertyType?: string | null; mainCategory?: string | null; dealType?: string | null }> | null;
  /** DIR-M1-DEPT-001 (ثانیاً) — زنجیرهٔ والدان در جزئیات estate/get (allParents[0] = منطقه) */
  allParents?: Array<{ id?: string; name?: string | null; isRegion?: boolean | null } | null> | null;
}

/** رکورد مشاور از اندپوینت v2 (public/advisor) — با شمار فایل‌ها */
export interface JahatAdvisorRow {
  firstName?: string | null;
  lastName?: string | null;
  phoneNumber?: string | null;
  bio?: string | null;
  code?: number | string;
  avatar?: string | null;
  files?: { total?: number; FOR_SALE?: number; FOR_RENT?: number; PRE_SALE?: number; PARTICIPATION?: number } | null;
}

/* ═══════════════════════════ فراخوانی‌های عمومی (گام چهارم — نقشهٔ اندپوینت) ═══════════════════════════ */

/** اندپوینت‌های هر لهجه — منبع یگانهٔ مسیرها (هیچ مسیری در سینک هاردکد نیست) */
export const JAHAT_ENDPOINTS = {
  v2: {
    estateSearch: (page: number, limit: number) => `/api/v1/public/estate/search`,
    estateDetail: (uuid: string) => `/api/v1/public/estate/${uuid}`,
    advisors: () => `/api/v1/public/advisor`,
  },
  v1: {
    estateList: () => `/api/v1/client/estate/getList`,
    estateDetail: () => `/api/v1/client/estate/get`,
  },
} as const;

/** v2 — یک صفحهٔ جست‌وجوی آگهی (limit ≤ 48 — کشف زندهٔ API) */
export async function fetchEstateSearchPageV2(
  dept: JahatDepartment,
  page: number,
  limit = 48,
): Promise<{ items: JahatEstateV2[]; total: number; totalPages: number }> {
  const env = await jahatGet<JahatEstateV2[]>(dept, JAHAT_ENDPOINTS.v2.estateSearch(page, limit), {
    query: { page, limit },
  });
  return {
    items: Array.isArray(env.data) ? env.data : [],
    total: env.meta?.total ?? 0,
    totalPages: env.meta?.totalPages ?? 0,
  };
}

/** v2 — فهرست مشاوران دپارتمان (کلانشهر ۲۹ · رویال‌ملک ۶ — شواهد زنده) */
export async function fetchAdvisorsV2(dept: JahatDepartment): Promise<JahatAdvisorRow[]> {
  const env = await jahatGet<JahatAdvisorRow[]>(dept, JAHAT_ENDPOINTS.v2.advisors());
  return Array.isArray(env.data) ? env.data : [];
}

/** v1 — فهرست آگهی‌های آذرملک (بدون پارامتر = کل فهرست ۲۲۱۴ رکورد یک‌جا؛ با page/limit = برش) */
export async function fetchEstateListV1(
  dept: JahatDepartment,
  page?: number,
  limit?: number,
): Promise<JahatEstateV1[]> {
  const env = await jahatGet<JahatEstateV1[]>(dept, JAHAT_ENDPOINTS.v1.estateList(), {
    timeoutMs: 60_000, // پاسخ کامل ~۳.۵MB
    query: page !== undefined && limit !== undefined ? { page, limit } : undefined,
  });
  return Array.isArray(env.data) ? env.data : [];
}

/** v1 — جزئیات یک آگهی (adviser + updatedAt — غنی‌سازی لایه ۲ آذرملک) */
export async function fetchEstateDetailV1(dept: JahatDepartment, id: string): Promise<JahatEstateV1 | null> {
  try {
    const env = await jahatGet<JahatEstateV1>(dept, JAHAT_ENDPOINTS.v1.estateDetail(), { query: { id } });
    return env.data ?? null;
  } catch (err) {
    // 404/400 = آگهی حذف‌شده — سینک را نمی‌شکند؛ صادقانه null
    if (err instanceof JahatApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

/** سنجش سلامت API یک دپارتمان برای چراغ اتصال (اندپوینت سبک هر لهجه) */
export async function probeJahatDepartment(
  dept: JahatDepartment,
  timeoutMs = 6_000,
): Promise<{ ok: boolean; httpStatus: number; detail: string }> {
  const path = dept.dialect === "v2-public" ? JAHAT_ENDPOINTS.v2.advisors() : JAHAT_ENDPOINTS.v1.estateList();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // برای v1، getList بدون پارامتر سنگین است — برش یک‌ردیفی page=1&limit=1
    const qs = dept.dialect === "v1-client" ? "?page=1&limit=1" : "";
    const res = await fetch(`${dept.apiBase}${path}${qs}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    return {
      ok: res.ok,
      httpStatus: res.status,
      detail: res.ok ? `API ${dept.fa} پاسخ می‌دهد (HTTP ${res.status})` : `API ${dept.fa} پاسخ ${res.status} داد`,
    };
  } catch {
    return { ok: false, httpStatus: 0, detail: `API ${dept.fa} در دسترس نیست` };
  } finally {
    clearTimeout(timer);
  }
}
