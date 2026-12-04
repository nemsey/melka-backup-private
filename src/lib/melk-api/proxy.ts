/**
 * پروکسی عبوری ملک تبریز — PN-030 (شورای عالی ملکا · جلسهٔ فوق‌العاده ۰۳۵ · لایهٔ ۱)
 * PN-031 (شورای عالی ملکا · جلسهٔ فوق‌العاده ۰۳۷): حالت سوم — رلهٔ موبایل
 * ایرانی (Pull-based).
 * ---------------------------------------------------------------------------
 * DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵ · ثالثاً) — مسیریابی هوشمند:
 * فایروال ملک تبریز فقط IPهای ایران را عبور میدهد؛ اما «همیشه فعال» نیست.
 * اکنون پیش از همهٔ تصمیمها، داوریِ زندهٔ «مسیر مستقیم باز است؟» (direct-probe.ts)
 * میآید: اگر میزبان مستقیماً در دسترس است (فایروال غیرفعال)، همهٔ ترافیک ملک
 * تبریز — از جمله بروزرسانی فهرستهای چهارگانه و ثبت فایل کاشی فایل‌یابی —
 * «مستقیم و بدون واسطهٔ رلهٔ ترموکس» میرود؛ در غیر این صورت عین ترتیب PN-031
 * (رلهٔ ترموکس) صادقانه ادامه مییابد. ترتیب تصمیم در proxyFetch:
 *   ۰) میزبان ملک تبریز نیست → fetch مستقیم (دیوار/کنترلها هرگز رله نمیشوند)
 *   ۱) داوری هوشمند: مسیر مستقیم باز → fetch مستقیم (بدون رلهٔ ترموکس)
 *   ۲) حالت سراسری رله (mobile) یا نشست عملیاتی + رلهٔ برخط → صف رله
 *   ۳) MELK_ARM_PROXY_URL → Worker کلودفلر (HMAC) · ۴) بقیه → fetch مستقیم
 * جایگزینهای هوشمند (failover خودکار — «فوق پیشرفته»):
 *   · مسیر رله انتخاب شد ولی رله در دسترس نبود (RelayOfflineError) → یک تلاش
 *     مستقیم صادقانه (direct-fallback).
 *   · مسیر مستقیم با «خطای سطح شبکه» شکست خورد → برای درخواستهای بی‌بدنه
 *     (GET/HEAD) یک تلاش از رله (relay-fallback)؛ POSTها تکرار خودکار
 *     نمیشوند (امنیت ارسال) و در فراخوانی بعدی از کشِ داوری، رله میروند.
 * ریشهٔ قطعی اتصال (تشخیص نهایی PN-029 + آزمون زندهٔ ۲۰۲۶-۱۲-۰۵): فایروال
 * ملک تبریز کل رنج ASN کانتینر (Alibaba Cloud — AS45102) را در سطح TCP drop
 * میکند؛ مسیر خروج به ایران سالم است (کنترل دیوار پاسخ داد: 403 وایِ دیوار).
 *
 * معماری (نقطهٔ یگانه — قانون ساختاری):
 *   client.ts (armCall + probeGet)
 *     └─ proxyFetch(url, init)  ← همین ماژول؛ تنها نقطهٔ خروج همهٔ فراخوانی‌ها
 *          ├─ میزبان جزو ملک تبریز نیست؟ → fetch مستقیم (کنترل‌ها/سرویسهای دیگر)
 *          ├─ مسیر مستقیم باز است؟ (direct-probe) → fetch مستقیم (بدون رله)
 *          ├─ مسیر رله (حالت سراسری/نشست عملیاتی) → صف رله (relayFetch)
 *          └─ در غیر این صورت: POST به Worker با احراز HMAC-SHA256
 *               X-Melka-Target     → نشانی کامل مقصد
 *               X-Melka-Timestamp  → پنجرهٔ ±۵ دقیقه (ضد replay)
 *               X-Melka-Signature  → HMAC("METHOD\npath?query\nsha256(body)\nts")
 *
 * امنیت:
 *   · فقط سه میزبان API ملک تبریز whitelist شده‌اند (عین Worker — دفاع در عمق)
 *   · بدنهٔ GET/HEAD خالی امضا می‌شود؛ فقط بدنهٔ رشته‌ای عبور می‌کند
 *   · بدون MELK_PROXY_SECRET، مسیر مستقیم انتخاب می‌شود (هرگز امضای خالی ارسال نمی‌شود)
 *   · Worker هم میزبان را خودش بازبینی می‌کند — حتی لو راز شدن، دامنهٔ سوءاستفاده
 *     را به «فقط API های ملک تبریز» محدود می‌کند.
 */

import { relayModeActive, relayFetch, anyRelayDeviceOnline, RelayOfflineError } from "./relay";
import { isDirectRouteOpen, markDirectOutcome, noteRouteDecision } from "./direct-probe";
import { isChangesSessionActive } from "@/lib/changes/session";

