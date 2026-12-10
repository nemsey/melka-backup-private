"use client";

/**
 * بخش «دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک)» در تنظیمات عمومی — PN-087
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۱ (گام ششم): «در وضعیت اتصال اپلیکیشن، اتصال سامانه‌های فوق
 * را اضافه کن» — سه چراغ اتصال دپارتمان‌ها در نوار نشانگرها از همین بخش تغذیه
 * می‌شوند (/api/indicators)؛ این بخش مرکز عملیات سینک دپارتمان‌هاست:
 *   · وضعیت اتصال API هر دپارتمان + شمار رکورد M1 (آگهی) و M4 (کارشناسان)
 *   · آخرین سینک (SyncJobState «dept-<key>») + اجرای دستی سینک
 *   · M2 (درخواست) و M3 (معاملات): اندپوینت عمومی ندارند — با اعتبارنامهٔ
 *     حساب مدیر هر دپارتمان در آینده فعال می‌شوند (گام دوم — حکم ادامهٔ مالک)
 * رلهٔ ترموکس لازم نیست (گام پنجم/ب): هر سه API روی اینترنت عمومی در دسترس‌اند.
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RotateCcw, Building2, Globe, RefreshCw, Landmark, Home, Info } from "lucide-react";
import { api } from "@/lib/client/api";
import { faDateTime, faNumber } from "@/lib/format";

interface DepartmentStatusRow {
  key: string;
  fa: string;
  apiBase: string;
  website: string;
  dialect: string;
  jobId: string;
  status: string | null;
  updatedAt: string | null;
  detail: Record<string, unknown> | null;
  rows: { listings: number; experts: number };
  extractable: { listings: boolean; experts: boolean; requests: boolean; transactions: boolean };
}

interface DepartmentsStatusResponse {
  ok: boolean;
  departments: DepartmentStatusRow[];
}

interface SyncStageResponse {
  ok: boolean;
  busy?: boolean;
  message?: string;
  stages?: Array<{
    department: string;
    departmentFa: string;
    ran: boolean;
    listings: { sourceTotal: number; created: number; updated: number; duplicates: number; errors: number; expertUpdates: number } | null;
    experts: { advisorsAtSource: number; created: number; updated: number } | null;
    deep: { attempted: number; enriched: number; failed: number; remaining: number } | null;
    durationMs: number;
    error: string | null;
  }>;
}

export function DepartmentsSection() {
  const { toast } = useToast();
  const [data, setData] = useState<DepartmentsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<DepartmentsStatusResponse>("/api/crm/departments/status");
      setData(res);
    } catch {
      // بی‌صدا — چراغ‌های نوار اتصال خودشان حقیقت را نشان می‌دهند
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runSync = useCallback(
    async (department: string) => {
      setSyncing(true);
      try {
        const res = await api<SyncStageResponse>("/api/crm/departments/sync", {
          method: "POST",
          body: { department },
          timeoutMs: 570_000,
        });
        if (res.busy) {
          toast({ title: "سینک در جریان است", description: res.message ?? "اجرای دیگری در پس‌زمینه فعال است." });
        } else if (res.stages) {
          const summary = res.stages
            .map(
              (s) =>
                `${s.departmentFa}: ${faNumber(s.listings?.sourceTotal ?? 0)} آگهی منبع · ${faNumber(s.listings?.created ?? 0)} جدید · ${faNumber(s.experts?.advisorsAtSource ?? 0)} کارشناس`,
            )
            .join(" | ");
          toast({ title: "سینک دپارتمان‌ها انجام شد", description: summary });
        }
        await load();
      } catch (e) {
        toast({ title: "خطا در سینک دپارتمان‌ها", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
      } finally {
        setSyncing(false);
      }
    },
    [toast, load],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" aria-hidden />
          <h2 className="text-sm font-bold">دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک)</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void load()}
            aria-label="بارگذاری مجدد وضعیت دپارتمان‌ها"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> بارگذاری مجدد
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            disabled={syncing}
            onClick={() => void runSync("all")}
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
            سینک هر سه دپارتمان
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {(data?.departments ?? []).map((d) => {
            const busy = d.status === "running";
            const done = d.status === "done";
            const failed = d.status === "failed";
            const listingsDetail = (d.detail as { listings?: { sourceTotal?: number; created?: number; updated?: number; errors?: number } } | null)?.listings ?? null;
            const deepDetail = (d.detail as { deep?: { attempted?: number; enriched?: number; failed?: number; remaining?: number } | null } | null)?.deep ?? null;
            return (
              <div key={d.key} className="rounded-xl border p-3 space-y-2" data-department-card={d.key}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Globe className="w-4 h-4 text-primary shrink-0" aria-hidden />
                    <span className="text-sm font-bold truncate">{d.fa}</span>
                  </div>
                  {busy ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-blue-300 text-blue-700 bg-blue-50">
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> در حال سینک
                    </Badge>
                  ) : failed ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-red-300 text-red-700 bg-red-50">خطا</Badge>
                  ) : done ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">همگام</Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">بدون سینک</Badge>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground space-y-1" dir="ltr">
                  <p className="truncate font-mono">{d.apiBase}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                      <Home className="w-3 h-3" aria-hidden /> آگهی‌ها (M1)
                    </div>
                    <p className="text-base font-bold tabular-nums">{faNumber(d.rows.listings)}</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                      <Landmark className="w-3 h-3" aria-hidden /> کارشناسان (M4)
                    </div>
                    <p className="text-base font-bold tabular-nums">{faNumber(d.rows.experts)}</p>
                  </div>
                </div>
                {listingsDetail && (
                  <p className="text-[10px] text-muted-foreground">
                    آخرین سینک منبع: {faNumber(listingsDetail.sourceTotal ?? 0)} آگهی · {faNumber(listingsDetail.created ?? 0)} جدید · {faNumber(listingsDetail.updated ?? 0)} بروزرسانی
                    {deepDetail ? ` · عمق: ${faNumber(deepDetail.enriched ?? 0)}/${faNumber(deepDetail.attempted ?? 0)}` : ""}
                  </p>
                )}
                {d.updatedAt && <p className="text-[10px] text-muted-foreground">زمان آخرین سینک: {faDateTime(d.updatedAt)}</p>}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 h-7 text-[11px] w-full"
                  disabled={syncing || busy}
                  onClick={() => void runSync(d.key)}
                >
                  {syncing || busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
                  سینک {d.fa}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
        <p className="text-[11px] leading-relaxed text-amber-900">
          درخواست‌ها (M2) و معاملات (M3) این دپارتمان‌ها اندپوینت عمومی ندارند — استخراجشان نیازمند
          اعتبارنامهٔ حساب مدیر هر دپارتمان است (X-Site-Token / Bearer). با در اختیار گذاشتن اعتبارنامه
          از سوی مالک، همین موتور فعال می‌شود. رلهٔ ترموکس لازم نیست — هر سه API روی اینترنت عمومی
          مستقیماً در دسترس‌اند (گام پنجم/ب دستور مالک).
        </p>
      </div>
    </div>
  );
}
