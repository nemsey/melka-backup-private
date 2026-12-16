/**
 * tabriz-node.ts — گرهٔ «ملک تبریز» در ارکستراتور سشن مادر
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (حکم شورا — دستور اول + دستور سوم)
 * ---------------------------------------------------------------------------
 * «تا دیروز، ملک تبریز (ARM) با کدهای اختصاصی و APIهای خاص خودش سینک می‌شد.
 *   از امروز، ملک تبریز هم یکی از گره‌های (Nodes) این ارکستراتور است.»
 *
 *   دستور اول/۱: «در خزانه DepartmentSession، سشن (کوکی‌ها و LocalStorage)
 *                 مربوط به دامنه‌های melketabriz.ir را ذخیره کن.»
 *   دستور اول/۲: «موتور headless-jahat.ts را طوری تنظیم کن که بتواند سشنِ ملک
 *                 تبریز را هم با همان مکانیزم (Context Injection) تزریق کند.»
 *   دستور سوم:  «Worker را اجرا کن تا سشن ملک تبریز را واکشی کند؛ داده‌های
 *                 مالکین و متقاضیان ARM/PM را استخراج و در M1/M2 ثبت کن.»
 *
 * معماری گره (عین چرخهٔ دپارتمان‌های جهات — سه مسیر):
 *   الف) واکشی سشن مادر (Bootstrap): توکن ARM از زنجیرهٔ مالک (نشست‌های زنده +
 *       خزانهٔ ArmConnection + زنجیرهٔ تمدید refreshToken) واکشی می‌شود و به شکل
 *       MotherSessionMaterial (localStorage + کوکی + توکن) در خزانهٔ سشن مادر
 *       (DepartmentSession · department='tabriz') ذخیره می‌گردد — سشنی که مالک
 *       یک‌بار در پس‌زمینه مجاز کرده است (ورود OTP تاریخی + تمدید خودکار).
 *   ب) تزریق سشن مادر (Context Injection): موتور headless-jahat سشن خزانه را
 *       مستقیماً به Context مرورگر در arm.melketabriz.ir تزریق می‌کند و پاسخ‌های
 *       داخلی شبکه (properties/owner · requests) را شکار می‌کند (Network
 *       Interception) — سشن تازه (چرخش کوکی/localStorage) به خزانه برمی‌گردد.
 *   ج) شکار دادهٔ مالکین/متقاضیان (REST با توکن سشن مادر): غنی‌سازی محدودِ
 *       ردیف‌های در انتظار M1 (مالک آگهی — properties/owner) و M2 (متقاضی —
 *       requests/applicant) + رجیستری پرسنل PM (موبایل کارشناسان — realtors/list)
 *       — همان موتورهای p6510/P6512 با برچسب دپارتمان ملک تبریز.
 *
 * صداقت (قانون ۱۶): غیبت توکن = auth_required صادقانه (هیچ سشن جعلی ساخته
 * نمی‌شود — کد مدیر ملکا سشن ARM نیست)؛ سشن ردشده = پاک‌سازی خزانه + بوت‌استرپ
 * دوباره در چرخهٔ بعد؛ شکست هر مسیر چرخه را نمی‌شکند (قانون ۱۸).
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { mergeNonNullUpdate } from "@/core/repositories/prisma/base";
import { db as defaultDb } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import { resolveBestArmToken } from "@/lib/melk-api/arm-token-resolver";
import { armTokenExpiresAtMs } from "@/lib/auth/arm-token-exp";
import { storeMotherSession, readMotherSession, clearMotherSession, type MotherSessionMaterial } from "./session-vault";
import { MTB_HEADLESS_TARGET, ORIGIN_URL_TAG, jahatHeadlessWithMotherSession, type HeadlessCapture } from "./headless-jahat";
import { extractPersonInfo } from "@/lib/melk-api/adapters";
import { normalizeIranMobile, type DiscoveryStageStats } from "./owner-discovery";

/** کلید خزانه سشن مادر برای گرهٔ ملک تبریز (رکورد DepartmentSession) */
export const TABRIZ_NODE_KEY = "tabriz";

