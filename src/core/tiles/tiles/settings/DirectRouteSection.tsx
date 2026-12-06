"use client";

/**
 * بخش «فایروال ملک تبریز و مسیر هوشمند مستقیم/رله» — DIR-DIRECT-SMART-001
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۰۵ · ثالثاً): شفافیت کامل برای مالک — همین حالا فایروال
 * فعال است یا نه؟ بروزرسانی فهرستهای چهارگانه و ثبت فایل کاشی فایل‌یابی از
 * کدام مسیر می‌روند (مستقیم یا رلهٔ ترموکس)؟
 *   · بنر داوری فایروال: غیرفعال (مسیر مستقیم) / فعال (رلهٔ ترموکس) / ترکیبی / نامشخص
 *   · وضعیت لحظههای سه میزبان API: در دسترس/مسدود + HTTP + تأخیر + آخرین سنجش
 *   · شمارش مسیرها + آخرین تصمیمهای مسیریابی زنده (مستقیم/رله/جایگزینها)
 *   · دکمهٔ «بررسی مجدد فایروال» (سنجش زندهٔ جدید از خودِ سرور)
 * دیتا: GET /api/connection/direct-probe (+ ?refresh=1) — تازهسازی خودکار هر ۶۰ث.
 */

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ShieldCheck, RefreshCw, Route as RouteIcon, Wifi, WifiOff, Globe } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
// DIR-RES-GOV-001 — تایمر فرمانده‌شده (خامساً): توقف در مخفی‌بودن
import { useGovernedInterval } from "@/hooks/use-governed-interval";
import { faDateTime, faDigits } from "@/lib/format";

interface DirectHostView {
  host: string;
  verdict: "reachable" | "unreachable" | "unknown" | string;
  httpStatus: number | null;
  latencyMs: number | null;
  checkedAt: number | null;
  error: string | null;
}

interface DirectRouteReportView {
  ok: boolean;
  mode: "auto" | "off" | "force" | string;
  firewall: "inactive" | "active" | "mixed" | "unknown" | string;
  firewallFa?: string;
  probedNow?: boolean;
  hosts: DirectHostView[];
  routeCounters: Record<string, number>;
  recentDecisions: Array<{ at: number; host: string; route: string }>;
  ttlMs: number;
  intervalMs: number;
}

const HOST_LABEL: Record<string, string> = {
  "arus-api.melketabriz.ir": "ARM — آگهی و درخواست",
  "pm-api.melketabriz.ir": "PM — پرسنلی",
  "gap-api.melketabriz.ir": "GAP — چت",
};

const HOST_ORDER: string[] = ["arus-api.melketabriz.ir", "pm-api.melketabriz.ir", "gap-api.melketabriz.ir"];

