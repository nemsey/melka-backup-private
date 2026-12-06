/**
 * /api/v1/customer-log — نسخهٔ v1 (PN-012 · BLOCK 4 · بند ۴.۲)
 * آینهٔ سبک مسیر اصلی ‎/api/customer-log‎ — همهٔ handlerها و configها re-export می‌شوند.
 * صفر تغییر رفتار · تک‌منبع حقیقت در مسیر اصلی · مسیر قدیمی = alias زنده.
 * DIR-CUST-LOG-001 — ثبت ستون «ثبت» + دادهٔ کاشی هوشمند مدیریت مشتری.
 */
export * from "../../customer-log/route";