/** شناسهٔ SyncJobState کشف گرهٔ ملک تبریز — همان الگوی dept-disc-<key> جهات */
export function tabrizDiscoveryJobId(): string {
  return `dept-disc-${TABRIZ_NODE_KEY}`;
}

/** TTL محافظتی سشن مادر وقتی exp توکن ناخواناست (عین موتور جهات) */
const FALLBACK_SESSION_TTL_MS = 50 * 60 * 1000;

/** سقف غنی‌سازی REST هر چرخه (ردیف‌های «در انتظار» — idempotent) */
const REST_ENRICH_MAX_ROWS = 60;

/* ═══════════════════ ۱) واکشی سشن مادر ملک تبریز (Bootstrap) ═══════════════════ */

/** توکن PM از صندوقچهٔ اتصال ماندگار (تک‌رکورد) — رمزگشایی دفاعی */
async function readPmToken(db: PrismaClient): Promise<string | null> {
  try {
    const row = await db.pmConnection.findFirst({ where: { tokenEnc: { not: null } } });
    if (!row?.tokenEnc) return null;
    const token = decryptSecret(row.tokenEnc);
    return token && token.trim() !== "" ? token.trim() : null;
  } catch {
    return null;
  }
}

/**
 * تمدید توکن ARM از زنجیرهٔ «اتصال ماندگار» خزانه (refreshToken) —
 * فقط وقتی تلاش می‌شود که توکن زنده‌ای در دسترس نباشد؛ توکن تازه هم‌زمان در
 * خزانه (ownerKey='master') شفاء می‌یابد تا زنجیره پس از این هم زنده بماند.
 * فاز ۲ DIR-ETERNAL-RESILIENCE-PROTOCOL: از چرخهٔ تمدید خودکار سشن نیز صدا
 * زده می‌شود (هر ۴ ساعت — درخواست به سرویس تمدید مبدأ، بی‌صدا در پس‌زمینه).
 *
 * DIR-ARM-CHAIN-V2 (۲۰۲۶-۱۲-۱۶ · ریشه‌یابی «خطا · چرخهٔ خودکار»):
 *   ۱) چرخش-امن (Rotation-Safe): اگر مبدأ در پاسخ تمدید refreshToken تازه‌ای
 *      برگرداند، هر دو توکن در خزانه ذخیره می‌شوند (قبلاً فقط accessToken
 *      نوشته می‌شد و refreshToken چرخیده گم می‌شد — ریشهٔ مرگ‌های زنجینهٔ
 *      PN-081/082/085: توکن تازه در دست، زنجیرهٔ تمدید در مبدأ باطل).
 *   ۲) تشخیص مرگ زنجیره (Chain-Death): رد شدن قطعی مبدأ (400 عدم احراز هویت)
 *      یعنی مبدأ این refreshToken را دیگر نمی‌شناسد — وضعیت خزانه
 *      'auth_required' + مهر زمانی ثبت می‌شود تا (الف) پیام صادقانه و
 *      اقدام‌پذیر به UI برسد، (ب) تا پایان Cooldown تلاش‌های بعدی زودهنگام
 *      متوقف بمانند (پیش از این ۵۷ فراخوانی مرده در ۲۴ ساعت — کوبیدن درِ
 *      مبدأِ ری‌ست‌شده بی‌فایده و بی‌ادب است).
 *   ۳) بازیابی خودکار: نخستین ورود موفق مالک (OTP → persistArmTokensToVault)
 *      وضعیت را به 'connected' بازمی‌گرداند و Cooldown برداشته می‌شود.
 */

/** خروجی تمدید — refreshToken تازه هم برمی‌گردد تا فراخواننده بتواند زنجیره را کامل ذخیره کند */
export interface ArmRefreshOutcome {
  accessToken: string;
  /** refreshToken چرخیده (اگر مبدأ برگرداند) — همان ورودی اگر چرخشی نبود */
  refreshToken: string | null;
}

