/**
 * /api/mtb-watch — DIR-MKT-EXTRACT-GO-003 · فاز ۷ — نمایش صادقانهٔ پایش ۲۴ ساعتهٔ MTB
 * ---------------------------------------------------------------------------
 * خروجی: محاسبهٔ زندهٔ چهار کاشی + شاهد آخرین اجرای Worker + شمارندهٔ اجراها.
 * نمایش در کارت تنظیمات «اتصال به دپارتمان‌ها» — غیرتعطیل‌کننده (فقط شفافیت).
 * PN-012 بند ۱.۳ — روت لاغر: صفر db.* (کل منطق در سرویس mtb-watch.ts).
 */

import { NextRequest } from "next/server";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { MelkApiError } from "@/lib/melk-api/types";
import { mtbWatchStatus } from "@/lib/melk-api/mtb-watch";

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  try {
    const view = await mtbWatchStatus();
    return Response.json({ ok: true, ...view });
  } catch (err) {
    const e = err instanceof MelkApiError ? err : new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطای محاسبهٔ پایش MTB", 500, false);
    return errorResponse(e);
  }
}
