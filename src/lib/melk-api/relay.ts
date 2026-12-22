/**
 * رلهٔ موبایل ایرانی — PN-031 (شورای عالی ملکا · جلسهٔ فوق‌العاده ۰۳۷ · ۱۴۰۵/۰۷/۲۲)
 * ---------------------------------------------------------------------------
 * زمینه (کشف نهایی PN-030 · origin-geo-fence-diagnosis.json): فایروال ملک
 * تبریز کل ترافیک خارج از ایران را drop می‌کند — نه فقط ASN کانتینر ما؛
 * خروجی Cloudflare Workers (AS13335) هم بلاک شد (خطای 522). تنها مسیر باز:
 * IPهای داخل ایران.
 *
 * راهکار مصوب شورا-ن۰۳۷ (Pull-based Relay — الگوی دیوار/تلگرام):
 *   گوشی مالک (Poco F3 · IP ایرانی · Termux)
 *     ↕ اتصال خروجی (بدون پورت‌فورواردینگ) — long-poll امضاشده
 *   سرور ملکا (صف RelayQueue)
 *     ↑ armCall → proxyFetch (نقطهٔ یگانهٔ PN-030 · حالت رله)
 *
 * قرارداد احراز (عین PN-030 — همان پیام امضا):
 *   هدرها: X-Melka-Relay-Device · X-Melka-Timestamp · X-Melka-Signature
 *   پیام: "METHOD\npath\nsha256(body)\nts" — path مسیر روت رله است
 *   پنجرهٔ زمانی: ±۵ دقیقه (ضد replay)
 *
 * احراز دوجهته: پاسخ poll هم امضای «RELAY\nid\nmethod\nurl\nsha256(body)\nts»
 * دارد (فیلد sig در JSON) — گوشی پیش از اجرای هر درخواست، اصالتش را وارسی
 * می‌کند؛ حتی لو رفتن TLS هم به تزریق مقصد دلخواه منجر نمی‌شود (دفاع دولایه).
 *
 * قوانین پابرجا:
 *   · صفر لاگ محتوا — هیچ بدنه/هدر/توکنی در لاگ نمی‌نشیند (فقط شمارنده)
 *   · صفر auto_execute — گوشی فقط منتقل می‌کند؛ تصمیم‌گیر نیست
 *   · قفل ترتیب MELK_ARM_OFFLINE پابرجاست — برداشتن فقط پس از تست زندهٔ
 *     دروازهٔ مالک (رویهٔ چهارگامهٔ online-mode.json)
 *   · whitelist میزبان در هر دو سمت (سرور هنگام enqueue · گوشی هنگام اجرا)
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { db } from "@/lib/db";
import { isMelkTabrizHost } from "./proxy";
import { audit } from "@/lib/auth/session";
import { isChangesSessionActive } from "@/lib/changes/session";
import { readLcppStatus } from "@/sync/lists/kernel";

/** پنجرهٔ زمانی امضا (ضد replay) — عین TIMESTAMP_WINDOW_MS سمت Worker */
export const RELAY_TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;
/** مهلت اجرای یک درخواست روی گوشی قبل از انقضا (ثانیه)
 *  PN-035 (شورا-ن۰۵۷ · مشکل ۲): ۴۵ ← ۱۲۰ — نتیجهٔ دیرهنگام (گوشی در نردبان
 *  retry یا اجرای کند مقصد) دیگر با انقضای صف کشته نمی‌شود؛ مسیر برگشت
 *  /result تا ۱۲۰ ثانیه بعد از صف‌گذاری پذیرفته می‌شود.
 *  PN-068 (دستور مالک ۲۰۲۶-۱۱-۰۷ · نسل M گوشی): ۱۲۰ ← ۱۸۰ — دستهٔ ۲۴تایی با
 *  ۱۲ کارگر در بدترین حالت ~۱۰۰ث پردازش + زمان claim را نیاز دارد؛ TTL ۱۸۰ث
 *  به‌همراه پنجرهٔ احیای ۶۰ث (expiredRecently) مسیر برگشت را بدون قربانی باز
 *  نگه می‌دارد. سقف انتظار armCall (120s) دست‌نخورده — آیتم کندتر از آن به
 *  هرحال در فراخواننده خطا می‌خورد، نه در صف. */
export const RELAY_ITEM_TTL_S = 300;

/** DIR-RELAY-UNLIMITED-001 (دستور مالک ۲۰۲۶-۱۱-۱۴ · «بدون محدودیت حجم و زمان» ·
 *  نسل N گوشی): پنجرهٔ احیای نتیجهٔ دیرهنگام (ثانیه پس از TTL) ۶۰ ← ۱۲۰ —
 *  گوشی نسل N نتیجه‌ها را «جریانی» (به‌ازای موج) برمی‌گرداند؛ نتیجه‌ای که
 *  کمی بعد از TTL برسد دیگر از دست نمی‌رود — تا ۱۲۰ث فرصت احیا دارد.
 *  TTL نیز ۱۸۰ ← ۳۰۰ شد: دستهٔ ۴۸تایی با ۱۶ کارگر و مهلت سنگین ۵۰ث در
 *  بدترین حالت ~۲۰۰ث موج می‌خواهد. */
export const RELAY_RESULT_GRACE_S = 120;

/**
 * مهلت انتظار پیش‌فرض پاسخ رله — PN-036 (شورا-ن۰۵۸ · فاز ۴)
 * ۳۰ ← ۱۱۰ ثانیه: کارهای async در پس‌زمینهٔ سرور منتظر می‌مانند؛ فهرست‌های
 * سنگین (page_size=۵۰ · curl ۶۰ث گوشی) زمان واقعی نیاز دارند. سیگنالِ armCall
 * (AbortController) هر مهلت کوتاه‌تر را همچنان زودتر قطع می‌کند.
 */
export const RELAY_WAIT_DEFAULT_MS = 110_000;
/**
 * آستانهٔ «دستگاه برخط» — آخرین poll تا این عدد ثانیه پیش (میلی‌ثانیه)
 * رستاخیز R7 (فرمان مالک ۲۰۲۶-۱۱-۰۱: «اتصال به api سامانه‌های ملک‌تبریز برقرار
 * نمی‌شود») — ۹۰ ← ۲۴۰ ثانیه: گوشی با long-poll انتظارِ ۱۰۰ث (POLL_MAX_WAIT_S)
 * + رفت‌وبرگشت ~۳۵ث می‌خوابد و در آن پنجره lastSeen تازه نمی‌شود؛ با آستانهٔ ۹۰ث
 * سرور در انتهای هر poll گوشی را «آفلاین» می‌پنداشت → relayFetch خطای
 * RelayOfflineError → سینک با NETWORK_ERROR «ارتباط برقرار نشد» می‌مرد، در حالی
 * که گوشی زنده و مشغول کار بود (شاهد: served=1341 در همان روز). ۲۴۰ث =
 * ۱۰۰ث انتظار + ۳۵ث rtt + حاشیهٔ ایمن — بدون اثر بر آفلاین‌های واقعی (چرخهٔ
 * poll زنده هرگز >۴ دقیقه فاصله نمی‌اندازد).
 */
export const RELAY_ONLINE_WINDOW_MS = 240_000;

/* ── DIR-SUPER-STRUCT-001 (بخش ج · سیستم عصبی) ──────────────────────── */

/** فاصلهٔ ضربان قلب watchDog ترموکس (۳۰ث — عین دستور مالک) */
export const RELAY_HEARTBEAT_INTERVAL_MS = 30_000;
/** سه ضربان متوالی غایب (۹۰ث بی‌ضربان) = هشدار «رله قطع شده است» */
export const RELAY_HEARTBEAT_MISSED_WARN = 3;

/** سقف اندازهٔ بدنهٔ پاسخ گوشی (بایت — پایه) */
export const RELAY_MAX_RESULT_BYTES = 16 * 1024 * 1024;
/** PN-035 (فاز ۵) — سقف اندازهٔ دستهٔ هر poll (پاسخ ۴× سرور؛ کارگر موازی گوشی) */
export const RELAY_MAX_BATCH = 200;
/** PN-035 (فاز ۵) — اولویت درخواست‌های تعاملی (OTP/ورود) — مقدم بر سینک حجیم */
export const RELAY_PRIORITY_INTERACTIVE = 5;

/** DIR-RELAY-WEBSOCKET-001 (دیاگ ۲۰۲۶-۱۲-۲۲): اندپوینت‌های سبکِ «وضعیت» —
 *  proactive GETهای عمومی (enums/portalInfo/ریشهٔ gap). بدون این رتبه، پروب‌های
 *  وضعیت با اولویت ۰ پشت موج انبوه MKT (صدها آیتم) می‌ماندند، مهلت ۲۵-۴۵ثی
 *  می‌سوخت و قرص‌های «اتصال دپارتمان‌ها» در UI تا ابد «در حال بررسی…» می‌ماند.
 *  ۴ = بالاتر از انبوه (۰-۲)، پایین‌تر از تعاملی (۵) — جا نمی‌گیرد با OTP. */
