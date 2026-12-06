"use client";

/**
 * resource-governor.ts — DIR-RES-GOV-001 · فرماندار هوشمند منابع کلاینت
 * ---------------------------------------------------------------------------
 * دستور مالک (۱۴۰۵/۰۹/۱۵ · خامساً): با افزایش تعداد کاشی‌ها، مصرف رم/CPU هنگام
 * بالا آمدن اپلیکیشن باید «هوشمند و با سازوکاری فوق پیشرفته» مدیریت شود تا
 * کارکرد بهینه آسیب نبیند و اپلیکیشن به خطاهای احتمالی «واکسینه» شود.
 *
 * چهار سازوکار (همه در یک فرماندار یگانه — صفر تکرار شنونده):
 *   ۱) توقف خودکار در مخفی‌بودن صفحه (visibilitychange) — CPU/رام و شبکه وقتی
 *      کاربر صفحه را نمی‌بیند صفر می‌شود؛ بازگشتِ کاربر = تازه‌سازی فوری یک‌باره.
 *   ۲) بازگشتِ پلکانی بر خطا (backoff ×۱٫۵ تا سقف ×۱۰) — خطاهای پیاپی دیگر
 *      هر ۵/۱۵/۶۰ ثانیه کوبیده نمی‌شوند؛ موفقیت، آهنگ پایه را بازمی‌گرداند.
 *   ۳) پخشِ آهنگ‌ها (jitter) — نخستین تیک هر تایمر با تأخیر تصادفی پخش
 *      می‌شود تا «گلهٔ آس‌رعد» بوت ( bursts هم‌زمان) که CPU/سرور را می‌کوبد رخ
 *      ندهد؛ requestIdleCallback برای نخستین تیکِ سبک.
 *   ۴) حالت کم‌مصرف (navigator.saveData / deviceMemory ≤ ۲) — آهنگ‌ها ×۲ ملایم.
 *
 * عمومی و آزمون‌پذیر: خالص TS بدون وابستگی به React؛ هوک Reactی جدا است.
 */

/** دستگیرهٔ تایمر فرمانده‌شده — توقف/بیدارپاشی از بیرون */
export interface GovernedTimerHandle {
  stop(): void;
  /** بلافاصله یک تیک اجرا کند (مثلاً هنگام بازگشت کاربر) */
  poke(): void;
}

export interface GovernedTimerOptions {
  /** توقف کامل هنگام مخفی‌بودن صفحه (پیش‌فرض: true) */
  pauseWhenHidden?: boolean;
  /** اجرای فوری نخستین تیک پس از تاس (پیش‌فرض: false — با jitter پخش می‌شود) */
  immediateFirstTick?: boolean;
  /** اجرای یک تیک فوری هنگام بازگشت کاربر به صفحه (پیش‌فرض: true) */
  refreshOnVisible?: boolean;
  /** حداقل فاصلهٔ تیک در حالت کم‌مصرف خودکار ×۲ می‌شود */
}

/** سقف بازگشت پلکانی بر خطا — ×۱۰ */
const VISIBILITY_BACKOFF_MAX = 10;

/** اجرای سبک و پخش‌شده در زمان بیکاری — برای کارهای غیرحیاتی بوت */
export function runWhenIdle(fn: () => void, fallbackMs = 300): void {
  scheduleIdle(fn, fallbackMs);
}

/** صف اجرای بوت با سقف هم‌زمانی — پخش تماس‌های آمار کاشی‌ها در پنجرهٔ زمانی */
const idleQueue: Array<() => void> = [];
let idleRunning = false;
export function enqueueIdle(fn: () => void): void {
  idleQueue.push(fn);
  drainIdleQueue();
}
function drainIdleQueue(): void {
  if (idleRunning) return;
  idleRunning = true;
  const next = () => {
    const job = idleQueue.shift();
    if (!job) {
      idleRunning = false;
      return;
    }
    try {
      job();
    } catch {
      /* بهترین-تلاش */
    }
    setTimeout(next, 120); // فاصلهٔ ۱۲۰ms بین کارها — CPU صاف می‌ماند
  };
  runWhenIdle(next, 200);
}

/** وضعیت کم‌مصرف: saveData یا دستگاه کم‌رم (deviceMemory≤۲) */
export function isLowPowerDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { saveData?: boolean; deviceMemory?: number };
  if (nav.saveData === true) return true;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return true;
  return false;
}

export function isPageHidden(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "hidden";
}

/** پخش تصادفی درون پنجرهٔ [min, max] — ضدِ هم‌زمانیِ بوت */
function jitter(maxMs: number): number {
  return Math.floor(Math.random() * Math.min(maxMs, 2_000));
}

/** requestIdleCallback با fallback به setTimeout — نخستین تیک سبک در بیکاری */
function scheduleIdle(fn: () => void, fallbackMs: number): void {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof ric === "function") {
    try {
      ric(() => fn(), { timeout: fallbackMs });
      return;
    } catch {
      /* fallback پایین */
    }
  }
  setTimeout(fn, fallbackMs);
}

/**
 * تایمر فرمانده‌شده — جایگزین setInterval خام:
 * زنجیرهٔ setTimeout تازه در هر تیک (آهنگ تطبیقی)، توقف در hidden، backoff بر
 * خطا (callback می‌تواند boolean/false برگرداند برای اعلام شکست)، jitter بوت.
 */
export function createGovernedTimer(
  callback: () => void | Promise<void> | boolean | Promise<boolean>,
  baseMs: number,
  opts: GovernedTimerOptions = {},
): GovernedTimerHandle {
  const pauseWhenHidden = opts.pauseWhenHidden !== false;
  const refreshOnVisible = opts.refreshOnVisible !== false;
  const lowPower = isLowPowerDevice();
  let currentDelay = lowPower ? baseMs * 2 : baseMs;
  let backoff = 1;
  let stopped = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let tickBusy = false;

  const arm = (delayMs: number) => {
    if (stopped) return;
    timeoutId = setTimeout(() => void tick(), delayMs);
  };

  const tick = async () => {
    if (stopped) return;
    if (pauseWhenHidden && isPageHidden()) {
      // در مخفی بودن: هیچ تیک — زنجیره فقط با یک بازبینی بلند ادامه می‌یابد
      arm(1_000);
      return;
    }
    if (tickBusy) {
      arm(currentDelay);
      return;
    }
    tickBusy = true;
    let failed = false;
    try {
      const r = await callback();
      if (r === false) failed = true;
    } catch {
      failed = true;
    } finally {
      tickBusy = false;
    }
    if (stopped) return;
    if (failed) {
      backoff = Math.min(backoff * 1.5, VISIBILITY_BACKOFF_MAX);
    } else {
      backoff = 1;
    }
    arm(currentDelay * backoff);
  };

  // شنوندهٔ یگانهٔ برگشت کاربر — تاگلِ تازه‌سازی یک‌باره
  const onVisible = () => {
    if (stopped) return;
    if (document.visibilityState === "visible" && refreshOnVisible) {
      if (timeoutId !== null) clearTimeout(timeoutId);
      arm(jitter(400));
    }
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisible);
  }

  // نخستین تیک: پخش‌شده/بیکاری‌گاهی — ضد گلهٔ آس‌رعد بوت
  if (opts.immediateFirstTick) {
    arm(0);
  } else {
    scheduleIdle(() => arm(jitter(1_500)), 250);
  }

  return {
    stop() {
      stopped = true;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisible);
      }
    },
    poke() {
      if (stopped) return;
      if (timeoutId !== null) clearTimeout(timeoutId);
      arm(0);
    },
  };
}