/** آیا خطای تمدید «مرگ زنجیره» است؟ (رد قطعی مبدأ — نه شبکه/موقت) */
function isChainDeathError(err: unknown): boolean {
  const e = err as { code?: string; message?: string; httpStatus?: number };
  if (!e) return false;
  // 400 InvalidDataError «عدم احراز هویت» — فروشگاه نشست مبدأ توکن را نمی‌شناسد
  if (e.httpStatus === 400) return true;
  const code = String(e.code ?? "");
  const msg = String(e.message ?? "");
  return code === "OTP_INVALID" || code === "UNAUTHORIZED" || msg.includes("عدم احراز هویت");
}

/** وضعیت زنجیرهٔ تمدید ARM — صداقت کامل برای گزارش/UI/چرخه‌ها */
export interface ArmChainState {
  /** connected = زنجیره زنده · auth_required = مبدأ رد کرده، نیازمند ورود مالک */
  status: string | null;
  lastError: string | null;
  /** مهر زمانی آخرین رد قطعی مبدأ (مرگ زنجیره) — null یعنی ثبت نشده */
  chainDeadAt: Date | null;
  /** توکن دسترسی فعلی خزانه (فقط ادعای exp خوانده می‌شود — هرگز کل توکن) */
  accessTokenExpMs: number | null;
  refreshTokenExpMs: number | null;
}

/** خواندن وضعیت زنجیرهٔ ARM (master) — بدون افشای توکن */
export async function readArmChainState(db: PrismaClient): Promise<ArmChainState> {
  const empty: ArmChainState = { status: null, lastError: null, chainDeadAt: null, accessTokenExpMs: null, refreshTokenExpMs: null };
  try {
    let row = await db.armConnection.findFirst({ where: { ownerKey: "master" } }).catch(() => null);
    if (!row) row = await db.armConnection.findFirst({ where: { refreshTokenEnc: { not: null } }, orderBy: { updatedAt: "desc" } }).catch(() => null);
    if (!row) return empty;
    const at = row.tokenEnc ? decryptSecret(row.tokenEnc) : null;
    const rt = row.refreshTokenEnc ? decryptSecret(row.refreshTokenEnc) : null;
    return {
      status: row.status,
      lastError: row.lastError,
      chainDeadAt: row.lastError && row.status === "auth_required" ? row.updatedAt : null,
      accessTokenExpMs: at ? armTokenExpiresAtMs(at) : null,
      refreshTokenExpMs: rt ? armTokenExpiresAtMs(rt) : null,
    };
  } catch {
    return empty;
  }
}

/** Cooldown تلاش تمدید پس از مرگ زنجیره — ۳۰ دقیقه (مؤدب به مبدأ؛ ورود مالک آن را می‌شکند) */
export const ARM_CHAIN_RETRY_COOLDOWN_MS = 30 * 60_000;

/** ثبت مرگ زنجیره در خزانه master — وضعیت auth_required + علت + مهر زمانی */
async function markArmChainDead(db: PrismaClient, reason: string): Promise<void> {
  try {
    await db.armConnection.updateMany({
      where: { ownerKey: "master" },
      data: { status: "auth_required", lastError: String(reason).slice(0, 400) },
    });
  } catch {
    /* بهترین-تلاش — صداقت وضعیت هرگز چرخه را نمی‌شکند */
  }
}

export async function refreshArmTokenFromVault(db: PrismaClient): Promise<string | null> {
  const outcome = await refreshArmTokenPairFromVault(db);
  return outcome?.accessToken ?? null;
}

