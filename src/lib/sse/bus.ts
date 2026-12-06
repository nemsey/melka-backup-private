/**
 * sse/bus.ts — PN-083 (بخش ۴ · دستور مالک ۱۴۰۵/۰۹/۱۷) — گذرگاه رویدادهای زنده
 * ---------------------------------------------------------------------------
 * پروتکل تغییرات زنده (Real-Time via SSE):
 *   · سرور با یک کانال سبک Server-Sent Events هر تغییر را به مرورگر Push می‌کند —
 *     به‌جای Polling سنگین هر ۱۵ ثانیه از هر کلاینت.
 *   · گذرگاه درون‌فرایندی: ناشرها (POST customer-log · نشست تمام‌ظرفیت · تیک رله)
 *     رویداد می‌فرستند؛ روت /api/events آن را به مشترک‌های زنده می‌راند.
 *   · مشترک‌ها در همان فرایند Web ساندباکس‌اند (روت‌های API همان فرایند‌اند) —
 *     رویدادهای فرایند Worker از طریق «چرخ‌چرخانِ وضعیت مشترک» در همان روت پوشش
 *     داده می‌شوند (پیش‌نویس فقط هنگام تغییر واقعی).
 *
 * قانون خط قرمز: صفر تغییر در ساختار کاشی — SSE فقط «کانال تازه‌سازی» است.
 */

export type SseEventName = "changes-status" | "customer-log-changed" | "relay-tick";

export interface SseEvent {
  name: SseEventName;
  data: unknown;
  at: number;
}

type Listener = (event: SseEvent) => void;

class SseBus {
  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }

  publish(name: SseEventName, data: unknown): void {
    const event: SseEvent = { name, data, at: Date.now() };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        /* مشترک معیوب — نادیده (هرگز ناشر را نمی‌شکند) */
      }
    }
  }
}

/** گذرگاه یگانهٔ فرایند (الگوی ماژول-سکوپ) */
const globalSseBus = new SseBus();

export function getSseBus(): SseBus {
  return globalSseBus;
}

/** نشر رویداد — نقطهٔ تماس عمومی برای ناشرها (فراخوانی از روت‌های POST) */
export function publishSse(name: SseEventName, data: unknown): void {
  getSseBus().publish(name, data);
}
