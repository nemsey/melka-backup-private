"use client";

/**
 * پیکرهٔ یکپارچهٔ «اتصال به ملک تبریز» (P6546/گام صفر-۳)
 * ------------------------------------------------------
 * DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (دستور اول · بند ۳ — حکم شورا):
 * «در تنظیمات (Settings)، هرگونه فرم یا مکانیزم موازیِ مربوط به لاگین یا
 *  سینکِ دستیِ ملک تبریز را کاملاً حذف کن. ملک تبریز هم باید در پس‌زمینه،
 *  توسط همان Worker و بدون دخالت مالک سینک شود.»
 *
 * حذف‌فراکامل این جلسه (حذف نما — داده/روت‌های API مقدس ماندند):
 *   · فرم «اتصال به حساب شخصی سامانه ARM» (کد پرسنلی + پیامک) — ArmConnectionSection
 *   · فرم «اتصال به حساب شخصی سامانه PM» (کد پرسنلی + پیامک) — PmConnectionSection
 *   · دکمه‌های «همگام‌سازی داده‌ها» (سینک دستی) و «ریست اتصال» — مکانیزم‌های موازی
 * مانده: وضعیت زندهٔ سرویس‌ها + تست اتصال (شفافیت خالص) + رلهٔ مسیریابی
 * (زیرساخت انتقال — نه لاگین/سینک). سینک ملک تبریز اکنون از همان چرخهٔ Worker
 * ارکستراتور (departmentsCycle ← رجیستری دینامیک ← گرهٔ MTB سشن مادر) می‌آید —
 * وضعیت گره در کارت «وضعیت همگام‌سازی دپارتمان‌ها» (ردیف MTB) نمایش داده می‌شود.
 */

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RefreshCcw, Wifi, WifiOff, Server, Landmark, Moon, Globe } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { faDateTime, faNumber } from "@/lib/format";
// PN-031 (شورا-ن۰۳۷): راه‌اندازی رلهٔ موبایل ایرانی (Poco F3) — زیرساخت مسیریابی
// (نقش: انتقال؛ نه لاگین/سینک دستی — عین فایروال/مسیر هوشمند)
import { RelaySetupSection } from "./RelaySetupSection";

interface ServiceStatus {
  service: string;
  label: string;
  reachable: boolean;
  databaseUp: boolean;
  httpStatus?: number;
  latencyMs: number;
  detail?: string;
}

interface ConnectionInfo {
  status: { ok: boolean; mode: string; latencyMs: number; detail: string; checkedAt: string; services?: ServiceStatus[] };
  sync: {
    lastSyncedAt: string | null;
    lastSuccessAt: string | null;
    lastError: string | null;
    lastErrorCode: string | null;
    transactionCount: number;
    expertCount: number;
    interactionCount: number;
    visitCount: number;
    supplyDemandCount: number;
    attempts: number;
  };
  config: {
    mode: string;
    armApiBase: string;
    armPublicApiBase: string;
    pmApiBase: string;
    gapApiBase?: string;
    timeoutMs: number;
    maxRetries: number;
    syncIntervalMinutes: number;
  };
  /** PN-031 (شورا-ن۰۳۷) — وضعیت رلهٔ موبایل ایرانی */
  relay?: { mode: string; active: boolean };
}

/** نشانگر اتصال سبک — خروجی /api/indicators (همان منبع نوار خانه) */
interface IndicatorLite {
  key: string;
  label: string;
  connected: boolean;
  detail: string;
  checkedAt: string;
  /** DIR-MKT-EXTRACT-GO-003 · فاز ۱ — سطح سه‌گانه (چراغ MKT: زرد = متصل با تأخیر) */
  level?: "green" | "yellow" | "red";
}

/**
 * DIR-MKT-CONNECTION-001 + DIR-ASH-CONNECTION-001 — شش دپارتمان اکوسیستم ملکا و کلید نشانگر هر یک
 * (MTB = سامانهٔ عمومی ملک تبریز · KSH/RLM/AZM = API پلتفرم جهات · ASH = سایت آشیانه · MKT = CRM ملکتون)
 * مکان ASH: قبل از MKT (دستور مالک ۲۰۲۶-۱۲-۲۳ · گام دوم)
 */
