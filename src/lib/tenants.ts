/**
 * Tenant keys — منبع یگانهٔ نگاشت کلید tenant به مقدار DB (PN-044/فاز ۴ — شورا-ن۰۸۸)
 * ---------------------------------------------------------------------------
 * مقدار DB 'melk-tabriz' از P6.5-02 (§۱۴ مصوبه شورا) از قبل موجود است.
 * قانون ۱۱ (صفر مداخله در دادهٔ تبریز): rename 'melk-tabriz' → 'tabriz' ممنوع.
 *
 * PN-059 (دستور مالک ۱۴۰۵/۰۸/۱۱) — حذف کامل ملکتون:
 * tenant «melketun» به‌همراه کاشی، مسیرها، خط‌لوله‌های سینک و همهٔ داده‌هایش
 * به حکم صریح مالک حذف شد. تنها tenant زنده: tabriz (ملک تبریز).
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * PN-087 (دستور مالک ۱۴۰۵/۰۹/۲۱ — «سامانه‌های دپارتمان‌های املاک») —
 * چهار دپارتمان زیر یک چتر:
 *   · ملک تبریز (tabriz) — سامانه‌های غیرمتمرکز ARM/PM (رلهٔ ترموکس)
 *   · کلانشهر (kalanshahr) — پلتفرم جهات (jahatcrm.ir) · API عمومی v2
 *   · رویال‌ملک (royalmelk) — پلتفرم جهات · API عمومی v2
 *   · آذرملک (azarmelk)  — پلتفرم جهات · API عمومی v1 (client/*)
 * DIR-MKT-EXPAND-002 · گام سوم (دستور مالک ۱۴۰۵/۰۹/۲۶) — پنجمین دپارتمان:
 *   · ملکتون (melketun) — CRM اختصاصی Vtiger (melketun.app) · اتصال با حساب شخصی
 *     (یوزر+پسورد — نه OTP) · سایت عمومی melketun.com · حروف اختصاری MKT
 * ستون «دپارتمان» فهرست‌های چهارگانه از همین رجیستری تغذیه می‌شود؛
 * کاشی جداگانه ساخته نمی‌شود (عین گام سوم دستور مالک — ادغام در M1-M4).
 * ═══════════════════════════════════════════════════════════════════════════
 */

export type TenantKey = "tabriz" | "kalanshahr" | "royalmelk" | "azarmelk" | "melketun" | "ashyaneh";

export const TENANT_DB_VALUES = {
  tabriz: "melk-tabriz",
  kalanshahr: "kalanshahr",
  royalmelk: "royalmelk",
  azarmelk: "azarmelk",
  melketun: "melketun",
  ashyaneh: "ashyaneh",
} as const;

/** کلید tenant معتبر است؟ (ورودی API) */
export function isTenantKey(v: string | null | undefined): v is TenantKey {
  return v === "tabriz" || v === "kalanshahr" || v === "royalmelk" || v === "azarmelk" || v === "melketun" || v === "ashyaneh";
}

/** ترتیب نمایش دپارتمان‌ها در فیلتر/ستون فهرست‌ها (عین ترتیب دستور مالک PN-087 + MKT) */
export const TENANT_KEYS: readonly TenantKey[] = ["tabriz", "kalanshahr", "royalmelk", "azarmelk", "melketun", "ashyaneh"];

/* ═══════════════════════════════════════════════════════════════════════════
 * PN-047/گام اول-۱ (دستور مالک ۱۴۰۵/۰۷/۲۹) — هویت مستقل کاشی‌های هر داشبورد
 * ---------------------------------------------------------------------------
 * «برای کاشی‌های موجود در داشبورد ملکتون هویت جداگانه قائل شو و شماره‌گذاری کن»:
 *   · ملک تبریز:  M1 آگهی · M2 درخواست · M3 معاملات · M4 کارشناسان
 *   · ملکتون (M7-M10): حذف کامل — PN-059 (دستور مالک ۱۴۰۵/۰۸/۱۱)
 * M5 (تطبیق هوشمند) و M6 (فایل‌یابی) کاشی‌های سراسریِ خارج از داشبورد
 * چند-مستأجری‌اند و شماره‌شان مشترک می‌ماند.
 * ═══════════════════════════════════════════════════════════════════════════ */

