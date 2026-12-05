/**
 * روت «فایروال ملک تبریز و مسیر هوشمند» — GET /api/connection/direct-probe
 * ---------------------------------------------------------------------------
 * DIR-DIRECT-SMART-001 (دستور مالک ۲۰۲۶-۱۲-۰۵ · ثالثاً):
 *   گزارش زندهٔ داوری فایروال + وضعیت هر میزبان API + شمارش مسیرها + آخرین
 *   تصمیمهای مسیریابی. ?refresh=1 → سنجش زندهٔ جدید (HEAD سبک از خودِ سرور
 *   به میزبانهای ملک تبریز — سقف ~۶ث برای هر میزبان) و سپس گزارش تازه.
 *   برای همهٔ نقشهای واردشده (عین /api/relay/health) — نمایش در بخش
 *   «فایروال ملک تبریز و مسیر هوشمند» تنظیمات (DirectRouteSection).
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { directRouteReport, probeAllDirectHosts, type DirectFirewallVerdict } from "@/lib/melk-api/direct-probe";

const FIREWALL_FA: Record<DirectFirewallVerdict, string> = {
  inactive:
    "فایروال سامانه‌های ملک تبریز غیرفعال است — مسیر مستقیم باز است؛ بروزرسانی فهرستهای چهارگانه و ثبت فایلِ کاشی فایل‌یابی مستقیماً و بدون واسطهٔ رلهٔ ترموکس انجام می‌شود.",
  active:
    "فایروال سامانه‌های ملک تبریز فعال است — دسترسی مستقیم سرور (خارج از ایران) مسدود؛ رلهٔ ترموکس (IP ایران) مسیر اصلی است. به‌محض غیرفعال‌شدن فایروال، سامانه خودکار به مسیر مستقیم می‌چرخد.",
  mixed:
    "فایروال ترکیبی است — برخی میزبانها مستقیم در دسترس و برخی مسدودند؛ مسیریابی به تفکیک همان میزبان انجام می‌شود.",
  unknown: "وضعیت فایروال هنوز سنجیده نشده است — با «بررسی مجدد فایروال» داوری زنده انجام می‌شود.",
};

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  try {
    const refresh = request.nextUrl.searchParams.get("refresh") === "1";
    if (refresh) await probeAllDirectHosts(true);
    const report = directRouteReport();
    return Response.json({ ok: true, probedNow: refresh, firewallFa: FIREWALL_FA[report.firewall], ...report });
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "سنجش فایروال ملک تبریز ناموفق بود.", 500, false));
  }
}
