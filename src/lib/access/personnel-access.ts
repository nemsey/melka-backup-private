/**
 * personnel-access.ts — PN-008 BLOCK 7: مدیریت دسترسی کدپرسنلی‌ها به داشبورد
 * ---------------------------------------------------------------------------
 * سه سطح (دستور مالک ۱۴۰۵/۰۷/۱۶):
 *   full    = همهٔ کاشی‌های داشبورد
 *   limited = فقط کاشی‌های انتخابی (allowedTiles)
 *   none    = هیچ کاشی‌ای
 *
 * قانون ترکیب با OWNER (قانون هویت دوگانهٔ مالک):
 *   · نقش OWNER (از کد مستر یا کدپرسنلی مالک) → همیشه full — بدون استثنا؛
 *     حتی اگر رکورد PersonnelAccess برای همان کد ثبت شده باشد.
 *   · CONSULTANT → طبق رکورد؛ بدون رکورد = none (امنیت پیش‌فرض).
 */

import { db } from "@/lib/db";
import { ownerPersonnelCodesFromEnv, isOwnerPersonnelCode } from "./owner-codes";

export { isOwnerPersonnelCode };

/** کاشی‌های قابل مدیریت — تنظیمات همیشه در دسترس استثنا شده است */
export const MANAGEABLE_TILES: Array<{ id: string; title: string }> = [
  // DIR-FF-TILE-003 (دستور مالک ۱۴۰۵/۰۸/۳۰): هشت کاشی هوم — فایل‌یابی بازسازی شد،
  // مغز ملکا در تنظیمات ادغام و کاشی مستقلش حذف شد (تغییرات فقط-مالک است)
  // DIR-TILES-PURGE-CUST-001: کاشی «مدیریت مشتری» حذف شد ← DIR-CUSTOMERS-TILE-001
  // (احیا — دستور مالک ۲۰۲۶-۱۲-۲۹): کاشی «مشتریان» با طراحی تازه بازگشت
  { id: "file-finder", title: "فایل یابی" },
  { id: "arm-listings", title: "آگهی" },
  { id: "arm-requests", title: "درخواست" },
  { id: "customers", title: "مشتریان (پیگیری)" },
  { id: "transactions-contracts", title: "معاملات" },
  { id: "experts", title: "کارشناسان" },
  // DIR-TILES-DELETE-001 (دستور مالک — «تغییرات در کاشی‌ها/گام اول): «تطبیق» حذف شد
];

export type AccessLevel = "full" | "limited" | "none";

export interface PersonnelAccessRecord {
  personnelCode: string;
  level: AccessLevel;
  allowedTiles: string[];
  grantedAt: string;
  grantedBy: string;
  notes: string | null;
}

function parseTiles(json: string | null): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** کدهای پرسنلی مالک — از env (OWNER_PERSONNEL_CODES با کاما) */
export function getOwnerPersonnelCodes(): string[] {
  return ownerPersonnelCodesFromEnv();
}

/** فهرست همهٔ رکوردها (برای UI تنظیمات) */
export async function listPersonnelAccess(): Promise<PersonnelAccessRecord[]> {
  const rows = await db.personnelAccess.findMany({ orderBy: { personnelCode: "asc" } });
  return rows.map((r) => ({
    personnelCode: r.personnelCode,
    level: r.level as AccessLevel,
    allowedTiles: parseTiles(r.allowedTiles),
    grantedAt: r.grantedAt.toISOString(),
    grantedBy: r.grantedBy,
    notes: r.notes,
  }));
}

/** ثبت/ویرایش دسترسی یک کد */
export async function upsertPersonnelAccess(input: {
  personnelCode: string;
  level: AccessLevel;
  allowedTiles?: string[];
  grantedBy: string;
  notes?: string | null;
}): Promise<PersonnelAccessRecord> {
  const code = input.personnelCode.trim();
  const tiles = (input.allowedTiles ?? []).filter((t) => MANAGEABLE_TILES.some((m) => m.id === t));
  const data = {
    personnelCode: code,
    level: input.level,
    allowedTiles: input.level === "limited" ? JSON.stringify([...new Set(tiles)]) : null,
    grantedBy: input.grantedBy,
    notes: input.notes ?? null,
    updatedAt: new Date(),
  };
  const row = await db.personnelAccess.upsert({
    where: { personnelCode: code },
    create: { ...data, grantedAt: new Date() },
    update: { level: data.level, allowedTiles: data.allowedTiles, grantedBy: data.grantedBy, notes: data.notes, updatedAt: data.updatedAt },
  });
  return {
    personnelCode: row.personnelCode,
    level: row.level as AccessLevel,
    allowedTiles: parseTiles(row.allowedTiles),
    grantedAt: row.grantedAt.toISOString(),
    grantedBy: row.grantedBy,
    notes: row.notes,
  };
}

