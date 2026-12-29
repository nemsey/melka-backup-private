"use client";

/**
 * CustomersPage — کاشی «مشتریان» · موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001)
 * ---------------------------------------------------------------------------
 * «اپلیکیشن نباید جایی برای ثبت اینکه چه شد باشد؛ باید هر روز بگوید امروز با
 * چه کسی و دربارهٔ چه چیزی صحبت کنید» — تحلیل CRM املاک، شخصی‌سازی‌شده برای ملکا.
 *
 * ساختار (اصل سادگی + یوزرفرند — نکتهٔ بسیار مهم ۱):
 *   · KPI زنده: امروز / معوق / مشروط / فعال — کل جریان در یک خط
 *   · تب «امروز» (پیش‌فرض): سطل‌های معوق (قرمز) / امروز (آبی) / پیش‌رو-۷روز (خاکستری)
 *     با دکمه‌های اقدام سریع: تماس (tel:) · ثبت نتیجه (دیالوگ بدون-تایپ) · فردا · جابه‌جایی به امروز
 *   · تب «پرونده‌ها»: جدول یک‌نگاه برای «تمامی» مشتریان — آخرین خدمت، نتیجهٔ آخر،
 *     وضعیت، اقدام بعدی، تاریخ پیگیری (با نشانگر قرمز/آبی) + خط زمانی بازشوندهٔ هر مشتری
 *   · اتصال دوطرفه با فهرست درخواست M2: ستون «ثبت» مشتری را این‌جا می‌سازد؛
 *     کد درخواست‌های پیوندشده در خط زمانی دیده می‌شود.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
import { useAppStore } from "@/lib/client/store";
import { api, ApiClientError } from "@/lib/client/api";
import { faNumber, faDateTime } from "@/lib/format";
import { faDigits } from "@/lib/jalali";
import { bucketOf } from "@/lib/customer-follow/engine";
import type { CaseStatus, CaseView, CustomerFollowSummary } from "@/lib/customer-follow/types";
import { FOLLOW_TYPE_FA, KIND_FA, RESULT_FA, STATUS_CLASS, STATUS_FA } from "@/lib/customer-follow/types";
import {
  Users, RefreshCw, Loader2, Phone, Sparkles, CalendarClock, AlarmClock, ChevronDown, ChevronLeft,
  UserPlus, Home, Eye, MessageSquare, RotateCcw, ClipboardList, ArrowLeftRight,
} from "lucide-react";
import { FollowUpDialog, ReopenCaseButton } from "./FollowUpDialog";
import type { TilePageProps } from "@/core/tiles/tile-contract";

const KIND_ICON: Record<string, typeof Phone> = {
  register: UserPlus,
  offer: Home,
  visit: Eye,
  call: Phone,
  sms: MessageSquare,
  reschedule: CalendarClock,
  reopen: RotateCcw,
};

export function CustomersPage({ settings }: TilePageProps) {
  const { toast } = useToast();
  const [data, setData] = useState<CustomerFollowSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"today" | "cases">(
    settings.defaultTab === "cases" ? "cases" : "today",
  );
  const [statusFilter, setStatusFilter] = useState<CaseStatus | "ALL">("ALL");
  const [expandedMobile, setExpandedMobile] = useState<string | null>(null);
  const [dialogCase, setDialogCase] = useState<CaseView | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const openTile = useAppStore((s) => s.openTile);

  const load = useCallback(async () => {
    try {
      const res = await api<CustomerFollowSummary>("/api/customer-follow");
      setData(res);
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "بارگذاری ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  // تازه‌سازی خودکار هنگام بازگشت به برنامه (موبایل/میدان) — ساده و بی‌سرور
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  // ورود عمیق از ستون «ثبت» M2 — باز شدن مستقیم دیالوگ اقدام آن مشتری
  useEffect(() => {
    const p = useAppStore.getState().consumeTileParams("customers");
    if (p && typeof p.mobile === "string" && p.mobile) {
      // پس از نخستین بار: پروندهٔ هدف را پیدا کن و دیالوگ را باز کن
      void load().then(() => {
        setData((prev) => {
          const target = prev?.cases.find((c) => c.mobile === p.mobile) ?? null;
          if (target) {
            setDialogCase(target);
            setDialogOpen(true);
          }
          return prev;
        });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void load());

  const kpis = data?.kpis;
  const buckets = data?.buckets;
  const cases = useMemo(() => {
    if (!data) return [];
    return statusFilter === "ALL" ? data.cases : data.cases.filter((c) => c.status === statusFilter);
  }, [data, statusFilter]);

  /** جابه‌جایی پیگیری — خودش یک اقدام است (تاریخچه حفظ می‌شود) */
  const reschedule = async (mobile: string, days: number) => {
    setRescheduling(mobile);
    try {
      await api("/api/customer-follow", {
        method: "POST",
        body: { op: "reschedule", caseMobile: mobile, days },
      });
      toast({
        title: days === 0 ? "به امروز منتقل شد" : `به ${days} روز بعد منتقل شد`,
        description: "جابه‌جایی در خط زمانی ثبت شد — تاریخچه کامل ماند.",
      });
      await load();
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "جابه‌جایی ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setRescheduling(null);
    }
  };

  return (
    <div data-negin="zomorrod-koohi" className="space-y-6">
      {/* نگین (PN-024) — میلهٔ گوهر زمرّد کوهی */}
      <div className="negin-bar" aria-hidden />
      <PtrIndicator innerRef={ptrRef} spinning={ptrSpinning} />

      {/* سربرگ */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold flex items-center gap-2">
              <Users className="w-6 h-6 text-teal-600" aria-hidden /> پیگیری مشتریان
            </h2>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
              هر روز به شما می‌گوید امروز با چه کسی و دربارهٔ چه چیزی صحبت کنید — بدون تایپ، با یک نگاه.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="gap-1.5" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RefreshCw className="w-4 h-4" aria-hidden />}
              به‌روزرسانی
            </Button>
            {/* اتصال دوطرفه: رفتن به فهرست درخواست M2 (منبع ثبت مشتریان) */}
            <Button variant="outline" className="gap-1.5 border-teal-400 text-teal-700 hover:bg-teal-50 dark:text-teal-300" onClick={() => openTile("arm-requests")}>
              <ClipboardList className="w-4 h-4" aria-hidden /> فهرست درخواست
            </Button>
          </div>
        </div>

        {/* KPI زنده — «کلیت جریان در یک خط» */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "امروز", value: kpis?.today ?? 0, icon: CalendarClock, cls: "from-sky-600 to-sky-400", onClick: () => setTab("today") },
            { label: "معوق", value: kpis?.overdue ?? 0, icon: AlarmClock, cls: "from-rose-600 to-rose-400", onClick: () => setTab("today") },
            { label: "مشروط", value: kpis?.conditional ?? 0, icon: ArrowLeftRight, cls: "from-amber-600 to-amber-400", onClick: () => { setTab("cases"); setStatusFilter("conditional"); } },
            { label: "فعال", value: kpis?.active ?? 0, icon: Users, cls: "from-teal-600 to-cyan-500", onClick: () => { setTab("cases"); setStatusFilter("active"); } },
          ].map((kpi, i) => {
            const Icon = kpi.icon;
            return (
              <button key={i} type="button" onClick={kpi.onClick} className="text-right">
                <Card className="border-border/60 hover:shadow-md transition-shadow">
                  <CardContent className="p-3 flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${kpi.cls} flex items-center justify-center shadow shrink-0`}>
                      <Icon className="w-4.5 h-4.5 text-white" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground leading-3 truncate">{kpi.label}</p>
                      <p className="text-lg font-extrabold leading-6">{faNumber(kpi.value)}</p>
                    </div>
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </div>
      </section>

      {/* تب‌ها: امروز (پیش‌فرض — برای اقدام) | پرونده‌ها (برای مرور) */}
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant={tab === "today" ? "default" : "outline"} onClick={() => setTab("today")}>
          امروز ({faNumber((kpis?.today ?? 0) + (kpis?.overdue ?? 0) + (kpis?.upcoming ?? 0))})
        </Button>
        <Button size="sm" variant={tab === "cases" ? "default" : "outline"} onClick={() => setTab("cases")}>
          پرونده‌ها ({faNumber(kpis?.total ?? 0)})
        </Button>
      </div>

      {loading && !data ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
          </div>
        </div>
      ) : (kpis?.total ?? 0) === 0 ? (
        /* حالت خالی — مسیر روشن: ستون «ثبت» فهرست درخواست */
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <UserPlus className="w-10 h-10 mx-auto text-muted-foreground/40" aria-hidden />
            <p className="text-sm font-bold">هنوز مشتری‌ای ثبت نشده است</p>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              اولین قدم در فهرست درخواست است: در کاشی «درخواست»، ستون «ثبت» هر ردیف را با یک ضربه بزنید —
              مشتری همان لحظه این‌جا ساخته می‌شود و پیگیری اولیه (تماس آشنایی، فردا) خودکار ثبت می‌گردد.
            </p>
            <Button className="gap-1.5 bg-gradient-to-l from-teal-600 to-cyan-500 text-white" onClick={() => openTile("arm-requests")}>
              <ClipboardList className="w-4 h-4" aria-hidden /> رفتن به فهرست درخواست
            </Button>
          </CardContent>
        </Card>
      ) : tab === "today" ? (
        /* ─────────── نمای «امروز» — برای اقدام ─────────── */
        <div className="space-y-5">
          <TodayBucket
            title="معوق"
            tone="rose"
            count={buckets?.overdue.length ?? 0}
            items={buckets?.overdue ?? []}
            emptyText="هیچ پیگیری عقب‌افتاده‌ای ندارید — عالی!"
            onAction={(c) => { setDialogCase(c); setDialogOpen(true); }}
            onReschedule={reschedule}
            rescheduling={rescheduling}
          />
          <TodayBucket
            title="امروز"
            tone="sky"
            count={buckets?.today.length ?? 0}
            items={buckets?.today ?? []}
            emptyText="پیگیریِ موعد امروز در این‌جا ظاهر می‌شود."
            onAction={(c) => { setDialogCase(c); setDialogOpen(true); }}
            onReschedule={reschedule}
            rescheduling={rescheduling}
          />
          <TodayBucket
            title="پیش‌رو (۷ روز آینده)"
            tone="muted"
            count={buckets?.upcoming.length ?? 0}
            items={buckets?.upcoming ?? []}
            emptyText="هیچ پیگیری‌ای در ۷ روز آینده نیست."
            onAction={(c) => { setDialogCase(c); setDialogOpen(true); }}
            onReschedule={rescheduling ? undefined : reschedule}
            rescheduling={rescheduling}
          />
        </div>
      ) : (
        /* ─────────── نمای «پرونده‌ها» — نگاه یک‌نگاه به تمامی مشتریان ─────────── */
        <Card>
          <CardContent className="p-0 space-y-0">
            {/* فیلتر وضعیت — چیپ‌های ساده */}
            <div className="flex flex-wrap items-center gap-1.5 p-3 border-b">
              <Button size="sm" variant={statusFilter === "ALL" ? "default" : "outline"} onClick={() => setStatusFilter("ALL")}>
                همه ({faNumber(data?.cases.length ?? 0)})
              </Button>
              {(Object.keys(STATUS_FA) as CaseStatus[]).map((st) => {
                const count = data?.cases.filter((c) => c.status === st).length ?? 0;
                return (
                  <Button key={st} size="sm" variant={statusFilter === st ? "default" : "outline"} onClick={() => setStatusFilter(st)} disabled={count === 0}>
                    {STATUS_FA[st]} ({faNumber(count)})
                  </Button>
                );
              })}
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">ردیف</TableHead>
                    <TableHead className="min-w-36">مشتری</TableHead>
                    <TableHead className="min-w-28">آخرین خدمت</TableHead>
                    <TableHead className="min-w-28">نتیجهٔ آخر</TableHead>
                    <TableHead className="min-w-24">وضعیت</TableHead>
                    <TableHead className="min-w-36">اقدام بعدی</TableHead>
                    <TableHead className="min-w-28">تاریخ پیگیری</TableHead>
                    <TableHead className="min-w-24">اقدام</TableHead>
                    <TableHead className="w-20">خط زمانی</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cases.map((c, i) => {
                    const b = bucketOf(c.followUpAt);
                    return (
                      <Fragment key={c.mobile}>
                        <TableRow>
                          <TableCell className="text-muted-foreground tabular-nums">{faNumber(i + 1)}</TableCell>
                          {/* مشتری — نام + موبایل قابل تماس */}
                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-[12px]">{c.name ?? "بی‌نام"}</span>
                              <a href={`tel:${c.mobile}`} dir="ltr" className="font-mono text-[11px] text-teal-700 dark:text-teal-300 hover:underline w-fit tabular-nums">
                                {faDigits(c.mobile)}
                              </a>
                            </div>
                          </TableCell>
                          {/* آخرین خدمت */}
                          <TableCell>
                            <span className="text-[11px]">
                              {c.lastKind ? KIND_FA[c.lastKind] : "—"}
                              {c.lastActionAt && (
                                <span className="block text-[9px] text-muted-foreground">{faDateTime(c.lastActionAt)}</span>
                              )}
                            </span>
                          </TableCell>
                          {/* نتیجهٔ آخر */}
                          <TableCell>
                            {c.lastResult ? (
                              <Badge variant="secondary" className="text-[10px]">{RESULT_FA[c.lastResult]}</Badge>
                            ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                            )}
                          </TableCell>
                          {/* وضعیت پرونده */}
                          <TableCell>
                            <span className={`text-[9px] rounded-full border px-2 py-0.5 ${STATUS_CLASS[c.status]}`}>{STATUS_FA[c.status]}</span>
                          </TableCell>
                          {/* اقدام بعدی — ستون حیاتی */}
                          <TableCell>
                            <span className="text-[11px] font-medium">{c.nextLabel ?? (c.status === "lost" || c.status === "converted" ? "بسته" : "—")}</span>
                            {c.followUpType && c.nextLabel && (
                              <span className="block text-[9px] text-muted-foreground">{FOLLOW_TYPE_FA[c.followUpType]}</span>
                            )}
                          </TableCell>
                          {/* تاریخ پیگیری — با نشانگر رنگی امروز/معوق */}
                          <TableCell>
                            {c.followUpAt ? (
                              <span
                                className={`text-[11px] font-bold tabular-nums ${b === "overdue" ? "text-rose-600 dark:text-rose-400" : b === "today" ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground"}`}
                              >
                                {faDateTime(c.followUpAt)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                            )}
                          </TableCell>
                          {/* اقدام‌های سریع */}
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button size="sm" variant="outline" className="h-8 px-2 gap-1 text-[10px]" onClick={() => { setDialogCase(c); setDialogOpen(true); }}>
                                <Sparkles className="w-3 h-3" aria-hidden /> ثبت نتیجه
                              </Button>
                              {(c.status === "lost" || c.status === "converted") && <ReopenCaseButton caseView={c} onSaved={() => void load()} />}
                            </div>
                          </TableCell>
                          {/* خط زمانی */}
                          <TableCell>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              onClick={() => setExpandedMobile(expandedMobile === c.mobile ? null : c.mobile)}
                              aria-label={expandedMobile === c.mobile ? "بستن خط زمانی" : "نمایش خط زمانی"}
                              aria-expanded={expandedMobile === c.mobile}
                            >
                              {expandedMobile === c.mobile ? <ChevronDown className="w-4 h-4" aria-hidden /> : <ChevronLeft className="w-4 h-4" aria-hidden />}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {expandedMobile === c.mobile && (
                          <TableRow>
                            <TableCell colSpan={9} className="bg-muted/30">
                              <TimelineView c={c} />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="p-3 text-xs text-muted-foreground text-center border-t">
              {faNumber(cases.length)} پرونده — کلیت جریان همهٔ مشتریان در یک نگاه · ثبت‌ها مقاوم در برابر ریست سرور (ژورنال بقا)
            </p>
          </CardContent>
        </Card>
      )}

      {/* دیالوگ ثبت اقدام/نتیجه — بدون تایپ */}
      <FollowUpDialog caseView={dialogCase} open={dialogOpen} onOpenChange={setDialogOpen} onSaved={() => void load()} />
    </div>
  );
}

// ===================== سطل «امروز» — گروه‌بندی معوق/امروز/پیش‌رو =====================

const TONE_CLASS = {
  rose: { header: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900", dot: "bg-rose-500", count: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300" },
  sky: { header: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900", dot: "bg-sky-500", count: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" },
  muted: { header: "bg-muted/40 border-border", dot: "bg-muted-foreground/60", count: "bg-muted text-muted-foreground" },
} as const;

function TodayBucket({
  title,
  tone,
  count,
  items,
  emptyText,
  onAction,
  onReschedule,
  rescheduling,
}: {
  title: string;
  tone: keyof typeof TONE_CLASS;
  count: number;
  items: CaseView[];
  emptyText: string;
  onAction: (c: CaseView) => void;
  onReschedule: ((mobile: string, days: number) => Promise<void>) | undefined;
  rescheduling: string | null;
}) {
  const t = TONE_CLASS[tone];
  return (
    <Card className="overflow-hidden">
      <div className={`flex items-center justify-between px-4 py-2.5 border-b ${t.header}`}>
        <p className="text-sm font-extrabold flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${t.dot}`} aria-hidden />
          {title}
        </p>
        <span className={`text-[10px] rounded-full px-2 py-0.5 font-bold tabular-nums ${t.count}`}>{faNumber(count)}</span>
      </div>
      {count === 0 ? (
        <CardContent className="p-3 text-center text-xs text-muted-foreground">{emptyText}</CardContent>
      ) : (
        <CardContent className="p-0 divide-y">
          {items.map((c) => (
            <div key={c.mobile} className="p-3 flex flex-wrap items-center gap-2">
              {/* مشتری + زمینهٔ پیگیری */}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold truncate">
                  {c.name ?? c.mobile}
                  <span className={`text-[9px] rounded-full border px-1.5 py-0.5 ms-1.5 align-middle ${STATUS_CLASS[c.status]}`}>{STATUS_FA[c.status]}</span>
                </p>
                <p className="text-[10px] text-muted-foreground leading-4 truncate">
                  {c.lastKind ? `${KIND_FA[c.lastKind]}${c.lastResult ? ` — ${RESULT_FA[c.lastResult]}` : ""} · ` : ""}
                  {c.nextLabel ? `← ${c.nextLabel}` : "بسته"}
                </p>
              </div>
              {/* اقدام‌های سریع — بدون تایپ */}
              <div className="flex items-center gap-1.5">
                <a
                  href={`tel:${c.mobile}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-400 text-teal-700 dark:text-teal-300 px-2.5 h-8 text-[11px] hover:bg-teal-50 dark:hover:bg-teal-950"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden /> تماس
                </a>
                <Button size="sm" className="h-8 gap-1 text-[11px] bg-gradient-to-l from-teal-600 to-cyan-500 text-white" onClick={() => onAction(c)}>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden /> ثبت نتیجه
                </Button>
                {onReschedule && tone !== "muted" && (
                  <>
                    {tone === "rose" && (
                      <Button size="sm" variant="outline" className="h-8 text-[10px]" disabled={rescheduling === c.mobile} onClick={() => void onReschedule(c.mobile, 0)}>
                        {rescheduling === c.mobile ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : null} به امروز
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="h-8 text-[10px]" disabled={rescheduling === c.mobile} onClick={() => void onReschedule(c.mobile, 1)}>
                      فردا
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  );
}

// ===================== خط زمانی مشتری — تاریخچهٔ کامل بازشونده =====================

function TimelineView({ c }: { c: CaseView }) {
  return (
    <div className="space-y-2 p-2">
      <p className="text-[11px] font-bold flex items-center gap-1.5">
        <CalendarClock className="w-3.5 h-3.5 text-teal-600" aria-hidden />
        خط زمانی {c.name ?? c.mobile} — {faNumber(c.actionCount)} اقدام · {faNumber(c.requestCount)} درخواست پیوندی
      </p>
      {c.timeline.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">هنوز اقدامی ثبت نشده است.</p>
      ) : (
        <ol className="relative border-s-2 border-teal-200 dark:border-teal-900 ms-2 space-y-2.5">
          {[...c.timeline].reverse().map((t) => {
            const Icon = KIND_ICON[t.kind] ?? Phone;
            return (
              <li key={t.id} className="ps-4">
                <span className="absolute -start-[9px] mt-0.5 w-4 h-4 rounded-full bg-teal-600 border-2 border-background grid place-content-center" aria-hidden>
                  <Icon className="w-2.5 h-2.5 text-white" />
                </span>
                <p className="text-[11px] font-bold leading-4">
                  {KIND_FA[t.kind]}
                  {t.result && <Badge variant="secondary" className="text-[9px] ms-1.5">{RESULT_FA[t.result]}</Badge>}
                  {t.propertyCode && <span className="text-[9px] text-muted-foreground ms-1.5" dir="ltr">ملک {faDigits(t.propertyCode)}</span>}
                </p>
                <p className="text-[9px] text-muted-foreground leading-4">
                  {faDateTime(t.createdAt)}
                  {t.followUpAt && ` · پیگیری بعدی: ${faDateTime(t.followUpAt)}${t.followUpType ? ` (${FOLLOW_TYPE_FA[t.followUpType]})` : ""}`}
                </p>
                {t.note && <p className="text-[10px] text-muted-foreground leading-4">{t.note}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** P6549 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default CustomersPage;