/** میزبانهای مجاز عبور — عین ALLOWED_HOSTS سمت Worker (دفاع دولایه) */
export const MELK_PROXY_ALLOWED_HOSTS: readonly string[] = [
  "arus-api.melketabriz.ir", // ARM (آگهی/درخواست) + رابط عمومی (apu)
  "pm-api.melketabriz.ir", // PM (پرسنلی)
  "gap-api.melketabriz.ir", // GAP
] as const;

/** آیا نشانی داده‌شده متعلق به سامانه‌های ملک تبریز است؟ (خالص و تست‌پذیر) */
export function isMelkTabrizHost(url: string): boolean {
  try {
    return MELK_PROXY_ALLOWED_HOSTS.includes(new URL(url).host);
  } catch {
    return false;
  }
}

/** وضعیت پیکربندی پروکسی — برای نمایش در تنظیمات و شاهدها */
export function proxyStatus(): { configured: boolean; host: string | null; secretConfigured: boolean; relayMode: string } {
  const url = process.env.MELK_ARM_PROXY_URL?.trim() ?? "";
  let host: string | null = null;
  try {
    host = url ? new URL(url).host : null;
  } catch {
    host = null;
  }
  return {
    configured: Boolean(url) && host !== null,
    host,
    secretConfigured: Boolean(process.env.MELK_PROXY_SECRET?.trim()),
    relayMode: (process.env.MELK_ARM_RELAY_MODE ?? "").trim() || "off",
  };
}

/** هگزِ آرایهٔ بایت (کوچک) */
async function toHex(buf: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

/** SHA-256 متن → هگز (Web Crypto — سازگار با Node/Bun/Worker) */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(digest);
}

/** HMAC-SHA256(secret, message) → هگز ۶۴ کاراکتری */
export async function hmacSignHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(sig);
}

/** پیام امضا — قرارداد یکسان سمت Worker: «METHOD\npath?query\nsha256(body)\nts» */
export async function buildSignatureMessage(
  method: string,
  targetUrl: string,
  bodyText: string,
  timestamp: string
): Promise<{ message: string; bodyDigest: string }> {
  const u = new URL(targetUrl);
  const bodyDigest = await sha256Hex(bodyText);
  return { message: `${method}\n${u.pathname}${u.search}\n${bodyDigest}\n${timestamp}`, bodyDigest };
}

/**
 * DIR-OWNER-4STEPS-001 (گام دوم) + DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵)
 * — تصمیم «رله یا مستقیم»: منبع یگانهٔ مسیریابی.
 *   · داوری هوشمند مسیر مستقیم (direct-probe): فایروال غیرفعال و میزبان در
 *     دسترس → «مستقیم بدون رلهٔ ترموکس» — حتی با حالت سراسری رله (عین دستور
 *     ثالثاً: «در صورت غیرفعال بودن فایروال … بدون واسطهٔ رلهٔ ترموکس»).
 *   · حالت سراسری رله (MELK_ARM_RELAY_MODE=mobile) → همیشه رله (مثل قبل).
 *   · نشست عملیاتی فعال (کاشی تغییرات: اعمال/حذف کدملک/کددرخواست · یا ثبت
 *     آگهیِ کاشی فایل‌یابی — هر دو خودکار نشست را فعال می‌کنند) + دستگاه رلهٔ
 *     برخط → رلهٔ ترموکس «اولویت اول» است، حتی اگر حالت سراسری خاموش باشد.
 *   · نبودِ هیچ‌کدام → همان مسیر قبلی (Worker/مستقیم) صادقانه ادامه می‌یابد.
 */
export async function shouldRouteViaRelay(url: string): Promise<boolean> {
  if (!isMelkTabrizHost(url)) return false; // فقط میزبان‌های ملک تبریز — دیوار/سرویس دیگر هرگز
  // DIR-DIRECT-SMART-001: فایروال غیرفعال و میزبان مستقیماً در دسترس →
  // مسیر مستقیم بدون واسطهٔ رلهٔ ترموکس (فهرستهای چهارگانه و ثبت فایل نیز همین‌جا تصمیم میگیرند)
  if (await isDirectRouteOpen(url)) return false;
  const viaRelay = relayModeActive() || (await relayBecauseOfActiveSession());
  if (viaRelay) return true;
  return false;
}

/** نشست عملیاتی فعال + رلهٔ برخط ⇒ رلهٔ ترموکس اولویت اول (حتی با حالت سراسری خاموش) */
async function relayBecauseOfActiveSession(): Promise<boolean> {
  try {
    if (isChangesSessionActive() && (await anyRelayDeviceOnline())) return true;
  } catch {
    /* best-effort session/db read — previous path continues */
  }
  return false;
}

/**
 * خطای «سطح شبکه» است؟ (اتصال هرگز برقرار نشد) — مبنای جایگزین هوشمند مسیر.
 * لغو/مهلتِ فراخوان (AbortError/TimeoutError) خطای شبکهٔ قطعی نیست و تکرار
 * نمی‌شود؛ TypeError «fetch failed» (undici) و خطاهای ECONN…، ETIMEDOUT و مانند آن هستند.
 */
