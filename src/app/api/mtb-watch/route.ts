/**
 * /api/mtb-watch — DIR-MKT-EXTRACT-GO-003 · فاز ۷ — نمایش صادقانهٔ پایش ۲۴ ساعتهٔ MTB
 * ---------------------------------------------------------------------------
 * خروجی: محاسبهٔ زندهٔ چهار کاشی + شاهد آخرین اجرای Worker + شمارندهٔ اجراها.
 * نمایش در کارت تنظیمات «اتصال به دپارتمان‌ها» — غیرتعطیل‌کننده (فقط شفافیت).
 */

import { NextRequest } from "next/server";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { MelkApiError } from "@/lib/melk-api/types";
import { db } from "@/lib/db";
import { computeMtbWatch, readMtbWatchWitness, MTB_WATCH_TOTAL_RUNS } from "@/lib/melk-api/mtb-watch";

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);

  try {
    const live = await computeMtbWatch(db);
    const witness = readMtbWatchWitness();
    const stateRow = await db.syncJobState.findUnique({ where: { jobId: "mtb-watch-24h" } }).catch(() => null);
    let runsDone = 0;
    let retired = false;
    if (stateRow?.detailJson) {
      try {
        const d = JSON.parse(stateRow.detailJson) as { runsDone?: number; retired?: boolean };
        runsDone = typeof d.runsDone === "number" ? d.runsDone : 0;
        retired = Boolean(d.retired);
      } catch { /* صادقانه صفر */ }
    }
    return Response.json({
      ok: true,
      live,
      witness,
      runsDone,
      totalRuns: MTB_WATCH_TOTAL_RUNS,
      retired,
      jobStatus: stateRow?.status ?? null,
    });
  } catch (err) {
    const e = err instanceof MelkApiError ? err : new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطای محاسبهٔ پایش MTB", 500, false);
    return errorResponse(e);
  }
}
