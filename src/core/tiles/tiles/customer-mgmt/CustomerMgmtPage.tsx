"use client";

/**
 * CustomerMgmtPage — DIR-CUST-LIST-002 · فهرست زیبا، کم‌حجم و هوشمند ثبت‌های مشتری
 * --------------------------------------------------------------------------------
 * بازطراحی کامل کاشی مدیریت مشتری به فرمان مالک (اولویت‌ها):
 *   الف) زیبایی و کم‌حجمی فهرست — ردیف‌های فشردهٔ جدولی (نه کارت‌های حجیم)؛
 *       چند کددرخواست هم‌زمان بدون اسکرول در قاب دید.
 *   ب) یک‌نگاه — ستون «عملیات» هر ردیف چیپ‌های شمارشی سه عملیات را یک‌جا نشان
 *       می‌دهد (پیشنهاد×۲ · مذاکره×۱ · بازدید×۳) + آخرین فعالیت با زمان نسبی شمسی.
 *   ت) ساده در ظاهر، هوشمند در باطن — رادار پیگیری (نقطهٔ رنگی: تازه/در حال
 *       پیگیری/نیازمند پیگیری) + مرتب‌سازی هوشمند + فیلتر نیازمند پیگیری +
 *       ثبت همان‌جای ردیف (دیالوگ همان ستون ثبت فهرست درخواست — نوشتن دوبل) +
 *       ردیفِ بازشو: خط زمانی شمسی همان کددرخواست + کارت‌های کدملک.
 * منبع داده: GET /api/customer-log (همان ذخیرهٔ ستون ثبت — یک منبع، دو نما).
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
// PN-083 (بخش ۴) — کانال SSE برای تازه‌سازی خودکار ثبت‌ها (Push به‌جای Refresh/Poll)
import { useLiveEvents } from "@/hooks/use-live-events";
import { useToast } from "@/hooks/use-toast";
import { HeartHandshake, RefreshCw, Loader2, Hash, UserRound, Phone, Banknote, ClipboardCheck, Building2, Search, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { faDigits, isoToJalaliString } from "@/lib/jalali";
import { faDateTime, faAmountFull, faNumber, faRelative, compactRequestCode, isUuidRequestCode } from "@/lib/format";
import { valueSoftClass } from "@/lib/value-colors";
import type { TilePageProps } from "@/core/tiles/tile-contract";
import { CUST_LOG_ACTIONS, type CustLogAction, type CustLogEntry, type CustLogPropertyInfo, type CustLogRequestInfo, type CustomerLogResponse } from "@/lib/request/customer-log-types";
import { CustomerLogDialog, type CustomerLogRow, type CustomerLogTarget } from "@/core/tiles/tiles/arm-request/CustomerLogDialog";

/** یک کددرخواست + ثبت‌هایش + تجمع‌های هوشمند (گروه فهرست) */
interface Group {
  info: CustLogRequestInfo;
  entries: CustLogEntry[];
  propertyInfos: CustLogPropertyInfo[];
  /** چیپ‌های ستون عملیات: شمار هر عملیات */
  tallies: Partial<Record<CustLogAction, number>>;
  /** آخرین ثبت (نمای ستون آخرین فعالیت) */
  latest: CustLogEntry | null;
  /** میلی‌ثانیهٔ آخرین فعالیت — پایهٔ رادار پیگیری و مرتب‌سازی */
  lastMs: number;
  /** ساعت گذشته از آخرین فعالیت — رادار پیگیری */
  hoursAgo: number;
}

/** فیلتر ستون عملیات — «همه»، سه عملیات، یا «نیازمند پیگیری» (رادار) */
const ACTION_FILTERS = ["همه", ...CUST_LOG_ACTIONS, "نیازمند پیگیری"] as const;
type ActionFilter = (typeof ACTION_FILTERS)[number];
/** آستانهٔ رادار پیگیری (ساعت): پس از ۷۲ ساعت = نیازمند پیگیری */
const FOLLOWUP_HOURS = 72;
const NEEDS_FOLLOWUP = "نیازمند پیگیری";

