/**
 * GET /api/health — وضعیت سامانه (عمومی، بدون احراز هویت)
 * حالت اتصال همیشه «real» است (اتصال واقعی به arus-api/pm-api).
 * P2-05: با Logger ساختاریافته ثبت می‌شود (به‌جای خروجی پراکنده).
 *
 * PN-003 نکته ۲ — دیده‌بان همگامی لایه‌های کد مستر:
 * علت ریشهٔ خرابی ورود مالک (۱۴۰۵/۰۷/۱۴) غلط تایپی بود که هم در env و هم در
 * هش DB تزریق شده بود. این دیده‌بان، واگرایی env ↔ DB hash را در هر health-check
 * آشکار می‌کند (بدون افشای خود کد — فقط وضعیت).
 *
 * PN-012 · BLOCK 1 — روت لاغر: منطق appMeta به ‎src/lib/services/master-auth.ts‎ منتقل شد.
 *
 * شورا · گام اول · بند ۱ (۲۰۲۶-۱۲-۳۰): خلاصهٔ رخدادنگار «چانک ۴۰۴» در پاسخ health
 * اضافه شد تا الگوهای مشابه بدون جست‌وجوی لاگ، در هر پروب دیده شوند
 * (best-effort — شکست خواندن هرگز health را نمی‌اندازد).
 */

import { getMelkApiConfig } from "@/lib/melk-api/config";
import { getMasterCodeState } from "@/lib/services/master-auth";
import { withRouteLog } from "@/lib/logger";
import { chunk404Summary } from "@/lib/monitoring/chunk-events";

export const GET = withRouteLog("health", async (): Promise<Response> => {
  const cfg = getMelkApiConfig();
  const state = await getMasterCodeState(cfg.masterCode);
  // رخدادنگار چانک-۴۰۴ (شورا · گام اول) — بهترین-تلاش: health هرگز برای آن نمی‌ایستد
  let chunk404: { count7d: number; lastAt: string | null; lastPath: string | null } = {
    count7d: 0,
    lastAt: null,
    lastPath: null,
  };
  try {
    chunk404 = chunk404Summary();
  } catch {
    /* سکوت — رصد هرگز سلامت را عوض نمی‌کند */
  }
  return Response.json({
    ok: true,
    mode: cfg.mode,
    armApiBase: cfg.armApiBase,
    pmApiBase: cfg.pmApiBase,
    masterAuth: state.masterAuth,
    masterLayersConsistent: state.masterLayersConsistent,
    chunk404,
    time: new Date().toISOString(),
  });
});