export const RELAY_PRIORITY_STATUS_PROBE = 4;

/**
 * DIR-CHANGES-TILE-001 (گام سوم · دستور مالک ۲۰۲۶-۱۱-۱۹) — اولویت سقف:
 * کاشی «تغییرات» (ایجاد/تغییر کدآگهی و کد درخواست طبق نظر مالک) مقدم بر
 * OTP (۵) و سینک حجیم (۰-۲) جلا می‌شود — «تمام ظرفیت ترموکس در اختیار این کاشی».
 */
export const RELAY_PRIORITY_CHANGES = 10;
/** PN-039 (گام ۲) — اولویت صفحات کاتالوگ «درخواست‌ها» — پایان قحطی هفت‌روزه:
 *  هر صفحهٔ requests/list ~۵ثانیه هزینهٔ مبدأ دارد؛ پشت موج آگهی‌ها/غنی‌سازی‌ها
 *  (اولویت ۰) در TTL ۱۲۰ث انقضا می‌خورد (۴۷۲ expired شاهد). اولویت ۱ = گوشی در
 *  هر poll اول اینها را برمی‌دارد (ترتیب priority DESC) و مقدم بر OTP (۵) نیست. */
export const RELAY_PRIORITY_CATALOG_REQUESTS = 1;
/** PN-059 (دستور مالک ۲۰۲۶-۱۱-۰۲ — رفع کامل عدم اتصال): اولویت سینک اصلی
 *  شش‌خانوادهٔ CRM (realtor-reports/* · realtors/list · visits/list ·
 *  trade-overviews/*). ریشهٔ شکایت: صفحات سینک اصلی با اولویت ۰ پشت موجِ
 *  غنی‌سازی LCPP (details/owner انبوه) می‌ایستادند؛ مهلت می‌سوخت و سینک
 *  با NETWORK_ERROR «ارتباط برقرار نشد» می‌مرد در حالی که رله زنده بود.
 *  اولویت ۲ = مقدم بر موج حجیم (۰) و کاتالوگ (۱)، تابع OTP (۵). */
export const RELAY_PRIORITY_MAIN_SYNC = 2;
/** هدرهای عبوری مجاز — عین FORWARD_REQUEST_HEADERS سمت Worker */
export const RELAY_FORWARD_HEADERS: readonly string[] = ["authorization", "content-type", "accept"];

// ───────────────────────── پیکربندی و وضعیت ─────────────────────────

/** حالت رله فعال است؟ (MELK_ARM_RELAY_MODE=mobile) */
export function relayModeActive(): boolean {
  return (process.env.MELK_ARM_RELAY_MODE ?? "").trim() === "mobile";
}

/** وضعیت پیکربندی رله — برای نمای اتصال و شاهدها (بدون راز) */
export function relayConfigStatus(): { mode: string; active: boolean } {
  const mode = (process.env.MELK_ARM_RELAY_MODE ?? "").trim();
  return { mode: mode || "off", active: mode === "mobile" };
}

// ───────────────────────── ابزار رمزنگاری (Node crypto — sync و ساده) ─────────────────────────

/** sha256 — PN-035: ورودی می‌تواند متن (utf8) یا بایت خام باشد (بدنهٔ gzip) */
function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** HMAC-SHA256(secret, message) → هگز — سازگار با قرارداد PN-030 */
export function relayHmacHex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

/** مقایسهٔ زمان-ثابت دو رشتهٔ هگز (بدون نشت بایت) */
export function relayTimingSafeEq(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** پیام امضای درخواست گوشی → سرور — عین قرارداد PN-030
 *  PN-035 (فاز ۶): بدنهٔ فشرده (gzip) به‌صورت بایت خام امضا می‌شود —
 *  sha256 روی همان بایت‌های سیم؛ دو سو همیشه یک دیجست می‌سازند. */
export function relayAuthMessage(method: string, path: string, bodyText: string | Buffer, ts: string): string {
  return `${method}\n${path}\n${sha256(bodyText)}\n${ts}`;
}

/** پیام امضای سرور → گوشی (احراز دوجهتهٔ آیتم صف) */
export function relayItemSignature(item: { id: string; method: string; url: string; body: string | null }, enqueuedAtMs: number, secret: string): string {
  return relayHmacHex(secret, `RELAY\n${item.id}\n${item.method}\n${item.url}\n${sha256(item.body ?? "")}\n${String(enqueuedAtMs)}`);
}

// ───────────────────────── احراز دستگاه (poll/result) ─────────────────────────

export interface RelayAuthResult {
  ok: boolean;
  status: number;
  error?: string;
  /** PN-031-G (شورا-ن۰۴۷) — نام هدرهای احرازی که در درخواست نایافته/خالی بودند.
   * صرفاً نام هدر (دانش عمومی) — هیچ مقدار/امضا/رازی در آن نمی‌نشیند (قانون صفر لاگ محتوا). */
  missing?: string[];
  /** PN-031-E — زمان سرور در لحظهٔ رد (میلی‌ثانیه) — کلاینت با آن آفست ساعت خود را اصلاح می‌کند */
  serverTime?: number;
  device?: { id: string; deviceId: string; secret: string };
}

/**
 * PN-031-E — ردپای ردهای Poll/Result (ریشه‌یابی «Bootstrap موفق، Poll ناموفق»).
 * پیش از این، هر رد احراز بدون هیچ ردی ناپدید می‌شد؛ مالک فقط «ناموفق» می‌دید.
 * قانون صفر لاگ محتوا پابرجاست: دلیل رد + deviceId (بدون امضا/راز/بدنه) و
 * حداکثر یک رکورد به‌ازای دستگاه/دلیل در ۵ دقیقه (ضد سیل لاگ).
 */
const relayRejectTrace = new Map<string, number>();
function noteRelayReject(deviceId: string, reason: string): void {
  const key = `${deviceId || "?"}|${reason}`;
  const now = Date.now();
  if (now - (relayRejectTrace.get(key) ?? 0) < 5 * 60_000) return;
  relayRejectTrace.set(key, now);
  if (relayRejectTrace.size > 200) {
    // خانه‌تکانی — نگاشت دیرتر از ۱ ساعت حذف می‌شود
    for (const [k, t] of relayRejectTrace) if (now - t > 3_600_000) relayRejectTrace.delete(k);
  }
  void audit("RELAY_POLL_REJECT", "public", `رد Poll/Result امضاشده: ${reason}${deviceId ? ` · دستگاه: ${deviceId}` : ""}`).catch(() => {});
}

/**
 * وارسی هدرهای احراز دستگاه روی یک درخواست poll/result.
 * فقط deviceId + HMAC معتبر + پنجرهٔ زمانی + عدم ابطال.
 * PN-035: بدنهٔ درخواست می‌تواند بایت خام باشد (gzip — امضا روی بایت‌های سیم).
 */
export async function verifyRelayRequestAuth(
  method: string,
  path: string,
  rawBody: string | Buffer,
  headers: Headers
): Promise<RelayAuthResult> {
  const deviceId = headers.get("X-Melka-Relay-Device")?.trim() ?? "";
  const ts = headers.get("X-Melka-Timestamp")?.trim() ?? "";
  const sig = headers.get("X-Melka-Signature")?.trim() ?? "";
  if (!deviceId || !ts || !sig) {
    // PN-031-G — نام هدرهای غایب در ردپا و پاسخ: ریشهٔ «missing auth headers»
    // تکراری مالک (گوشی هدرِ خالی می‌فرستاد؛ curl هدر با مقدار خالی را بی‌صدا
    // حذف می‌کند). از این پس یک نگاه به لاگ/پاسخ می‌گوید کدام هدر نرسیده است.
    const missing = [
      ...(deviceId ? [] : ["X-Melka-Relay-Device"]),
      ...(ts ? [] : ["X-Melka-Timestamp"]),
      ...(sig ? [] : ["X-Melka-Signature"]),
    ];
    noteRelayReject(deviceId, `missing auth headers (${missing.join(", ")})`);
    return { ok: false, status: 403, error: "missing auth headers", missing, serverTime: Date.now() };
  }
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > RELAY_TIMESTAMP_WINDOW_MS) {
    // stale request — شایع‌ترین ریشهٔ خاموش: اختلاف ساعت گوشی (PN-031-E)
    noteRelayReject(deviceId, "stale request");
    return { ok: false, status: 403, error: "stale request", serverTime: Date.now() };
  }
  const device = await db.relayDevice.findUnique({ where: { deviceId } });
  if (!device) {
    noteRelayReject(deviceId, "unknown device");
    return { ok: false, status: 403, error: "unknown device", serverTime: Date.now() };
  }
  if (device.revokedAt) {
    noteRelayReject(deviceId, "device revoked");
    return { ok: false, status: 403, error: "device revoked", serverTime: Date.now() };
  }
  const expected = relayHmacHex(device.secret, relayAuthMessage(method, path, rawBody, ts));
  if (!relayTimingSafeEq(expected, sig.toLowerCase())) {
    noteRelayReject(deviceId, "forbidden (signature mismatch)");
    return { ok: false, status: 403, error: "forbidden", serverTime: Date.now() };
  }
  return { ok: true, status: 200, device: { id: device.id, deviceId: device.deviceId, secret: device.secret } };
}

