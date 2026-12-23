/**
 * council-charter.ts — چارتر حاکمیتی ملکا (Melka Equity Charter)
 * DIR-TRUST-CHARTER-001 · حکم شورای متخصصین ملکا · ۱۴۰۵/۱۰/۱۱ · P0
 * ---------------------------------------------------------------------------
 * ساختار مالکیتی: صاحبان کسب‌وکار شش دپارتمان (MTB · KSH · RLM · AZM · ASH · MKT)
 * در ازای اعطای مجوز بهره‌برداری، سهامدار ملکا و عضو شورای متخصصین شده‌اند.
 *
 * نقش فنی این ماژول (اقدام ۲ + ۴ چارتر):
 *   · ثابت CHARTER_AUTH_STATUS = "owner_shareholder_council_member" — پرچم
 *     رجیستری (DepartmentRegistry.authorizationStatus) که «کلید جاودانه» ماده ۵
 *     را پیاده می‌کند: یک‌بار ثبت، همیشه معتبر؛ هیچ بازتأیید دوره‌ای لازم نیست.
 *   · isCouncilAuthorizedDepartment(db, code): دپارتمان در رجیستری با پرچم چارتر
 *     ثبت است؟ (fall-back صادقانه به کدهای شش‌گانهٔ کانونی اگر جدول در دسترس نبود)
 *
 * مرز مهندسی صادقانه (قانون ۱۶ قانون اساسی — صفر جعل — پابرجا):
 *   پرچم چارتر یعنی «همهٔ مسیرهای فنیِ بدون-اعتبارنامه باید تا آخر ادامه داده شوند»
 *   (کاتالوگ عمومی · HTML scraping سایت عمومی · API کشف‌شده · آینه/آرشیو).
 *   اگر دادهٔ یک ستون پشتِ «ورود» سامانهٔ مبدأ باشد، آن ستون با ورود مالک فعال
 *   می‌شود — این واقعیت فنی مبدأ است، نه سیاست مجوز. هیچ عددی جعل نمی‌شود.
 */

import type { PrismaClient } from "@prisma/client";

/** شناسهٔ سند چارتر */
export const CHARTER_ID = "DIR-TRUST-CHARTER-001" as const;

/** مقدار پرچم مجوز دائمی در DepartmentRegistry.authorizationStatus (ماده ۴/۵/۶) */
export const CHARTER_AUTH_STATUS = "owner_shareholder_council_member" as const;

/** کدهای دپارتمان‌های سهامدار و عضو شورا — بذر کانونی (ماده ۱ چارتر) */
export const CHARTER_COUNCIL_CODES: ReadonlySet<string> = new Set([
  "MTB", // ملک تبریز
  "KSH", // کلانشهر
  "RLM", // رویال‌ملک
  "AZM", // آذرملک
  "ASH", // آشیانه
  "MKT", // ملکتون
]);

/** تاریخ پیوستن شش دپارتمان (اعتبار چارتر ۱۴۰۵/۱۰/۱۱) — قابل ویرایش توسط مالک */
export const CHARTER_EFFECTIVE_DATE = new Date("2027-01-01T00:00:00.000Z");

/**
 * آیا دپارتمان با پرچم چارتر (سهامدار + عضو شورا) در رجیستری ثبت است؟
 * fall-back صادقانه (قانون ۱۸): جدول در دسترس نبود → کدهای کانونی شش‌گانه.
 */
export async function isCouncilAuthorizedDepartment(
  dbParam: PrismaClient | null | undefined,
  code: string,
): Promise<boolean> {
  const normalized = String(code ?? "").trim().toUpperCase();
  if (!normalized) return false;
  try {
    const db = dbParam as PrismaClient | null;
    if (!db?.departmentRegistry) return CHARTER_COUNCIL_CODES.has(normalized);
    const row = await db.departmentRegistry.findUnique({ where: { code: normalized } });
    if (row) return row.authorizationStatus === CHARTER_AUTH_STATUS;
    return CHARTER_COUNCIL_CODES.has(normalized);
  } catch {
    // رجیستری در دسترس نیست — چرخه با دانهٔ کانونی ادامه می‌دهد (قانون ۱۸)
    return CHARTER_COUNCIL_CODES.has(normalized);
  }
}

/** متن راهنمای صادقانهٔ چارتر برای پیام‌های وضعیت دروازه‌ها (اقدام ۴) */
export function charterGateNote(): string {
  return `چارتر حاکمیتی ملکا (DIR-TRUST-CHARTER-001): مجوز بهره‌برداری دائمی و درون‌اکوسیستمی ثبت شد — همهٔ مسیرهای بدون-اعتبارنامه (کاتالوگ عمومی/سایت عمومی/آینه) تا آخر ادامه می‌یابند`;
}
