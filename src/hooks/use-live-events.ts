"use client";

/**
 * use-live-events.ts — PN-083 (بخش ۴) — مشترک SSE با خوددرمانی
 * ---------------------------------------------------------------------------
 * · EventSource به ‎/api/events?channels=…&token=…‎ — رویدادهای Push سرور.
 * · توکن از Store (همان منبع api()) — EventSource هدر نمی‌پذیرد → «?token=».
 * · خوددرمانی سه‌لایه:
 *     ۱) خودِ EventSource با retry:5000 سرورِ بازخوردی می‌گیرد؛
 *     ۲) خطای قطعی → onFallback (برگشت به نبض فرمانده‌شدهٔ قبلی)؛
 *     ۳) مرگ کامل (CLOSED) → بستن و شروع مجدد تایمری.
 * · توقف در مخفی‌بودن صفحه: کانال در پنهانی بسته می‌شود (صفر شبکه) و با
 *   بازگشت کاربر بلافاصله دوباره باز می‌شود + onReopen برای تازه‌سازی فوری.
 */

import { useCallback, useEffect, useRef } from "react";
import { useAppStore } from "@/lib/client/store";

export interface LiveEventsOptions {
  /** فراخوانی هنگام رویداد دریافتی (نام + دادهٔ JSON) */
  onEvent: (name: string, data: unknown) => void;
  /** هنگام شکست قطعی SSE — برگشت به نبض قبلی (خوددرمانی لایهٔ ۲) */
  onFallback?: () => void;
  /** تازه‌سازی پس از بازگشایی کانال (پنجرهٔ مخفی → نمایان) */
  onReopen?: () => void;
}

export function useLiveEvents(channels: string[], opts: LiveEventsOptions): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const channelsKey = channels.join(",");

  const open = useCallback((): EventSource | null => {
    const token = useAppStore.getState().token;
    if (!token || typeof window === "undefined" || typeof EventSource === "undefined") return null;
    const url = `/api/events?channels=${encodeURIComponent(channelsKey)}&token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    const dispatch = (ev: MessageEvent<string>) => {
      let data: unknown = null;
      try {
        data = JSON.parse(ev.data);
      } catch {
        data = ev.data;
      }
      optsRef.current.onEvent(ev.type, data);
    };
    for (const name of ["ready", "changes-status", "customer-log-changed", "relay-tick"]) {
      es.addEventListener(name, dispatch as EventListener);
    }
    es.onopen = () => {
      /* کانال زنده — نبض سرور ادامه دارد */
    };
    es.onerror = () => {
      // EventSource خودش retry می‌کند؛ اگر کاملاً مُرد → fallback + تلاش دوبارهٔ تأخیری
      if (es.readyState === EventSource.CLOSED) {
        optsRef.current.onFallback?.();
        // تلاش دوبارهٔ مؤدبانه (۸ ثانیه) — کانال سرور ممکن است در حال بوت باشد
        setTimeout(() => {
          const again = open();
          if (again) again.addEventListener("ready", () => optsRef.current.onReopen?.(), { once: true });
        }, 8_000);
      }
    };
    return es;
  }, [channelsKey]);

  useEffect(() => {
    let es: EventSource | null = null;
    let closedForHidden = false;

    const visible = () => document.visibilityState === "visible";
    const openIfVisible = () => {
      if (!visible() || es) return;
      es = open();
    };
    const onVisibility = () => {
      if (visible()) {
        if (closedForHidden) {
          closedForHidden = false;
          openIfVisible();
          optsRef.current.onReopen?.();
        }
      } else if (es) {
        // صفحه مخفی — کانال را می‌بندیم (فرماندار منابع DIR-RES-GOV-001: صفر شبکه)
        closedForHidden = true;
        es.close();
        es = null;
      }
    };
    openIfVisible();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (es) es.close();
      es = null;
    };
    // channelsKey عمداً پایدار است — بازنشر کانال یگانه برای عمر صفحه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelsKey]);
}