// ───────────────────────── مدیریت دستگاه ─────────────────────────

/** تولید راز دستگاه ۶۴-هگز و کد راه‌اندازی یک‌بارمصرف */
function freshDeviceSecret(): string {
  return randomBytes(32).toString("hex");
}
function freshEnrollCode(): string {
  return randomBytes(18).toString("hex");
}
function freshDeviceId(label: string): string {
  const slug = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 18) || "relay";
  return `${slug}-${randomBytes(3).toString("hex")}`;
}

/** ثبت دستگاه تازه — فقط مالک (روت admin) صدا می‌زند */
export async function createRelayDevice(label: string, enrolledBy: string): Promise<{
  deviceId: string;
  secret: string;
  enrollCode: string;
  enrollExpires: Date;
  maxAttempts: number;
}> {
  const secret = freshDeviceSecret();
  const enrollCode = freshEnrollCode();
  // DIR-RELAY-UNLIMITED-001 (دستور مالک ۲۰۲۶-۱۱-۱۴ · «کدنصب هیچگونه محدودیت
  // نداشته باشد به خصوص محدودیت زمانی»): پنجرهٔ اعتبار ۳۰ دقیقه ← ۳۰ روز
  // (پیش‌فرض؛ RELAY_ENROLL_TTL_HOURS قابل تنظیم) و سقف دانلود ۳ ← ۹۹.
  // سوختن نهایی همچنان فقط با اولین Poll موفق گوشی (قرارداد PN-031-C).
  // ۳۰ روز به‌جای «بی‌نهایت»: بهداشت امنیتی — کد یک‌بارمصرفِ بی‌انقضا اگر لو
  // برود، ابطال مالک تنها راه بستنش می‌ماند؛ پنجرهٔ بلند اما محدود، هر نشت
  // احتمالی را خودبه‌خود می‌بندد و برای مالک عملاً «بدون محدودیت» است.
  const enrollTtlHours = Math.max(1, Number(process.env.RELAY_ENROLL_TTL_HOURS ?? "720") || 720);
  const enrollExpires = new Date(Date.now() + enrollTtlHours * 3600 * 1000);
  const maxAttempts = Math.max(3, Number(process.env.RELAY_ENROLL_MAX_ATTEMPTS ?? "99") || 99);
  await db.relayDevice.create({
    data: {
      deviceId: freshDeviceId(label),
      secret,
      label: label.trim().slice(0, 60),
      enrollCode,
      enrollExpires,
      maxAttempts,
      enrolledBy,
    },
  });
  // deviceId پس از create معلوم است — مجدداً می‌خوانیم (slug ممکن است کوتاه شده باشد)
  const device = await db.relayDevice.findFirst({ where: { enrollCode }, orderBy: { id: "desc" } });
  return { deviceId: device?.deviceId ?? "", secret, enrollCode, enrollExpires, maxAttempts };
}

// ───────────────────────── کد راه‌اندازی بخشنده (PN-031-C · شورا-ن۰۴۰) ─────────────────────────

/**
 * دلایل رد کد راه‌اندازی — هر دلیل پیام دقیق و متمایز دارد (کار ۵ سند ۰۴۰):
 *   invalid — چنین کدی صادر نشده (غلط تایپی/کامل نبودن)
 *   revoked — دستگاه صاحب کد باطل شده
 *   used    — نصب کامل شده (اولین Poll آمده) → «کد سوخته» واقعی
 *   limit   — ۳ تلاش دانلود مصرف شده (تلاش چهارم) → «کد سوخته»
 *   expired — پنجرهٔ ۳۰ دقیقه گذشته → «کد منقضی»
 */
export type EnrollRejectReason = "invalid" | "revoked" | "used" | "limit" | "expired";

export interface EnrollCodeView {
  state: "waiting" | "installing" | "enrolled" | "burned-limit" | "burned-used" | "expired" | "revoked" | "absent";
  attemptCount: number;
  maxAttempts: number;
  lastAttemptAt: string | null;
  enrollExpires: string | null;
  enrolledAt: string | null;
}

/** شمارش تلاش + وضعیت کد یک دستگاه (بدون راز) — برای code-status و UI */
export function relayEnrollState(d: {
  enrollCode: string | null;
  enrollExpires: Date | null;
  attemptCount: number;
  maxAttempts: number;
  lastAttemptAt: Date | null;
  enrolledAt: Date | null;
  revokedAt: Date | null;
  lastSeenAt: Date | null;
}): EnrollCodeView {
  const base = {
    attemptCount: d.attemptCount,
    maxAttempts: d.maxAttempts,
    lastAttemptAt: d.lastAttemptAt?.toISOString() ?? null,
    enrollExpires: d.enrollExpires?.toISOString() ?? null,
    enrolledAt: d.enrolledAt?.toISOString() ?? null,
  };
  if (d.revokedAt) return { ...base, state: "revoked" };
  if (d.enrolledAt) return { ...base, state: "enrolled" };
  if (!d.enrollCode) return { ...base, state: "absent" };
  if (d.attemptCount >= d.maxAttempts) return { ...base, state: "burned-limit" };
  if (!d.enrollExpires || d.enrollExpires.getTime() < Date.now()) return { ...base, state: "expired" };
  // کد زنده: اگر تلاشی شده «در حال نصب» است، وگرنه منتظر نخستین تلاش
  return { ...base, state: d.attemptCount > 0 || d.lastSeenAt ? "installing" : "waiting" };
}

/**
 * مصرفِ بخشندهٔ کد راه‌اندازی — فقط روت bootstrap عمومی (PN-031-C).
 *
 * تفاوت با PN-031 (درس چرخهٔ خطای ۴۰۳ جلسهٔ ۰۴۰): کد در «تلاش ناموفق» نمی‌سوزد.
 * هر دانلود موفق bootstrap فقط attemptCount را زیاد می‌کند (تا سقف maxAttempts=۳)
 * و enrollCode را نگه می‌دارد؛ سوختن نهایی فقط با اولین Poll موفق گوشی است
 * (markRelayEnrollCompleted) — یعنی مالک با همان کد تا ۳ بار می‌تواند اسکریپت
 * را بگیرد و اگر وسط کار گوشی/شبکه خطا داد، همان کد دوباره کار می‌کند.
 */
export async function consumeEnrollCode(
  code: string,
  ip: string
): Promise<{ ok: true; device: { deviceId: string; secret: string; label: string; attemptCount: number; maxAttempts: number } } | { ok: false; reason: EnrollRejectReason; retryAfterMinutes?: number }> {
  const device = await db.relayDevice.findFirst({ where: { enrollCode: code } });
  if (!device) return { ok: false, reason: "invalid" };
  if (device.revokedAt) return { ok: false, reason: "revoked" };
  if (device.enrolledAt) return { ok: false, reason: "used" };
  if (!device.enrollExpires || device.enrollExpires.getTime() < Date.now()) {
    return { ok: false, reason: "expired" };
  }
  if (device.attemptCount >= device.maxAttempts) return { ok: false, reason: "limit" };
  // ثبت تلاش — کد هنوز زنده است؛ سوختن با اولین Poll موفق رخ می‌دهد
  await db.relayDevice.update({
    where: { id: device.id },
    data: { attemptCount: { increment: 1 }, lastAttemptAt: new Date(), lastIp: ip },
  });
  return {
    ok: true,
    device: {
      deviceId: device.deviceId,
      secret: device.secret,
      label: device.label,
      attemptCount: device.attemptCount + 1,
      maxAttempts: device.maxAttempts,
    },
  };
}

/**
 * تکمیل نصب — اولین Poll موفق گوشی (کار ۳ سند ۰۴۰).
 * اینجا کد واقعاً می‌سوزد: enrolledAt ثبت می‌شود (enrollCode حفظ می‌شود تا
 * «سوختهٔ کامل» در برابر «نامعتبر» تشخیص داده شود — enrolledAt علامت سوختن است
 * و روت bootstrap پیش از هر چیز آن را چک می‌کند). خروجی: تعداد رکوردهای تازه‌تکمیل (۰/۱).
 */
export async function markRelayEnrollCompleted(deviceId: string): Promise<number> {
  const r = await db.relayDevice.updateMany({
    where: { deviceId, enrolledAt: null, enrollCode: { not: null } },
    data: { enrolledAt: new Date(), enrollExpires: null },
  });
  return r.count;
}

