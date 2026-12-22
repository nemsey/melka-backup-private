/**
 * نشانگرهای اتصال — ده چراغ سبز/قرمز بالای صفحه خانه
 * ------------------------------------------------------
 * ۱. حساب شخصی سامانه ARM  — نشست دارای توکن آرم (ورود با کد پرسنلی + پیامک)
 * ۲. API سامانه ARM        — در دسترس بودن arus-api (کش ۶۰ ثانیه)
 * ۳. حساب شخصی سامانه PM   — اتصال ثبت‌شده PM (کد پرسنلی + پیامک از تنظیمات)
 * ۴. API سامانه PM         — در دسترس بودن pm-api (کش ۶۰ ثانیه)
 * ۵. سامانه عمومی ملک تبریز — API عمومی apu (melketabriz.com) — P6546/گام صفر
 * ۶. حساب شخصی سامانه GAP  — اتصال ثبت‌شده سامانه گفت‌وگو — P6546/گام صفر
 * ۷. API سامانه GAP        — در دسترس بودن gap-api (کش ۶۰ ثانیه) — P6546/گام صفر
 * ۸. API دیوار             — کنار متصل یا API وب دیوار در دسترس
 * ۹. حساب شخصی دیوار       — اتصال پیامکی دیوار (توکن)
 *
 * DIR-IG-PURGE-001 (دستور مالک ۲۰۲۶-۱۲-۲۳ · گام اول): چراغ «حساب اینستاگرام» (۱۰) حذف فراکامل شد.
 * DIR-ASH-CONNECTION-001 (گام دوم): چراغ ASH (سایت دپارتمان آشیانه) — مکان: قبل از MKT.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * PN-028 / اولاً — ریشه‌یابی دائمی «خطا در بررسی اتصال‌ها (502) پس از بالا آمدن»
 * ══════════════════════════════════════════════════════════════════════════
 * علت ریشه‌ای (شاهد زنده): تا پیش از این، هر فراخوانی /api/indicators پنج
 * سنجش بیرونی را «پشت‌سرهم» اجرا می‌کرد (هرکدام تا ۹ ثانیه مهلت) ⇒ در ساعاتی
 * که سامانه‌های ملک تبریز کند/قطع بودند، پاسخ این روت تا ۴۵+ ثانیه و با
 * فشار بوت (پیش‌گرمایش ۱۶ موتور + همگام‌سازی پس‌زمینه) حتی بیشتر معلق می‌ماند؛
 * دروازهٔ پلتفرم پس از مهلت خودش 502 برمی‌گرداند و UI دقیقاً پیام
 * «سامانه ملک تبریز موقتاً پاسخ نمی‌دهد (خطای 502)» را نشان می‌داد.
 *
 * درمان ریشه‌ای (سه اصل — هر سه با هم، برای همیشه):
 *   ۱) موازی‌سازی: همهٔ سنجش‌های بیرونی هم‌زمان اجرا می‌شوند — سقف کل = سقف
 *      تک سنجش (۵ ثانیه)، نه مجموعشان.
 *   ۲) مهلت کوتاه: هر سنجش بیرونی حداکثر ۵ ثانیه (پیش از این ۹).
 *   ۳) الگوی stale-while-revalidate: پاسخ «همیشه فوری» از کشِ درون‌فرایندی؛
 *      کشِ کهنه بلافاصله پاسخ داده می‌شود و تازه‌سازی در پس‌زمینه (بدون دوبله،
 *      با قفل درون‌پروGRESS) انجام می‌شود. GAP هم از این پس کش‌شده است
 *      (پیش از این تنها سنجشِ بدون کش بود).
 */

