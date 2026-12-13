/**
 * خزانه سشن مادر (The Session Vault) — DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (ثانیاً · حکم شورا ۱۴۰۵/۱۰/۰۳)
 * ---------------------------------------------------------------------------
 * «در همان خزانه رمزنگاری‌شده AES-256 ملکا، به جای ذخیره رمز عبور، سشن‌های مرورگر
 * (Cookies & LocalStorage) مالک را برای تمام دپارتمان‌ها ذخیره کن.»
 *
 * معماری «ارکستراتور سشن حاکمیتی» (Sovereign Session Orchestrator):
 *   · ملکا = کشتی مادر (Mothership) اکوسیستم ایران (Iran Real Estate OS)
 *   · مالک = فرمانده اکوسیستم (صاحب امتیاز) — هرگز درگیر فرم/رمز/توکن نمی‌شود
 *   · سشن مادر هر دپارتمان (کلانشهر · رویال‌ملک · آذرملک و دپارتمان‌های آینده) اینجا
 *     ذخیره می‌شود و موتور headless-jahat آن را «مستقیماً به Context مرورگر تزریق» می‌کند
 *     (Mother Session Injection) — بدون تایپ کردن هیچ رمزی.
 *   · بوت‌استرپ: نخستین سشن یک‌بار در پس‌زمینه گرفته می‌شود (ورود مرورگری خودکار با
 *     اعتبارنامهٔ امن خزانهٔ env — مجوزِ یک‌بارِ مالک) و از آن پس چرخه Worker فقط
 *     «خزانه را می‌گشاید و سشن را تزریق می‌کند» — صفر فرم، صفر تایپ رمز.
 *
 * رمزنگاری: AES-256-GCM عین زیرساخت خزانهٔ ملکا (encryptSecret/decryptSecret با
 * MELK_TOKEN_KEY — همان الگوی Session.armTokenEnc). کلید نباشد = خزانه صادقانه
 * بسته می‌ماند (null/false — هیچ متن ساده‌ای ذخیره نمی‌شود؛ قانون راز-در-گیت-ممنوع).
 *
 * صداقت (قانون ۱۶): سشن منقضی/ردشده = پاک‌سازی خودکار خزانه + بازگشت به مسیر
 * بوت‌استرپ؛ هیچ سشن جعلی ساخته نمی‌شود (کد مدیر ملکا سشن دپارتمان نیست).
 */

import type { PrismaClient } from "@prisma/client";
import { encryptSecret, decryptSecret } from "@/lib/auth/crypto";
import { db as defaultDb } from "@/lib/db";

/** کوکی سشن مادر — شکل Playwright (برای تزریق مستقیم به Context) */
export interface MotherSessionCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  /** واحد عین Playwright: ثانیهٔ Unix epoch؛ کوکی نشستی (منقضی‌نشده) = -1 */
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite?: "Strict" | "Lax" | "None" | string;
}

/** سشن مادر یک دپارتمان — مادهٔ خام تزریق به مرورگر */
export interface MotherSessionMaterial {
  /** کوکی‌های مرورگر مالک (عین context.cookies() پنل دپارتمان) */
  cookies: MotherSessionCookie[];
  /** localStorage پنل (توکن‌ها/کلیدهای نشست) */
  localStorage: Record<string, string>;
  /** توکن استخراج‌شده (JWT v2 / خام v1) — برای مسیر REST؛ کوکی‌نشست‌محور ممکن null */
  token: string | null;
  obtainedAt: number;
  /** مهلت سشن (epoch ms) — منقضی = تزریق بی‌اثر؛ بوت‌استرپ دوباره */
  expiresAt: number;
  /** منبع سشن */
  via: "owner-bootstrap" | "headless-login" | "rest-login";
}

/** قالب رمزنگاری‌شدهٔ بار خزانه (v1) */
interface VaultPayloadV1 {
  v: 1;
  cookies: MotherSessionCookie[];
  localStorage: Record<string, string>;
  token: string | null;
}

/** TTL پیش‌فرض سشن مادر (ms) — عین SESSION_TTL_MS موتور کشف؛ محافظتی */
const MOTHER_SESSION_TTL_MS = 50 * 60 * 1000;

/** ساخت سشن مادر تازه از مواد خام (TTL پیش‌فرض) */
export function newMotherSessionMaterial(
  partial: Pick<MotherSessionMaterial, "cookies" | "localStorage" | "token" | "via">,
  opts: { ttlMs?: number } = {},
): MotherSessionMaterial {
  const now = Date.now();
  return {
    ...partial,
    obtainedAt: now,
    expiresAt: now + (opts.ttlMs ?? MOTHER_SESSION_TTL_MS),
  };
}