/**
 * PN-031-E (فاز C) — به‌روزرسانی lastSeen در هر Poll موفق، حتی با صف خالی.
 * ریشهٔ بن‌بست ساختاری («مرغ و تخم‌مرغ»): پیش از این فقط claim آیتم صف
 * lastSeenAt را به‌روز می‌کرد؛ اما anyRelayDeviceOnline (پیش‌شرط صف‌گذاری
 * armCall) به همین lastSeenAt نگاه می‌کند. نتیجه: گوشی هر ۲۰ ثانیه Poll
 * موفق می‌زد اما با صف خالی هرگز «برخط» نمی‌شد → armCall هرگز صف‌گذاری
 * نمی‌کرد → صف همیشه خالی می‌ماند → رله هرگز هیچ درخواستی جابه‌جا نمی‌کرد.
 * با این تابع هر Poll موفق = حضور زندهٔ دستگاه (پنجرهٔ ۹۰ ثانیه‌ای).
 */
export async function noteRelayPollSeen(deviceId: string): Promise<void> {
  await db.relayDevice.updateMany({
    where: { deviceId, revokedAt: null },
    data: { lastSeenAt: new Date() },
  });
}

/* ═════════════ DIR-SUPER-STRUCT-001 (بخش ج · ۱) — ضربان قلب watchDog ═════════════ */

/**
 * ثبت ضربان قلب watchDog ترموکس — POST /api/mobile-relay/heartbeat (امضاشده).
 * watchDog هر ۳۰ث یک پیام کوچک «من زنده‌ام (و رله زنده/درحال‌بازآید)» می‌فرستد؛
 * سه ضربان متوالی غایب = هشدار قطعی در داشبورد. lastSeenAt هم تازه می‌شود تا
 * پیش‌شرط صف‌گذاری armCall (anyRelayDeviceOnline) در سکون صف خاموش نماند.
 * قانون صفر لاگ محتوا: فقط وضعیت بولی — هیچ بدنه/هدر/رازی ثبت نمی‌شود.
 */
export async function noteRelayHeartbeat(deviceId: string, alive: boolean): Promise<void> {
  await db.relayDevice.updateMany({
    where: { deviceId, revokedAt: null },
    data: { lastHeartbeatAt: new Date(), lastSeenAt: new Date() },
  });
  if (!alive) {
    // noteRelayReject خودش sync است (بهترین-تلاش audit درون آن void می‌شود) —
    // در اینجا .catch ناممکن است چون خروجی void است (tsc صفر خطا).
    noteRelayReject(deviceId, "watchdog: relay process down");
  }
}

/** نمای سلامت ضربان — مصرف‌کننده: four-lists (داشبورد) + relayOverview (تنظیمات) */
export interface RelayHeartbeatSummary {
  status: "alive" | "warning" | "silent";
  lastHeartbeatAt: string | null;
  lastSeenAt: string | null;
  /** ثانیه از آخرین ضربان */
  sinceSec: number | null;
  /** ضربان‌های متوالی غایب (بر پایهٔ فاصلهٔ ۳۰ث — عین دستور مالک) */
  beatsMissed: number | null;
  /** نسل قدیمی بدون watchDog؟ — سلوک عقبه: قضاوت با فعالیت صف */
  legacy: boolean;
}

/**
 * جمع‌بندی ضربان برای تازه‌ترین دستگاه غیرابطال‌شده — دو سیگنال تلفیق:
 *   · ضربان watchDog (lastHeartbeatAt) — دقت ۳۰ث
 *   · فعالیت صف (dispatchedAt) — پوشش نسل‌های قدیمی بدون watchDog
 * حکم: alive · warning (ضربان کهنه اما صف فعال — نسل قدیمی یا watchDog تنها مرده)
 * · silent (سه+ ضربان غایب و صف ساکت ≥۹۰ث = «رله قطع شده است»).
 */
export async function relayHeartbeatSummary(): Promise<RelayHeartbeatSummary> {
  const device = await db.relayDevice.findFirst({
    where: { revokedAt: null },
    orderBy: [{ lastSeenAt: "desc" }],
    select: { lastHeartbeatAt: true, lastSeenAt: true },
  });
  if (!device || !device.lastSeenAt) {
    return { status: "silent", lastHeartbeatAt: device?.lastHeartbeatAt?.toISOString() ?? null, lastSeenAt: null, sinceSec: null, beatsMissed: null, legacy: false };
  }
  const now = Date.now();
  const beatMs = device.lastHeartbeatAt ? now - device.lastHeartbeatAt.getTime() : null;
  const sinceSec = beatMs !== null ? Math.max(0, Math.round(beatMs / 1000)) : null;
  const beatsMissed = beatMs !== null ? Math.floor(beatMs / RELAY_HEARTBEAT_INTERVAL_MS) : null;
  // فعالیت صف — سیگنال عقبه (نسل بدون watchDog زنده است اگر صف کار می‌کند)
  let queueActive = false;
  try {
    const cutoff = new Date(now - RELAY_HEARTBEAT_MISSED_WARN * RELAY_HEARTBEAT_INTERVAL_MS);
    const n = await db.relayQueue.count({ where: { dispatchedAt: { gte: cutoff } } });
    queueActive = n > 0;
  } catch {
    queueActive = false;
  }
  const legacy = device.lastHeartbeatAt === null;
  if (beatsMissed !== null && beatsMissed < RELAY_HEARTBEAT_MISSED_WARN) {
    return { status: "alive", lastHeartbeatAt: device.lastHeartbeatAt?.toISOString() ?? null, lastSeenAt: device.lastSeenAt.toISOString(), sinceSec, beatsMissed, legacy };
  }
  if (beatsMissed !== null && beatsMissed >= RELAY_HEARTBEAT_MISSED_WARN && !queueActive) {
    return { status: "silent", lastHeartbeatAt: device.lastHeartbeatAt?.toISOString() ?? null, lastSeenAt: device.lastSeenAt.toISOString(), sinceSec, beatsMissed, legacy };
  }
  // ضربان کهنه اما صف فعال (نسل قدیمی یا watchDog تنها مرده) — هشدار نرم
  return { status: "warning", lastHeartbeatAt: device.lastHeartbeatAt?.toISOString() ?? null, lastSeenAt: device.lastSeenAt.toISOString(), sinceSec, beatsMissed, legacy };
}

/* ═════════════ DIR-SUPER-STRUCT-001 (بخش ج · ۲) — مانیفست کار ═════════════ */

export interface RelayJobManifest {
  /** آیا کار فهرست‌ها/تغییرات همین حالا جاری است؟ */
  running: boolean;
  /** نشست تمام‌ظرفیت کاشی تغییرات فعال است؟ (اولویت رله سقف ۱۰) */
  changesSession: boolean;
  /** فهرست جاری — m1|m2|m3 از فاز LCPP (نگاشت مستقیم کاشی) */
  list: "m1" | "m2" | "m3" | null;
  listLabel: string | null;
  /** P0 = فاز A حیاتی · P1 = فاز B غنی‌سازی (زبان دستور مالک) */
  phase: "P0" | "P1" | null;
  progressPct: number;
  fetched: number;
  written: number;
  /** توضیح فارسی یک‌خطی برای بنر ترموکس */
  note: string | null;
  /** شمار آیتم صف در انتظار/در پرواز (بستگی رله به مغز) */
  queue: { pending: number; dispatched: number };
}

const MANIFEST_LIST_LABELS: Record<string, string> = {
  "m1-arm-listings": "فهرست آگهی‌ها",
  "m2-arm-requests": "فهرست درخواست‌ها",
  "m9-transactions": "فهرست معاملات",
};

/**
 * مانیفست کار جاری — «مغز به دست‌ها می‌گوید چه می‌کند»: در پاسخ poll به رله
 * می‌رسد تا بنر «دستور کار جاری» را چاپ کند. اطلاعات‌اند صرفاً — دستورات
 * اجرایی عین همیشه به‌صورت آیتم‌های امضاشدهٔ صف صادر می‌شوند (رله تصمیم‌گیر
 * نیست؛ قانون صفر auto-execute پابرجا — «رله فقط منتقل می‌کند»).
 */
export async function relayJobManifest(): Promise<RelayJobManifest> {
  const lcpp = readLcppStatus();
  let changesSession = false;
  try {
    changesSession = isChangesSessionActive();
  } catch {
    changesSession = false;
  }
  let list: "m1" | "m2" | "m3" | null = null;
  let phase: "P0" | "P1" | null = null;
  let listLabel: string | null = null;
  let progressPct = 0;
  let fetched = 0;
  let written = 0;
  if (lcpp.running) {
    for (const [id, st] of Object.entries(lcpp.lists)) {
      if (st.phase === "fast-pass" || st.phase === "deep-pass") {
        list = id === "m1-arm-listings" ? "m1" : id === "m2-arm-requests" ? "m2" : id === "m9-transactions" ? "m3" : null;
        listLabel = MANIFEST_LIST_LABELS[id] ?? null;
        phase = st.phase === "fast-pass" ? "P0" : "P1";
        progressPct = st.progressPct ?? 0;
        fetched = st.fetched ?? 0;
        written = st.written ?? 0;
        break;
      }
    }
  }
  let queue = { pending: 0, dispatched: 0 };
  try {
    const [pending, dispatched] = await Promise.all([
      db.relayQueue.count({ where: { status: "pending" } }),
      db.relayQueue.count({ where: { status: "dispatched" } }),
    ]);
    queue = { pending, dispatched };
  } catch {
    /* شمارش بهترین-تلاش */
  }
  const running = lcpp.running || changesSession;
  const note = list && phase
    ? `دستور کار جاری: ${listLabel} — لایهٔ ${phase === "P0" ? "حیاتی (P0)" : "غنی‌سازی (P1)"}${progressPct > 0 ? ` · ${progressPct}٪` : ""}`
    : changesSession
      ? "حالت تمام‌ظرفیت کاشی تغییرات — تمام ظرفیت ترموکس در اختیار تغییرات"
      : running
        ? "چرخهٔ فهرست‌ها جاری است"
        : null;
  return { running, changesSession, list, listLabel, phase, progressPct, fetched, written, note, queue };
}