/** تمدید با خروجی کامل (چرخش-امن) — همان مسیر یگانهٔ قبل، اکنون با زوج کامل */
export async function refreshArmTokenPairFromVault(db: PrismaClient): Promise<ArmRefreshOutcome | null> {
  // مرگ زنجیرهٔ تازه؟ تا پایان Cooldown درِ مبدأ را نمی‌کوبیم — فقط ورود مالک
  // (persistArmTokensToVault → status='connected') دوباره تمدید را روشن می‌کند.
  try {
    const master = await db.armConnection.findFirst({ where: { ownerKey: "master" }, select: { status: true, lastError: true, updatedAt: true } });
    if (master?.status === "auth_required") {
      const deadFor = Date.now() - (master.updatedAt?.getTime() ?? 0);
      if (deadFor < ARM_CHAIN_RETRY_COOLDOWN_MS) return null;
    }
  } catch {
    /* خواندن نشد — تلاش می‌کنیم (سلوک قبلی) */
  }
  let vaults: Array<{ ownerKey: string; tokenEnc: string | null; refreshTokenEnc: string | null }> = [];
  try {
    vaults = await db.armConnection.findMany({
      where: { refreshTokenEnc: { not: null } },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: { ownerKey: true, tokenEnc: true, refreshTokenEnc: true },
    });
  } catch {
    return null;
  }
  for (const row of vaults) {
    const refreshToken = row.refreshTokenEnc ? decryptSecret(row.refreshTokenEnc) : null;
    if (!refreshToken) continue;
    try {
      const { getMelkProvider } = await import("@/lib/melk-api/provider");
      const refreshed = await getMelkProvider().refreshArmToken(refreshToken);
      if (refreshed.accessToken) {
        // شفاءٔ چرخش-امن خزانهٔ master — هر دو توکن (DIR-ARM-CHAIN-V2):
        // refreshToken چرخیدهٔ مبدأ دیگر گم نمی‌شود؛ زنجیره تا ابد زنده می‌ماند.
        try {
          await db.armConnection.updateMany({
            where: { ownerKey: "master" },
            data: {
              tokenEnc: encryptSecret(refreshed.accessToken) ?? undefined,
              ...(refreshed.refreshToken && refreshed.refreshToken !== refreshToken
                ? { refreshTokenEnc: encryptSecret(refreshed.refreshToken) }
                : {}),
              status: "connected",
              lastError: null,
              lastRefreshedAt: new Date(),
            },
          });
        } catch {
          /* بهترین-تلاش — گره با همان توکن تازه ادامه می‌دهد */
        }
        return { accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken || null };
      }
    } catch (err) {
      // رد قطعی مبدأ = مرگ زنجیره — ثبت صادقانه + توقف Cooldown-دار تلاش‌ها
      if (isChainDeathError(err)) {
        await markArmChainDead(db, err instanceof Error ? err.message : String(err)).catch(() => undefined);
        return null; // ادامه به ردیف‌های بعدی خزانه بی‌معناست — همان زنجیره مرده است
      }
      // این زنجیره پاسخ نداد (شبکه/موقت) — ردیف بعدی خزانه
    }
  }
  return null;
}

/**
 * واکشی/بوت‌استرپ سشن مادر ملک تبریز — خروجی مواد خام برای تزریق/REST.
 * غیبت توکن زنده + شکست تمدید = null صادقانه (auth_required در فراخواننده).
 */
export async function bootstrapTabrizMotherSession(db: PrismaClient): Promise<MotherSessionMaterial | null> {
  const resolved = await resolveBestArmToken(db).catch(() => null);
  let armToken = resolved?.token ?? null;
  let expMs = resolved?.expMs ?? null;
  const freshEnough = expMs !== null && expMs - Date.now() > 120_000;

  // توکن زنده نبود (منقضی/ناخوانا) → زنجیرهٔ تمدید خزانه یک بار می‌آید
  if (!armToken || !freshEnough) {
    const refreshed = await refreshArmTokenFromVault(db).catch(() => null);
    if (refreshed) {
      armToken = refreshed;
      expMs = armTokenExpiresAtMs(refreshed);
    } else if (armToken && expMs === null) {
      // exp ناخوانا — داوری با خود سامانه؛ همان توکن آزموده می‌شود (رفتار resolver)
    } else if (!armToken) {
      return null; // هیچ توکنی در زنجیرهٔ مالک نیست — صادقانه
    }
  }

  const pmToken = await readPmToken(db);

  // کوکی‌های خزانهٔ پیشین (چرخش قبلی مرورگر) حفظ می‌شوند — پیوستگی سشن
  // فاز ۱ DIR-ETERNAL-RESILIENCE-PROTOCOL: کلیدهای پایدار شکارشدهٔ پیشین نیز
  // در بوت‌استرپ‌های بعدی میراث می‌ماند (merge کامل در خود خزانه).
  const prev = await readMotherSession(db, TABRIZ_NODE_KEY).catch(() => null);
  const material = newMotherMaterial(
    armToken,
    pmToken,
    prev?.cookies ?? [],
    prev?.persistentKeys,
    expMs ?? Date.now() + FALLBACK_SESSION_TTL_MS,
  );
  // خزانه فقط سشنِ موجهِ زمانی می‌گیرد — سشن قطعاً منقضی را نگه نمی‌داریم (صداقت)
  if (material.expiresAt > Date.now()) {
    await storeMotherSession(db, TABRIZ_NODE_KEY, material); // درون خودش catch دارد — Worker نمی‌شکند
  }
  return material;
}