/** کلید کاشی‌های چند-مستأجری (چهار فهرست هر داشبورد) */
export type TenantTileKind = "listings" | "requests" | "transactions" | "experts";

/** هویت شماره‌ای کاشی‌ها به تفکیک tenant — عین دستور مالک PN-047 */
export const TENANT_TILE_IDENTITY: Record<TenantKey, Record<TenantTileKind, string>> = {
  tabriz: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
  kalanshahr: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
  royalmelk: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
  azarmelk: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
  melketun: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
  ashyaneh: { listings: "M1", requests: "M2", transactions: "M3", experts: "M4" },
};

/** برچسب فارسی هر کاشی (مشترک) */
export const TILE_KIND_FA: Record<TenantTileKind, string> = {
  listings: "آگهی",
  requests: "درخواست",
  transactions: "معاملات",
  experts: "کارشناسان",
};

/** برچسب کسب‌وکار هر tenant — ستون «دپارتمان» فهرست‌های چهارگانه (PN-087)
 * DIR-SYNERGY-MASTER (اولاً — ۱۴۰۵/۰۹/۳۱): برچسب نمایشی هر دپارتمان از این پس
 * «حروف اختصاری» است — منبع یگانهٔ بینش کاشی‌ها · ستون فهرست‌های چهارگانه و فیلترها.
 * DIR-MASTER-TOUCH (اولاً — ۱۴۰۵/۱۰/۰۱): اختصار ملک تبریز TBM → MTB (عین دستور مالک).
 *   · ملک تبریز → MTB   · کلانشهر → KSH   · رویال ملک → RLM   · آذر ملک → AZM
 * نام کامل فارسی در TENANT_FA_FULL (تنظیمات/وضعیت سینک/تولتیپ) ماندگار است. */
export const TENANT_FA: Record<TenantKey, string> = {
  tabriz: "MTB",
  kalanshahr: "KSH",
  royalmelk: "RLM",
  azarmelk: "AZM",
  melketun: "MKT",
  ashyaneh: "ASH",
};

/** نام کامل فارسی هر دپارتمان — دادهٔ رجیستری «داخلی» (lookup معکوس فیلترهای
 * ذخیره‌شدهٔ قدیمی · گویش متن کامل در گزارش) — هرگز مستقیم در UI نمایش داده
 * نمی‌شود (گام چهارم DIR-MKT-EXPAND-002: نمایش = فقط اختصار از TENANT_FA) */
export const TENANT_FA_FULL: Record<TenantKey, string> = {
  tabriz: "ملک تبریز",
  kalanshahr: "کلانشهر",
  royalmelk: "رویال ملک",
  azarmelk: "آذر ملک",
  melketun: "ملکتون",
  ashyaneh: "آشیانه",
};

/** گزینش برچسب کامل یک دپارتمان — DIR-MASTER-TOUCH (ثالثاً · دستور مالک گام چهارم
 *  DIR-MKT-EXPAND-002): اختصار یگانه (نام فارسی در هیچ نقطهٔ نمایشی نمی‌آید) */
export function tenantFullLabel(key: TenantKey): string {
  return TENANT_FA[key];
}

/** رنگ چیپ ستون «دپارتمان» — تمایز چشمی هر دپارتمان در فهرست‌ها (PN-087) */
export const TENANT_CHIP_CLASS: Record<TenantKey, string> = {
  tabriz: "bg-emerald-50 text-emerald-700 border-emerald-200",
  kalanshahr: "bg-blue-50 text-blue-700 border-blue-200",
  royalmelk: "bg-violet-50 text-violet-700 border-violet-200",
  azarmelk: "bg-amber-50 text-amber-700 border-amber-200",
  melketun: "bg-rose-50 text-rose-700 border-rose-200",
  ashyaneh: "bg-cyan-50 text-cyan-700 border-cyan-200",
};