/* ═════════════ DIR-SUPER-STRUCT-001 (بخش ج · ۴) — حالت مخفی‌کاری ═════════════ */

export interface RelayStealthProfile {
  enabled: boolean;
  /** سقف تماس ARM در دقیقه — ۲۰ = «هر ~۳ ثانیه یک درخواست» عین مثال مالک */
  ratePerMin: number;
  /** جیتار درصدی بین تماس‌ها (رفتار انسانی — نه ضربان ساعت) */
  jitterPct: number;
  updatedAt: string | null;
}

export const RELAY_STEALTH_DEFAULT: RelayStealthProfile = { enabled: false, ratePerMin: 20, jitterPct: 20, updatedAt: null };

function stealthPath(): string {
  return join(process.env.MELK_LCPP_RUNTIME_DIR ?? join(process.env.MELKA_REPO_DIR ?? "/home/z/my-project", "upload", ".runtime"), "relay-stealth.json");
}

/** خواندن پروفایل مخفی‌کاری (فایل اجرایی — عین الگوی پرچم‌های force) */
export function readRelayStealthProfile(): RelayStealthProfile {
  try {
    const raw = JSON.parse(readFileSync(stealthPath(), "utf8")) as Partial<RelayStealthProfile>;
    return {
      enabled: raw.enabled === true,
      ratePerMin: Math.max(5, Math.min(60, Number(raw.ratePerMin) || RELAY_STEALTH_DEFAULT.ratePerMin)),
      jitterPct: Math.max(0, Math.min(50, Number(raw.jitterPct) || RELAY_STEALTH_DEFAULT.jitterPct)),
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    };
  } catch {
    return { ...RELAY_STEALTH_DEFAULT };
  }
}

/** نوشتن پروفایل مخفی‌کاری — فقط مالک (روت admin/relay/stealth) */
export function writeRelayStealthProfile(patch: { enabled?: boolean; ratePerMin?: number; jitterPct?: number }): RelayStealthProfile {
  const cur = readRelayStealthProfile();
  const next: RelayStealthProfile = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : cur.enabled,
    ratePerMin: patch.ratePerMin != null ? Math.max(5, Math.min(60, Math.floor(patch.ratePerMin))) : cur.ratePerMin,
    jitterPct: patch.jitterPct != null ? Math.max(0, Math.min(50, Math.floor(patch.jitterPct))) : cur.jitterPct,
    updatedAt: new Date().toISOString(),
  };
  mkdirSync(dirname(stealthPath()), { recursive: true });
  writeFileSync(stealthPath(), JSON.stringify(next, null, 1), "utf8");
  return next;
}

/**
 * وضعیت کد راه‌اندازی برای مالک — کار ۴ سند ۰۴۰ (لایهٔ سرویس، روت سبک).
 * بدون deviceId: تازه‌ترین دستگاهِ صاحب کد. خروجی بدون هیچ رازی.
 */
export async function getRelayCodeStatus(deviceId?: string): Promise<{
  found: boolean;
  deviceId?: string;
  label?: string;
  code?: EnrollCodeView;
}> {
  const device = deviceId
    ? await db.relayDevice.findUnique({ where: { deviceId } })
    : await db.relayDevice.findFirst({ where: { enrollCode: { not: null } }, orderBy: { id: "desc" } });
  if (!device) return { found: false };
  return {
    found: true,
    deviceId: device.deviceId,
    label: device.label,
    code: relayEnrollState(device),
  };
}

/** ابطال دستگاه — فقط مالک */
export async function revokeRelayDevice(deviceId: string): Promise<boolean> {
  const r = await db.relayDevice.updateMany({ where: { deviceId, revokedAt: null }, data: { revokedAt: new Date() } });
  return r.count > 0;
}

/** حضور دستگاه مجازی مرورگر (رویکرد B) — روت browser-poll صدا می‌زند */
export async function touchRelayDevice(deviceId: string, label: string): Promise<void> {
  const existing = await db.relayDevice.findUnique({ where: { deviceId } });
  if (!existing) {
    await db.relayDevice.create({
      data: {
        deviceId,
        secret: randomBytes(32).toString("hex"),
        label,
        enrolledAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
    return;
  }
  await db.relayDevice.update({ where: { id: existing.id }, data: { lastSeenAt: new Date(), ...(existing.revokedAt ? {} : {}) } });
}

// ───────────────────────── صف درخواست‌ها ─────────────────────────

/** انقضای آیتم‌های ماندده (pending/dispatched قدیمی) — خانه‌تکانی سبک */
export async function expireStaleRelayItems(): Promise<number> {
  const cutoff = new Date(Date.now() - RELAY_ITEM_TTL_S * 1000);
  const r = await db.relayQueue.updateMany({
    where: { status: { in: ["pending", "dispatched"] }, enqueuedAt: { lt: cutoff } },
    data: { status: "expired", completedAt: new Date(), error: "TTL" },
  });
  return r.count;
}

/** اثر انگشت یکتا برای دی‌داپ درخواست‌های همسان همزمان */
function requestFingerprint(method: string, url: string, headersJson: string | null, body: string | null): string {
  return sha256(`${method}\n${url}\n${headersJson ?? ""}\n${body ?? ""}`);
}

/** صف‌گذاری یک درخواست عبوری — نقطهٔ ورود armCall (تولید واقعی) و تست دروازه
 *  PN-035 (فاز ۵): پارامتر priority — درخواست‌های تعاملی (OTP/ورود) با اولویت ۵
 *  پیش از سینک حجیم صف می‌شوند؛ claim دسته‌ای با ترتیب priority DESC جلا می‌دهد. */
export async function enqueueRelayRequest(params: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string | null;
  source?: string;
  priority?: number;
}): Promise<{ id: string; fingerprint: string; attached: boolean }> {
  // دفاع در عمق — این تابع فقط میزبان whitelist شده را قبول می‌کند
  if (!isMelkTabrizHost(params.url)) throw new Error("relay: host not allowed");
  // هدرهای عبوری — فقط مجازها نگه داشته می‌شوند (عین Worker)
  const fwd: Record<string, string> = {};
  for (const h of RELAY_FORWARD_HEADERS) {
    const v = params.headers?.[h];
    if (v) fwd[h] = v;
  }
  const headersJson = Object.keys(fwd).length ? JSON.stringify(fwd) : null;
  const fingerprint = requestFingerprint(params.method, params.url, headersJson, params.body ?? null);

  // دی‌داپ: درخواست همسان در ۱۵ ثانیهٔ اخیر که هنوز تمام نشده → همان
  const dup = await db.relayQueue.findFirst({
    where: {
      fingerprint,
      status: { in: ["pending", "dispatched"] },
      enqueuedAt: { gt: new Date(Date.now() - 15_000) },
    },
    orderBy: { enqueuedAt: "desc" },
  });
  if (dup) return { id: dup.id, fingerprint, attached: true };

  const item = await db.relayQueue.create({
    data: {
      method: params.method.toUpperCase(),
      url: params.url,
      headersJson,
      body: params.body ?? null,
      fingerprint,
      source: params.source ?? "armCall",
      priority: Math.max(0, Math.min(params.priority ?? 0, 10)),
    },
  });
  // DIR-RELAY-WEBSOCKET-001 (فاز ۱) — اعلان بی‌درنگ گیت‌وی WS: به‌محض آماده‌بودن
  // کار، push می‌شود (بدون انتظار برای poll). قلاب سراسری = صفر import چرخه‌ای.
  (globalThis as { __melkaRelayWsNotify?: () => void }).__melkaRelayWsNotify?.();
  return { id: item.id, fingerprint, attached: false };
}

/* ═══════════════════════ DIR-MKT-LIVE-EXTRACTION (فاز ۳ · قانون ۲۱/۲۲) — رلهٔ ملکتون ═══════════════════════
 *
 * ملکتون (melketun.app + melketun.com) جزء قلمرو ملکا است (قانون ۲۲). خروجی مستقیم
 * کانتینر به هر دو IP ملکتون مسدود است (ECONNRESET — شاهد AuditLog
 * DIR_MKT_LIVE_PHASE1)؛ مسیر مشروع عبور: گوشی مالک (عین الگوی PN-035 ملک‌تبریز).
 *
 * مرزها:
 *   · whitelist میزبان — فقط melketun.app و melketun.com؛ هیچ مقصد دیگری.
 *   · صف‌گذاری جدا (source="mktCall") — نرخ با تاخیر قانون ۱۳ (۱.۵ث سایت عمومی ·
 *     ۳ث CRM) از سمت صداکننده کنترل می‌شود؛ اسکریپت گوشی هم پیش از اجرای آیتم
 *     ملکتون sleep می‌زند (دفاع دولایه).
 *   · نشست CRM — کوکی‌های Set-Cookie پاسخ (base64) در responseSetCookie ذخیره
 *     می‌شوند تا آداپتر mkt-relay-transport سشن Laravel را بازسازی کند.
 */

/** میزبانهای مجاز رلهٔ ملکتون — عین whitelist اسکریپت گوشی (relay-script.ts) */
export const MKT_RELAY_ALLOWED_HOSTS: readonly string[] = ["melketun.app", "melketun.com"];

/** آیا URL یک میزبان ملکتونِ مجاز است؟ */
export function isMktRelayHost(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && MKT_RELAY_ALLOWED_HOSTS.includes(u.host);
  } catch {
    return false;
  }
}

/** هدرهای عبوری مجاز رلهٔ ملکتون — نشست Laravel (Cookie/XSRF) + اینرسیا */
export const MKT_RELAY_FORWARD_HEADERS: readonly string[] = [
  "content-type", "accept", "accept-language", "cookie",
  "x-xsrf-token", "x-inertia", "x-requested-with",
  "user-agent", "referer", "origin",
];

/** صف‌گذاری درخواست عبوری ملکتون — فقط میزبانهای MKT (دفاع در عمق) */
export async function enqueueMktRelayRequest(params: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string | null;
  source?: string;
  priority?: number;
}): Promise<{ id: string; fingerprint: string; attached: boolean }> {
  if (!isMktRelayHost(params.url)) throw new Error("relay: mkt host not allowed");
  const fwd: Record<string, string> = {};
  for (const h of MKT_RELAY_FORWARD_HEADERS) {
    const v = params.headers?.[h];
    if (v) fwd[h] = v;
  }
  const headersJson = Object.keys(fwd).length ? JSON.stringify(fwd) : null;
  const fingerprint = requestFingerprint(params.method, params.url, headersJson, params.body ?? null);
  // دی‌داپ ۱۵ث — عین enqueueRelayRequest
  const dup = await db.relayQueue.findFirst({
    where: {
      fingerprint,
      status: { in: ["pending", "dispatched"] },
      enqueuedAt: { gt: new Date(Date.now() - 15_000) },
    },
    orderBy: { enqueuedAt: "desc" },
  });
  if (dup) return { id: dup.id, fingerprint, attached: true };
  const item = await db.relayQueue.create({
    data: {
      method: params.method.toUpperCase(),
      url: params.url,
      headersJson,
      body: params.body ?? null,
      fingerprint,
      source: params.source ?? "mktCall",
      priority: Math.max(0, Math.min(params.priority ?? 0, 10)),
    },
  });
  // DIR-RELAY-WEBSOCKET-001 (فاز ۱) — همان اعلان push بی‌درنگ
  (globalThis as { __melkaRelayWsNotify?: () => void }).__melkaRelayWsNotify?.();
  return { id: item.id, fingerprint, attached: false };
}