/** ساخت مواد خام سشن مادر (localStorage عین پنل ARM + کوکی + توکن + کلیدهای پایدار) */
function newMotherMaterial(
  armToken: string,
  pmToken: string | null,
  cookies: MotherSessionMaterial["cookies"],
  persistentKeys: MotherSessionMaterial["persistentKeys"],
  expiresAt: number,
): MotherSessionMaterial {
  const localStoragePayload: Record<string, string> = { accessToken: armToken };
  if (pmToken) localStoragePayload.pmToken = pmToken;
  return {
    cookies,
    localStorage: localStoragePayload,
    token: armToken,
    persistentKeys: persistentKeys && persistentKeys.length > 0 ? persistentKeys : undefined,
    obtainedAt: Date.now(),
    expiresAt,
    via: "owner-bootstrap",
  };
}

/* ═══════════════════ ۲) مصرف شکار مرورگر (ردیف‌های Network Interception) ═══════════════════ */

/** شناسهٔ آخرین قطعهٔ مسیر URL (مثل properties/owner/{_id} → _id) */
function lastPathSegment(originUrl: string): string | null {
  try {
    const u = new URL(originUrl);
    const seg = u.pathname.replace(/\/+$/, "").split("/").pop() ?? "";
    return seg.trim() !== "" ? decodeURIComponent(seg) : null;
  } catch {
    return null;
  }
}

/**
 * ثبت ردیف‌های شکارشدهٔ مرورگر در M1/M2 — برچسب دپارتمان ملک تبریز
 * (tenantId از قبل 'melk-tabriz' است؛ وصلهٔ غیرتهی — قانون ۴).
 */