export function isNetworkLevelFailure(err: unknown): boolean {
  const e = err as { name?: string; message?: string; cause?: unknown };
  if (e && typeof e === "object" && (e.name === "AbortError" || e.name === "TimeoutError")) return false;
  if (err instanceof TypeError) return true;
  const text = `${e?.name ?? ""} ${e?.message ?? ""} ${String(e?.cause ?? "")}`;
  return /ECONN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|EPROTO|fetch failed|network/i.test(text);
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

/**
 * نقطهٔ یگانهٔ خروج به سامانه‌های ملک تبریز — proxyFetch (PN-030 مرحلهٔ ۳).
 *
 * قرارداد:
 *   · میزبان خارج از whitelist ملک تبریز → مستقیم (کنترل‌های دیوار/سرویسهای ایرانی)
 *   · مسیر رله (داوری هوشمند + حالت سراسری/نشست) → relayFetch؛ اگر رله در
 *     دسترس نبود → یک تلاش مستقیم صادقانه (جایگزین هوشمند direct-fallback)
 *   · بقیه: Worker (در صورت پیکربندی HMAC) یا fetch مستقیم؛ خطای سطح شبکهٔ
 *     مسیر مستقیم → جایگزین هوشمند relay-fallback فقط برای درخواستهای بی‌بدنه
 *   · بدنهٔ غیررشته‌ای (جریان/بافر) → مستقیم (امضا ممکن نیست؛ خطای قرارداد لاگ می‌شود)
 */
export async function proxyFetch(url: string, init: RequestInit): Promise<Response> {
  if (!isMelkTabrizHost(url)) return fetch(url, init);
  const host = hostOf(url);
  // PN-031 (شورا-ن۰۳۷) + DIR-DIRECT-SMART-001: حالت رلهٔ موبایل — صف + گوشی
  // ایرانی (اولویت بر Worker: پس از کشف سد جغرافیایی، Worker کلودفلر هم بلاک است)
  if (await shouldRouteViaRelay(url)) {
    try {
      const res = await relayFetch(url, init);
      noteRouteDecision(host, "relay");
      return res;
    } catch (err) {
      if (err instanceof RelayOfflineError && !init.signal?.aborted) {
        // جایگزین هوشمند: رله در دسترس نیست → تلاش نهایی مستقیم (شاهد مسیر هم ثبت می‌شود)
        try {
          const res = await fetch(url, init);
          markDirectOutcome(host, true, res.status);
          noteRouteDecision(host, "direct-fallback");
          return res;
        } catch {
          markDirectOutcome(host, false);
        }
      }
      throw err;
    }
  }
  const proxyUrl = process.env.MELK_ARM_PROXY_URL?.trim() ?? "";
  const secret = process.env.MELK_PROXY_SECRET?.trim() ?? "";
  const bodyText = init.body === undefined ? "" : typeof init.body === "string" ? init.body : null;
  const useWorker = Boolean(proxyUrl && secret && bodyText !== null);
  try {
    const res = useWorker
      ? await fetch(proxyUrl, await buildWorkerInit(url, init, secret))
      : await fetch(url, init);
    if (useWorker) noteRouteDecision(host, "worker");
    else {
      markDirectOutcome(host, true, res.status); // شاهد زنده: مسیر مستقیم باز است
      noteRouteDecision(host, "direct");
    }
    return res;
  } catch (err) {
    if (isNetworkLevelFailure(err) && !init.signal?.aborted) {
      // شاهد زنده: مسیر مستقیم همین حالا بسته شد — داوری برای فراخوانیهای بعدی
      markDirectOutcome(host, false);
      const method = (init.method ?? "GET").toUpperCase();
      if (method === "GET" || method === "HEAD") {
        // جایگزین هوشمند (فقط درخواستهای بی‌بدنه — تکرارِ امن POST تضمین‌نشده)
        try {
          const res = await relayFetch(url, init);
          noteRouteDecision(host, "relay-fallback");
          return res;
        } catch {
          /* خطای اصلی مستقیم را صادقانه پرتاب می‌کنیم */
        }
      }
    }
    throw err;
  }
}

/** ساخت init امضادارِ Worker (HMAC — عین قرارداد PN-030؛ فقط بدنهٔ رشته‌ای) */
async function buildWorkerInit(url: string, init: RequestInit, secret: string): Promise<RequestInit> {
  const bodyText = init.body === undefined ? "" : typeof init.body === "string" ? init.body : "";
  const method = init.method ?? "GET";
  const timestamp = Date.now().toString();
  const { message } = await buildSignatureMessage(method, url, bodyText, timestamp);
  const signature = await hmacSignHex(secret, message);
  const headers = new Headers(init.headers);
  headers.set("X-Melka-Target", url);
  headers.set("X-Melka-Timestamp", timestamp);
  headers.set("X-Melka-Signature", signature);
  return { ...init, method, headers };
}