/** نتیجهٔ یک فراخوانی رلهٔ ملکتون */
export interface MktRelayResult {
  ok: boolean;
  status: number;
  contentType: string | null;
  body: string;
  /** خطوط خام Set-Cookie (پاسخ نشست‌ساز — login-store) */
  setCookieLines: string[];
  error: string | null;
}

/**
 * فراخوانی کامل ملکتون از طریق رلهٔ گوشی مالک — صف‌گذاری + انتظار تا نتیجه.
 * زمان‌بندی: گوشی هر ~۱-۲ث یک poll می‌زند (long-poll ۱۰۰ث)؛ حلقهٔ انتظار هر
 * ۷۰۰ms وضعیت آیتم را می‌خواند تا done/failed/expired یا سقف timeoutMs.
 */
export async function relayMktCall(params: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string | null;
  timeoutMs?: number;
  priority?: number;
}): Promise<MktRelayResult> {
  const timeoutMs = params.timeoutMs ?? 90_000;
  const { id } = await enqueueMktRelayRequest({
    method: params.method, url: params.url, headers: params.headers, body: params.body, priority: params.priority,
  });
  const t0 = Date.now();
  for (;;) {
    const item = await db.relayQueue.findUnique({ where: { id } });
    if (item) {
      if (item.status === "done") {
        let setCookieLines: string[] = [];
        if (item.responseSetCookie) {
          try {
            setCookieLines = Buffer.from(item.responseSetCookie, "base64").toString("utf8").split("\n").filter(Boolean);
          } catch { /* کوکی ناخوانا — خالی گزارش می‌شود */ }
        }
        return { ok: true, status: item.responseStatus ?? 0, contentType: item.responseContentType, body: item.responseBody ?? "", setCookieLines, error: null };
      }
      if (item.status === "failed" || item.status === "expired") {
        return { ok: false, status: item.responseStatus ?? 0, contentType: item.responseContentType, body: item.responseBody ?? "", setCookieLines: [], error: item.error ?? item.status };
      }
    }
    if (Date.now() - t0 > timeoutMs) {
      // TTL خودش آیتم را می‌بَرد — گزارش صادقانهٔ اتمام وقت
      await db.relayQueue.updateMany({ where: { id, status: { in: ["pending", "dispatched"] } }, data: { status: "expired", error: "mkt-timeout" } }).catch(() => undefined);
      return { ok: false, status: 0, contentType: null, body: "", setCookieLines: [], error: "timeout" };
    }
    await new Promise((r) => setTimeout(r, 700));
  }
}

/** PN-035 (فاز ۵) — آشکارساز اولویت: مسیرهای OTP/ورود (تعاملی) از هر سه سامانه
 *  PN-039 (گام ۲) — صفحات کاتالوگ درخواست‌ها (requests/list) با اولویت ۱:
 *  پایان قحطی صف — شاهد: ایستگاه requests از ۱۰ اکتبر راکد + ۴۷۲ expired. */
/**
 * آشکارساز اولویت — منبع یگانهٔ رتبه‌بندی صف.
 * DIR-CHANGES-TILE-001 (گام سوم): در «حالت تمام‌ظرفیت» کاشی تغییرات،
 * خانوادهٔ کنش‌های تغییرات (ایجاد/ویرایش/تاریخچه/رویداد/جستجوی کد) با
 * اولویت سقف ۱۰ صف می‌شوند و claim فقط همین خانواده + تعاملی‌ها را
 * برمی‌دارد — بقیه (سینک انبوه ۰-۲) تا پایان نشست صبر می‌کنند.
 */