/** زمان نسبی ریز: ساعت‌ها را هم می‌گوید («۳ ساعت پیش») — نمایشی، بقیه از faRelative */
function smartRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return "همین حالا";
  if (hours < 24) return `${faDigits(hours)} ساعت پیش`;
  return faRelative(iso);
}

/** نقطهٔ رادار پیگیری — سه حالت رنگی */
function followUpState(hoursAgo: number): { label: string; dot: string; text: string } {
  if (hoursAgo < 24) return { label: "تازه — پیگیری فعال", dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" };
  if (hoursAgo < FOLLOWUP_HOURS) return { label: "در حال پیگیری", dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" };
  return { label: "نیازمند پیگیری — بیش از ۳ روز از آخرین ثبت گذشته", dot: "bg-rose-500", text: "text-rose-600 dark:text-rose-400" };
}

export function CustomerMgmtPage(_props: TilePageProps) {
  const { toast } = useToast();
  const [data, setData] = useState<CustomerLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ActionFilter>("همه");
  const [sortBy, setSortBy] = useState<"recent" | "count">("recent");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [logOpen, setLogOpen] = useState(false);
  const [logTarget, setLogTarget] = useState<CustomerLogTarget | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<CustomerLogResponse>("/api/customer-log");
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

  // PN-083 (بخش ۴) — پروتکل تغییرات زنده برای کاشی مدیریت مشتری:
  // ثبت تازه (POST customer-log از هر دو کاشی ثبت/مدیریت) با SSE فوراً Push می‌شود
  // → این کاشی خودش را debounce‌شده تازه می‌کند — بدون Refresh دستی و بدون Poll.
  const refreshDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLiveEvents(["customer-log"], {
    onEvent: (name) => {
      if (name !== "customer-log-changed") return;
      if (refreshDebounce.current) clearTimeout(refreshDebounce.current);
      refreshDebounce.current = setTimeout(() => void load(), 600);
    },
    onReopen: () => void load(),
  });
  useEffect(() => {
    return () => {
      if (refreshDebounce.current) clearTimeout(refreshDebounce.current);
    };
  }, []);

  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void load());

  /** گروه‌بندی بر کددرخواست + تجمع‌های هوشمند هر گروه */
  const groups: Group[] = useMemo(() => {
    if (!data) return [];
    const byRequest = new Map<string, CustLogEntry[]>();
    for (const e of data.entries) {
      const list = byRequest.get(e.requestId) ?? [];
      list.push(e);
      byRequest.set(e.requestId, list);
    }
    const infoById = new Map(data.requests.map((r) => [r.requestId, r]));
    const propByCode = new Map(data.properties.map((p) => [p.propertyCode, p]));
    return Array.from(byRequest.entries())
      .map(([requestId, entries]) => {
        const codes = [...new Set(entries.map((e) => e.propertyCode ?? "").filter(Boolean))];
        const tallies: Partial<Record<CustLogAction, number>> = {};
        for (const e of entries) tallies[e.action] = (tallies[e.action] ?? 0) + 1;
        const latest = entries.at(-1) ?? null;
        const lastMs = latest ? new Date(latest.createdAt).getTime() : 0;
        return {
          info: infoById.get(requestId) ?? { requestId, requestCode: null, customerName: null, customerMobile: null, priceFrom: null, priceTo: null },
          entries,
          propertyInfos: codes.map((c) => propByCode.get(c) ?? { propertyCode: c, ownerName: null, ownerMobile: null, price: null, found: false }),
          tallies,
          latest,
          lastMs,
          hoursAgo: latest ? Math.floor((Date.now() - lastMs) / 3600000) : Number.POSITIVE_INFINITY,
        };
      })
      .sort((a, b) => b.lastMs - a.lastMs);
  }, [data]);

  /** جست‌وجو (کددرخواست / کدملک / نام متقاضی / نام مالک) + فیلتر عملیات + رادار */
  const q = query.trim();
  const filtered = useMemo(() => {
    const norm = (s: string) => s.replace(/[\u200c\s]/g, "");
    const needle = norm(q);
    const has = (hay: string | null | undefined) => !!hay && norm(hay).includes(needle);
    let out = groups.filter(
      (g) =>
        !needle ||
        has(g.info.requestCode) ||
        has(g.info.customerName) ||
        g.entries.some((e) => has(e.propertyCode)) ||
        g.propertyInfos.some((p) => has(p.ownerName)),
    );
    if (filter === NEEDS_FOLLOWUP) out = out.filter((g) => g.hoursAgo >= FOLLOWUP_HOURS);
    else if (filter !== "همه") out = out.filter((g) => (g.tallies[filter] ?? 0) > 0);
    if (sortBy === "count") out = [...out].sort((a, b) => b.entries.length - a.entries.length);
    return out;
  }, [groups, q, filter, sortBy]);

  const stats = data?.stats;

  /** ثبت همان‌جای ردیف — دیالوگ همان ستون ثبت فهرست درخواست (نوشتن دوبل) */
  const openLog = (g: Group) => {
    const row: CustomerLogRow = {
      id: g.info.requestId,
      requestCode: g.info.requestCode,
      customerName: g.info.customerName,
      customerMobile: g.info.customerMobile,
      custLogCount: g.entries.length,
      custLogLatest: g.latest
        ? { action: g.latest.action, date: g.latest.date, hour: g.latest.hour, propertyCode: g.latest.propertyCode, createdAt: g.latest.createdAt }
        : null,
    };
    setLogTarget({ row });
    setLogOpen(true);
  };

  /** پس از ثبت موفق: نمای فهرست همان‌جا تازه می‌شود (بدون بارگذاری مجدد) */
  const applySaved = useCallback(
    (entry: CustLogEntry) => {
      setData((prev) =>
        prev
          ? { ...prev, entries: [...prev.entries, entry], stats: { ...prev.stats, totalEntries: prev.stats.totalEntries + 1, thisWeek: prev.stats.thisWeek + 1 } }
          : prev,
      );
    },
    [],
  );

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div data-negin="aqiq-limoonee" className="space-y-4">
      <div className="negin-bar" aria-hidden />
      <PtrIndicator innerRef={ptrRef} spinning={ptrSpinning} />

      {/* سربرگ ساده */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold flex items-center gap-2">
              <HeartHandshake className="w-6 h-6 text-sec-mgmt-700 dark:text-sec-mgmt-300" aria-hidden /> مدیریت مشتری
            </h2>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
              فهرست ثبت‌های مشتری — عملیات هر کددرخواست در یک نگاه؛ ثبت جدید همان ردیف.
            </p>
          </div>
          <Button variant="outline" className="gap-1.5" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <RefreshCw className="w-4 h-4" aria-hidden />}
            به‌روزرسانی
          </Button>
        </div>

        {/* چهار شمار کوچک */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: "کل ثبت‌ها", value: stats?.totalEntries ?? 0, icon: ClipboardCheck },
            { label: "کددرخواست‌ها", value: stats?.uniqueRequests ?? 0, icon: Hash },
            { label: "کدملک‌های یکتا", value: stats?.uniquePropertyCodes ?? 0, icon: Building2 },
            { label: "ثبت‌های این هفته", value: stats?.thisWeek ?? 0, icon: UserRound },
          ].map((kpi, i) => {
            const Icon = kpi.icon;
            return (
              <Card key={i} className="border-border/60">
                <CardContent className="p-2.5 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-sec-mgmt-50 dark:bg-sec-mgmt-100 grid place-content-center shrink-0">
                    <Icon className="w-4 h-4 text-sec-mgmt-700 dark:text-sec-mgmt-300" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground leading-3 truncate">{kpi.label}</p>
                    <p className="text-base font-extrabold leading-6">{faNumber(kpi.value)}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* جست‌وجو + فیلتر عملیات + مرتب‌سازی هوشمند */}
        <div className="flex flex-col gap-2">
          <div className="relative">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
            <Input
              className="ps-9"
              placeholder="جست‌وجو: کددرخواست، کدملک یا نام متقاضی…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5" data-cust-mgmt-controls>
            {ACTION_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`text-[10.5px] rounded-full border px-2.5 py-1 transition-colors ${filter === f ? "bg-sec-mgmt-700 text-white border-sec-mgmt-700" : "bg-background hover:bg-muted"}`}
              >
                {f}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-border" aria-hidden />
            <button
              type="button"
              aria-pressed={sortBy === "count"}
              onClick={() => setSortBy(sortBy === "recent" ? "count" : "recent")}
              className="text-[10.5px] rounded-full border px-2.5 py-1 bg-background hover:bg-muted"
              title="مرتب‌سازی هوشمند: آخرین فعالیت ↔ بیشترین ثبت"
            >
              {sortBy === "recent" ? "مرتب: آخرین فعالیت" : "مرتب: بیشترین ثبت"}
            </button>
          </div>
        </div>
      </section>

      {/* فهرست فشرده — یک ردیف = یک کددرخواست */}
      {loading && !data ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <ClipboardCheck className="w-10 h-10 mx-auto text-muted-foreground/40" aria-hidden />
            <p className="text-sm font-bold">{groups.length === 0 ? "هنوز ثبتی ثبت نشده است" : "هیچ کددرخواستی با این فیلتر یافت نشد"}</p>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              {groups.length === 0
                ? "در فهرست درخواست، ستون «ثبت» را انتخاب کنید و نخستین پیشنهاد، مذاکره یا بازدید را با کدملک ثبت نمایید — همان لحظه این‌جا در فهرست ظاهر می‌شود. هر کدملکی پذیرفته می‌شود، حتی اگر فعلاً در دیتابیس ملکا نباشد."
                : "فیلتر یا جست‌وجوی دیگری را بیازمایید — همهٔ ثبت‌ها با فیلتر «همه» قابل مشاهده‌اند."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-xl border border-border/70 overflow-hidden" data-cust-mgmt-list>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-32">کددرخواست / متقاضی</TableHead>
                <TableHead className="min-w-24 w-24">موبایل</TableHead>
                {/* ستون عملیات — یک‌نگاه: چیپ‌های شمارشی هر عملیات */}
                <TableHead className="min-w-36">عملیات</TableHead>
                <TableHead className="min-w-28 w-28">آخرین فعالیت</TableHead>
                <TableHead className="w-16">پیگیری</TableHead>
                <TableHead className="w-20 text-center">ثبت</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((g) => {
                const key = g.info.requestId;
                const isOpen = expanded.has(key);
                const fu = followUpState(g.hoursAgo);
                return (
                  <Fragment key={key}>
                    <TableRow data-cust-mgmt-row={g.info.requestCode ?? key} className="cursor-pointer hover:bg-muted/50" onClick={() => toggleExpand(key)}>
                      {/* کددرخواست + متقاضی */}
                      <TableCell className="py-1.5">
                        <button
                          type="button"
                          className="flex flex-col items-start gap-0.5 text-start"
                          onClick={(e) => {
                            e.stopPropagation(); // ردیف والد هم toggle می‌کند — دوبار تعدیل نشود
                            toggleExpand(key);
                          }}
                          aria-expanded={isOpen}
                        >
                          <span
                            className="inline-flex items-center gap-1.5 font-extrabold tabular-nums text-[12px]"
                            dir="ltr"
                            title={isUuidRequestCode(g.info.requestCode) ? `${g.info.requestCode} — کد کامل درخواست در سامانهٔ منبع` : undefined}
                          >
                            <Hash className="w-3 h-3 text-sec-m2-700 dark:text-sec-m2-300 shrink-0" aria-hidden />
                            {isUuidRequestCode(g.info.requestCode) ? compactRequestCode(g.info.requestCode) : faDigits(g.info.requestCode ?? "—")}
                            {isOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground" aria-hidden /> : <ChevronDown className="w-3 h-3 text-muted-foreground" aria-hidden />}
                          </span>
                          <span className="text-[10.5px] text-muted-foreground max-w-36 truncate">{g.info.customerName ?? "متقاضی ثبت‌نشده"}</span>
                        </button>
                      </TableCell>
                      {/* موبایل متقاضی */}
                      <TableCell className="py-1.5 text-[10.5px] tabular-nums" dir="ltr">
                        {g.info.customerMobile ? (
                          <a href={`tel:${g.info.customerMobile}`} className="font-mono text-sec-m2-700 dark:text-sec-m2-300 hover:underline" onClick={(e) => e.stopPropagation()}>
                            {faDigits(g.info.customerMobile)}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">ثبت‌نشده</span>
                        )}
                      </TableCell>
                      {/* عملیات — چیپ‌های شمارشی (یک‌نگاه) */}
                      <TableCell className="py-1.5">
                        <div className="flex flex-wrap items-center gap-1" data-cust-mgmt-ops>
                          {CUST_LOG_ACTIONS.map((a) =>
                            (g.tallies[a] ?? 0) > 0 ? (
                              <Badge key={a} variant="secondary" className={`text-[9.5px] border-0 px-1.5 ${valueSoftClass(a)}`} title={`${a}: ${faNumber(g.tallies[a] ?? 0)} ثبت`}>
                                {a} {faNumber(g.tallies[a] ?? 0)}
                              </Badge>
                            ) : null,
                          )}
                          <Badge variant="outline" className="text-[9px] tabular-nums px-1 py-0" title="شمار کل ثبت‌های این کددرخواست">{faNumber(g.entries.length)} ثبت</Badge>
                        </div>
                      </TableCell>
                      {/* آخرین فعالیت — نسبی + دقیق روی hover */}
                      <TableCell className="py-1.5">
                        {g.latest ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="text-[10.5px] font-medium" title={`لحظهٔ دقیق: ${faDateTime(g.latest.createdAt)}`}>{smartRelative(g.latest.createdAt)}</span>
                            <span className="text-[9px] text-muted-foreground tabular-nums" title="تاریخ شمسی ثبت">
                              {isoToJalaliString(g.latest.date ?? g.latest.createdAt)}{g.latest.hour ? ` ${faDigits(g.latest.hour)}` : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      {/* رادار پیگیری — نقطهٔ رنگی */}
                      <TableCell className="py-1.5 text-center">
                        <span className="inline-flex items-center justify-center gap-1" title={fu.label} data-cust-mgmt-radar>
                          <span className={`w-2 h-2 rounded-full ${fu.dot}`} aria-hidden />
                          {g.hoursAgo >= FOLLOWUP_HOURS && <span className={`text-[8.5px] font-bold ${fu.text}`}>پیگیری</span>}
                        </span>
                      </TableCell>
                      {/* ثبت همان‌جای ردیف */}
                      <TableCell className="py-1.5 text-center">
                        <Button
                          size="sm"
                          variant="default"
                          className="h-6 px-2 text-[10px] gap-1 whitespace-nowrap bg-sec-mgmt-700 hover:bg-sec-mgmt-700 text-white"
                          onClick={(e) => {
                            e.stopPropagation();
                            openLog(g);
                          }}
                          title="ثبت پیشنهاد/مذاکره/بازدید برای همین کددرخواست — لحظه‌ای و محلی"
                          data-cust-mgmt-add={key}
                        >
                          <Plus className="w-3 h-3" aria-hidden /> ثبت
                        </Button>
                      </TableCell>
                    </TableRow>
                    {/* ردیف بازشو — خط زمانی شمسی + کارت‌های کدملک (سادگی ظاهری، عمق درونی) */}
                    {isOpen && (
                      <TableRow data-cust-mgmt-detail={key}>
                        <TableCell colSpan={6} className="bg-muted/30 border-t-0 py-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* کارت اطلاعات کددرخواست (از فهرست درخواست) */}
                            <div className="rounded-xl border border-sec-m2-200 bg-sec-m2-50/60 dark:bg-transparent dark:border-sec-m2-200/40 p-3 space-y-1.5" data-cust-mgmt-request-card>
                              <p className="text-[11px] font-bold flex items-center gap-1.5 text-sec-m2-700 dark:text-sec-m2-300">
                                <Hash className="w-3.5 h-3.5" aria-hidden /> کددرخواست {isUuidRequestCode(g.info.requestCode) ? compactRequestCode(g.info.requestCode) : faDigits(g.info.requestCode ?? "—")}
                              </p>
                              <p className="text-xs flex items-center gap-1.5 font-medium">
                                <UserRound className="w-3.5 h-3.5 text-sec-m2-700 dark:text-sec-m2-300 shrink-0" aria-hidden />
                                {g.info.customerName ?? "متقاضی ثبت‌نشده"}
                              </p>
                              <p className="text-xs flex items-center gap-1.5 tabular-nums" dir="ltr">
                                <Phone className="w-3.5 h-3.5 text-sec-m2-700 dark:text-sec-m2-300 shrink-0" aria-hidden />
                                {g.info.customerMobile ? (
                                  <a href={`tel:${g.info.customerMobile}`} className="font-mono text-sec-m2-700 dark:text-sec-m2-300 hover:underline">
                                    {faDigits(g.info.customerMobile)}
                                  </a>
                                ) : (
                                  "موبایل ثبت‌نشده"
                                )}
                              </p>
                              <p className="text-xs flex items-center gap-1.5 tabular-nums">
                                <Banknote className="w-3.5 h-3.5 text-sec-m2-700 dark:text-sec-m2-300 shrink-0" aria-hidden />
                                {g.info.priceFrom !== null || g.info.priceTo !== null ? (
                                  <span title="بازهٔ قیمت متقاضی — از فهرست درخواست (تومان)">
                                    {g.info.priceFrom !== null ? `از ${faAmountFull(g.info.priceFrom, "")}` : ""}{g.info.priceFrom !== null && g.info.priceTo !== null ? " · " : ""}
                                    {g.info.priceTo !== null ? `تا ${faAmountFull(g.info.priceTo, "")}` : ""}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">قیمت ثبت‌نشده</span>
                                )}
                              </p>
                            </div>
                            {/* کارت اطلاعات کدملک (از فهرست آگهی — بهترین-تلاش) */}
                            <div className="rounded-xl border border-sec-m1-200 bg-sec-m1-50/60 dark:bg-transparent dark:border-sec-m1-200/40 p-3 space-y-1.5" data-cust-mgmt-property-card>
                              <p className="text-[11px] font-bold flex items-center gap-1.5 text-sec-m1-700 dark:text-sec-m1-300">
                                <Building2 className="w-3.5 h-3.5" aria-hidden />
                                {g.propertyInfos.length === 1 ? `کدملک ${faDigits(g.propertyInfos[0].propertyCode)}` : `کدملک‌ها (${faNumber(g.propertyInfos.length)})`}
                              </p>
                              {g.propertyInfos.map((p) => (
                                <div key={p.propertyCode} className="space-y-1">
                                  {g.propertyInfos.length > 1 && <p className="text-xs font-mono tabular-nums" dir="ltr">{faDigits(p.propertyCode)}</p>}
                                  {p.found ? (
                                    <>
                                      <p className="text-xs flex items-center gap-1.5 font-medium">
                                        <UserRound className="w-3.5 h-3.5 text-sec-m1-700 dark:text-sec-m1-300 shrink-0" aria-hidden />
                                        {p.ownerName ?? "مالک ثبت‌نشده"}
                                      </p>
                                      <p className="text-xs flex items-center gap-1.5 tabular-nums" dir="ltr">
                                        <Phone className="w-3.5 h-3.5 text-sec-m1-700 dark:text-sec-m1-300 shrink-0" aria-hidden />
                                        {p.ownerMobile ? (
                                          <a href={`tel:${p.ownerMobile}`} className="font-mono text-sec-m1-700 dark:text-sec-m1-300 hover:underline">
                                            {faDigits(p.ownerMobile)}
                                          </a>
                                        ) : (
                                          "موبایل مالک ثبت‌نشده"
                                        )}
                                      </p>
                                      <p className="text-xs flex items-center gap-1.5 tabular-nums">
                                        <Banknote className="w-3.5 h-3.5 text-sec-m1-700 dark:text-sec-m1-300 shrink-0" aria-hidden />
                                        {p.price !== null && p.price > 0 ? (
                                          <span title="قیمت آگهی — از فهرست آگهی (تومان)">{faAmountFull(p.price, "")}</span>
                                        ) : (
                                          <span className="text-muted-foreground">قیمت ثبت‌نشده</span>
                                        )}
                                      </p>
                                    </>
                                  ) : (
                                    <p className="text-[10px] text-muted-foreground leading-4 bg-muted/40 rounded-lg px-2 py-1.5" title="کدملک آزاد پذیرفته شد — اطلاعات پس از بروزرسانی فهرست آگهی تکمیل می‌شود">
                                      در دیتابیس ملکا هنوز موجود نیست — ثبت پذیرفته شد؛ اطلاعات پس از بروزرسانی فهرست آگهی خودکار تکمیل می‌شود.
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                          {/* خط زمانی ثبت‌های همین کددرخواست — لحظهٔ دقیق شمسی */}
                          <div className="rounded-xl border p-3 mt-3 space-y-2.5" data-cust-mgmt-timeline>
                            <p className="text-[11px] font-bold text-muted-foreground">خط زمانی ثبت‌ها ({faNumber(g.entries.length)})</p>
                            <ol className="relative space-y-2.5 before:absolute before:start-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border" dir="rtl">
                              {g.entries.map((e, idx) => (
                                <li key={e.id} className="relative ps-6">
                                  <span className={`absolute start-0 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-background ${idx === g.entries.length - 1 ? "bg-sec-mgmt-700" : "bg-sec-mgmt-300"}`} aria-hidden />
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <Badge variant="secondary" className={`text-[10px] border-0 ${valueSoftClass(e.action)}`}>{e.action}</Badge>
                                    <span className="text-[11px] font-medium tabular-nums" title="لحظهٔ دقیق ثبت (شمسی)">{faDateTime(e.createdAt)}</span>
                                    {e.date && (
                                      <span className="text-[10px] text-muted-foreground tabular-nums" title="تاریخ شمسی ثبت">
                                        تاریخ {isoToJalaliString(e.date)}{e.hour ? ` ساعت ${faDigits(e.hour)}` : ""}
                                      </span>
                                    )}
                                    {e.propertyCode && (
                                      <Badge variant="outline" className="text-[9px] font-mono tabular-nums gap-1" dir="ltr" title="کدملک این ثبت">
                                        <Building2 className="w-2.5 h-2.5" aria-hidden /> {faDigits(e.propertyCode)}
                                      </Badge>
                                    )}
                                  </div>
                                  {e.note && <p className="text-[11px] text-muted-foreground leading-5 mt-0.5">{e.note}</p>}
                                </li>
                              ))}
                            </ol>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* دیالوگ ثبت — همان ستون ثبت فهرست درخواست (نوشتن دوبل از خود کاشی) */}
      <CustomerLogDialog target={logTarget} open={logOpen} onOpenChange={setLogOpen} onSaved={applySaved} />
    </div>
  );
}

/** DIR-CUST-LIST-002 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default CustomerMgmtPage;