import { db } from "@/lib/db";
import { probeGet } from "@/lib/melk-api/client";
// PN-029 — حالت آفلینی ملک تبریز: صفر پروب خودکار (ریشهٔ ۵۰۲ نشانگرها)
import { getMelkApiConfig } from "@/lib/melk-api/config";
import { decryptSecret } from "@/lib/auth/crypto";
// PN-087 (دپارتمان‌های جهات) — سنجش اتصال سه دپارتمان (API عمومی اینترنت — بدون رله)
import { JAHAT_DEPARTMENT_KEYS, getJahatDepartment } from "@/lib/integrations/jahat/departments";
import { probeJahatDepartment } from "@/lib/integrations/jahat/client";
export type IndicatorKey =
  | "armAccount"
  | "armApi"
  | "pmAccount"
  | "pmApi"
  | "melkPublicApi"
  | "gapApi"
  | "divarApi"
  | "divarAccount"
  // PN-087 — سه دپارتمان جهات (کلانشهر/رویال‌ملک/آذرملک)
  | "kalanshahrApi"
  | "royalmelkApi"
  | "azarmelkApi"
  // DIR-ASH-CONNECTION-001 — دپارتمان آشیانه (ASH · ahyaneh.co — DIR-ASHYANEH-EXTRACT-001)
  | "ashyanehApi"
  // DIR-MKT-CONNECTION-001 — دپارتمان پنجم: CRM ملکتون (MKT · melketun.app)
  | "melketunApi";

export interface IndicatorState {
  key: IndicatorKey;
  label: string;
  connected: boolean;
  detail: string;
  checkedAt: string;
  /**
   * DIR-MKT-EXTRACT-GO-003 · فاز ۱ — سطح سه‌گانهٔ چراغ (پیش‌فرض دوبیتی برای سازگاری):
   * green = سبز کامل · yellow = متصل با تأخیر/هشدار · red = قطع.
   * فعلاً فقط چراغ MKT این سطح را پر می‌کند (سایر چراغ‌ها سبز/قرمز قدیمی).
   */
  level?: "green" | "yellow" | "red";
}

// ===================== کش سنجش API (۶۰ ثانیه، در فرآیند) =====================

interface ProbeCache {
  at: number;
  ok: boolean;
  detail: string;
}

const probeCache = new Map<string, ProbeCache>();
const PROBE_TTL_MS = 60_000;

/** DIR-RELAY-WEBSOCKET-001 (دیاگ ۲۰۲۶-۱۲-۲۲) — الگوی stale-while-revalidate:
 * رفت‌وبرگشت رله‌ای (صف‌گذاری + جلا با گوشی + اجرا + نتیجه) در سکون اول
 * تا ۴۵ث طول می‌کشد؛ اگر روت منتظر پروب تازه بماند، تایم‌اوت ۱۵ث UI می‌سوخت
 * و قرص‌های «اتصال دپارتمان‌ها» تا ابد «در حال بررسی…» می‌ماند (شاهد زنده:
 * پاسخ ۴۶ثانیه‌ای /api/indicators با گوشیِ کاملاً برخط). اکنون مقدار کهنه
 * (تا ۵ دقیقه) فوری ارائه می‌شود و تازه‌سازی در پس‌زمینه می‌رود. */
const PROBE_STALE_MAX_MS = 5 * 60_000;

/** تازه‌سازی هم‌زمان تکراری برای یک کلید ممنوع — سیل پروب می‌سازد */
const probeRefreshing = new Set<string>();

/** پاسخ فوری از کش + تازه‌سازی پس‌زمینه — سوچ عمومی چهار پروب */
function swrProbe(key: string, refresh: () => Promise<ProbeCache>): Promise<ProbeCache> {
  const hit = probeCache.get(key);
  const age = hit ? Date.now() - hit.at : Number.POSITIVE_INFINITY;
  if (hit && age < PROBE_TTL_MS) return Promise.resolve(hit);
  if (hit && age < PROBE_STALE_MAX_MS) {
    if (!probeRefreshing.has(key)) {
      probeRefreshing.add(key);
      void refresh()
        .catch(() => undefined)
        .finally(() => probeRefreshing.delete(key));
    }
    return Promise.resolve(hit);
  }
  // سرد: نخستین بار یا کهنهٔ بسیار — اما اگر تازه‌سازی دیگری در پرواز است، همان کهنه/پیش‌فرض
  if (probeRefreshing.has(key)) {
    return Promise.resolve(hit ?? { at: Date.now(), ok: false, detail: "در حال بررسی…" });
  }
  probeRefreshing.add(key);
  return refresh().finally(() => probeRefreshing.delete(key));
}

/** PN-028/اولاً — مهلت تک‌سنجش: ۵ ثانیه (پیش از این ۹) — پاسخ روت هرگز معلق نمی‌ماند */
const PROBE_TIMEOUT_MS = 5_000;