export function relayPriorityForUrl(url: string): number {
  try {
    const p = new URL(url).pathname;
    // DIR-CHANGES-TILE-001 — آیا «حالت تمام‌ظرفیت» فعال است؟ (خوانش فایل سبک)
    let changesActive = false;
    try {
      changesActive = isChangesSessionActive();
    } catch {
      changesActive = false;
    }
    // خانوادهٔ «تغییرات کد درخواست + کدآگهی» — همیشه تعاملی (۵)؛ در نشست فعال ۱۰
    // DIR-OWNER-4STEPS-001 (گام دوم مالک ۱۴۰۵/۰۹/۰۵): users/create (ایجاد مشتری ثبت آگهی)
    // نیز عضو همین خانواده شد — در نشست فعالِ ثبت آگهیِ کاشی فایل‌یابی، زنجیرهٔ
    // کامل ثبت (users/create + properties/create + users/info/mobile-number) اولویت
    // سقف ۱۰ می‌گیرد: «اولویت اول ارسال و دریافت پیام در رلهٔ ترموکس».
    // DIR-CHANGES-EXEC-001: خانواده‌های TILE-002 که در ثبت‌نام اولویت جا مانده بودند
    // ثبت شدند — properties/owner · users/(update|info|delete) · request-events/
    // (update|delete|list) · requests/info. پیش از این ثبت، هر عملیات نوشتاری
    // TILE-002 نشست تمام‌ظرفیت را خودکار فعال می‌کرد و همین خانواده‌ها با اولویت ۰
    // پشت گیت claim (≥۵) TTL می‌سوختند (شاهد زندهٔ ۱۴۰۵/۰۸/۳۱: «مالک آگهی ۵۴۴۰۲
    // خوانده نشد» پس از ۲۲۵ث — properties/owner با اولویت ۰ هرگز جلا نشد).
    const isChangesWrite =
      /\/requests\/create(\/|$)/i.test(p) ||
      /\/requests\/update\/[^/]+/i.test(p) ||
      /\/requests\/info\/[^/]+/i.test(p) ||
      /\/request-events\/create(\/|$)/i.test(p) ||
      /\/request-events\/update\/[^/]+/i.test(p) ||
      /\/request-events\/delete\/[^/]+/i.test(p) ||
      /\/request-events\/list(\/|$)/i.test(p) ||
      /\/properties\/create(\/|$)/i.test(p) ||
      /\/properties\/update\/[^/]+/i.test(p) ||
      /\/properties\/info\/by-code\//i.test(p) ||
      /\/properties\/owner\/[^/]+/i.test(p) ||
      /\/users\/(update|info|create|delete)(\/|$|\/[^/]+)/i.test(p);
    if (isChangesWrite) return changesActive ? RELAY_PRIORITY_CHANGES : RELAY_PRIORITY_INTERACTIVE;
    if (changesActive && (/\/requests\/history\//i.test(p) || /\/requests\/details\//i.test(p) || /\/forms\/info\/category(\/|$)/i.test(p) || /\/request-event-types\/list(\/|$)/i.test(p))) {
      return RELAY_PRIORITY_CHANGES;
    }
    // DIR-CHANGES-EXEC-001 — در نشست فعال، requests/list = جستجوی کدِ کاشی تغییرات
    // (scanRequestRow · TILE-002 — درخواست بدون رکورد محلی) یا بازخوانی تعاملی M2.
    // تولیدکنندگان انبوه (LCPP/کاتالوگ/M4) در سه گیت نشست رد می‌شوند و آیتم
    // نمی‌سازند — پس سقف ۱۰ در عمل فقط به همین دو مسیر تعاملی می‌رسد.
    // (به‌روزرسانی قرارداد TILE-001: پیش از TILE-002، تغییرات هرگز requests/list
    // نمی‌خواند — «requests/list = ۱ در نشست» برای دنیای پیش از scan معتبر بود.)
    if (changesActive && /\/requests\/list(\/|$)/i.test(p)) return RELAY_PRIORITY_CHANGES;
    if (/\/authentication\/otp(\/|$)/i.test(p)) return RELAY_PRIORITY_INTERACTIVE;
    // PN-080 (حکم مالک ۲۰۲۶-۱۱-۱۰ · «بهینه‌سازی ثبت آگهی در سامانه arm»):
    // خانوادهٔ ثبت آگهی کنش تعاملی کاربر است — جستجو/ایجاد مالک (users/*) و
    // ثبت نهایی (properties/create). پیش‌تر با اولویت ۰ پشت موج سینک/غنی‌سازی
    // می‌ایستادند و مهلت ۱۱۰ثی armCall می‌سوخت. اکنون هم‌ردهٔ OTP (۵) — مقدم بر
    // سینک اصلی (۲)، کاتالوگ (۱) و موج حجیم (۰).
    if (
      /\/properties\/create(\/|$)/i.test(p) ||
      /\/users\/create(\/|$)/i.test(p) ||
      /\/users\/info\/mobile-number(\/|$)/i.test(p)
    ) {
      return RELAY_PRIORITY_INTERACTIVE;
    }
    // PN-059 — سینک اصلی شش‌خانوادهٔ CRM: مقدم بر موج غنی‌سازی انبوه
    if (
      /\/realtor-reports\//i.test(p) ||
      /\/realtors\/list(\/|$)/i.test(p) ||
      /\/visits\/list(\/|$)/i.test(p) ||
      /\/trade-overviews\//i.test(p)
    ) {
      return RELAY_PRIORITY_MAIN_SYNC;
    }
    if (/\/requests\/list(\/|$)/i.test(p)) return RELAY_PRIORITY_CATALOG_REQUESTS;
    // DIR-RELAY-WEBSOCKET-001 (دیاگ ۲۰۲۶-۱۲-۲۲) — اندپوینت‌های سبکِ وضعیت:
    // enums عمومی (statics/enums*) · portalInfo عمومی · ریشهٔ gap — GETهای کوچک
    // با پاسخ <۲KB؛ اولویت ۴ تا پیش از موج انبوه جلا شوند (توضیح کامل در ثابت).
    if (
      /\/statics\/enums(-persian)?(\/|$)/i.test(p) ||
      /\/public\/portalInfo(\/|$)/i.test(p) ||
      /gap-api\./i.test(new URL(url).host) && (p === "/" || p === "/api" || p === "/api/" || p === "")
    ) {
      return RELAY_PRIORITY_STATUS_PROBE;
    }
  } catch {
    /* نشانی نامعتبر — اولویت پیش‌فرض */
  }
  return 0;
}

/** شکل آیتمِ تحویل‌شده به گوشی (امضاشده برای احراز دوجهته) */
export interface RelayDispatchedItem {
  id: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
  sig: string;
  ts: number;
}

/** برداشتن اتمیک قدیمی‌ترین درخواست pending — با به‌روزرسانی مقید به وضعیت */
export async function claimNextRelayRequest(deviceId: string): Promise<RelayDispatchedItem | null> {
  const batch = await claimRelayBatch(deviceId, 1);
  return batch.length ? batch[0] : null;
}

/**
 * PN-035 (فاز ۵ · شورا-ن۰۵۷) — برداشتن اتمیک دسته‌ای تا سقف limit.
 * ترتیب: اولویت DESC (OTP/تعاملی مقدم) سپس enqueuedAt ASC (FIFO).
 * هر آیتم با updateMany مقید به status=pending برداشته می‌شود (بدون رقابت).
 */
export async function claimRelayBatch(deviceId: string, limit: number): Promise<RelayDispatchedItem[]> {
  const want = Math.max(1, Math.min(limit, RELAY_MAX_BATCH));
  await expireStaleRelayItems();
  const claimed: RelayDispatchedItem[] = [];
  const device = await db.relayDevice.findUnique({ where: { deviceId } });
  if (!device) return claimed;
  // DIR-CHANGES-TILE-001 (گام سوم · «تمام ظرفیت ترموکس در اختیار این کاشی»):
  // در نشست فعال فقط آیتم‌های اولویت ≥ تعاملی (۵) جلا می‌شوند — کنش‌های کاشی
  // تغییرات (۱۰) و OTP/ثبت (۵) مقدم‌اند؛ موج سینک/غنی‌سازی انبوه (۰-۲) صبر می‌کند.
  let changesActive = false;
  try {
    changesActive = isChangesSessionActive();
  } catch {
    changesActive = false;
  }
  const claimableWhere = changesActive ? { status: "pending" as const, priority: { gte: RELAY_PRIORITY_INTERACTIVE } } : { status: "pending" as const };
  let scanAttempts = 0;
  while (claimed.length < want && scanAttempts < 3) {
    scanAttempts += 1;
    const nextItems = await db.relayQueue.findMany({
      where: claimableWhere,
      orderBy: [{ priority: "desc" }, { enqueuedAt: "asc" }],
      take: want,
    });
    if (nextItems.length === 0) break;
    let progressed = false;
    for (const next of nextItems) {
      if (claimed.length >= want) break;
      const claimedOne = await db.relayQueue.updateMany({
        where: { id: next.id, status: "pending" },
        data: { status: "dispatched", dispatchedAt: new Date(), claimedBy: deviceId },
      });
      if (claimedOne.count === 1) {
        progressed = true;
        claimed.push({
          id: next.id,
          method: next.method,
          url: next.url,
          headers: next.headersJson ? (JSON.parse(next.headersJson) as Record<string, string>) : {},
          body: next.body,
          sig: relayItemSignature({ id: next.id, method: next.method, url: next.url, body: next.body }, next.enqueuedAt.getTime(), device.secret),
          ts: next.enqueuedAt.getTime(),
        });
      }
    }
    if (!progressed) break; // رقابت با دستگاه دیگر — یک بار دیگر (سقف ۳)
  }
  if (claimed.length > 0) {
    await db.relayDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    });
  }
  return claimed;
}

/** ثبت نتیجهٔ اجرا از سمت گوشی — روت result (تک‌آیتم) یا حلقهٔ دسته‌ای
 *  PN-035 (فاز ۲ · مشکل ۲): بخش‌بندی نتی‌جات — آیتمِ تازه‌منقضی‌شده (expired
 *  کمتر از ۶۰ ثانیه پس از TTL) که نتیجه‌اش رسیده «احیا» می‌شود (done/failed):
 *  مسیر برگشت دیگر با انقضای لحظه‌ای صف نمی‌شکند؛ پاسخِ حاضر = پاسخِ پذیرفته. */