/** حذف رکورد */
export async function deletePersonnelAccess(personnelCode: string): Promise<boolean> {
  const r = await db.personnelAccess.deleteMany({ where: { personnelCode } });
  return r.count > 0;
}

/**
 * کاشی‌های مجاز یک کاربر — تک‌نقطهٔ تصمیم (بند ۷.۴ + PN-016):
 *   OWNER → همهٔ کاشی‌ها (بی‌محدودیت، بدون استثنا)
 *   ── PN-016 (سلسله‌مراتب جدید؛ اولویت با رجیستری User) ──
 *   User موجود + فعال + نقش OWNER → همه
 *   User موجود + فعال + GUEST → [] («فقط خانه» — بند ۵.۲.۲)
 *   User موجود + فعال + سایر نقش‌ها → کاشی‌های دارای canRead در UserPermission
 *   User غیرفعال → [] (دفاع عمقی؛ ورود همان‌جا رد می‌شود)
 *   ── مسیر قدیمی (سازگاری) ──
 *   بدون رکورد User → PersonnelAccess (full/limited/none) — بدون رکورد = none
 */
export async function resolveAllowedTiles(role: "OWNER" | "CONSULTANT", personnelCode: string): Promise<{ level: AccessLevel; tiles: string[] }> {
  if (role === "OWNER") return { level: "full", tiles: MANAGEABLE_TILES.map((t) => t.id) };

  // PN-016 — رجیستری کاربران (منبع جدید حقیقت؛ PersonnelAccess فقط fallback)
  try {
    const { db } = await import("@/lib/db");
    const user = await db.user.findUnique({ where: { personnelCode } }).catch(() => null);
    if (user) {
      if (!user.isActive) return { level: "none", tiles: [] };
      if (user.role === "OWNER") return { level: "full", tiles: MANAGEABLE_TILES.map((t) => t.id) };
      if (user.role === "GUEST") return { level: "none", tiles: [] }; // «فقط خانه»
      const perms = await db.userPermission.findMany({ where: { userId: user.id } });
      const tiles = MANAGEABLE_TILES.map((t) => t.id).filter((id) => perms.some((p) => p.tileId === id && p.canRead));
      const level: AccessLevel = tiles.length === 0 ? "none" : tiles.length === MANAGEABLE_TILES.length ? "full" : "limited";
      return { level, tiles };
    }
  } catch {
    // DB در دسترس نیست → افت به مسیر قدیمی (رفتار PN-008 دست‌نخورده)
  }

  const row = await db.personnelAccess.findUnique({ where: { personnelCode } }).catch(() => null);
  if (!row) return { level: "none", tiles: [] };
  const lvl = row.level as AccessLevel;
  if (lvl === "full") return { level: "full", tiles: MANAGEABLE_TILES.map((t) => t.id) };
  if (lvl === "limited") return { level: "limited", tiles: parseTiles(row.allowedTiles) };
  return { level: "none", tiles: [] };
}

/** آیا کاربر به کاشی مشخصی دسترسی دارد؟ */
export async function hasTileAccess(role: "OWNER" | "CONSULTANT", personnelCode: string, tileId: string): Promise<boolean> {
  const { tiles } = await resolveAllowedTiles(role, personnelCode);
  return tiles.includes(tileId);
}

/** گارد کاشی — برای روت‌های دادهٔ کاشی‌ها (بند ۷.۴): تهی = مجاز؛ MelkApiError = رد */
export async function requireTileAccessFor(
  ctx: { role: "OWNER" | "CONSULTANT"; personnelCode: string },
  tileId: string
): Promise<import("@/lib/melk-api/types").MelkApiError | null> {
  // شناسهٔ خارج از سطح مدیریت دسترسی (agentهای legacy مانند «transactions») → مجاز؛
  // سیستم دسترسی فقط ده کاشی داشبورد را می‌گرداند.
  if (!MANAGEABLE_TILES.some((t) => t.id === tileId)) return null;
  const allowed = await hasTileAccess(ctx.role, ctx.personnelCode, tileId);
  if (allowed) return null;
  return new (await import("@/lib/melk-api/types")).MelkApiError(
    "FORBIDDEN",
    "دسترسی به این بخش داشبورد برای کد پرسنلی شما فعال نیست.",
    403,
    false
  );
}