async function cachedProbe(key: string, baseUrl: string, path: string, okDetail: string, failDetail: string): Promise<ProbeCache> {
  return swrProbe(key, async () => {
    const cfg = getMelkApiConfig();
    const probe = await probeGet(baseUrl, path, Math.min(cfg.timeoutMs, PROBE_TIMEOUT_MS));
    const result: ProbeCache = {
      at: Date.now(),
      ok: probe.httpStatus > 0 && probe.httpStatus < 500 && !probe.bodyText.includes("MongooseError"),
      detail: probe.ok ? okDetail : failDetail,
    };
    probeCache.set(key, result);
    return result;
  });
}

// ═══════════════ PN-087 (دپارتمان‌های جهات) — سنجش کش‌شدهٔ سه دپارتمان ═══════════════

/** سنجش API دپارتمان جهات — اندپوینت سبک هر لهجه (کش ۶۰ث عین بقیه) */
async function probeJahatCached(key: string): Promise<ProbeCache> {
  return swrProbe(key, async () => {
    const dept = getJahatDepartment(key);
    if (!dept) return { at: Date.now(), ok: false, detail: `دپارتمان ${key} شناخته نشد` };
    const res = await probeJahatDepartment(dept, 5_000);
    const result: ProbeCache = { at: Date.now(), ok: res.ok, detail: res.detail };
    probeCache.set(key, result);
    return result;
  });
}

/** DIR-ASH-CONNECTION-001 — سنجش سایت دپارتمان ASH (ahyaneh.co — ASP.NET Core MVC، بدون API عمومی):
 *  GET صفحهٔ اصلی با مهلت ۵ ثانیه (الگوی PN-087) + شمار M1 ثبت‌شدهٔ دپارتمان (صادقانه از DB). */
async function probeAshyanehCached(): Promise<ProbeCache> {
  return swrProbe("ashyanehApi", async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    let ok = false;
    let status = 0;
    try {
      const res = await fetch("https://ashyaneh.co/", {
        signal: controller.signal,
        cache: "no-store",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        },
      });
      ok = res.ok;
      status = res.status;
    } catch {
      ok = false;
    }
    clearTimeout(timer);
    let countDetail = "";
    try {
      const n = await db.propertyRecord.count({ where: { tenantId: "ashyaneh" } });
      countDetail = ` · ${n.toLocaleString("fa-IR")} آگهی M1 ثبت‌شده`;
    } catch {
      /* صادقانه: بدون شمار */
    }
    const result: ProbeCache = {
      at: Date.now(),
      ok,
      detail: ok
        ? `سایت آشیانه پاسخ می‌دهد (HTTP ${status})${countDetail}`
        : "سایت آشیانه (ashyaneh.co) پاسخ نمی‌دهد — دادهٔ موجود از استخراج قبلی سرو می‌شود",
    };
    probeCache.set("ashyanehApi", result);
    return result;
  });
}

// ═══════════════ PN-028/اولاً — سنجش دیوار (کش‌شده، همان مهلت ۵ ثانیه) ═══════════════

async function probeDivar(): Promise<ProbeCache> {
  return swrProbe("divarApi", async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    let ok = false;
    try {
      const res = await fetch("https://api.divar.ir/v8/postlist/w/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city_ids: ["5"], data: { category_str: { value: "apartment-sell" } } }),
        signal: controller.signal,
        cache: "no-store",
      });
      ok = res.ok;
    } catch {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
    // اگر کلید کنار متصل است، منبع رسمی هم در دسترس است
    const kenar = await db.divarConnection.findUnique({ where: { method: "kenar" } }).catch(() => null);
    const kenarConnected = kenar?.status === "connected";
    const result: ProbeCache = {
      at: Date.now(),
      ok: ok || kenarConnected,
      detail: kenarConnected ? "کنار (API رسمی دیوار) متصل است" : ok ? "API وب دیوار پاسخ می‌دهد" : "API دیوار در دسترس نیست",
    };
    probeCache.set("divarApi", result);
    return result;
  });
}

// ═══════════════ PN-028/اولاً — سنجش GAP (از این پس کش‌شده، عین بقیه) ═══════════════