export async function completeRelayRequest(params: {
  id: string;
  deviceId: string;
  httpStatus?: number;
  contentType?: string | null;
  body?: string | null;
  error?: string | null;
  /** DIR-MKT-LIVE-EXTRACTION — خطوط خام Set-Cookie (base64) برای بازسازی نشست ملکتون */
  setCookieB64?: string | null;
}): Promise<{ ok: boolean; status: number; error?: string }> {
  const item = await db.relayQueue.findUnique({ where: { id: params.id } });
  if (!item) return { ok: false, status: 404, error: "no such request" };
  // بخش‌بندی: آیتم expired تازه (کمتر از RELAY_RESULT_GRACE_S بعد از TTL) با نتیجهٔ رسیده احیا می‌شود
  const expiredRecently =
    item.status === "expired" && item.enqueuedAt.getTime() > Date.now() - (RELAY_ITEM_TTL_S + RELAY_RESULT_GRACE_S) * 1000;
  if (item.status !== "dispatched" && !expiredRecently) {
    return { ok: false, status: 409, error: `state=${item.status}` };
  }
  if (item.claimedBy !== params.deviceId) return { ok: false, status: 403, error: "claimed by another device" };
  const done = params.error
    ? { status: "failed", error: params.error.slice(0, 300) }
    : { status: "done", error: null };
  await db.relayQueue.update({
    where: { id: item.id },
    data: {
      status: done.status,
      completedAt: new Date(),
      responseStatus: params.httpStatus ?? null,
      responseContentType: params.contentType ?? null,
      responseBody: params.body ?? null,
      error: done.error,
      ...(params.setCookieB64 ? { responseSetCookie: params.setCookieB64.slice(0, 20_000) } : {}),
    },
  });
  await db.relayDevice.updateMany({
    where: { deviceId: params.deviceId },
    data: {
      lastSeenAt: new Date(),
      servedCount: { increment: 1 },
      ...(params.error ? { errorCount: { increment: 1 } } : {}),
      ...(item.dispatchedAt ? { lastRoundtripMs: Date.now() - item.dispatchedAt.getTime() } : {}),
    },
  });
  return { ok: true, status: 200 };
}

// ───────────────────────── سمت armCall — enqueue + انتظار ─────────────────────────

export class RelayOfflineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RelayOfflineError";
  }
}

/** آیا دستگاه برخطی در پنجرهٔ اخیر poll کرده؟ (پیش‌شرط صف‌گذاری) */
export async function anyRelayDeviceOnline(): Promise<boolean> {
  const since = new Date(Date.now() - RELAY_ONLINE_WINDOW_MS);
  const n = await db.relayDevice.count({
    where: { revokedAt: null, lastSeenAt: { gte: since } },
  });
  return n > 0;
}

/**
 * انتظار برای نتیجهٔ یک آیتم صف — poll داخلی DB (400ms) تا مهلت.
 * خروجی: Response کامل (proxyFetch سازگار) یا پرتاب خطا.
 */
export async function waitRelayResponse(itemId: string, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  // PN-035 (فاز ۳): سقف ۶۰ ← ۱۲۰ ثانیه — کار async در پس‌زمینهٔ سرور منتظر
  // می‌ماند (بدون گره HTTP باز)؛ هم‌تراز TTL صف؛ گره HTTP اپ همیشه < ۱ ثانیه است.
  const deadline = Date.now() + Math.min(Math.max(timeoutMs, 1_000), 120_000);
  while (true) {
    const item = await db.relayQueue.findUnique({ where: { id: itemId } });
    if (!item) throw new RelayOfflineError("رله: درخواست ناپدید شد.");
    if (item.status === "done") {
      const headers = new Headers();
      if (item.responseContentType) headers.set("content-type", item.responseContentType);
      headers.set("cache-control", "no-store");
      headers.set("x-melka-relay", "pass");
      return new Response(item.responseBody ?? "", { status: item.responseStatus ?? 200, headers });
    }
    if (item.status === "failed") {
      return new Response(item.error ?? "relay upstream error", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-melka-relay": "fail" },
      });
    }
    if (item.status === "expired") {
      throw new RelayOfflineError("رلهٔ موبایل در مهلت مقرر پاسخ برنگرداند (انقضای صف).");
    }
    if (Date.now() >= deadline) throw new RelayOfflineError("رلهٔ موبایل در مهلت مقرر پاسخ برنگرداند (تایم‌اوت).");
    if (signal?.aborted) throw new RelayOfflineError("رله: درخواست لغو شد.");
    await new Promise((r) => setTimeout(r, 400));
  }
}

/**
 * نقطهٔ اتصال proxyFetch — حالت رلهٔ موبایل.
 * فقط وقتی MELK_ARM_RELAY_MODE=mobile و میزبان ملک تبریزی است صدا می‌شود.
 */
export async function relayFetch(url: string, init: RequestInit, timeoutMs = RELAY_WAIT_DEFAULT_MS): Promise<Response> {
  const bodyText = init.body === undefined ? "" : typeof init.body === "string" ? init.body : null;
  if (bodyText === null) throw new RelayOfflineError("رله: بدنهٔ غیرمتنی در قرارداد نیست.");
  const online = await anyRelayDeviceOnline();
  if (!online) throw new RelayOfflineError("رلهٔ موبایل (Poco F3) متصل نیست — اسکریپت رله روی گوشی اجرا نیست.");
  const method = (init.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = {};
  const h = init.headers instanceof Headers ? init.headers : new Headers(init.headers);
  for (const [k, v] of h.entries()) headers[k.toLowerCase()] = v;
  // PN-035 (فاز ۵): اولویت تعاملی — OTP/ورود مقدم بر سینک حجیم جلا می‌شود
  const { id } = await enqueueRelayRequest({
    method,
    url,
    headers,
    body: bodyText || null,
    priority: relayPriorityForUrl(url),
  });
  return waitRelayResponse(id, timeoutMs, init.signal ?? undefined);
}

// ───────────────────────── نمای وضعیت (UI + شاهدها) ─────────────────────────

export async function relayOverview(): Promise<{
  mode: string;
  active: boolean;
  /** DIR-RELAY-WEBSOCKET-001 — وضعیت گیت‌وی WS (شمارنده‌ها؛ null = گیت‌وی غایب/قدیم) */
  ws: ReturnType<typeof import("./relay-ws").relayWsStats> | null;
  devices: Array<{
    deviceId: string;
    label: string;
    online: boolean;
    enrolledAt: string | null;
    lastSeenAt: string | null;
    servedCount: number;
    errorCount: number;
    lastRoundtripMs: number | null;
    revoked: boolean;
    /** PN-031-C — وضعیت کد بخشنده برای نمایش در UI تنظیمات */
    enroll: EnrollCodeView;
  }>;
  queue: { pending: number; dispatched: number; done24h: number; failed24h: number; expired24h: number };
}> {
  const since = new Date(Date.now() - RELAY_ONLINE_WINDOW_MS);
  const devices = await db.relayDevice.findMany({ orderBy: { id: "desc" }, take: 20 });
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
  const [pending, dispatched, done24h, failed24h, expired24h] = await Promise.all([
    db.relayQueue.count({ where: { status: "pending" } }),
    db.relayQueue.count({ where: { status: "dispatched" } }),
    db.relayQueue.count({ where: { status: "done", completedAt: { gte: dayAgo } } }),
    db.relayQueue.count({ where: { status: "failed", completedAt: { gte: dayAgo } } }),
    db.relayQueue.count({ where: { status: "expired", completedAt: { gte: dayAgo } } }),
  ]);
  // DIR-RELAY-WEBSOCKET-001 — وضعیت گیت‌وی WS در نمای رله (صفر محتوا · فقط شمارنده).
  // best-effort: نبود گیت‌وی (تست/محیط قدیم) هرگز نمای رله را نمی‌شکند.
  let ws: ReturnType<typeof import("./relay-ws").relayWsStats> | null = null;
  try {
    const { relayWsStats } = await import("./relay-ws");
    ws = relayWsStats();
  } catch {
    ws = null;
  }
  return {
    ...relayConfigStatus(),
    ws,
    devices: devices.map((d) => ({
      deviceId: d.deviceId,
      label: d.label,
      online: !d.revokedAt && !!d.lastSeenAt && d.lastSeenAt >= since,
      enrolledAt: d.enrolledAt?.toISOString() ?? null,
      lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
      servedCount: d.servedCount,
      errorCount: d.errorCount,
      lastRoundtripMs: d.lastRoundtripMs,
      revoked: !!d.revokedAt,
      enroll: relayEnrollState(d),
    })),
    queue: { pending, dispatched, done24h, failed24h, expired24h },
  };
}

/** تست دروازهٔ مالک — درخواست بی‌خطر ریشهٔ ARM (GET /) با انتظار نتیجه */
export async function runRelayGateTest(timeoutMs = 40_000): Promise<{
  ok: boolean;
  httpStatus?: number;
  roundtripMs: number;
  error?: string;
}> {
  const started = Date.now();
  const online = await anyRelayDeviceOnline();
  if (!online) return { ok: false, roundtripMs: 0, error: "دستگاه رله برخط نیست — اسکریپت روی گوشی اجرا نیست." };
  const { id } = await enqueueRelayRequest({
    method: "GET",
    url: "https://arus-api.melketabriz.ir/",
    source: "gate-test",
    priority: RELAY_PRIORITY_INTERACTIVE,
  });
  try {
    const res = await waitRelayResponse(id, timeoutMs);
    return { ok: true, httpStatus: res.status, roundtripMs: Date.now() - started };
  } catch (e) {
    return { ok: false, roundtripMs: Date.now() - started, error: (e as Error).message };
  }
}
