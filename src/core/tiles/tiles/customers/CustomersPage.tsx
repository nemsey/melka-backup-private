"use client";

/**
 * CustomersPage — کاشی «مشتریان» · موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001)
 * ---------------------------------------------------------------------------
 * «اپلیکیشن نباید جایی برای ثبت اینکه چه شد باشد؛ باید هر روز بگوید امروز با
 * چه کسی و دربارهٔ چه چیزی صحبت کنید» — تحلیل CRM املاک، شخصی‌سازی‌شده برای ملکا.
 *
 * ساختار (اصل سادگی + یوزرفرند — نکتهٔ بسیار مهم ۱):
 *   · KPI زنده: امروز / معوق / مشروط / فعال — کل جریان در یک خط
 *   · تب «پرونده‌ها»: جدول یک‌نگاه برای «تمامی» مشتریان — ردیف، مشتری، قیمت و
 *     منطقه (از فهرست درخواست — رابعاً شورا)، آخرین خدمت، نتیجهٔ آخر، وضعیت،
 *     اقدام بعدی، تاریخ پیگیری (با نشانگر قرمز/آبی) + خط زمانی بازشونده؛
 *     سرستون‌ها طبق قانون P6525 چسبان‌اند و در اسکرول فهرست همیشه دیده می‌شوند.
 *   · تب «امروز» (پیش‌فرض): سطل‌های معوق (قرمز) / امروز (آبی) / پیش‌رو-۷روز (خاکستری)
 *     با دکمه‌های اقدام سریع: تماس (tel:) · ثبت نتیجه (دیالوگ بدون-تایپ) · فردا · جابه‌جایی به امروز
 *     — خامساً شورا: نام کامل مشتری همیشه پیداست و کلیدهای «تماس» و «ثبت نتیجه»
 *     هم‌اندازه، در یک سطر، پس از نام و وضعیت‌اند.
 *   · اتصال دوطرفه با فهرست درخواست M2: ستون «ثبت» مشتری را این‌جا می‌سازد؛
 *     کد درخواست‌های پیوندشده در خط زمانی دیده می‌شود.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
import { useAppStore } from "@/lib/client/store";
import { api, ApiClientError } from "@/lib/client/api";
import { faNumber, faDateTime, faAmountFull } from "@/lib/format";
import { faDigits } from "@/lib/jalali";
import { tenantDbValueToFa } from "@/lib/tenants";
import { bucketOf } from "@/lib/customer-follow/engine";
import type { CaseConversionLevel, CasePriorityLevel, CaseStatus, CaseView, CustomerFollowSummary } from "@/lib/customer-follow/types";
import { FOLLOW_TYPE_FA, KIND_FA, RESULT_CLASS, RESULT_FA, STATUS_CLASS, STATUS_FA } from "@/lib/customer-follow/types";
import { AreasFileCell } from "@/core/tiles/tiles/arm-request/AreasFileCell";
import type { MatchLevel, MatchScorecard } from "@/lib/customers/match-engine";
import {
  Users, RefreshCw, Loader2, Phone, Sparkles, CalendarClock, AlarmClock, ChevronDown, ChevronLeft,
  UserPlus, Home, Eye, MessageSquare, RotateCcw, ClipboardList, ArrowLeftRight, Building2, TrendingUp,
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

// ===================== هوشمندی مشتق — رنگ‌های ثابت (DIR-CRM-INTELLIGENCE-001) =====================

/** نقطهٔ اولویت — فقط رنگ، صفر عدد (دستور ۱: ≥۷۰ قرمز · ۴۰-۶۹ کهربایی · <۴۰ خاکستری) */
const PRIORITY_DOT_CLASS: Record<CasePriorityLevel, string> = {
  high: "bg-rose-500",
  medium: "bg-amber-400",
  normal: "bg-zinc-300 dark:bg-zinc-600",
};

/** سطح احتمال تبدیل (دستور ۴) — سبز=آماده · کهربایی=در حال پیشرفت · رز=سرد */
const CONVERSION_CLASS: Record<CaseConversionLevel, string> = {
  ready: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  progressing: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  cold: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
};

