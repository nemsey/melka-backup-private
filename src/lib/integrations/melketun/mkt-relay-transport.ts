/**
 * mkt-relay-transport.ts — DIR-MKT-LIVE-EXTRACTION (فاز ۳)
 * ---------------------------------------------------------------------------
 * لایهٔ انتقال ملکتون با دو مسیر (اولویت‌دار):
 *   ۱) مستقیم (fetch سرور) — تا وقتی شبکه اجازه دهد (سریع‌ترین).
 *   ۲) رلهٔ گوشی مالک (relayMktCall) — عبور قانونی از انسداد IP با IP ایرانی
 *      گوشی (عین الگوی PN-035 ملک‌تبریز)؛ نیازمند نسل تازهٔ اسکریپت رله
 *      (whitelist ملکتون + کوکی‌گذر + اسیر Set-Cookie).
 *
 * قرارداد: تابع mktFetch هم‌شکل fetch جهانی است اما پاسخش علاوه بر
 * Response استاندارد، خطوط خام Set-Cookie رله را هم در
 * `mktSetCookieLines(res)` حمل می‌کند — آداپتر MktCookieJar می‌نوشدد.
 *
 * قانون ۱۳ (Stealth): نرخ‌گذاری با صداکننده است (کراولر ۱.۵ث/صفحه سایت
 * عمومی و ۳ث/اندپوینت CRM)؛ اسکریپت گوشی هم خوابی مستقل دارد (دفاع دولایه).
 *
 * قانون ۱۶ (صداقت): خطای شبکه هر مسیر صادقانه در errors[] می‌نشیند؛ هیچ
 * داده‌ای ساخته نمی‌شود. مدار بازکنندهٔ مستقیم (circuit breaker) پس از دو
 * شکست شبکه‌ای پی‌درپی، مسیر مستقیم را تا ۱۰ دقیقه کنار می‌گذارد.
 */

import { relayMktCall, isMktRelayHost } from "@/lib/melk-api/relay";

export interface MktFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | null;
  redirect?: "manual" | "follow" | "error";
  timeoutMs?: number;
}

export interface MktFetchResult {
  ok: boolean;
  status: number;
  contentType: string | null;
  text: string;
  /** خطوط خام Set-Cookie (مسیر رله — برای بازسازی نشست Laravel) */
  setCookieLines: string[];
  /** مسیری که پاسخ را داد: direct | relay */
  via: "direct" | "relay";
  /** خطای شبکه (اگر هر دو مسیر شکست خوردند) */
  networkError: string | null;
}

/* ── مدار بازکنندهٔ مسیر مستقیم — پس از ۲ شکست شبکه‌ای، ۱۰ دقیقه صرفه‌جویی ── */
let directFailures = 0;
let directBlockedUntil = 0;

const DIRECT_BLOCK_MS = 10 * 60 * 1000;
const DIRECT_MAX_FAILURES = 2;

function noteDirectFailure(): void {
  directFailures += 1;
  if (directFailures >= DIRECT_MAX_FAILURES) {
    directBlockedUntil = Date.now() + DIRECT_BLOCK_MS;
    directFailures = 0;
  }
}

function directBlocked(): boolean {
  return Date.now() < directBlockedUntil;
}

/** بازنشانی دستی مدار (تست/بازیابی) */
export function resetMktDirectCircuit(): void {
  directFailures = 0;
  directBlockedUntil = 0;
}

/** وضعیت انتقال برای گزارش وضعیت (توکن سامانه‌ها/سینک) */
export function mktTransportStatus(): { directBlocked: boolean; directRetryAtMs: number | null } {
  return {
    directBlocked: directBlocked(),
    directRetryAtMs: directBlocked() ? directBlockedUntil : null,
  };
}

/** هدرها را به کلیدهای کوچک نرمال می‌کند (قرارداد عبور رله) */
function lowerHeaders(h?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h ?? {})) out[k.toLowerCase()] = v;
  return out;
}

/**
 * فراخوانی HTTP ملکتون — مستقیم، سپس رله.
 * فقط میزبانهای melketun.app و melketun.com را می‌پذیرد (قلمرو قانون ۲۲).
 */
export async function mktFetch(url: string, init: MktFetchInit = {}): Promise<MktFetchResult> {
  if (!isMktRelayHost(url)) {
    return { ok: false, status: 0, contentType: null, text: "", setCookieLines: [], via: "direct", networkError: "host not in MKT territory" };
  }
  const method = (init.method ?? "GET").toUpperCase();
  const headers = lowerHeaders(init.headers);
  const timeoutMs = init.timeoutMs ?? 25_000;

  // ── مسیر ۱: مستقیم (تا وقتی شبکه اجازه دهد) ──
  if (!directBlocked()) {
    try {
      const res = await fetch(url, {
        method,
        headers: init.headers ?? {},
        body: init.body != null && method !== "GET" && method !== "HEAD" ? init.body : undefined,
        redirect: init.redirect ?? "manual",
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      const text = await res.text().catch(() => "");
      const setCookieLines =
        typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      if (res.status > 0) directFailures = 0;
      return { ok: res.ok, status: res.status, contentType: res.headers.get("content-type"), text, setCookieLines, via: "direct", networkError: null };
    } catch (e) {
      noteDirectFailure();
      // خطای شبکه = ادامه به رله (اگر دستگاه برخط باشد)؛ اگر نه، گزارش صادقانه
    }
  }

  // ── مسیر ۲: رلهٔ گوشی مالک ──
  try {
    const r = await relayMktCall({
      method,
      url,
      headers,
      body: init.body ?? null,
      // سقف انتظار بزرگ‌تر از timeout مستقیم — رفت‌وبرگشت گوشی + poll
      timeoutMs: Math.max(timeoutMs * 3, 120_000),
    });
    if (r.ok) {
      return { ok: r.status >= 200 && r.status < 400, status: r.status, contentType: r.contentType, text: r.body, setCookieLines: r.setCookieLines, via: "relay", networkError: r.status > 0 ? null : (r.error ?? "relay: no response") };
    }
    return { ok: false, status: r.status, contentType: r.contentType, text: r.body, setCookieLines: [], via: "relay", networkError: r.error ?? "relay failed" };
  } catch (e) {
    return {
      ok: false, status: 0, contentType: null, text: "", setCookieLines: [], via: "relay",
      networkError: `هر دو مسیر ناموفق: مستقیم=${directBlocked() ? "مسدود" : "خطای شبکه"} · رله=${e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120)}`,
    };
  }
}