/**
 * برچسب هویت کامل یک کاشی — «M1 · آگهی ملک تبریز».
 */
export function tileIdentityLabel(tenant: TenantKey, kind: TenantTileKind): string {
  return `${TENANT_TILE_IDENTITY[tenant][kind]} · ${TILE_KIND_FA[kind]} ${TENANT_FA[tenant]}`;
}

/** فقط کد هویت: «M1» */
export function tileIdentityCode(tenant: TenantKey, kind: TenantTileKind): string {
  return TENANT_TILE_IDENTITY[tenant][kind];
}

/**
 * پارامتر tenantId درخواست (اختیاری) → مقدار ستون DB.
 * تک-tenant پس از PN-059: همیشه 'melk-tabriz' (ملکتون حذف شد).
 * ⚠ فیلتر چند-دپارتمانی فهرست‌های چهارگانه از `departmentParamToDbValues`
 * (PN-087) می‌گذرد — این تابع برای مسیرهای تک-tenant (اکسل/ایمپورت) است.
 */
export function tenantDbValue(_param: string | null | undefined): string {
  return TENANT_DB_VALUES.tabriz;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * PN-087 — پارامتر «دپارتمان» فهرست‌های چهارگانه (ستون + فیلتر)
 * ---------------------------------------------------------------------------
 * elicit semantics: غیبت پارامتر = همهٔ دپارتمان‌ها (فهرست ادغامی چهارگانه)؛
 * department=tabriz&department=kalanshahr = اجتماع انتخاب‌شده‌ها (چیپ چندانتخابی).
 * مقدار DB هر دپارتمان = کلید خودش بجز تبریز ('melk-tabriz').
 * ═══════════════════════════════════════════════════════════════════════════ */

/** پارامترهای department تکرارشونده → کلیدهای معتبر (نامعتبر‌ها صادقانه حذف) */
export function parseDepartmentParams(values: readonly string[]): TenantKey[] {
  return [...new Set(values.map((v) => v.trim()).filter(isTenantKey))];
}

/** کلیدهای دپارتمان → مقادیر DB برای WHERE tenantId IN (...) */
export function departmentDbValues(keys: readonly TenantKey[]): string[] {
  return keys.map((k) => TENANT_DB_VALUES[k]);
}

/** مقدار DB (tenantId رکورد) → برچسب اختصاری دپارتمان برای ستون فهرست (DIR-SYNERGY-MASTER اولاً) */
export function tenantDbValueToFa(dbValue: string | null | undefined): string | null {
  if (!dbValue) return null;
  for (const k of TENANT_KEYS) if (TENANT_DB_VALUES[k] === dbValue) return TENANT_FA[k];
  return null;
}

/** مقدار DB → کلید tenant (برای رنگ/ایدمت چیپ) */
export function tenantDbValueToKey(dbValue: string | null | undefined): TenantKey | null {
  if (!dbValue) return null;
  for (const k of TENANT_KEYS) if (TENANT_DB_VALUES[k] === dbValue) return k;
  return null;
}

/** برچسب دپارتمان (اختصار یا نام کامل) → کلید tenant — برای رنگ/ایدمت چیپ ستون «دپارتمان» در UI
 *  DIR-SYNERGY-MASTER (اولاً): هر دو گونهٔ برچسب پذیرفته می‌شود (اختصار MTB/KSH/RLM/AZM + نام کامل).
 *  DIR-MASTER-TOUCH (اولاً): اختصار تبریز MTB شد — برچسب قدیمی TBM (دورهٔ DIR-SYNERGY-MASTER)
 *  برای مهاجرتِ فیلترهای ذخیره‌شدهٔ پیشین نیز پذیرفته می‌شود. */
export function tenantFaToKey(fa: string | null | undefined): TenantKey | null {
  if (!fa) return null;
  for (const k of TENANT_KEYS) if (TENANT_FA[k] === fa || TENANT_FA_FULL[k] === fa) return k;
  if (fa === "TBM") return "tabriz"; // مهاجرت اختصار قدیمی تبریز (TBM → MTB)
  return null;
}
