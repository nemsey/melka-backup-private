"use client";

/**
 * CustomerMgmtPage — DIR-CUST-LOG-001 · کاشی هوشمند مدیریت مشتری (گام دوم-ثانیاً)
 * --------------------------------------------------------------------------------
 * مرکز تجمیع ثبت‌های ستون «ثبت» فهرست درخواست — اجباراً ساده و بدون پیچیدگی:
 *   · جست‌وجوی کوچک (کددرخواست / کدملک / نام متقاضی) + چهار شمار کوچک
 *   · برای هر کددرخواست: کارت اطلاعات درخواست + کارت‌های کدملک + خط زمانی تمام
 *     ثبت‌ها با لحظهٔ دقیق شمسی (faDateTime ثبت) + نوع + تاریخ/ساعت شمسی + توضیحات
 * منبع داده: GET /api/customer-log (همان ذخیرهٔ ستون ثبت — یک منبع، دو نما).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
import { useToast } from "@/hooks/use-toast";
import { HeartHandshake, RefreshCw, Loader2, Hash, UserRound, Phone, Banknote, ClipboardCheck, Building2, Search } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { faDigits, isoToJalaliString } from "@/lib/jalali";
import { faDateTime, faAmountFull, faNumber } from "@/lib/format";
import { valueSoftClass } from "@/lib/value-colors";
import type { TilePageProps } from "@/core/tiles/tile-contract";
import type { CustomerLogResponse, CustLogEntry, CustLogPropertyInfo, CustLogRequestInfo } from "@/lib/request/customer-log-types";

/** یک کددرخواست + همهٔ ثبت‌هایش (گروه صفحه) */
interface RequestGroup {
  info: CustLogRequestInfo;
  entries: CustLogEntry[];
  propertyInfos: CustLogPropertyInfo[];
}

export function CustomerMgmtPage(_props: TilePageProps) {
  const { toast } = useToast();
  const [data, setData] = useState<CustomerLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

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

  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void load());

  /** گروه‌بندی بر کددرخواست + پیوست کارت‌های کدملک — جدیدترین فعالیت اول */
  const groups: RequestGroup[] = useMemo(() => {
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
        return {
          info: infoById.get(requestId) ?? {
            requestId,
            requestCode: null,
            customerName: null,
            customerMobile: null,
            priceFrom: null,
            priceTo: null,
          },
          entries,
          propertyInfos: codes.map((c) => propByCode.get(c) ?? { propertyCode: c, ownerName: null, ownerMobile: null, price: null, found: false }),
        };
      })
      .sort((a, b) => (b.entries.at(-1)?.createdAt ?? "").localeCompare(a.entries.at(-1)?.createdAt ?? ""));
  }, [data]);

  /** جست‌وجوی ساده — کددرخواست / کدملک / نام متقاضی */
  const q = query.trim();
  const filtered = useMemo(() => {
    if (!q) return groups;
    const norm = (s: string) => s.replace(/[\u200c\s]/g, "");
    const needle = norm(q);
    const has = (hay: string | null | undefined) => !!hay && norm(hay).includes(needle);
    return groups.filter(
      (g) => has(g.info.requestCode) || has(g.info.customerName) || g.entries.some((e) => has(e.propertyCode)) || g.propertyInfos.some((p) => has(p.ownerName)),
    );
  }, [groups, q]);

  const stats = data?.stats;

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
              همهٔ ثبت‌های ستون «ثبت» فهرست درخواست — خط زمانی شمسی هر کددرخواست با کارت اطلاعات درخواست و کدملک.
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

        {/* جست‌وجوی کوچک */}
        <div className="relative">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden />
          <Input
            className="ps-9"
            placeholder="جست‌وجو: کددرخواست، کدملک یا نام متقاضی…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </section>

      {/* محتوا */}
      {loading && !data ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <ClipboardCheck className="w-10 h-10 mx-auto text-muted-foreground/40" aria-hidden />
            <p className="text-sm font-bold">هنوز ثبتی ثبت نشده است</p>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              در فهرست درخواست، ستون «ثبت» را انتخاب کنید و نخستین پیشنهاد، مذاکره یا بازدید را با کدملک ثبت نمایید —
              همان لحظه این‌جا در خط زمانی ظاهر می‌شود. هر کدملکی پذیرفته می‌شود، حتی اگر فعلاً در دیتابیس ملکا نباشد.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((g) => (
            <Card key={g.info.requestId} data-cust-mgmt-group={g.info.requestCode ?? g.info.requestId}>
              <CardContent className="p-4 space-y-3.5">
                {/* ردیف کارت‌های اطلاعاتی: کددرخواست + کدملک‌ها */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* کارت اطلاعات کددرخواست (از فهرست درخواست) */}
                  <div className="rounded-xl border border-sec-m2-200 bg-sec-m2-50/60 dark:bg-transparent dark:border-sec-m2-200/40 p-3 space-y-1.5" data-cust-mgmt-request-card>
                    <p className="text-[11px] font-bold flex items-center gap-1.5 text-sec-m2-700 dark:text-sec-m2-300">
                      <Hash className="w-3.5 h-3.5" aria-hidden /> کددرخواست {faDigits(g.info.requestCode ?? "—")}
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
                        {g.propertyInfos.length > 1 && (
                          <p className="text-xs font-mono tabular-nums" dir="ltr">{faDigits(p.propertyCode)}</p>
                        )}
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
                <div className="rounded-xl border p-3 space-y-2.5" data-cust-mgmt-timeline>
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/** DIR-CUST-LOG-001 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default CustomerMgmtPage;
