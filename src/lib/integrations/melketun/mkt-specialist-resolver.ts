/**
 * mkt-specialist-resolver.ts — DIR-MKT-EXPERT-RESOLVE-001 · حل شناسهٔ vtiger کارشناس MKT
 * ---------------------------------------------------------------------------
 * مشکل (گزارش مالک): در فهرست‌های M1/M2 دپارتمان ملکتون، ستون «کارشناس» شناسهٔ
 * عددی (مثل 19x617) نشان می‌دهد، نه نام + موبایل.
 *
 * ریشه (شواهد زندهٔ بازیابی PN-059 + کانکتور):
 *   · سینک تاریخی (PN-047 v3) assignedUser خام CRM را با getUserFromVtigerId
 *     حل می‌کرد و نام حل‌شده در ستون‌ها می‌نشست (بکاپ: M1=۵۱۸۱ ردیف با نام واقعی).
 *   · کانکتور بازنویسی‌شدهٔ فعلی (DIR-MKT-EXPAND-002) این حل را گم کرد و
 *     assignedUser خام را عیناً در ownerName (M1) و actorName (M2) می‌نویسد؛
 *     با upsert، نام‌های حل‌شدهٔ قدیمی هم با شناسهٔ خام بازنویسی می‌شوند.
 *
 * درمان — بدون هیچ تماس شبکه‌ای، از دادهٔ موجود خود ملکا (سه لایهٔ محلی):
 *   ۱) پل M2: RequestRecord(melketun) — actorCode = 19xNNN و actorName حل‌شدهٔ
 *      تاریخی. این پل در فضای شناسهٔ vtiger «مأخذ» است (شاهد زنده: پوشش ۱۰۰٪
 *      نمونهٔ ۵۳ شناسهٔ متمایز از دادهٔ واقعی CRM).
 *   ۲) پل M4: رجیستری ExpertProfile(melketun) نام → موبایل (برای نمونه زیر نام).
 *   ۳) فیلتر «شناسهٔ خام هرگز نام نیست»: مقدار id-مانندِ حل‌نشده = null صادقانه
 *      → ستون «ثبت نشده در سامانه» می‌کشد (قانون ۱۶).
 *
 * هشدار مهم (شاهد زنده): فضای شناسهٔ /specialists با فضای شناسهٔ vtiger کاربران
 * «متفاوت» است (۰ تطابق · ۱۶ تعارض مستقیم در دادهٔ واقعی) — بنابراین شناسهٔ
 * specialists هرگز مبنای حل 19xNNN نیست؛ فقط پل M2 مبناست.
 *
 * صداقت (قانون ۱۶): مقدار حل‌نشده null می‌ماند؛ شناسهٔ خام در detailsJson/actorCode
 * محفوظ می‌ماند (زنجیرهٔ شواهد کامل).
 */

import type { PrismaClient } from "@prisma/client";
import { db as defaultDb } from "@/lib/db";
// برگِ خالص — بدون واردات از کانکتور (چرخهٔ واردات ممنوع): مقدار tenant عین رجیستری یگانه
import { TENANT_DB_VALUES } from "@/lib/tenants";

/** آیا مقدار، شناسهٔ خام vtiger است؟ (19x617 · 617 — نه نام انسانی) */
export function isVtigerUserId(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const s = raw.trim();
  if (s === "") return false;
  return /^\d+x\d+$/.test(s) || /^\d{1,6}$/.test(s);
}

/** سطر خام پل M2 — (actorCode, actorName) از RequestRecord ملکتون */
export interface MktBridgeSourceRow {
  actorCode: string | null;
  actorName: string | null;
}

/** پل حل شناسه — کلید: شناسهٔ خام vtiger (trim‌شده) → مقدار: نام واقعی کارشناس */
export type MktSpecialistBridge = Map<string, string>;

/**
 * ساخت پل از سطرهای خام — خالص و تست‌پذیر.
 * فقط سطرهایی پل می‌شوند که actorCode شناسهٔ vtiger است و actorName نام واقعی است
 * (نه شناسه — ردیف‌های بازگشتهٔ کانکتور را که actorName == actorCode دارند حذف می‌کند).
 */
export function buildMktSpecialistBridgeFromRows(rows: MktBridgeSourceRow[]): MktSpecialistBridge {
  const bridge: MktSpecialistBridge = new Map();
  for (const r of rows) {
    const code = r.actorCode?.trim();
    const name = r.actorName?.trim();
    if (!code || !name) continue;
    if (!isVtigerUserId(code)) continue;
    if (isVtigerUserId(name)) continue; // ردیف حل‌نشده — خودشناسه، پل نمی‌سازد
    if (name === "هماهنگ‌سازی MKT") continue; // مقدار جانشین کانکتور، نام نیست
    if (!bridge.has(code)) bridge.set(code, name);
  }
  return bridge;
}

/** کش ۶۰ثانیه‌ای پل (عین الگوی kpi-cache — پرس‌وجوی سبک، تازگی پنجره‌ای) */
const BRIDGE_TTL_MS = 60_000;
let bridgeCache: { at: number; value: MktSpecialistBridge } | null = null;

/** ساخت پل از دیتابیس محلی ملکا — بدون هیچ تماس شبکه (لایهٔ ۱: پل M2) */
export async function buildMktSpecialistBridge(dbParam: PrismaClient | null = null): Promise<MktSpecialistBridge> {
  if (bridgeCache && Date.now() - bridgeCache.at < BRIDGE_TTL_MS) return bridgeCache.value;
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const rows = await db.requestRecord.findMany({
    where: { tenantId: TENANT_DB_VALUES.melketun },
    select: { actorCode: true, actorName: true },
  });
  const value = buildMktSpecialistBridgeFromRows(rows);
  bridgeCache = { at: Date.now(), value };
  return value;
}

/**
 * حل نام کارشناس — خالص:
 *   · مقدار تهی → null
 *   · شناسهٔ vtiger + در پل → نام واقعی
 *   · شناسهٔ vtiger + حل‌نشده → null (صداقت — «ثبت نشده در سامانه»، نه عدد خام)
 *   · نام واقعی (نه شناسه) → عیناً برمی‌گردد (بدون تغییر)
 */
export function resolveMktSpecialistName(bridge: MktSpecialistBridge | null | undefined, raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (s === "") return null;
  if (!isVtigerUserId(s)) return s; // نام واقعی است — دست‌نخورده
  if (!bridge) return null;
  return bridge.get(s) ?? null;
}