const DEPARTMENT_INDICATORS: ReadonlyArray<{ key: string; short: string; fa: string }> = [
  { key: "melkPublicApi", short: "MTB", fa: "سامانهٔ عمومی ملک تبریز" },
  { key: "kalanshahrApi", short: "KSH", fa: "کلانشهر" },
  { key: "royalmelkApi", short: "RLM", fa: "رویال‌ملک" },
  { key: "azarmelkApi", short: "AZM", fa: "آذرملک" },
  { key: "ashyanehApi", short: "ASH", fa: "آشیانه" },
  { key: "melketunApi", short: "MKT", fa: "ملکتون (CRM)" },
];

/**
 * وضعیت سبک پایش ۲۴ساعتهٔ MTB — DIR-MKT-EXTRACT-GO-003 · فاز ۷ (GET /api/mtb-watch)
 * نمایش صادقانه و غیرتعطیل‌کننده در همین کارت — شفافیت تازگی سینک چهار کاشی.
 */
interface MtbWatchLite {
  ok: boolean;
  live: {
    at: string;
    allGreen: boolean;
    verdict: "green" | "yellow" | "red";
    tiles: Array<{ tile: string; jobId: string; jobStatus: string | null; ageHours: number | null; level: "green" | "yellow" | "red"; detailFa: string }>;
  };
  runsDone: number;
  totalRuns: number;
  retired: boolean;
}