/**
 * نقطهٔ اولویت ۸ پیکسلی کنار نام (دستور ۱) — کلیک → tooltip چهار عامل با امتیاز هر یک
 * (قانون ۰۳ — هر رنگ یک دلیل قابل نمایش دارد).
 */
function PriorityDot({ caseView }: { caseView: CaseView }) {
  const intel = caseView.intelligence;
  if (!intel) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="priority-dot"
          aria-label="اولویت تماس — عوامل چهارگانه"
          className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_DOT_CLASS[intel.priority.level]}`}
        />
      </PopoverTrigger>
      <PopoverContent side="top" align="center" dir="rtl" className="w-72 p-3 space-y-1.5">
        <p className="text-xs font-bold flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-teal-600" aria-hidden /> اولویت — اول با چه کسی تماس بگیرم؟
        </p>
        <ul className="space-y-1">
          {intel.priority.reasons.map((r) => (
            <li key={r.label} className="text-[11px] leading-4 flex items-start justify-between gap-2">
              <span className="font-bold shrink-0">{r.label}</span>
              <span className="text-muted-foreground text-right">
                {r.detail} <b className="tabular-nums">({faNumber(r.points)})</b>
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/**
 * برچسب درصدی احتمال تبدیل کنار نام (دستور ۴) — هرگز بدون tooltip نمایش داده نمی‌شود:
 * کلیک → شش سیگنال شفاف با سهم هر یک (قانون ۰۶ — نه ML).
 */
function ConversionLabel({ caseView }: { caseView: CaseView }) {
  const intel = caseView.intelligence;
  if (!intel) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="conversion-label"
          aria-label={`احتمال تبدیل ${faNumber(intel.conversion.percent)} درصد — سیگنال‌ها`}
          className={`text-[10px] rounded-full px-1.5 py-0.5 font-bold tabular-nums shrink-0 ${CONVERSION_CLASS[intel.conversion.level]}`}
        >
          {faNumber(intel.conversion.percent)}٪
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="center" dir="rtl" className="w-72 p-3 space-y-1.5">
        <p className="text-xs font-bold">احتمال تبدیل — سیگنال‌های شفاف</p>
        <ul className="space-y-1">
          {intel.conversion.reasons.map((r) => (
            <li key={r.label} className="text-[11px] leading-4 flex items-start justify-between gap-2">
              <span className="font-bold shrink-0">{r.label}</span>
              <span className="text-muted-foreground text-right">
                {r.detail} <b className={`tabular-nums ${r.points < 0 ? "text-rose-600" : ""}`}>({r.points > 0 ? "+" : ""}{faNumber(r.points)})</b>
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** برچسب ریسک سکوت کنار نقطهٔ اولویت (دستور ۵) — قرمز ≥۱۰ روز · زرد ۷-۹ روز */
function SilenceBadge({ caseView }: { caseView: CaseView }) {
  const s = caseView.intelligence?.silence;
  if (!s || s.level === "none") return null;
  const cls =
    s.level === "critical"
      ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300"
      : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300";
  const icon = s.level === "critical" ? "⚠️" : "🔔";
  return (
    <span className={`text-[10px] rounded-full border px-1.5 py-0.5 shrink-0 tabular-nums ${cls}`} data-testid="silence-badge">
      {icon} {faNumber(s.days)} روز سکوت
    </span>
  );
}

/**
 * «شاهکار تطبیق» (DIR-MATCH-MASTERPIECE-001) — نشان درصد تطبیق هر فایل:
 * کلیک روی درصد → کارت امتیاز فراکامل: شرایط ورود (چهار بند + نوع معامله با گواه ✓/✗) +
 * ۹ عامل چندوجهی با امتیاز/وزن/دلیل هر یک + نوار ارزش + پوشش سیگنال + تعدیل وزن هوشمند.
 * رنگ سطح ثابت و هم‌اهنگ با پالت ملکا: عالی ≥۷۰ زمردی · قابل توجه ۴۰-۶۹ کهربایی · ضعیف رز.
 */
const MATCH_LEVEL_CLASS: Record<MatchLevel, string> = {
  excellent: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  noteworthy: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  weak: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
};

/** عدد فارسی با یک رقم اعشار برای امتیازها — درصد و امتیاز عوامل نیم‌دقیق‌اند (۱۶٫۸) */
function faPoints(n: number): string {
  return faDigits(n.toLocaleString("en-US", { maximumFractionDigits: 1 })).replace(/,/g, "،");
}

/** برچسب فارسی سطح تطبیق — آینهٔ تک‌منبع موتور (MATCH_LEVEL_FA در match-engine؛ گارد هم‌گامی در تست) */
const MATCH_LEVEL_FA: Record<MatchLevel, string> = {
  excellent: "عالی",
  noteworthy: "قابل توجه",
  weak: "ضعیف",
};

function MatchPercentBadge({ m, code }: { m: MatchScorecard; code: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="match-percent-badge"
          aria-label={`درصد تطبیق ${faPoints(m.percent)} — دلایل و شرایط امتیازدهی`}
          className={`text-[10px] rounded-full px-1.5 py-0.5 font-bold tabular-nums shrink-0 hover:shadow-sm transition-shadow ${MATCH_LEVEL_CLASS[m.level]}`}
        >
          {faPoints(m.percent)}٪ تطبیق
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        dir="rtl"
        className="w-[21rem] max-w-[92vw] max-h-[65vh] overflow-y-auto p-3 space-y-2"
        data-testid="match-scorecard"
      >
        <p className="text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" aria-hidden /> کارت امتیاز تطبیق
          </span>
          <span className={`text-[10px] rounded-full px-1.5 py-0.5 tabular-nums ${MATCH_LEVEL_CLASS[m.level]}`}>
            {faPoints(m.percent)}٪ · {MATCH_LEVEL_FA[m.level]}
          </span>
        </p>
        <p className="text-[10px] text-muted-foreground leading-4">کدملک {faDigits(code)} · {m.summary}</p>

        {/* لایهٔ ۱ — شرایط ورود (چهار بند + نوع معامله) با گواه ✓/✗ */}
        <div className="space-y-1">
          <p className="text-[10px] font-bold">شرایط ورود (چهار بند + نوع معامله)</p>
          <ul className="space-y-0.5">
            {m.hardChecks.map((h) => (
              <li key={h.key} className="text-[10px] leading-4 flex items-start gap-1.5" data-testid="match-hard-check">
                <span className={`shrink-0 font-bold ${h.passed ? "text-emerald-600" : "text-rose-600"}`} aria-hidden>
                  {h.passed ? "✓" : "✗"}
                </span>
                <span>
                  <b>{h.label}:</b> <span className="text-muted-foreground">{h.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* لایهٔ ۲ — ۹ عامل چندوجهی: امتیاز/وزن/نوار/دلیل */}
        <div className="space-y-1">
          <p className="text-[10px] font-bold">عوامل امتیازدهی (۹ بُعد چندوجهی)</p>
          <ul className="space-y-1">
            {m.factors.map((f) => (
              <li key={f.key} className="text-[10px] leading-4 space-y-0.5" data-testid="match-factor">
                <span className="flex items-center justify-between gap-2">
                  <b className="shrink-0">{f.label}</b>
                  <span className="tabular-nums font-bold">
                    {faPoints(f.points)}
                    <span className="text-muted-foreground font-normal"> از {faPoints(f.weight)}</span>
                    {f.dataStatus === "missing" && <span className="text-muted-foreground font-normal"> (خنثی)</span>}
                  </span>
                </span>
                <span className="block h-1 rounded bg-muted relative overflow-hidden" aria-hidden>
                  <span className="absolute inset-y-0 start-0 bg-teal-500 rounded" style={{ width: `${Math.round(f.value * 100)}%` }} />
                </span>
                <span className="block text-muted-foreground">{f.note}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* صداقت سیگنال + تعدیل وزن هوشمند */}
        <p className="text-[10px] text-muted-foreground leading-4" data-testid="match-coverage">
          پوشش سیگنال: {faNumber(Math.round(m.signalCoverage * 100))}٪ — سهم وزنی عوامل با دادهٔ واقعی (عوامل بی‌سیگنال خنثی ۰٫۵ امتیاز می‌گیرند، نه صفر)
        </p>
        {m.modulations.map((mod) => (
          <p key={mod.label} className="text-[10px] leading-4 text-teal-700 dark:text-teal-300">
            ⚙ {mod.label}: {mod.detail}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  );
}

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
  /** صف هوشمند (دستور ۳) — فوری‌ترین (پیش‌فرض: امتیاز اولویت نزولی) | همه (تاریخ پیگیری) */
  const [queueMode, setQueueMode] = useState<"urgent" | "all">("urgent");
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

  /** مرتب‌سازی سطل‌ها (دستور ۳): فوری‌ترین = اولویت داخلی نزولی · همه = تاریخ پیگیری */
  const sortBucket = useCallback(
    (items: CaseView[]): CaseView[] =>
      queueMode === "urgent"
        ? [...items].sort(
            (a, b) => (b.intelligence?.priority.score ?? 0) - (a.intelligence?.priority.score ?? 0),
          )
        : [...items].sort(
            (a, b) => new Date(a.followUpAt ?? 0).getTime() - new Date(b.followUpAt ?? 0).getTime(),
          ),
    [queueMode],
  );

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
          {/* صف هوشمند (دستور ۳ — DIR-CRM-INTELLIGENCE-001): فوری‌ترین (پیش‌فرض) | همه */}
          <div className="flex items-center gap-1.5" data-testid="smart-queue">
            <Button
              size="sm"
              variant={queueMode === "urgent" ? "default" : "outline"}
              onClick={() => setQueueMode("urgent")}
              aria-pressed={queueMode === "urgent"}
            >
              فوری‌ترین
            </Button>
            <Button
              size="sm"
              variant={queueMode === "all" ? "default" : "outline"}
              onClick={() => setQueueMode("all")}
              aria-pressed={queueMode === "all"}
            >
              همه
            </Button>
          </div>
          <TodayBucket
            title="معوق"
            tone="rose"
            count={buckets?.overdue.length ?? 0}
            items={sortBucket(buckets?.overdue ?? [])}
            emptyText="هیچ پیگیری عقب‌افتاده‌ای ندارید — عالی!"
            onAction={(c) => { setDialogCase(c); setDialogOpen(true); }}
            onReschedule={reschedule}
            rescheduling={rescheduling}
          />
          <TodayBucket
            title="امروز"
            tone="sky"
            count={buckets?.today.length ?? 0}
            items={sortBucket(buckets?.today ?? [])}
            emptyText="پیگیریِ موعد امروز در این‌جا ظاهر می‌شود."
            onAction={(c) => { setDialogCase(c); setDialogOpen(true); }}
            onReschedule={reschedule}
            rescheduling={rescheduling}
          />
          <TodayBucket
            title="پیش‌رو (۷ روز آینده)"
            tone="muted"
            count={buckets?.upcoming.length ?? 0}
            items={sortBucket(buckets?.upcoming ?? [])}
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
            {/* ثالثاً شورا — سرستون چسبان (قانون P6525 فهرست‌ها): ظرف اسکرول
                داخل خودِ پریمیتیو Table است (max-h + sticky thead) — پوشش‌دهندهٔ
                زائد حذف شد تا در اسکرول فهرست، سطر «ردیف · مشتری · …» همیشه رویت شود */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">ردیف</TableHead>
                  <TableHead className="min-w-36">مشتری</TableHead>
                  {/* رابعاً شورا — قیمت و منطقه از فهرست درخواست تکمیل می‌شود (اسنپ‌شات هنگام ثبت) */}
                  <TableHead className="min-w-32">قیمت</TableHead>
                  <TableHead className="min-w-32">منطقه</TableHead>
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
                          {/* مشتری — نقطهٔ اولویت + نام + احتمال تبدیل + ریسک سکوت + خلاصهٔ یک‌خطی */}
                          <TableCell>
                            <div className="flex flex-col items-center gap-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <PriorityDot caseView={c} />
                                <span className="font-bold text-[12px]">{c.name ?? "بی‌نام"}</span>
                                <ConversionLabel caseView={c} />
                                <SilenceBadge caseView={c} />
                              </div>
                              <a href={`tel:${c.mobile}`} dir="ltr" className="font-mono text-[11px] text-teal-700 dark:text-teal-300 hover:underline tabular-nums">
                                {faDigits(c.mobile)}
                              </a>
                              {/* خلاصهٔ یک‌خطی (دستور ۲) — زیر نام؛ با هر اقدام تازه خودکار به‌روز می‌شود */}
                              {c.intelligence?.summary && (
                                <p className="text-[10px] text-muted-foreground leading-4 max-w-44" title={c.intelligence.summary}>
                                  {c.intelligence.summary}
                                </p>
                              )}
                            </div>
                          </TableCell>
                          {/* قیمت درخواست مشتری — دوخطی «از X» / «تا Y» بدون تومان (گام اول بند ۲) */}
                          <TableCell title={c.priceLabel ? `${c.priceLabel} — تومان` : undefined}>
                            {c.priceLabel ? (
                              <span className="inline-flex flex-col items-center leading-tight font-bold tabular-nums text-[11px]">
                                {priceLines(c.priceLabel).map((line, li) => (
                                  <span key={li}>{line}</span>
                                ))}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[10px]" title="درخواست این مشتری هنوز قیمت ثبت‌شده ندارد">—</span>
                            )}
                          </TableCell>
                          {/* منطقه درخواستی مشتری — بیش از ۲ منطقه = فایل مناطق (گام اول بند ۳) */}
                          <TableCell className="whitespace-normal" title={c.regionLabel ?? undefined}>
                            {(c.regionLabel ?? "").split("، ").filter(Boolean).length > 0 ? (
                              <AreasFileCell
                                requestCode={c.mobile}
                                areaNames={(c.regionLabel ?? "").split("، ").map((s) => s.trim()).filter(Boolean)}
                                threshold={2}
                                docTitle={`فایل مناطق — پروندهٔ ${c.name ?? faDigits(c.mobile)}`}
                                docDescription={`${faNumber((c.regionLabel ?? "").split("، ").length)} منطقهٔ درخواستی مشتری — اسنپ‌شات از فهرست درخواست هنگام ثبت`}
                              />
                            ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                            )}
                          </TableCell>
                          {/* آخرین خدمت */}
                          <TableCell>
                            {c.lastKind ? (
                              <span className="inline-flex flex-col items-center text-[11px]">
                                {KIND_FA[c.lastKind]}
                                {c.lastActionAt && (
                                  <span className="text-[9px] text-muted-foreground">{faDateTime(c.lastActionAt)}</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[10px]">—</span>
                            )}
                          </TableCell>
                          {/* نتیجهٔ آخر — رنگ ثابت همان نتیجه در کل کاشی (گام اول بند ۱۰) */}
                          <TableCell>
                            {c.lastResult ? (
                              <Badge variant="secondary" className={`text-[10px] border-0 ${RESULT_CLASS[c.lastResult]}`}>{RESULT_FA[c.lastResult]}</Badge>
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
                            <span className="inline-flex flex-col items-center text-[11px] font-medium">{c.nextLabel ?? (c.status === "lost" || c.status === "converted" ? "بسته" : "—")}</span>
                            {c.followUpType && c.nextLabel && (
                              <span className="text-[9px] text-muted-foreground">{FOLLOW_TYPE_FA[c.followUpType]}</span>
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
                          {/* اقدام‌های سریع — وسط‌چین (گام اول بند ۱) */}
                          <TableCell>
                            <div className="flex items-center justify-center gap-1">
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
                            <TableCell colSpan={11} className="bg-muted/30">
                              <TimelineView c={c} />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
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
          {/* گام اول بند ۹ (۲۰۲۶-۱۲-۳۰) — مشتری + وضعیت + تماس + ثبت نتیجه:
              همگی در یک سطر و در یک اندازه فونت (text-xs) و هم‌ارتفاع کلید (h-9)؛
              نقطهٔ اولویت (دستور ۱) و برچسب سکوت (دستور ۵) هم‌ردیف نام‌اند */}
          {items.map((c) => (
            <div key={c.mobile} className="px-3 py-2.5 space-y-1.5">
              {/* یک سطر — چهار عنصر هم‌اندازه؛ نام بلند با title کامل پشتیبانی می‌شود */}
              <div className="flex items-center gap-1.5 min-w-0">
                <PriorityDot caseView={c} />
                <p className="flex-1 min-w-0 truncate text-xs font-bold text-right" title={c.name ?? c.mobile}>
                  {c.name ?? faDigits(c.mobile)}
                </p>
                <span className={`text-xs rounded-full border px-1.5 py-0.5 shrink-0 ${STATUS_CLASS[c.status]}`}>{STATUS_FA[c.status]}</span>
                <SilenceBadge caseView={c} />
                <a
                  href={`tel:${c.mobile}`}
                  title={`تماس با ${c.name ?? faDigits(c.mobile)}`}
                  className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-teal-400 text-teal-700 dark:text-teal-300 px-3 h-9 min-w-[84px] text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950"
                >
                  <Phone className="w-4 h-4" aria-hidden /> تماس
                </a>
                <Button size="sm" className="shrink-0 h-9 px-3 min-w-[84px] gap-1 text-xs font-bold bg-gradient-to-l from-teal-600 to-cyan-500 text-white" onClick={() => onAction(c)}>
                  <Sparkles className="w-4 h-4" aria-hidden /> ثبت نتیجه
                </Button>
              </div>
              {/* جابه‌جایی سریع (فقط معوق/امروز) — سطر ثانویه تا سطر اصلی خلوت بماند */}
              {onReschedule && tone !== "muted" && (
                <div className="flex items-center gap-1.5">
                  {tone === "rose" && (
                    <Button size="sm" variant="outline" className="h-8 px-2 text-[10px] shrink-0" disabled={rescheduling === c.mobile} onClick={() => void onReschedule(c.mobile, 0)}>
                      {rescheduling === c.mobile ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : null} به امروز
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="h-8 px-2 text-[10px] shrink-0" disabled={rescheduling === c.mobile} onClick={() => void onReschedule(c.mobile, 1)}>
                    فردا
                  </Button>
                </div>
              )}
              {/* زمینه — آخرین خدمت/نتیجه ← اقدام بعدی + تاریخ پیگیری */}
              <p className="text-[10px] text-muted-foreground leading-4">
                {c.lastKind ? `${KIND_FA[c.lastKind]}${c.lastResult ? ` — ${RESULT_FA[c.lastResult]}` : ""} · ` : ""}
                {c.followUpAt ? `${faDateTime(c.followUpAt)} · ` : ""}
                {c.nextLabel ? `← ${c.nextLabel}` : "بسته"}
              </p>
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  );
}

// ===================== خط زمانی مشتری — تاریخچهٔ کامل بازشونده =====================

/**
 * گام دوم (۲۰۲۶-۱۲-۳۰) — راست‌چینی پایدار خط زمانی:
 * ریشهٔ مشکل: سلول بازشده (colSpan=11) به عرض کل جدول (~۱۳۰۰px در موبایل) کشیده
 * می‌شد و متنِ راست‌چین در انتهای نامرئی باکس می‌نشست — کاربر تنها خرده‌ریزهای
 * چپ‌افتاده (مثلاً قیمت‌های justify-between) را می‌دید. درمان دوچند:
 *   ۱. w-[min(94vw,44rem)] — باکس هرگز از عرض دید پهن‌تر نمی‌شود؛
 *   ۲. sticky start-0 — لبهٔ راست باکس همیشه به لبهٔ راستِ «ناحیهٔ مرئی» چسبیده
 *      است (در RTL خط عمودی و متن همیشه سمت راستِ صفحهٔ کاربر دیده می‌شوند)؛
 *   ۳. محتوای درونی عین قبل راست‌چین است (border-s = راست · ps = پدینگ راست).
 */
function TimelineView({ c }: { c: CaseView }) {
  return (
    <div className="space-y-2 p-2 w-[min(94vw,44rem)] sticky start-0 bg-muted/30">
      <p className="text-[11px] font-bold flex items-center gap-1.5">
        <CalendarClock className="w-3.5 h-3.5 text-teal-600" aria-hidden />
        خط زمانی {c.name ?? c.mobile} — {faNumber(c.actionCount)} اقدام · {faNumber(c.requestCount)} درخواست پیوندی
      </p>
      {/* خلاصهٔ یک‌خطی (دستور ۲) — بالای خط زمانی؛ با هر اقدام تازه خودکار به‌روز می‌شود */}
      {c.intelligence?.summary && (
        <p className="text-[10px] text-muted-foreground leading-4 rounded-md bg-muted/50 border-r-2 border-teal-300 px-1.5 py-1" data-testid="summary-line">
          {c.intelligence.summary}
        </p>
      )}
      {/* ملک‌های مرتبط (دستور ۶ · گام اول ۲۰۲۶-۱۲-۳۰ — ارتقا: شاهکار تطبیق DIR-MATCH-MASTERPIECE-001):
          چهار بند (اولاً همهٔ دپارتمان‌ها · ثانیاً شش‌ماهه · ثالثاً سقف ±۵٪ · رابعاً فقط کدملک)
          + کارت امتیاز ۹ بُعدی چندوجهی با درصد تطبیق — با کلیک روی درصد، دلایل و شرایط فراکامل */}
      {c.relatedListings.length > 0 && (
        <div className="rounded-lg border border-dashed border-teal-300 bg-teal-50/40 dark:bg-teal-950/20 px-2.5 py-2 space-y-1" data-testid="related-listings">
          <p className="text-[10px] font-bold flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-teal-600" aria-hidden />
            ملک‌های مرتبط با درخواست ({faNumber(c.relatedListings.length)}) — همهٔ دپارتمان‌ها · شش ماه اخیر · سقف بودجه ±۵٪ · امتیاز ۹ بُعدی
          </p>
          <p className="text-[9px] text-muted-foreground leading-4">
            مرتب بر اساس درصد تطبیق — روی «درصد تطبیق» بزنید تا کارت امتیاز کامل (دلایل + شرایط ورود + پوشش سیگنال) باز شود.
          </p>
          <ul className="space-y-1">
            {c.relatedListings.map((l) => (
              <li key={l.id} className="text-[11px] leading-5 flex items-center justify-end gap-1.5">
                <span
                  className="font-bold tabular-nums rounded-md bg-teal-100/60 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 px-2 py-0.5"
                  title={[
                    tenantDbValueToFa(l.tenantId) ? `دپارتمان: ${tenantDbValueToFa(l.tenantId)}` : null,
                    l.areaName,
                    l.propertyTypeName,
                    l.tradeTypeName,
                    `${faAmountFull(l.price, "")} — تومان`,
                  ].filter(Boolean).join(" · ")}
                  data-testid="related-listing-code"
                >
                  کدملک {faDigits(l.propertyCode)}
                </span>
                {l.match && <MatchPercentBadge m={l.match} code={l.propertyCode} />}
              </li>
            ))}
          </ul>
        </div>
      )}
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
                  {t.result && <Badge variant="secondary" className={`text-[9px] ms-1.5 border-0 ${RESULT_CLASS[t.result]}`}>{RESULT_FA[t.result]}</Badge>}
                  {t.propertyCode && <span className="text-[9px] text-muted-foreground ms-1.5" dir="ltr">ملک {faDigits(t.propertyCode)}</span>}
                </p>
                <p className="text-[9px] text-muted-foreground leading-4">
                  {faDateTime(t.createdAt)}
                  {t.followUpAt && ` · پیگیری بعدی: ${faDateTime(t.followUpAt)}${t.followUpType ? ` (${FOLLOW_TYPE_FA[t.followUpType]})` : ""}`}
                </p>
                {/* ثانیاً شورا — توضیحات با فونت ریز، متمایز و همیشه خوانا */}
                {t.note && (
                  <p className="text-[10px] leading-4 text-muted-foreground rounded-md border-r-2 border-teal-300 bg-muted/50 px-1.5 py-1 mt-0.5">
                    {t.note}
                  </p>
                )}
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

/**
 * گام اول بند ۲ (۲۰۲۶-۱۲-۳۰) — قیمت دوخطی عین ستون قیمت فهرست درخواست:
 * «از X» / «تا Y» با ارقام فارسی — بدون «تومان» (تومان فقط در tooltip سطر).
 */
function priceLines(label: string): string[] {
  const clean = label.replace(/ تومان$/, "").trim();
  const m = clean.match(/^(از .+) (تا .+)$/);
  if (m) return [m[1], m[2]];
  return [clean];
}
