/**
 * GET /api/events — کانال Server-Sent Events (PN-083 · بخش ۴)
 * ---------------------------------------------------------------------------
 * «به جای اینکه کاربر هر ۱۰ ثانیه یک بار صفحه را Refresh کند یا درخواست Polling
 * سنگیل بفرستد، سرور با یک کانال سبک (SSE) هر تغییری را به مرورگر Push می‌کند.»
 *
 * · کانال‌ها (channels=changes,customer-log): مشترک فقط رویدادهای همان کانال را می‌گیرد.
 * · احراز هویت: همان نگهبان نشست — Bearer از هدر (تست/کلاینت) یا «?token=»
 *   (EventSource مرورگر هدر سفارشی نمی‌تواند بفرستد). توکن در URL ثبت نمی‌شود
 *   (no-store · لاگ‌گارد مسیرهای شامل کوئری را نرمال می‌کند).
 * · چرخ‌چرخانِ وضعیت مشترک (فقط با ≥۱ مشترک changes): هر ۱۵ث وضعیت فشردهٔ
 *   کاشی تغییرات را می‌سازد و «فقط هنگام تغییر واقعی» می‌راند — قلب کاهش ترافیک:
 *   N کلاینت × GET کامل هر ۱۵ث → یک محاسبهٔ مشترک + رانش رویدادهای ریز.
 *   (رویدادهای فرایند Worker هم همین‌جا دیده می‌شوند — صف رله/اولویت.)
 * · نبض ۲۰ثانیه‌ای (": hb") برای نگه‌داشتن کانال زنده در بیکاری کامل.
 * · پاک‌سازی قطع: request.signal → unsubscribe + توقف چرخ‌چرخانِ بی‌مشترک.
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { getSseBus, publishSse, type SseEvent } from "@/lib/sse/bus";
import { changesSessionView, changesPriorityQueueSnapshot } from "@/lib/changes/session";
import { relayOverview, relayModeActive } from "@/lib/melk-api/relay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** کانال‌های مجاز */
const ALLOWED_CHANNELS = new Set(["changes", "customer-log"]);

/** فاصلهٔ چرخ‌چرخانِ وضعیت تغییرات (میلی‌ثانیه) — هم‌قد نبض ۱۵ث قبلی */
const STATUS_POLL_MS = 15_000;
/** فاصلهٔ نبض (میلی‌ثانیه) */
const HEARTBEAT_MS = 20_000;

/** وضعیت فشردهٔ کاشی تغییرات — فقط بخش‌های رندرشونده (بدون variables ثابت) */
async function buildCompactChangesStatus(): Promise<Record<string, unknown>> {
  const session = changesSessionView();
  let relay: Record<string, unknown> = { mode: "off", active: false };
  try {
    const overview = await relayOverview();
    const online = overview.devices.some((d) => d.online && !d.revoked);
    relay = {
      mode: overview.mode,
      active: overview.active,
      relayModeActive: relayModeActive(),
      online,
      devices: overview.devices.map((d) => ({
        label: d.label,
        online: d.online,
        served: d.servedCount,
        errors: d.errorCount,
        lastRoundtripMs: d.lastRoundtripMs,
      })),
      queue: overview.queue,
    };
  } catch {
    /* وضعیت رله در دسترس نیست */
  }
  const priorityQueue = await changesPriorityQueueSnapshot().catch(() => null);
  return { session: { ...session }, relay, priorityQueue };
}

/** چرخ‌چرخانِ مشترک — فقط هنگام داشتن مشترکِ changes فعال است (idle = صفر کار) */
let pollerTimer: ReturnType<typeof setInterval> | null = null;
let pollerRunning = false;
let lastStatusJson: string | null = null;

async function pollChangesStatusOnce(): Promise<void> {
  if (pollerRunning) return;
  pollerRunning = true;
  try {
    const status = await buildCompactChangesStatus();
    const json = JSON.stringify(status);
    if (json !== lastStatusJson) {
      lastStatusJson = json;
      publishSse("changes-status", status);
    }
  } catch {
    /* بهترین-تلاش — چرخهٔ بعدی */
  } finally {
    pollerRunning = false;
  }
}

function ensureStatusPoller(active: boolean): void {
  if (active && pollerTimer === null) {
    pollerTimer = setInterval(() => void pollChangesStatusOnce(), STATUS_POLL_MS);
    // نخستین پیش‌نویس بلافاصله (به‌قد کشیدن وضعیت اول برای مشترک تازه)
    void pollChangesStatusOnce();
  } else if (!active && pollerTimer !== null && getSseBus().subscriberCount === 0) {
    clearInterval(pollerTimer);
    pollerTimer = null;
    lastStatusJson = null; // پیش‌نویس تازه برای نوبت بعدی
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  // ─── احراز هویت: هدر Bearer یا «?token=» (EventSource) ───
  let authRequest = request;
  const tokenParam = request.nextUrl.searchParams.get("token");
  if (tokenParam && !request.headers.get("authorization")) {
    authRequest = new NextRequest(request.nextUrl, {
      headers: { ...Object.fromEntries(request.headers.entries()), authorization: `Bearer ${tokenParam}` },
    });
  }
  const guard = await requireSessionAsync(authRequest);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  // کانال‌ها
  const channels = new Set(
    (request.nextUrl.searchParams.get("channels") ?? "changes")
      .split(",")
      .map((c) => c.trim())
      .filter((c) => ALLOWED_CHANNELS.has(c)),
  );
  if (channels.size === 0) {
    return errorResponse(new MelkApiError("NOT_FOUND", "کانال درخواستی مجاز نیست.", 400, false));
  }

  const bus = getSseBus();
  const encoder = new TextEncoder();

  let unsub: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string): void => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          /* کانال بسته — توقف بی‌صدا */
        }
      };
      send(`retry: 5000\n\n`); // بازخودکار EventSource پس از قطعی — خوددرمانی
      send(`event: ready\ndata: ${JSON.stringify({ channels: [...channels], role: guard.role })}\n\n`);

      unsub = bus.subscribe((event: SseEvent) => {
        if (event.name === "changes-status" && !channels.has("changes")) return;
        if (event.name === "customer-log-changed" && !channels.has("customer-log")) return;
        send(`event: ${event.name}\ndata: ${JSON.stringify(event.data)}\n\n`);
      });

      // چرخ‌چرخانِ وضعیت — فقط برای مشترکِ changes
      if (channels.has("changes")) ensureStatusPoller(true);

      heartbeat = setInterval(() => {
        send(`: hb ${Date.now()}\n\n`); // نبض — کانال را زنده و پروکسی را روشن نگه می‌دارد
      }, HEARTBEAT_MS);
    },
    cancel() {
      if (unsub) unsub();
      if (heartbeat) clearInterval(heartbeat);
      ensureStatusPoller(false);
    },
  });

  // پاک‌سازی روی قطع HTTP (برخلاف cancel که ممکن است نیاید — دفاع دو لایه)
  request.signal.addEventListener("abort", () => {
    if (unsub) unsub();
    unsub = null;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    ensureStatusPoller(false);
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no", // بافرگرفتن پروکسی خاموش — رانش رویداد فوری
      "x-sse-channels": [...channels].join(","),
    },
  });
}