function faDigitsLocal(n: string | number): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export function MelkTabrizConnectionSection() {
  const { toast } = useToast();
  const [conn, setConn] = useState<ConnectionInfo | null>(null);
  const [testing, setTesting] = useState(false);
  /** DIR-MKT-CONNECTION-001 — نشانگرهای اتصال دپارتمان‌ها (همان منبع نوار خانه) */
  const [deptInds, setDeptInds] = useState<IndicatorLite[] | null>(null);
  /** DIR-MKT-EXTRACT-GO-003 · فاز ۷ — پایش ۲۴ساعتهٔ سینک MTB (شفافیت · غیرتعطیل‌کننده) */
  const [mtbWatch, setMtbWatch] = useState<MtbWatchLite | null>(null);

  const loadDeptIndicators = useCallback(async () => {
    try {
      const res = await api<{ ok: boolean; indicators: IndicatorLite[] }>("/api/indicators", { timeoutMs: 15_000 });
      setDeptInds(res.indicators);
    } catch {
      // بی‌صدا — نوار خانه خودش هر ۶۰ ثانیه تازه می‌کند و حقیقت را نشان می‌دهد
    }
  }, []);

  const testConnection = useCallback(async () => {
    setTesting(true);
    try {
      // PN-029 — live=1: پروب واقعی فقط از دکمهٔ مالک (اقدام آگاهانه)
      const res = await api<ConnectionInfo>("/api/connection/status?live=1");
      setConn(res);
      void loadDeptIndicators();
      const armDbUp = res.status.services?.find((s) => s.service === "ARM_API")?.databaseUp;
      toast({
        title: res.status.ok ? (armDbUp ? "اتصال واقعی برقرار است" : "سرور پاسخ می‌دهد؛ پایگاه داده قطع است") : "اتصال برقرار نیست",
        description: res.status.detail,
        variant: res.status.ok && armDbUp ? "default" : "destructive",
      });
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "خطا در بررسی اتصال", description: e.message, variant: "destructive" });
    } finally {
      setTesting(false);
    }
  }, [toast, loadDeptIndicators]);

  useEffect(() => {
    // بارگذاری اولیهٔ بی‌صدای وضعیت (بدون توست)
    api<ConnectionInfo>("/api/connection/status")
      .then((res) => setConn(res))
      .catch(() => undefined);
    // DIR-MKT-CONNECTION-001 — وضعیت اتصال پنج دپارتمان (بی‌صدا)
    void loadDeptIndicators();
    // DIR-RELAY-WEBSOCKET-001 (دیاگ ۲۰۲۶-۱۲-۲۲ · «وضعیت مبهم») — تلاش مجدد:
    // رفت‌وبرگشت رله‌ایِ پروب‌ها در نخستین فراخوانی تا ~۲۵ث طول می‌کشد؛ اگر
    // تایم‌اوت ۱۵ث UI بگیرد، بدون بازتلاش قرص‌ها «در حال بررسی…» می‌ماندند.
    // هر ۳۰ث دوباره می‌کوشیم تا اولین پاسخ (یا کش گرم) برسد.
    const retry = setInterval(() => {
      setDeptInds((cur) => {
        if (cur) return cur; // رسید — بازتلاش متوقف (unmount خودش پاک می‌کند)
        void loadDeptIndicators();
        return cur;
      });
    }, 30_000);
    // DIR-MKT-EXTRACT-GO-003 · فاز ۷ — وضعیت پایش ۲۴ساعتهٔ سینک MTB (بی‌صدا)
    api<MtbWatchLite>("/api/mtb-watch")
      .then((res) => setMtbWatch(res))
      .catch(() => undefined);
    return () => clearInterval(retry);
  }, [loadDeptIndicators]);

  const deptByKey = new Map((deptInds ?? []).map((d) => [d.key, d]));

  return (
    <Card id="settings-melk-tabriz" className="border-sec-settings-200">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Landmark className="w-5 h-5 text-sec-settings-700" aria-hidden /> اتصال به دپارتمان‌ها
        </CardTitle>
        <CardDescription>
          وضعیت زندهٔ اتصال شش دپارتمان اکوسیستم ملکا (MTB · KSH · RLM · AZM · ASH · MKT) + سرویس‌های تخصصی MTB (ARM · PM · سامانه عمومی) — سینک داده‌ها کاملاً خودکار در پس‌زمینهٔ Worker اکوسیستم
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* ========== ۰) وضعیت اتصال شش دپارتمان — DIR-MKT-CONNECTION-001 + DIR-ASH-CONNECTION-001 ========== */}
        <section className="rounded-xl border p-4 space-y-3" aria-label="وضعیت اتصال دپارتمان‌ها" data-testid="departments-connection-grid">
          <header className="space-y-0.5">
            <h4 className="text-sm font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" aria-hidden /> اتصال دپارتمان‌ها
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              دسترسی زندهٔ سرور به سامانهٔ هر دپارتمان — همان منبع نوار وضعیت اتصال صفحهٔ خانه (تازه‌سازی هر ۶۰ ثانیه).
            </p>
          </header>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {DEPARTMENT_INDICATORS.map((d) => {
              const ind = deptByKey.get(d.key);
              const connected = ind?.connected === true;
              // DIR-MKT-EXTRACT-GO-003 · فاز ۱ — زرد: متصل اما با تأخیر/هشدار (کهربایی)
              const isYellow = ind?.level === "yellow";
              const pending = !ind;
              return (
                <div
                  key={d.key}
                  className={`rounded-lg border p-2.5 space-y-1 ${
                    pending
                      ? "bg-muted/30"
                      : isYellow
                        ? "bg-amber-50/70 dark:bg-amber-950/30"
                        : connected
                        ? "bg-emerald-50/70 dark:bg-emerald-950/30"
                        : "bg-rose-50/70 dark:bg-rose-950/30"
                  }`}
                  data-testid={`dept-connection-${d.short}`}
                  title={ind ? `${d.fa} — ${ind.detail} (آخرین بررسی: ${faDateTime(ind.checkedAt)})` : d.fa}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-sm" dir="ltr">{d.short}</span>
                    {pending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" aria-hidden />
                    ) : isYellow ? (
                      <Wifi className="w-3.5 h-3.5 text-amber-600" aria-hidden />
                    ) : connected ? (
                      <Wifi className="w-3.5 h-3.5 text-emerald-600" aria-hidden />
                    ) : (
                      <WifiOff className="w-3.5 h-3.5 text-rose-600" aria-hidden />
                    )}
                  </div>
                  <p className="text-[10px] leading-4 text-muted-foreground truncate" dir="rtl">
                    {pending ? "در حال بررسی…" : isYellow ? "متصل (تأخیر)" : connected ? "برقرار" : "قطع"}
                  </p>
                </div>
              );
            })}
          </div>

          {/* DIR-MKT-EXTRACT-GO-003 · فاز ۷ — پایش ۲۴ساعتهٔ سینک MTB (شفافیت · غیرتعطیل‌کننده) */}
          {mtbWatch && (
            <p
              className="text-[10px] leading-5 text-muted-foreground"
              dir="rtl"
              data-testid="mtb-watch-line"
              title={mtbWatch.live.tiles.map((t) => `${t.tile}: ${t.detailFa}`).join(" · ")}
            >
              پایش ۲۴ساعتهٔ سینک MTB:{" "}
              {mtbWatch.live.tiles.map((t, i) => (
                <span key={t.tile}>
                  {i > 0 ? " · " : ""}
                  <span dir="ltr" className={t.level === "green" ? "text-emerald-600 font-bold" : t.level === "yellow" ? "text-amber-600 font-bold" : "text-rose-600 font-bold"}>
                    {t.tile}
                  </span>
                  {t.level === "green" ? " تازه" : t.level === "yellow" ? " تأخیر" : " کهنه/خطا"}
                </span>
              ))}
              {" "}— اجرای {faDigitsLocal(mtbWatch.runsDone)} از {faDigitsLocal(mtbWatch.totalRuns)}
              {mtbWatch.retired ? " (بازنشسته — پنجرهٔ ۲۴ ساعته کامل شد)" : ""}
            </p>
          )}
        </section>

        {/* ========== ۱) وضعیت اتصال‌ها — شفافیت خالص (بدون هیچ فرم/سینک دستی) ========== */}
        <section className="rounded-xl border p-4 space-y-3" aria-label="وضعیت اتصال به ملک تبریز (سرویس‌های MTB)" id="settings-connection-hub">
          <header className="space-y-0.5">
            <h4 className="text-sm font-bold flex items-center gap-2">
              <Server className="w-4 h-4 text-primary" aria-hidden /> وضعیت سرویس‌ها
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              سینک آگهی/درخواست/پرسنل MTB (گرهٔ MTB ارکستراتور) بدون دخالت مالک در پس‌زمینه انجام می‌شود —
              وضعیت گره در کارت «وضعیت همگام‌سازی دپارتمان‌ها» نمایش داده می‌شود.
            </p>
          </header>

          {conn && (
            <>
              {/* وضعیت ساده — سه شاخص (سند ن۰۵۴: ARM/PM/APU) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border bg-card p-3 flex items-center gap-2">
                  {conn.status.services?.some((s) => s.databaseUp) ? (
                    <Wifi className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden />
                  ) : (
                    <WifiOff className="w-4 h-4 text-amber-600" aria-hidden />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">وضعیت سرورها</p>
                    <p className="text-sm font-bold">
                      {conn.status.services?.some((s) => s.databaseUp)
                        ? "فعال"
                        : conn.status.ok
                          ? "پاسخ‌گو / پایگاه داده قطع"
                          : "قطع"}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-xs text-muted-foreground">مسیر اتصال</p>
                  <p className="text-sm font-bold text-teal-700 dark:text-teal-400">
                    {conn.relay?.active ? "رلهٔ Termux (گوشی مالک)" : "مستقیم"}
                  </p>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-xs text-muted-foreground">زمان پاسخ</p>
                  <p className="text-sm font-bold" dir="rtl">
                    {conn.status.latencyMs >= 0 ? `${faDigitsLocal(conn.status.latencyMs)} میلی‌ثانیه` : "—"}
                  </p>
                </div>
              </div>

              {/* وضعیت تفصیلی هر سرویس (ARM ×۲ + PM + سامانه عمومی) */}
              {conn.status.services && (
                <div className="rounded-lg border divide-y">
                  {conn.status.services
                    .filter((s) => s.service === "ARM_API" || s.service === "ARM_PUBLIC" || s.service === "PM_API" || s.service === "MELK_PUBLIC_API")
                    .map((s) => (
                    <div key={s.service} className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{s.label}</p>
                        <p className="text-xs text-muted-foreground truncate">{s.detail}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {s.databaseUp ? (
                          <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 gap-1">
                            <Wifi className="w-3 h-3" aria-hidden /> سالم
                          </Badge>
                        ) : s.reachable ? (
                          <Badge className="bg-amber-500 text-amber-950 gap-1">
                            <WifiOff className="w-3 h-3" aria-hidden /> پایگاه داده قطع
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1">
                            <WifiOff className="w-3 h-3" aria-hidden /> در دسترس نیست
                          </Badge>
                        )}
                        {s.httpStatus ? (
                          <span className="text-[10px] font-mono text-muted-foreground" dir="ltr">
                            {s.httpStatus}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* آخرین همگام‌سازی خودکار پس‌زمینه (شفافیت — نه دکمه) */}
              {conn.sync && (
                <div className="rounded-lg border bg-muted/40 p-3 space-y-1 text-xs leading-relaxed">
                  <p className="flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5 flex-none" aria-hidden />
                    آخرین استخراج خودکار موفق:{" "}
                    <b>{conn.sync.lastSuccessAt ? faDateTime(conn.sync.lastSuccessAt) : "هنوز انجام نشده"}</b>
                  </p>
                  <p>
                    داده‌های کش‌شده: <b>{faNumber(conn.sync.transactionCount)}</b> معامله،{" "}
                    <b>{faNumber(conn.sync.expertCount)}</b> کاربر،{" "}
                    <b>{faNumber(conn.sync.interactionCount)}</b> تعامل،{" "}
                    <b>{faNumber(conn.sync.visitCount)}</b> بازدید و{" "}
                    <b>{faNumber(conn.sync.supplyDemandCount)}</b> بازه عرضه/تقاضا
                  </p>
                </div>
              )}
            </>
          )}

          {/* نشانی رابط‌های برنامه‌نویسی (گام صفر-۱) */}
          <div className="text-xs text-muted-foreground space-y-1">
            <p>
              رابط سامانه آگهی و درخواست (آرم):{" "}
              <span dir="ltr" className="font-mono">
                {conn?.config.armApiBase ?? "https://arus-api.melketabriz.ir/api/apm/"}
              </span>
            </p>
            <p>
              رابط سامانه پرسنلی (پی‌ام):{" "}
              <span dir="ltr" className="font-mono">
                {conn?.config.pmApiBase ?? "https://pm-api.melketabriz.ir/api/"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => void testConnection()} disabled={testing}>
              {testing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RefreshCcw className="w-4 h-4" aria-hidden />}
              تست اتصال
            </Button>
          </div>
        </section>

        {/* DIR-ECOSYSTEM-FINAL-ORCHESTRATOR — فرم‌های «اتصال به حساب ARM» و «اتصال به
            حساب PM» (کد پرسنلی + پیامک) و دکمه‌های «همگام‌سازی داده‌ها»/«ریست اتصال»
            به حکم شورا کاملاً حذف شدند — سشن مادر ملک تبریز (زنجیرهٔ توکن ARM/PM
            مالک) در خزانهٔ AES-256 سشن مادر ذخیره و به مرورگر Worker «تزریق» می‌شود؛
            سینک گرهٔ MTB از همان چرخهٔ رجیستری‌محور پس‌زمینه اجرا می‌شود. */}

        {/* رلهٔ Termux — زیرساخت مسیریابی انتقال (نه لاگین/سینک دستی) */}
        <RelaySetupSection />
      </CardContent>
    </Card>
  );
}