async function consumeHeadlessCapture(db: PrismaClient, captured: HeadlessCapture, sourceRunId: string): Promise<{ owners: number; applicants: number }> {
  let owners = 0;
  let applicants = 0;

  // ── M1: رجیستری مالک (properties/owner/{_id} → ساختار کاربر) ──
  for (const row of captured.ownerRows) {
    const originUrl = typeof row[ORIGIN_URL_TAG] === "string" ? (row[ORIGIN_URL_TAG] as string) : null;
    if (!originUrl || !/properties\/owner\//.test(originUrl)) continue;
    const recordId = lastPathSegment(originUrl);
    if (!recordId) continue;
    const person = extractPersonInfo(row);
    if (!person || (!person.fullName && !person.mobile)) continue;
    const patch = mergeNonNullUpdate({
      rawOwnerName: person.fullName || null,
      rawOwnerMobile: person.mobile || null,
      ownerMobile: normalizeIranMobile(person.mobile),
      rawSourceVersion: "tabriz-mother-session",
      extractedAt: new Date(),
      extractionBatchId: sourceRunId,
    });
    if (Object.keys(patch).length === 0) continue;
    try {
      await db.propertyRecord.update({ where: { id: recordId }, data: patch as never });
      owners += 1;
    } catch {
      // رکورد متناظر نبود (شناسهٔARM دیگر در ملکا نیست) — صادقانه رد
    }
  }

  // ── M2: متقاضی درخواست (requests/applicant/{_id} → ساختار کاربر) ──
  for (const row of captured.requestRows) {
    const originUrl = typeof row[ORIGIN_URL_TAG] === "string" ? (row[ORIGIN_URL_TAG] as string) : null;
    if (!originUrl || !/requests\/applicant\//.test(originUrl)) continue;
    const recordId = lastPathSegment(originUrl);
    if (!recordId) continue;
    const person = extractPersonInfo(row);
    if (!person || (!person.fullName && !person.mobile)) continue;
    const patch = mergeNonNullUpdate({
      customerName: person.fullName || null,
      customerMobile: normalizeIranMobile(person.mobile),
      rawCustomerName: person.fullName || null,
      rawCustomerMobile: person.mobile || null,
      extractedAt: new Date(),
      extractionBatchId: sourceRunId,
    });
    if (Object.keys(patch).length === 0) continue;
    try {
      await db.requestRecord.update({ where: { id: recordId }, data: patch as never });
      applicants += 1;
    } catch {
      // رکورد متناظر نبود — صادقانه رد
    }
  }
  return { owners, applicants };
}

/* ═══════════════════ ۳) چرخهٔ کشف گرهٔ ملک تبریز (قفل + وضعیت + سه مسیر) ═══════════════════ */

/**
 * اجرای چرخهٔ کشف/تزریق/شکار گرهٔ ملک تبریز — زیر قفل discovery:dept:tabriz
 * و با وضعیت SyncJobState «dept-disc-tabriz» (همان الگوی جهات).
 * شکست هر مسیر چرخه را نمی‌شکند (قانون ۱۸)؛ خروجی عین DiscoveryStageStats.
 */
export async function runTabrizDiscovery(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<DiscoveryStageStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: DiscoveryStageStats & { ran: boolean } = {
    state: "auth_required", detail: "", endpoint: null, ownerPatched: 0, ownerCandidates: 0,
    requestWritten: 0, requestCandidates: 0, durationMs: 0, ran: false,
  };

  const res = await withLock(db, `discovery:dept:${TABRIZ_NODE_KEY}`, async () => {
    const jobs = new JobStateService(db);
    await jobs.upsert({
      jobId: tabrizDiscoveryJobId(), jobKind: "sync", status: "running",
      detail: { source, stage: "bootstrap", at: new Date().toISOString() },
    }).catch(() => undefined);
    const sourceRunId = `disc-${TABRIZ_NODE_KEY}-${Date.now()}`;
    const stats: DiscoveryStageStats = {
      state: "auth_required", detail: "", endpoint: null,
      ownerPatched: 0, ownerCandidates: 0, requestWritten: 0, requestCandidates: 0, durationMs: 0,
    };

    // ── الف) واکشی سشن مادر (توکن ARM + PM از زنجیرهٔ مالک) ──
    const material = await bootstrapTabrizMotherSession(db);
    if (!material) {
      stats.state = "auth_required";
      stats.detail =
        "سشن مادر ملک تبریز (توکن ARM) در زنجیرهٔ مالک در دسترس نیست — نشست‌ها/خزانهٔ اتصال ماندگار ARM و زنجیرهٔ تمدیدش هم‌زمان با این چرخه زنده نبودند؛ ورود مجدد پنل ARM زنجیره را تازه می‌کند و همین چرخهٔ پس‌زمینه خودکار سشن را در خزانه سشن مادر ذخیره و تزریق می‌کند";
      stats.durationMs = Date.now() - t0;
      await jobs.upsert({
        jobId: tabrizDiscoveryJobId(), jobKind: "sync", status: "done",
        detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
      }).catch(() => undefined);
      return stats;
    }
    const armToken = material.token ?? "";

    // ── ب) تزریق سشن مادر به Context مرورگر (همان مکانیزم جهات) ──
    let browseCaptured: HeadlessCapture | null = null;
    try {
      const browse = await jahatHeadlessWithMotherSession(MTB_HEADLESS_TARGET, material);
      if (browse.ok) {
        // سشن تازه (چرخش کوکی/localStorage) به خزانه برمی‌گردد — تزریق بعدی خودکار می‌ماند
        void storeMotherSession(db, TABRIZ_NODE_KEY, browse.refreshed).catch(() => undefined);
        browseCaptured = browse.captured;
        stats.ownerCandidates += browse.captured.ownerRows.length;
        stats.requestCandidates += browse.captured.requestRows.length;
      } else if (browse.state === "session_expired") {
        // صداقت (قانون ۱۶): سشن ردشده = پاک‌سازی خزانه؛ بوت‌استرپ چرخهٔ بعد دوباره می‌آید
        await clearMotherSession(db, TABRIZ_NODE_KEY);
      }
      // headless_unavailable / session_invalid → مسیر REST ادامه می‌دهد (قانون ۱۸)
    } catch {
      // مرورگر نتوانست — مسیر REST ادامه می‌دهد
    }

    // ثبت ردیف‌های شکارشدهٔ مرورگر (M1 مالک + M2 متقاضی) — برچسب دپارتمان
    if (browseCaptured) {
      try {
        const eaten = await consumeHeadlessCapture(db, browseCaptured, sourceRunId);
        stats.ownerPatched += eaten.owners;
        stats.requestWritten += eaten.applicants;
        if (eaten.owners + eaten.applicants > 0) stats.endpoint = "browser-capture";
      } catch {
        // ثبت شکار شکست خورد — چرخه ادامه دارد
      }
    }

    // ── ج) شکار REST داده با توکن سشن مادر (مالکین M1 · متقاضیان M2 · پرسنل PM) ──
    if (armToken.trim() !== "") {
      try {
        const { enrichArmListings } = await import("@/lib/melk-api/arm-catalog");
        const listings = await enrichArmListings(armToken, { maxRows: REST_ENRICH_MAX_ROWS });
        stats.ownerPatched += listings.enriched;
        stats.ownerCandidates += listings.attempted;
        if (listings.enriched > 0) stats.endpoint = stats.endpoint ?? "arm-rest";
        else if (listings.errorCode) stats.detail = stats.detail || `غنی‌سازی مالک ARM: ${listings.errorCode}`;
      } catch {
        // غنی‌سازی مالک شکست خورد — چرخه ادامه دارد (قانون ۱۸)
      }
      try {
        const { enrichArmRequests } = await import("@/lib/melk-api/arm-catalog");
        const requests = await enrichArmRequests(armToken, { maxRows: REST_ENRICH_MAX_ROWS });
        stats.requestWritten += requests.enriched;
        stats.requestCandidates += requests.attempted;
        if (requests.enriched > 0) stats.endpoint = stats.endpoint ?? "arm-rest";
        else if (requests.errorCode) stats.detail = stats.detail || `غنی‌سازی متقاضی ARM: ${requests.errorCode}`;
      } catch {
        // غنی‌سازی متقاضی شکست خورد — چرخه ادامه دارد
      }
    }

    // پرسنل PM (موبایل کارشناسان — منبع ستون «کارشناس» M2) — با توکن PM صندوقچه
    const pmToken = (await readPmToken(db).catch(() => null)) ?? material.localStorage.pmToken ?? null;
    let pmExperts = 0;
    if (pmToken) {
      try {
        const { syncExpertRegistry } = await import("@/lib/experts/profile-store");
        const out = await syncExpertRegistry(pmToken);
        pmExperts = out.rows;
        if (out.error) stats.detail = stats.detail || `رجیستری پرسنل PM: ${out.error}`;
      } catch {
        // رجیستری PM شکست خورد — چرخه ادامه دارد
      }
    }

    // ── وضعیت نهایی — صداقت کامل (قانون ۱۶) ──
    stats.state =
      stats.ownerPatched + stats.requestWritten + pmExperts > 0
        ? "ok"
        : stats.ownerCandidates + stats.requestCandidates > 0
          ? "no_data"
          : "endpoint_not_found";
    if (stats.state === "ok") {
      stats.detail = `کشف موفق ملک تبریز (سشن مادر: تزریق Context + REST با توکن مالک${pmExperts > 0 ? ` · ${pmExperts} پرسنل PM` : ""})`;
      stats.endpoint = stats.endpoint ?? "arm-rest";
    } else if (!stats.detail) {
      stats.detail = "سشن مادر در خزانه ثبت شد؛ منبع ARM/PM در این چرخه دادهٔ جدید نداشت";
    }
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: tabrizDiscoveryJobId(), jobKind: "sync", status: "done",
      detail: { source, stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    return stats;
  }, { metadata: { department: TABRIZ_NODE_KEY, source } });

  if (!res.ran) return { ...empty, detail: res.reason ?? "held" };
  return { ...(res.result as DiscoveryStageStats), ran: true };
}
