/**
 * رجیستری دپارتمان‌های جهات — PN-087 (دستور مالک ۱۴۰۵/۰۹/۲۱ · «سامانه‌های دپارتمان‌های املاک»)
 * ---------------------------------------------------------------------------
 * سه سامانه متمرکز دپارتمانی (پلتفرم «جهات» — jahatcrm.ir؛ طراحی و قدرت‌گرفته از جهت):
 *   · کلانشهر  https://kalanshahr.com  → API: https://api.kalanshahr.com  (لهجهٔ v2-public)
 *   · رویال‌ملک https://royalmelk.com  → API: https://api.royalmelk.com  (لهجهٔ v2-public)
 *   · آذرملک  https://azarmelk.com   → API: https://api.azarmelk.com  (لهجهٔ v1-client)
 *
 * کشف فراکامل (گام اول/دوم دستور — شواهد زندهٔ ۱۴۰۵/۰۹/۲۱):
 *   · هر سه سایت Next.js سفید-برچسب با لوگوی jahat-logo.svg و پیوند jahatcrm.ir
 *   · کلانشهر/رویال‌ملک همکدبیس‌اند (چانک‌های _next یکسان)؛ آذرملک بیلد قدیمی‌تر
 *   · NestJS API عمومی (پوشهٔ {message, data, meta}) — «Cannot GET» = NestJS
 *   · اندپوینت‌های v2: estate/search (صفحه‌بندی ۱۲/۲۴/۴۸) · estate/{uuid} · advisor
 *     · category/list · property/filterable · category/region-tree · account/* (X-Site-Token)
 *   · اندپوینت‌های v1: client/estate/getList (کل فهرست یک‌جا) · client/estate/get
 *     · client/category/getFilterList · admin/* (نیازمند authorization)
 *
 * قابلیت استخراج چهار فهرست (گام دوم — حکم صریح مالک: اگر فقط M4/معاملات
 * قابل استخراج نبود کار متوقف نمی‌شود):
 *   · M1 آگهی   → ✅ عمومی هر سه (609/195/2214 فایل — شمارش زندهٔ ۱۴۰۵/۰۹/۲۱)
 *   · M4 کارشناسان → ✅ کلانشهر/رویال‌ملک (public/advisor: 29+6) · آذرملک از advisers جزئیات
 *   · M2 درخواست → ❌ بدون اعتبارنامه (اندپوینت‌های getRequestList نیازمند authorization)
 *   · M3 معاملات → ❌ هیچ اندپوینت عمومی/ادمینی در سطح API یافت نشد — طبق دستور مالک ادامه
 *
 * رلهٔ ترموکس (گام پنجم — بند ب): هر سه API روی اینترنت عمومی‌اند و مستقیم از
 * سرور در دسترس‌اند — رلهٔ ترموکس (ویژهٔ شبکهٔ خصوصی ملک تبریز) لازم نیست.
 */

import type { TenantKey } from "@/lib/tenants";

/** لهجهٔ API پلتفرم جهات — دو نسل رابط */
export type JahatDialect = "v2-public" | "v1-client";

export interface JahatDepartment {
  /** کلید tenant (عین tenants.ts) */
  key: TenantKey & ("kalanshahr" | "royalmelk" | "azarmelk");
  /** برچسب فارسی */
  fa: string;
  /** پایهٔ API عمومی (بدون اسلش انتهایی) */
  apiBase: string;
  /** وب‌سایت دپارتمان (برای publicUrl آگهی‌ها) */
  website: string;
  /** پنل مدیریتی/مشاوران دپارتمان — DIR-DEPT-OWNER-DEEP-001 (کشف زندهٔ ۱۴۰۵/۰۹/۲۴):
   *  کلانشهر/رویال‌ملک پنل جدا روی panel.<domain> · آذرملک روی پلتفرم مادر app.jahatcrm.ir.
   *  موتور مرورگری سشن مادر را همین‌جا تزریق و صفحات داده‌اش را شکار می‌کند. */
  panelWebsite?: string;
  /** لهجهٔ API */
  dialect: JahatDialect;
  /** پیشوند کد دپارتمانی — ستون‌های unique سراسری (propertyCode/requestCode/
   *  personnelCode) را از تصادم با کدهای عددی ARM محافظت می‌کند (قانون دادهٔ مقدس) */
  codePrefix: string;
  /** سرور آبجکت S3 (آروان) — برای تشخیص لینک‌های رسانه */
  bucket: string;
}

/** رجیستری یگانهٔ سه دپارتمان جهات (منبع حقیقت — هیچ رشته‌ای در UI هاردکد نیست) */
export const JAHAT_DEPARTMENTS: Readonly<Record<JahatDepartment["key"], JahatDepartment>> = {
  kalanshahr: {
    key: "kalanshahr",
    fa: "کلانشهر",
    apiBase: "https://api.kalanshahr.com",
    website: "https://kalanshahr.com",
    panelWebsite: "https://panel.kalanshahr.com", // DIR-DEPT-OWNER-DEEP-001 — پنل مشاوران/مدیریت
    dialect: "v2-public",
    codePrefix: "KSH-",
    bucket: "kalanshahr-bucket",
  },
  royalmelk: {
    key: "royalmelk",
    fa: "رویال ملک",
    apiBase: "https://api.royalmelk.com",
    website: "https://royalmelk.com",
    panelWebsite: "https://panel.royalmelk.com", // DIR-DEPT-OWNER-DEEP-001 — پنل مشاوران/مدیریت
    dialect: "v2-public",
    codePrefix: "RML-",
    bucket: "royalmelk-bucket",
  },
  azarmelk: {
    key: "azarmelk",
    fa: "آذرملک",
    apiBase: "https://api.azarmelk.com",
    website: "https://azarmelk.com",
    panelWebsite: "https://app.jahatcrm.ir", // DIR-DEPT-OWNER-DEEP-001 — پنل مادر پلتفرم جهات
    dialect: "v1-client",
    codePrefix: "AZM-",
    bucket: "azarmelk",
  },
};

/** کلیدهای سه دپارتمان جهات به ترتیب رجیستری */
export const JAHAT_DEPARTMENT_KEYS = Object.keys(JAHAT_DEPARTMENTS) as Array<JahatDepartment["key"]>;

/** دپارتمان جهات با کلید — یا null (ملک تبریز جهات نیست) */
export function getJahatDepartment(key: string): JahatDepartment | null {
  const d = (JAHAT_DEPARTMENTS as Record<string, JahatDepartment | undefined>)[key];
  return d ?? null;
}
