"use client";

/**
 * use-governed-interval.ts — DIR-RES-GOV-001 · هوک Reactیِ تایمر فرمانده‌شده
 * ---------------------------------------------------------------------------
 * جایگزین امنِ «useEffect + setInterval» خام در همهٔ اجزای اپ ملکا:
 *   · توقف خودکار وقتی صفحه مخفی است (CPU/رام/شبکه صفر)؛
 *   · تازه‌سازی یک‌باره به محض بازگشت کاربر؛
 *   · بازگشت پلکانی بر خطا (×۱٫۵ تا ×۱۰) — callback می‌تواند false برگرداند
 *     تا «شکست» را اعلام کند و آهنگ آرام شود؛
 *   · نخستین تیک پخش‌شده در بیکاری — ضدِ گلهٔ آس‌رعدِ بوت (خامساً دستور مالک).
 *callbackهای هم‌قفل (async) هرگز هم‌پوشان نمی‌شوند (single-flight).
 */

import { useEffect, useRef } from "react";
import { createGovernedTimer, type GovernedTimerOptions } from "@/lib/client/resource-governor";

export function useGovernedInterval(
  callback: () => void | Promise<void> | boolean | Promise<boolean>,
  baseMs: number,
  opts: GovernedTimerOptions = {},
): void {
  const cbRef = useRef(callback);
  cbRef.current = callback;
  useEffect(() => {
    const handle = createGovernedTimer(() => cbRef.current(), baseMs, opts);
    return () => handle.stop();
    // opts عمداً از وابستگی‌ها خارج است — فراخواننده نباید آبجکت تازه بسازد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseMs]);
}
