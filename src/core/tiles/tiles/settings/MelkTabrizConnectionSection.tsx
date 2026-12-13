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
import { Loader2, RefreshCcw, Wifi, WifiOff, Server, Landmark, Moon } from "lucide-react";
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

function faDigitsLocal(n: string | number): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export function MelkTabrizConnectionSection() {
  const { toast } = useToast();
  const [conn, setConn] = useState<ConnectionInfo | null>(null);
  const [testing, setTesting] = useState(false);

  const testConnection = useCallback(async () => {
    setTesting(true);
    try {
      // PN-029 — live=1: پروب واقعی فقط از دکمهٔ مالک (اقدام آگاهانه)
      const res = await api<ConnectionInfo>("/api/connection/status?live=1");
      setConn(res);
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
  }, [toast]);

  useEffect(() => {
    // بارگذاری اولیهٔ بی‌صدای وضعیت (بدون توست)
    api<ConnectionInfo>("/api/connection/status")
      .then((res) => setConn(res))
      .catch(() => undefined);
  }, []);

  return (
    <Card id="settings-melk-tabriz" className="border-sec-settings-200">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Landmark className="w-5 h-5 text-sec-settings-700" aria-hidden /> اتصال به ملک تبریز
        </CardTitle>
        <CardDescription>
          وضعیت زندهٔ سرویس‌های ملک تبریز (ARM · PM · سامانه عمومی) — سینک داده‌ها کاملاً خودکار در پس‌زمینهٔ Worker اکوسیستم
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* ========== ۱) وضعیت اتصال‌ها — شفافیت خالص (بدون هیچ فرم/سینک دستی) ========== */}
        <section className="rounded-xl border p-4 space-y-3" aria-label="وضعیت اتصال به سامانه‌های ملک تبریز" id="settings-connection-hub">
          <header className="space-y-0.5">
            <h4 className="text-sm font-bold flex items-center gap-2">
              <Server className="w-4 h-4 text-primary" aria-hidden /> وضعیت سرویس‌ها
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              سینک آگهی/درخواست/پرسنل ملک تبریز (گرهٔ MTB ارکستراتور) بدون دخالت مالک در پس‌زمینه انجام می‌شود —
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