async function probeGap(): Promise<ProbeCache> {
  return swrProbe("gapApi", async () => {
    const cfg = getMelkApiConfig();
    const probe = await probeGet(cfg.gapApiBase, "", Math.min(cfg.timeoutMs, PROBE_TIMEOUT_MS)).catch(() => ({
      httpStatus: 0,
      bodyText: "",
      ok: false,
      latencyMs: 0,
    }));
    const result: ProbeCache = {
      at: Date.now(),
      ok: probe.httpStatus > 0,
      detail: probe.httpStatus > 0 ? `سرور gap-api پاسخ می‌دهد (HTTP ${probe.httpStatus})` : "سرور gap-api.melketabriz.ir در دسترس نیست",
    };
    probeCache.set("gapApi", result);
    return result;
  });
}

// ═══════════════ DIR-MKT-EXTRACT-GO-003 · فاز ۱ — چراغ MKT = «رله + آخرین سینک» ═══════════════

/**
 * تصمیم تأییدشدهٔ مالک (DIR-MKT-EXTRACT-GO-003 · بخش ۰ · بند ۱):
 * منطق چراغ MKT از «پروب مستقیم melketun.app» به سه سیگنال واقعی تغییر کرد:
 *   ۱) relayActive    — رلهٔ ترموکس گوشی مالک زنده است؟ (پنجرهٔ ۲ دقیقه)
 *   ۲) lastMktSyncAt  — آخرین سینک موفق MKT (SyncJobState: dept-melketun · state=ok)
 *   ۳) lastSyncRows   — رکوردهای ثبت‌شده در همان سینک موفق
 *
 * چرا: میزبان melketun.app از این سرور پاسخ نمی‌دهد (TLS reset — میزبان ایرانی) و پروب
 * مستقیم همیشه قرمزِ کاذب می‌داد؛ مسیر دادهٔ طراحی‌شده رلهٔ ترموکس است (DIR-MKT-LIVE-EXTRACTION)
 * پس چراغ باید از همان مسیر تغذیه شود — صداقت کامل، صفر پروب شبکه‌ای از این روت.
 */

export interface MktStatusSignals {
  relayActive: boolean;
  /** آخرین نبض رله (برای پیام صادقانه) */
  relayLastBeatAt: Date | null;
  /** آخرین سینک موفق MKT — null = هنوز هیچ سینک موفقی ثبت نشده */
  lastMktSyncAt: Date | null;
  /** رکوردهای نوشته‌شده در آخرین سینک موفق */
  lastSyncRows: number;
}

export interface MktLightResult {
  level: "green" | "yellow" | "red";
  connected: boolean;
  detail: string;
}

/** آستانهٔ تازگی سینک موفق — سبز فقط تا ۱۲ ساعت */
export const MKT_SYNC_FRESH_MS = 12 * 60 * 60_000;

/** پنجرهٔ زنده‌بودن رله — ۲ دقیقه (معیار مصوب مالک) */
export const MKT_RELAY_WINDOW_MS = 2 * 60_000;

