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
// فاز ۱ DIR-ETERNAL-RESILIENCE-PROTOCOL — کلیدهای دسترسی پایدار (x-api-key…)
import type { PersistentAccessKey } from "./headless-jahat";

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
  /**
   * فاز ۱ DIR-ETERNAL-RESILIENCE-PROTOCOL (Session Longevity Optimization):
   * کلیدهای دسترسی پایدار شکارشده از هدرهای احراز سرویس مبدا (x-api-key ·
   * x-site-token · توکن‌های بلندعمر) — در خزانه AES-256 ذخیره می‌شوند تا وابستگی
   * به انقضای توکن‌های کوتاه‌مدت کاربری به حداقل برسد.
   */
  persistentKeys?: PersistentAccessKey[];
  obtainedAt: number;
  /** مهلت سشن (epoch ms) — منقضی = تزریق بی‌اثر؛ بوت‌استرپ دوباره */
  expiresAt: number;
  /** منبع سشن */
  via: "owner-bootstrap" | "headless-login" | "rest-login";
}

/** بار مشترک خزانه — قالب پایه (v-غیرهمسازها جداگانه تعریف می‌شوند) */
interface VaultPayloadBase {
  cookies: MotherSessionCookie[];
  localStorage: Record<string, string>;
  token: string | null;
  persistentKeys?: PersistentAccessKey[];
}

/** قالب رمزنگاری‌شدهٔ بار خزانه (v1 — بدون کلیدهای پایدار) */
interface VaultPayloadV1 extends VaultPayloadBase {
  v: 1;
}

/** قالب رمزنگاری‌شدهٔ بار خزانه (v2 — فاز ۱: + persistentKeys) */
interface VaultPayloadV2 extends VaultPayloadBase {
  v: 2;
}

/** ادغام کلیدهای پایدار (قدیم خزانه ∪ تازه — کلید map = name@origin) */
function mergePersistentKeys(prev: PersistentAccessKey[] | undefined, next: PersistentAccessKey[] | undefined): PersistentAccessKey[] | undefined {
  if (!next || next.length === 0) return prev && prev.length > 0 ? prev : undefined;
  if (!prev || prev.length === 0) return next;
  const by = new Map(prev.map((k) => [`${k.name}@${k.origin}`, k]));
  for (const k of next) by.set(`${k.name}@${k.origin}`, k);
  return [...by.values()];
}

/** TTL پیش‌فرض سشن مادر (ms) — عین SESSION_TTL_MS موتور کشف؛ محافظتی */
const MOTHER_SESSION_TTL_MS = 50 * 60 * 1000;

/** انقضای JWT (epoch ms) — بدون اعتبارسنجی امضا؛ فقط برای تصمیم عمر/تمدید */
export function jwtExpMsOf(token: string | null | undefined): number | null {
  if (typeof token !== "string" || token === "") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8")) as { exp?: unknown };
    return typeof claims.exp === "number" ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** refreshToken سشن خزانه — localStorage یا کوکی (نام رسمی عین باندل پنل‌ها) */
export function vaultRefreshTokenOf(material: { localStorage?: Record<string, string> | null; cookies?: { name: string; value: string }[] | null }): string | null {
  const ls = material.localStorage?.refreshToken;
  if (typeof ls === "string" && ls.trim() !== "") return ls.trim();
  const ck = material.cookies?.find((c) => c.name === "refreshToken")?.value;
  if (typeof ck === "string" && ck.trim() !== "") return ck.trim();
  return null;
}

/**
 * افق مؤثر سشن خزانه (DIR-USER-SCOPE-EXTRACTION · گام اول — پایداری توکن‌ها):
 * عمر واقعی سشن = ادعای انقضای خود توکن‌ها (access/refresh از JWT)، نه قفل قدیمی
 * ردیف. شاهد زندهٔ ریشه: کلانشهر/رویال‌ملک ورودشان فقط {token, accessToken}
 * می‌دهد (بدون refreshToken)؛ قفل ۵۰دقیقه‌ایِ پیشین، توکنِ تا ۳ روز زنده را
 * «منقضی» جا می‌زد و کارتِ تنظیمات مالک را به چرخهٔ بی‌پایان اتصال مجدد
 * می‌انداخت. افق واقعی = بیشینهٔ انقضاهای قابل‌استخراج؛ توکن غیرJWT (v1 خام)
 * = افق ثبت ردیف معیار می‌ماند.
 */
export function vaultEffectiveHorizonMs(material: {
  token?: string | null;
  localStorage?: Record<string, string> | null;
  cookies?: { name: string; value: string }[] | null;
  expiresAt?: number;
}): number {
  const accessExp = jwtExpMsOf(material.token ?? null);
  const refresh = vaultRefreshTokenOf(material);
  const refreshExp = jwtExpMsOf(refresh);
  const claims = [accessExp, refreshExp].filter((v): v is number => v !== null);
  if (claims.length === 0) return material.expiresAt ?? 0;
  // بیشینهٔ ادعاهای زندهٔ JWT — هرچه دیرتر بمیرد، افق سشن است
  const maxClaim = Math.max(...claims);
  return Math.max(maxClaim, 0);
}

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
  // فاز ۱ — ادغام کلیدهای پایدار با پیشین خزانه: سشن تازه بدون کلید، کلیدهای
  // شکارشدهٔ قبلی را از خزانه محو نمی‌کند (میراث زنجیرهٔ کلیدهای پایدار).
  let prevKeys: PersistentAccessKey[] | undefined;
  try {
    const row = await db.departmentSession.findUnique({ where: { department: deptKey } });
    if (row?.payloadEnc) {
      const plain = decryptSecret(row.payloadEnc);
      if (plain) {
        const parsed = JSON.parse(plain) as VaultPayloadV1 | VaultPayloadV2;
        if (parsed && Array.isArray((parsed as VaultPayloadV2).persistentKeys)) {
          prevKeys = (parsed as VaultPayloadV2).persistentKeys;
        }
      }
    }
  } catch {
    /* خوانش پیشین بهترین-تلاش — ذخیره ادامه می‌کند */
  }
  const payload: VaultPayloadV2 = {
    v: 2,
    cookies: material.cookies,
    localStorage: material.localStorage,
    token: material.token,
    persistentKeys: mergePersistentKeys(prevKeys, material.persistentKeys),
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
    const payload = JSON.parse(plain) as VaultPayloadV1 | VaultPayloadV2;
    if (!payload || (payload.v !== 1 && payload.v !== 2) || !Array.isArray(payload.cookies) || typeof payload.localStorage !== "object") {
      return null;
    }
    const keys = payload.v === 2 && Array.isArray((payload as VaultPayloadV2).persistentKeys)
      ? (payload as VaultPayloadV2).persistentKeys
      : undefined;
    return {
      cookies: payload.cookies,
      localStorage: payload.localStorage ?? {},
      token: typeof payload.token === "string" && payload.token !== "" ? payload.token : null,
      persistentKeys: keys && keys.length > 0 ? keys : undefined,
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
