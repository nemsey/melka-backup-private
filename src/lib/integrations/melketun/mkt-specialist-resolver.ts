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
// DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک) — رجیستری شعب MKT (نام آژانس ≠ نام کارشناس)
import { isMktBranch } from "@/lib/branches";

/** آیا مقدار، شناسهٔ خام vtiger است؟ (19x617 · 617 — نه نام انسانی) */
export function isVtigerUserId(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const s = raw.trim();
  if (s === "") return false;
  return /^\d+x\d+$/.test(s) || /^\d{1,6}$/.test(s);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک ۱۴۰۵/۱۰/۰۱) — مقادیر غیر-انسانی
 * ---------------------------------------------------------------------------
 * شواهد زندهٔ DB (مالک: «نام شعبه به‌جای نام و موبایل کارشناس درج شده»):
 *   · M1 ownerName = نام آژانس (آسمان تبریز ×۲۱۶۴ · رضانژاد تبریز ×۸۵۴ · 17 شهریور ×۱)
 *   · M2 actorName = «شعبه ×…» ×۱۹ · حساب سیستمی (کنترل کیفیت داده ×۱۱۰۶ · مدیر CRM ×۳۳۸)
 *     · نام آژانس ×۵۶
 * این‌ها هرگز «کارشناس» نیستند — ستون کارشناس فقط نام انسانی + موبایل می‌پذیرد.
 * ═══════════════════════════════════════════════════════════════════════════ */

/** حساب‌های سیستمی CRM ملکتون — نام انسانی نیستند (شاهد زندهٔ توزیع actorName) */
export const MKT_SYSTEM_ACTORS: readonly string[] = [
  "کنترل کیفیت داده",
  "مدیر CRM",
  "هماهنگ‌سازی MKT",
] as const;

/** آیا مقدار، نام آژانس/شعبهٔ MKT است (نه نام کارشناس)؟ — «شعبه ×…» + رجیستری شعب */
export function isMktAgencyActor(raw: string | null | undefined): boolean {
  const s = (raw ?? "").trim();
  if (!s) return false;
  if (s.startsWith("شعبه")) return true; // «شعبه رضانژاد» — حساب شعبه‌ای CRM
  return isMktBranch(s) || (s === "17 شهریور تبریز");
}

/** آیا مقدار هرگز نام کارشناس نیست؟ (شناسهٔ خام · آژانس/شعبه · حساب سیستمی) */
export function isMktNonPersonActor(raw: string | null | undefined): boolean {
  return isVtigerUserId(raw) || isMktAgencyActor(raw) || MKT_SYSTEM_ACTORS.includes((raw ?? "").trim() as never);
}

/** استخراج شناسهٔ خام «کارشناس مسئول» از detailsJson آگهی M1 ملکتون
 *  (قالب ردیف‌ها: [{label:"کارشناس مسئول", value:"19x617"}, …] — زنجیرهٔ شواهد) */
export function parseMktSpecialistIdFromDetailsJson(detailsJson: string | null | undefined): string | null {
  if (!detailsJson) return null;
  try {
    const parsed = JSON.parse(detailsJson) as unknown;
    if (!Array.isArray(parsed)) return null;
    for (const d of parsed) {
      if (d && typeof d === "object" && (d as { label?: unknown }).label === "کارشناس مسئول") {
        const v = String((d as { value?: unknown }).value ?? "").trim();
        return v || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** استخراج شناسهٔ خام assignedUser از inputsJson درخواست M2 ملکتون
 *  (قالب: {"assignedUser":"19x617", …} — دادهٔ خام CRM) */
export function parseMktAssignedUserFromInputsJson(inputsJson: string | null | undefined): string | null {
  if (!inputsJson) return null;
  try {
    const parsed = JSON.parse(inputsJson) as { assignedUser?: unknown };
    const v = String(parsed?.assignedUser ?? "").trim();
    return v || null;
  } catch {
    return null;
  }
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
    if (MKT_SYSTEM_ACTORS.includes(name as never)) continue; // حساب سیستمی، نام نیست
    if (isMktAgencyActor(name)) continue; // نام آژانس/شعبه، نام کارشناس نیست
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
 * DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک):
 *   · مقدار غیر-انسانی (آژانس/شعبه/سیستمی) هرگز نام نیست → حل از fallbackId،
 *     وگرنه null («ثبت نشده در سامانه») — پیش از این نام آژانس (مثل «رضانژاد
 *     تبریز» در ME۸۳۲۹) عین ستون «کارشناس» می‌نشست.
 * @param fallbackId شناسهٔ خام vtiger زیرین (detailsJson «کارشناس مسئول» M1 ·
 *        inputsJson.assignedUser M2) — فقط وقتی مقدار اصلی غیر-انسانی است آزموده می‌شود.
 */
export function resolveMktSpecialistName(
  bridge: MktSpecialistBridge | null | undefined,
  raw: string | null | undefined,
  fallbackId?: string | null,
): string | null {
  if (!raw) return resolveViaBridge(bridge, fallbackId);
  const s = raw.trim();
  if (s === "") return resolveViaBridge(bridge, fallbackId);
  if (isVtigerUserId(s)) return bridge?.get(s) ?? resolveViaBridge(bridge, fallbackId);
  if (isMktAgencyActor(s) || MKT_SYSTEM_ACTORS.includes(s as never)) {
    return resolveViaBridge(bridge, fallbackId);
  }
  return s; // نام واقعی است — دست‌نخورده
}

/** حل از شناسهٔ جایگزین — فقط مقدار انسانیِ پذیرفتنی برمی‌گرداند */
function resolveViaBridge(bridge: MktSpecialistBridge | null | undefined, id?: string | null): string | null {
  const s = (id ?? "").trim();
  if (!s || !bridge || !isVtigerUserId(s)) return null;
  return bridge.get(s) ?? null;
}