const FIREWALL_BADGE: Record<string, { label: string; cls: string }> = {
  inactive: { label: "غیرفعال — مسیر مستقیم", cls: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300" },
  active: { label: "فعال — مسیر رلهٔ ترموکس", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  mixed: { label: "ترکیبی", cls: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300" },
  unknown: { label: "نامشخص", cls: "bg-muted text-muted-foreground" },
};

const VERDICT_BADGE: Record<string, { label: string; cls: string }> = {
  reachable: { label: "در دسترس", cls: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300" },
  unreachable: { label: "مسدود (فایروال)", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  unknown: { label: "نامشخص", cls: "bg-muted text-muted-foreground" },
};

const ROUTE_FA: Record<string, string> = {
  direct: "مستقیم (بدون رلهٔ ترموکس)",
  relay: "رلهٔ ترموکس",
  worker: "Worker کلودفلر",
  "direct-fallback": "مستقیم — جایگزینِ نبودِ رله",
  "relay-fallback": "رلهٔ ترموکس — جایگزینِ خطای شبکهٔ مستقیم",
};

const MODE_FA: Record<string, string> = {
  auto: "خودکار (داوری زنده)",
  off: "همیشه رله",
  force: "همیشه مستقیم",
};

function verdictBadge(v: string): { label: string; cls: string } {
  return VERDICT_BADGE[v] ?? VERDICT_BADGE.unknown;
}

export function DirectRouteSection() {
  const { toast } = useToast();
  const [report, setReport] = useState<DirectRouteReportView | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setRefreshing(true);
    try {
      const res = await api<DirectRouteReportView>(`/api/connection/direct-probe${refresh ? "?refresh=1" : ""}`, {
        timeoutMs: 25_000,
      });
      setReport(res);
    } catch (err) {
      if (!(err instanceof ApiClientError && err.code === "UNAUTHORIZED")) {
        toast({
          title: "خطا در سنجش فایروال ملک تبریز",
          description: err instanceof Error ? err.message : String(err),
          variant: "destructive",
        });
      }
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    void load(false);
  }, [load]);

  // DIR-RES-GOV-001 — سنجش دوره‌ای ۶۰ث فرمانده‌شده (خامساً): صفحهٔ مخفی = توقف.
  useGovernedInterval(() => {
    void load(false);
  }, 60_000);

  const firewall = report?.firewall ?? "unknown";
  const fwBadge = FIREWALL_BADGE[firewall] ?? FIREWALL_BADGE.unknown;
  const hosts = [...(report?.hosts ?? [])].sort(
    (a, b) => HOST_ORDER.indexOf(a.host) - HOST_ORDER.indexOf(b.host)
  );
  const lastCheck = Math.max(0, ...hosts.map((h) => h.checkedAt ?? 0));
  const counters = report?.routeCounters ?? {};
  const decisions = report?.recentDecisions ?? [];

  return (
    <Card className="border-primary/30">
      <CardContent className="p-4 space-y-4">
        {/* سربرگ */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-bold">فایروال ملک تبریز و مسیر هوشمند مستقیم/رله</p>
              <p className="text-xs text-muted-foreground">
                داوری زندهٔ دسترسی مستقیم سرور به سامانه‌های ملک تبریز — DIR-DIRECT-SMART-001
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">حالت: {MODE_FA[report?.mode ?? ""] ?? "—"}</Badge>
            <Button size="sm" variant="outline" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RefreshCw className="w-4 h-4" aria-hidden />}
              بررسی مجدد فایروال
            </Button>
          </div>
        </div>

        {/* بنر داوری فایروال */}
        <div
          className={`rounded-md border p-3 text-sm ${
            firewall === "inactive"
              ? "border-teal-300 bg-teal-50 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200"
              : firewall === "active"
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                : ""
          }`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={fwBadge.cls}>{fwBadge.label}</Badge>
            <span className="text-xs text-muted-foreground">
              آخرین بررسی: {lastCheck > 0 ? faDateTime(new Date(lastCheck)) : "—"}
            </span>
          </div>
          <p className="mt-2 leading-6">
            {report?.firewallFa ?? "وضعیت فایروال هنوز سنجیده نشده است — «بررسی مجدد فایروال» را بزنید."}
          </p>
        </div>

        {/* میزبانها */}
        <div className="space-y-2">
          {hosts.map((h) => {
            const v = verdictBadge(h.verdict);
            return (
              <div key={h.host} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {h.verdict === "reachable" ? (
                    <Wifi className="w-4 h-4 text-teal-600 shrink-0" aria-hidden />
                  ) : h.verdict === "unreachable" ? (
                    <WifiOff className="w-4 h-4 text-red-500 shrink-0" aria-hidden />
                  ) : (
                    <Globe className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium truncate">{HOST_LABEL[h.host] ?? h.host}</p>
                    <p className="text-muted-foreground truncate" dir="ltr">
                      {h.host}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={v.cls}>{v.label}</Badge>
                  {h.httpStatus != null && (
                    <span className="text-muted-foreground" dir="ltr">
                      HTTP {h.httpStatus}
                    </span>
                  )}
                  {h.latencyMs != null && <span className="text-muted-foreground">{faDigits(String(h.latencyMs))}ms</span>}
                  {h.checkedAt != null && <span className="text-muted-foreground">{faDateTime(new Date(h.checkedAt))}</span>}
                  {h.error && (
                    <span className="text-red-500 truncate max-w-[220px]" title={h.error} dir="auto">
                      {h.error}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {hosts.length === 0 && <p className="text-xs text-muted-foreground">میزبانها در حال دریافت…</p>}
        </div>

        {/* گزارش مسیریابی زنده */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <RouteIcon className="w-4 h-4 text-primary" aria-hidden />
            گزارش مسیریابی زنده
          </div>
          <p className="text-xs text-muted-foreground leading-6">
            مستقیم: {faDigits(String(counters.direct ?? 0))} · رلهٔ ترموکس: {faDigits(String(counters.relay ?? 0))} · مستقیم-جایگزین:{" "}
            {faDigits(String(counters["direct-fallback"] ?? 0))} · رله-جایگزین: {faDigits(String(counters["relay-fallback"] ?? 0))} · Worker:{" "}
            {faDigits(String(counters.worker ?? 0))}
          </p>
          {decisions.length > 0 ? (
            <ul className="space-y-1">
              {decisions.slice(0, 8).map((d, i) => (
                <li key={`${d.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded border p-1.5 text-xs">
                  <span className="text-muted-foreground">{faDateTime(new Date(d.at))}</span>
                  <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                    {d.host}
                  </span>
                  <Badge variant="secondary">{ROUTE_FA[d.route] ?? d.route}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              هنوز درخواستی از سامانه از هیچ مسیری ثبت نشده است — پس از نخستین بروزرسانی/ثبت، مسیرها همین‌جا دیده می‌شوند.
            </p>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground leading-5 border-t pt-2">
          سنجش خودکار هر {faDigits("60")} ثانیه از خودِ سرور انجام می‌شود و داوری هر میزبان {faDigits("60")} ثانیه معتبر است
          (TTL). در صورت غیرفعال‌شدن فایروال، بروزرسانی فهرستهای چهارگانه و ثبت فایل کاشی فایل‌یابی خودکار و بدون واسطهٔ
          رلهٔ ترموکس، مستقیم انجام می‌شود.
        </p>
      </CardContent>
    </Card>
  );
}