/**
 * ذخیره سشن مادر در خزانه (upsert) — رمزنگاری AES-256-GCM با کلید خزانهٔ ملکا.
 * صادقانه false برمی‌گرداند اگر کلید خزانه (MELK_TOKEN_KEY) تعریف نشده باشد —
 * در آن حالت هیچ متن ساده‌ای نوشته نمی‌شود.
 */
export async function storeMotherSession(
  dbParam: PrismaClient | null,
  deptKey: string,
  material: MotherSessionMaterial,
): Promise<boolean> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const payload: VaultPayloadV1 = {
    v: 1,
    cookies: material.cookies,
    localStorage: material.localStorage,
    token: material.token,
  };
  const enc = encryptSecret(JSON.stringify(payload));
  if (!enc) return false;
  try {
    await db.departmentSession.upsert({
      where: { department: deptKey },
      create: {
        department: deptKey,
        payloadEnc: enc,
        via: material.via,
        obtainedAt: new Date(material.obtainedAt),
        expiresAt: new Date(material.expiresAt),
      },
      update: {
        payloadEnc: enc,
        via: material.via,
        obtainedAt: new Date(material.obtainedAt),
        expiresAt: new Date(material.expiresAt),
      },
    });
    return true;
  } catch {
    // خزانه در دسترس نیست (DB) — صادقانه رد؛ Worker متوقف نمی‌شود (قانون ۱۸)
    return false;
  }
}

/** خواندن سشن مادر — غایب/منقضی/مخدوش/بی‌کلید = null صادقانه */
export async function readMotherSession(dbParam: PrismaClient | null, deptKey: string): Promise<MotherSessionMaterial | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: deptKey } });
    if (!row) return null;
    const plain = decryptSecret(row.payloadEnc);
    if (!plain) return null; // مخدوش یا کلید خزانه غایب — سشن معتبر نیست
    const payload = JSON.parse(plain) as VaultPayloadV1;
    if (!payload || payload.v !== 1 || !Array.isArray(payload.cookies) || typeof payload.localStorage !== "object") {
      return null;
    }
    return {
      cookies: payload.cookies,
      localStorage: payload.localStorage ?? {},
      token: typeof payload.token === "string" && payload.token !== "" ? payload.token : null,
      obtainedAt: row.obtainedAt.getTime(),
      expiresAt: row.expiresAt.getTime(),
      via: (["owner-bootstrap", "headless-login", "rest-login"] as const).includes(row.via as never)
        ? (row.via as MotherSessionMaterial["via"])
        : "owner-bootstrap",
    };
  } catch {
    return null;
  }
}

/** حذف سشن مادر (منقضی/ردشده — صداقت: خزانه کهنه را نگه نمی‌داریم) */
export async function clearMotherSession(dbParam: PrismaClient | null, deptKey: string): Promise<void> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    await db.departmentSession.deleteMany({ where: { department: deptKey } });
  } catch {
    // بی‌صدا — خزانه در دسترس نیست؛ چرخه متوقف نمی‌شود (قانون ۱۸)
  }
}

/** نمای وضعیت خزانه سشن مادر — برای کارت وضعیت (بدون هیچ فرم؛ فقط شفافیت) */
export interface MotherSessionStatusView {
  key: string;
  present: boolean;
  active: boolean;
  via: string | null;
  obtainedAt: string | null;
  expiresAt: string | null;
}

/** وضعیت خزانهٔ چند دپارتمان — سطرهای خزانه مستقیم از DB (بدون رمزگشایی بار) */
export async function readMotherSessionStatus(
  dbParam: PrismaClient | null,
  keys: readonly string[],
): Promise<MotherSessionStatusView[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  let rows: Array<{ department: string; via: string; obtainedAt: Date; expiresAt: Date }> = [];
  try {
    rows = (await db.departmentSession.findMany({
      where: { department: { in: keys as string[] } },
      select: { department: true, via: true, obtainedAt: true, expiresAt: true },
    })) as typeof rows;
  } catch {
    rows = [];
  }
  const by = new Map(rows.map((r) => [r.department, r]));
  const now = Date.now();
  return keys.map((key) => {
    const r = by.get(key);
    return {
      key,
      present: Boolean(r),
      active: Boolean(r && r.expiresAt.getTime() > now),
      via: r?.via ?? null,
      obtainedAt: r?.obtainedAt?.toISOString() ?? null,
      expiresAt: r?.expiresAt?.toISOString() ?? null,
    };
  });
}