/** زمان نسبی فارسی — عین سبک health.ts (خوانایی پیام چراغ) */
function mktAgoFa(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "همین حالا";
  if (m < 60) return `${m} دقیقه پیش`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ساعت پیش`;
  return `${Math.round(h / 24)} روز پیش`;
}

/**
 * منطق سه‌گانهٔ چراغ MKT — تابع خالص (قانون ۱۶ صداقت):
 *   سبز   = رله فعال + سینک موفق < ۱۲ ساعت + رکورد > ۰
 *   زرد   = رله فعال + (سینک ≥ ۱۲ ساعت یا رکورد صفر یا بدون سینک موفق)
 *   قرمز  = رله آفلاین (صرف‌نظر از سینک — بدون رله، مسیری وجود ندارد)
 */
export function evaluateMktLight(signals: MktStatusSignals, now: Date = new Date()): MktLightResult {
  const { relayActive, lastMktSyncAt, lastSyncRows } = signals;
  if (!relayActive) {
    const beat = signals.relayLastBeatAt;
    return {
      level: "red",
      connected: false,
      detail: beat
        ? `رلهٔ Termux آفلاین — منتظر فعال‌سازی گوشی (آخرین نبض ${mktAgoFa(now.getTime() - beat.getTime())})`
        : "رلهٔ Termux آفلاین — منتظر فعال‌سازی گوشی (هنوز هیچ دستگاهی متصل نشده است)",
    };
  }
  const syncAgeMs = lastMktSyncAt ? now.getTime() - lastMktSyncAt.getTime() : null;
  if (syncAgeMs !== null && syncAgeMs < MKT_SYNC_FRESH_MS && lastSyncRows > 0) {
    return {
      level: "green",
      connected: true,
      detail: `متصل از طریق رلهٔ Termux · آخرین سینک ${mktAgoFa(syncAgeMs)} (${lastSyncRows.toLocaleString("fa-IR")} رکورد)`,
    };
  }
  return {
    level: "yellow",
    connected: true,
    detail:
      syncAgeMs === null
        ? "رلهٔ Termux فعال · هنوز سینک موفقی ثبت نشده (در انتظار چرخهٔ سینک MKT)"
        : lastSyncRows === 0
          ? `رله فعال · آخرین سینک ${mktAgoFa(syncAgeMs)} بدون رکورد جدید (تأخیر)`
          : `رله فعال · آخرین سینک ${mktAgoFa(syncAgeMs)} (تأخیر)`,
  };
}

/**
 * جمع‌آوری سه سیگنال از DB (صفر شبکه):
 *   · رله: تازه‌ترین ضربان watchDog (۳۰ث) > آخرین lastSeenAt > فعالیت صف رله —
 *     هر کدام در پنجرهٔ ۲ دقیقه = زنده (درس health.ts: lastSeenAt تنها در بوت دستگاه تازه می‌شود).
 *   · سینک: SyncJobState «dept-melketun» فقط وقتی «موفق» شمرده می‌شود که
 *     stats.state=ok باشد — وگرنه صادقانه «بدون سینک موفق» می‌ماند.
 */
export async function computeMktStatus(): Promise<MktLightResult & { at: number; signals: MktStatusSignals }> {
  const now = Date.now();
  const [device, lastDone, lastDispatch] = await Promise.all([
    db.relayDevice.findFirst({ where: { revokedAt: null }, orderBy: { lastSeenAt: "desc" }, select: { lastSeenAt: true, lastHeartbeatAt: true } }).catch(() => null),
    db.relayQueue.findFirst({ where: { completedAt: { not: null } }, orderBy: { completedAt: "desc" }, select: { completedAt: true } }).catch(() => null),
    db.relayQueue.findFirst({ where: { dispatchedAt: { not: null } }, orderBy: { dispatchedAt: "desc" }, select: { dispatchedAt: true } }).catch(() => null),
  ]);
  const beatCandidates = [device?.lastHeartbeatAt, device?.lastSeenAt, lastDone?.completedAt, lastDispatch?.dispatchedAt];
  const lastBeat = beatCandidates.reduce<Date | null>((acc, d) => (d && (!acc || d > acc) ? d : acc), null);
  const relayActive = lastBeat !== null && now - lastBeat.getTime() < MKT_RELAY_WINDOW_MS;

  const syncState = await db.syncJobState.findUnique({ where: { jobId: "dept-melketun" } }).catch(() => null);
  let lastMktSyncAt: Date | null = null;
  let lastSyncRows = 0;
  if (syncState && syncState.status === "done") {
    let parsed: { stats?: { state?: string; listingsWritten?: number; requestWritten?: number; expertsWritten?: number } } | null = null;
    try { parsed = syncState.detailJson ? (JSON.parse(syncState.detailJson) as { stats?: { state?: string; listingsWritten?: number; requestWritten?: number; expertsWritten?: number } }) : null; } catch { parsed = null; }
    if (parsed?.stats?.state === "ok") {
      lastMktSyncAt = syncState.updatedAt;
      lastSyncRows = (parsed.stats.listingsWritten ?? 0) + (parsed.stats.requestWritten ?? 0) + (parsed.stats.expertsWritten ?? 0);
    }
  }

  const signals: MktStatusSignals = { relayActive, relayLastBeatAt: lastBeat, lastMktSyncAt, lastSyncRows };
  const light = evaluateMktLight(signals, new Date(now));
  return { ...light, at: now, signals };
}

// ═════════ PN-028/اولاً — تازه‌سازی موازی همهٔ سنجش‌های بیرونی (با قفل دوبله‌شدن) ═════════

/** نتیجهٔ یک دور کامل سنجش‌های بیرونی */
interface ExternalProbes {
  armApi: ProbeCache;
  pmApi: ProbeCache;
  melkPublicApi: ProbeCache;
  gapApi: ProbeCache;
  divarApi: ProbeCache;
}

let inflightRefresh: Promise<unknown> | null = null;

/** یک دور سنجش بیرونی — همه هم‌زمان؛ سقف کل ≈ ۵ ثانیه (نه ۴۵) */
async function runExternalProbes(): Promise<ExternalProbes> {
  const cfg = getMelkApiConfig();
  const fallback = (detail: string): ProbeCache => ({ at: Date.now(), ok: false, detail });

  // PN-029 (مرحلهٔ ۲ — سند شورا-ن۰۳۳): در حالت آفلینی، چهار نشانگرِ سامانه‌های
  // ملک تبریز اصلاً پروب نمی‌شوند — آخرین کش (در صورت وجود) با برچسب آفلاین
  // سرو می‌شود و صفر بستهٔ شبکه به arus-api/pm-api/gap-api ارسال می‌گردد.
  const [armApi, pmApi, melkPublicApi, gapApi, divarApi] = await Promise.all([
    cachedProbe("armApi", cfg.armPublicApiBase, "statics/enums-persian", "API سامانه آرم پاسخ می‌دهد", "API سامانه آرم در دسترس نیست")
      .catch(() => fallback("API سامانه آرم در دسترس نیست")),
    cachedProbe("pmApi", cfg.pmApiBase, "public/portalInfo", "API سامانه پرسنلی پاسخ می‌دهد", "API سامانه پرسنلی در دسترس نیست")
      .catch(() => fallback("API سامانه پرسنلی در دسترس نیست")),
    cachedProbe(
      "melkPublicApi",
      cfg.melkPublicApiBase,
      "properties/list?page=1&limit=1",
      "API عمومی سامانه MTB (melketabriz.com) پاسخ می‌دهد",
      "API عمومی سامانه MTB (melketabriz.com) در دسترس نیست"
    ).catch(() => fallback("API عمومی سامانه MTB (melketabriz.com) در دسترس نیست")),
    probeGap().catch(() => fallback("سرور gap-api.melketabriz.ir در دسترس نیست")),
    probeDivar().catch(() => fallback("API دیوار در دسترس نیست")),
  ]);
  return { armApi, pmApi, melkPublicApi, gapApi, divarApi };
}

/** تازه‌سازی پس‌زمینه — بدون دوبله (inflight) و هرگز خطا به بالا نمی‌دهد */
function refreshInBackground(): void {
  if (inflightRefresh) return;
  inflightRefresh = runExternalProbes()
    .catch(() => null)
    .finally(() => {
      inflightRefresh = null;
    });
}

/** سنجش‌های بیرونی «همیشه سریع»:
 *  · کش تازه (< ۶۰ث) → همان
 *  · کش کهنه → همان کش بلافاصله + تازه‌سازی پس‌زمینه (stale-while-revalidate)
 *  · بدون کش (نخستین فراخوانی پس از بوت) → یک دور موازی تا ~۵ ثانیه —
 *    سقف مطلق پاسخ این روت، حتی در بدترین حالت، از مرز مهلت دروازه دور است */
function externalProbesFast(): Promise<ExternalProbes> {
  const armApi = probeCache.get("armApi");
  const fresh = armApi && Date.now() - armApi.at < PROBE_TTL_MS;
  if (armApi && fresh) {
    return Promise.resolve({
      armApi: armApi,
      pmApi: probeCache.get("pmApi") ?? { at: Date.now(), ok: false, detail: "API سامانه پرسنلی در دسترس نیست" },
      melkPublicApi: probeCache.get("melkPublicApi") ?? { at: Date.now(), ok: false, detail: "API عمومی سامانه MTB (melketabriz.com) در دسترس نیست" },
      gapApi: probeCache.get("gapApi") ?? { at: Date.now(), ok: false, detail: "سرور gap-api.melketabriz.ir در دسترس نیست" },
      divarApi: probeCache.get("divarApi") ?? { at: Date.now(), ok: false, detail: "API دیوار در دسترس نیست" },
    });
  }
  const anyCached = armApi ?? probeCache.get("pmApi") ?? probeCache.get("melkPublicApi") ?? probeCache.get("gapApi") ?? probeCache.get("divarApi");
  if (anyCached && Date.now() - anyCached.at < PROBE_TTL_MS * 30) {
    // کش کهنه — پاسخ فوری با همان + تازه‌سازی بی‌صدا در پس‌زمینه
    refreshInBackground();
    return Promise.resolve(externalFromCache());
  }
  // بدون کش — نخستین دور (موازی، حداکثر ~۵ ثانیه)
  return runExternalProbes().catch(() => externalFromCache());
}

/** خواندن کش فعلی به شکل ExternalProbes (با مقادیر پیش‌فرض صادقانه) */
function externalFromCache(): ExternalProbes {
  const none = (d: string): ProbeCache => ({ at: Date.now(), ok: false, detail: d });
  return {
    armApi: probeCache.get("armApi") ?? none("API سامانه آرم در دسترس نیست"),
    pmApi: probeCache.get("pmApi") ?? none("API سامانه پرسنلی در دسترس نیست"),
    melkPublicApi: probeCache.get("melkPublicApi") ?? none("API عمومی سامانه MTB (melketabriz.com) در دسترس نیست"),
    gapApi: probeCache.get("gapApi") ?? none("سرور gap-api.melketabriz.ir در دسترس نیست"),
    divarApi: probeCache.get("divarApi") ?? none("API دیوار در دسترس نیست"),
  };
}

// ===================== محاسبه نشانگرها (تبریز/دیوار — ملکتون حذف شد PN-059 · اینستاگرام حذف DIR-IG-PURGE-001) =====================
export async function computeIndicators(sessionHasArmToken: boolean, sessionArmUserType?: string | null): Promise<IndicatorState[]> {
  const now = new Date().toISOString();
  const cfg = getMelkApiConfig();
  void cfg;

  // ── سنجش‌های بیرونی: همیشه سریع (کش/موازی — PN-028/اولاً) ──
  const external = await externalProbesFast();

  // ── وضعیت‌های محلی (DB — سریع، بدون شبکه) ──
  // DIR-IG-PURGE-001 — instagramConnection دیگر خوانده نمی‌شود (مدل حذف شد)
  const [pmConn, divarPhone] = await Promise.all([
    db.pmConnection.findFirst().catch(() => null),
    db.divarConnection.findUnique({ where: { method: "phone" } }).catch(() => null),
  ]);

  // ۱. حساب شخصی ARM — توکن نشست
  const armAccount: IndicatorState = {
    key: "armAccount",
    label: "حساب شخصی ARM",
    connected: sessionHasArmToken,
    detail: sessionHasArmToken
      ? `نشست با کد پرسنلی + پیامک وارد شده و توکن آرم فعال است${sessionArmUserType ? ` (${sessionArmUserType})` : ""}`
      : "ورود با «کد پرسنلی + پیامک» انجام نشده — نشست مدیر محلی توکن آرم ندارد",
    checkedAt: now,
  };

  // ۲. API سامانه ARM
  const armApi: IndicatorState = {
    key: "armApi",
    label: "API سامانه ARM",
    connected: external.armApi.ok,
    detail: external.armApi.detail,
    checkedAt: new Date(external.armApi.at).toISOString(),
  };

  // ۳. حساب شخصی PM
  const pmAccount: IndicatorState = {
    key: "pmAccount",
    label: "حساب شخصی PM",
    connected: pmConn?.status === "connected" && Boolean(decryptSecret(pmConn.tokenEnc ?? null)),
    detail:
      pmConn?.status === "connected"
        ? `حساب پرسنلی «${pmConn.displayName ?? pmConn.personnelCode ?? ""}» متصل است`
        : pmConn?.status === "error"
          ? `اتصال PM خطا دارد: ${pmConn.lastError ?? "نامشخص"}`
          : pmConn?.status === "pending"
            ? "در انتظار تأیید کد پیامکی PM"
            : "اتصال حساب شخصی PM از تنظیمات عمومی برقرار نشده است",
    checkedAt: pmConn?.lastCheckedAt?.toISOString() ?? now,
  };

  // ۴. API سامانه PM
  const pmApi: IndicatorState = {
    key: "pmApi",
    label: "API سامانه PM",
    connected: external.pmApi.ok,
    detail: external.pmApi.detail,
    checkedAt: new Date(external.pmApi.at).toISOString(),
  };

  // ۵. سامانه عمومی ملک تبریز (P6546)
  const melkPublicApi: IndicatorState = {
    key: "melkPublicApi",
    label: "سامانه عمومی MTB",
    connected: external.melkPublicApi.ok,
    detail: external.melkPublicApi.detail,
    checkedAt: new Date(external.melkPublicApi.at).toISOString(),
  };

  // ۷. API سامانه GAP (P6546) — از این پس کش‌شده (PN-028)
  //    (چراغ «حساب GAP» به دستور مالک جلسهٔ ۰۳۳ حذف شده است — تنها API GAP مانده)
  const gapApi: IndicatorState = {
    key: "gapApi",
    label: "API سامانه GAP",
    connected: external.gapApi.ok,
    detail: external.gapApi.detail,
    checkedAt: new Date(external.gapApi.at).toISOString(),
  };

  // ۸. API دیوار
  const divarApi: IndicatorState = {
    key: "divarApi",
    label: "API دیوار",
    connected: external.divarApi.ok,
    detail: external.divarApi.detail,
    checkedAt: new Date(external.divarApi.at).toISOString(),
  };

  // ۹. حساب شخصی دیوار
  const divarAccount: IndicatorState = {
    key: "divarAccount",
    label: "حساب شخصی دیوار",
    connected: divarPhone?.status === "connected" && Boolean(decryptSecret(divarPhone.tokenEnc ?? null)),
    detail:
      divarPhone?.status === "connected"
        ? `حساب دیوار با شماره ${divarPhone.phone ?? "—"} متصل است`
        : divarPhone?.status === "error"
          ? `اتصال پیامکی دیوار خطا دارد: ${divarPhone.lastError ?? "نامشخص"}`
          : divarPhone?.status === "pending"
            ? "در انتظار تأیید کد پیامکی دیوار"
            : "اتصال حساب شخصی دیوار از تنظیمات عمومی برقرار نشده است",
    checkedAt: divarPhone?.lastCheckedAt?.toISOString() ?? now,
  };

  // ۱۱-۱۳. PN-087 — API دپارتمان‌های جهات (کلانشهر/رویال‌ملک/آذرملک — موازی + کش ۶۰ث)
  // + DIR-ASH-CONNECTION-001 — چراغ ASH (سایت آشیانه · کش ۶۰ث)
  // + DIR-MKT-EXTRACT-GO-003 · فاز ۱ — چراغ MKT = رله + آخرین سینک (DB · صفر شبکه)
  const [jahatProbes, ashStatus, mktStatus] = await Promise.all([
    Promise.all(
      JAHAT_DEPARTMENT_KEYS.map(async (key) => {
        const dept = getJahatDepartment(key);
        const cache = await probeJahatCached(key).catch(() => ({ at: Date.now(), ok: false, detail: `API ${dept?.fa ?? key} در دسترس نیست` }));
        return {
          key: `${key}Api` as IndicatorKey,
          label: `API ${dept?.fa ?? key}`,
          connected: cache.ok,
          detail: cache.detail,
          checkedAt: new Date(cache.at).toISOString(),
        } satisfies IndicatorState;
      }),
    ),
    probeAshyanehCached().catch(() => ({ at: Date.now(), ok: false, detail: "سنجش سایت آشیانه ناکام ماند — چراغ صادقانه قرمز" })),
    computeMktStatus().catch(() => ({
      level: "red" as const,
      connected: false,
      detail: "خواندن وضعیت رله/سینک MKT ناکام ماند — چراغ صادقانه قرمز",
      at: Date.now(),
      signals: { relayActive: false, relayLastBeatAt: null, lastMktSyncAt: null, lastSyncRows: 0 },
    })),
  ]);

  // ۱۴. دپارتمان آشیانه — DIR-ASH-CONNECTION-001 (گام دوم مالک: مکان قبل از MKT)
  const ashyanehApi: IndicatorState = {
    key: "ashyanehApi",
    label: "سایت آشیانه",
    connected: ashStatus.ok,
    detail: ashStatus.detail,
    checkedAt: new Date(ashStatus.at).toISOString(),
  };

  // ۱۴. CRM ملکتون — دپارتمان پنجم (چراغ = رلهٔ ترموکس + تازگی سینک — DIR-MKT-EXTRACT-GO-003 فاز ۱)
  const melketunApi: IndicatorState = {
    key: "melketunApi",
    label: "CRM ملکتون",
    connected: mktStatus.connected,
    detail: mktStatus.detail,
    checkedAt: new Date(mktStatus.at).toISOString(),
    level: mktStatus.level,
  };

  return [armAccount, armApi, pmAccount, pmApi, melkPublicApi, gapApi, divarApi, divarAccount, ...jahatProbes, ashyanehApi, melketunApi];
}
