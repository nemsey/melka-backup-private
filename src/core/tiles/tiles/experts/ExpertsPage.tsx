"use client";

/**
 * کاشی «کارشناسان ملک تبریز» — صفحهٔ تازه (PN-008 ثانیاً — بازنویسی کامل ۱۴۰۵/۰۷/۱۶)
 * ---------------------------------------------------------------------------
 * نسل قدیمی (فهرست/فیلتر/بروزرسانی وابسته به کد ۰۰۰۰۰۰۰۰) حذف شد.
 * این صفحه عین کشف سرد سامانهٔ PM ساخته شد (شاهد: download/pn008/pm-exploration.json):
 *
 * ستون‌های الزامی مالک:
 *   کارشناس (موبایل زیر نام) · کدپرسنلی (مثل 410031320) · شعبه ·
 *   مبایعه نامه (تعداد + پیش‌فروش) · اجاره نامه (تعداد + تمدید) ·
 *   تاریخ استخدام · آدرس دقیق
 * ستون‌های کشف‌شده از PM: سمت پرسنلی · نوع همکاری · مدیر · تلفن ثابت ·
 *   کد پستی · شماره داخلی · شهر · وضعیت
 *
 * قواعد:
 *   · رکورد فاقد داده = «-» (لاغیر)
 *   · فیلتر بر اساس تمام ستون‌ها
 *   · بروزرسانی فهرست: زنجیرهٔ سه‌مرحله‌ای PM (رجیستری → عمق → شمارش) با گزارش صادقانه
 * رنگ بخش: فیروزه‌ای (sec-m4)
 */

import { useCallback, useEffect, useMemo, useState } from "react";
// PN-083 (بند ۲-۳) — TanStack Query با staleTime ۵ دقیقه برای فهرست کم‌تغییر کارشناسان
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBodyVirtual, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
import { EmptyState } from "@/components/app/shared/list-states";
import { useToast } from "@/hooks/use-toast";
import {
  RotateCcw, Search, Users, Network, Banknote, FileSignature, MapPin, Filter,
  CheckCircle2, IdCard, CalendarClock, BriefcaseBusiness, FileSpreadsheet, UserCheck, Phone, Globe,
} from "lucide-react";
import { KpiCard, FilterGroup, FilterChip, ExcelImportButton, type DataSourceInfo, type KpiBreakdownItem } from "@/components/app/shared";
// PN-087 (دپارتمان‌های چهارگانه) — رجیستری دپارتمان‌ها: ستون + فیلتر «دپارتمان»
import { TENANT_KEYS, TENANT_FA, TENANT_CHIP_CLASS, TENANT_DB_VALUES, tenantFaToKey, tenantFullLabel, type TenantKey } from "@/lib/tenants";
import type { TilePageProps } from "@/core/tiles/tile-contract";
import { api, apiBlob, downloadBlob, ApiClientError } from "@/lib/client/api";
import { faNumber, faJalaliShort } from "@/lib/format";
import { branchBadgeClass, valueSoftClass, valueSolidClass } from "@/lib/value-colors";
import { faDigits } from "@/lib/jalali";
import { expertFamilyStats, expertWithBranchCount } from "@/core/agent/analyzers";
// PN-046/گام اول-۲ (دستور مالک: ستون اطلاعات در «تمامی» فهرست‌ها) — فهرست کارشناسان (M4)
import { InfoButton } from "@/components/info/InfoButton";

/** ردیف فهرست تازه — عین ExpertProfileRow سرور */
interface ExRow {
  id: string;
  personnelCode: string | null;
  fullName: string | null;
  mobile: string | null;
  /** PN-087 — برچسب فارسی دپارتمان (ستون «دپارتمان» — فهرست ادغامی پنج دپارتمان) */
  department: string | null;
  roleTitle: string | null;
  branchTitle: string | null;
  hireDate: string | null;
  employmentType: number | null;
  employmentTypeFa: string | null;
  headManager: string | null;
  address: string | null;
  telephone: string | null;
  postalCode: string | null;
  voipExtension: string | null;
  city: string | null;
  state: string | null;
  businessTitle: string | null;
  active: boolean;
  saleCount: number;
  rentCount: number;
  syncedAt: string;
}

/** سطر آمار تفکیکی دپارتمان — DIR-ETERNAL-RESILIENCE-PROTOCOL (ثانیاً · عین ExpertDepartmentStat سرور) */
interface ExDeptStat {
  tenantId: string;
  total: number;
  withBranch: number;
  saleTotal: number;
  rentTotal: number;
}

interface ExResponse {
  rows: ExRow[];
  total: number;
  filterOptions: { branches: string[]; employmentTypes: Array<{ value: number; label: string }>; managers: string[]; roles: string[]; cities: string[] };
  /** ثانیاً — آمار بینش‌ها به تفکیک پنج دپارتمان (همیشه مستقل از فیلتر جاری) */
  departmentStats?: ExDeptStat[];
  dataSource: DataSourceInfo & { coverage?: Record<string, string> };
}

/** «-» — قاعدهٔ مالک: رکورد فاقد اطلاعات به صورت «-» درج گردد و لاغیر */
const dash = (v: string | number | null | undefined): string =>
  v === null || v === undefined || v === "" ? "-" : typeof v === "string" ? faDigits(v) : faNumber(v);

const EMPTY_FILTERS = {
  q: "",
  fullName: "",
  mobile: "",
  personnelCode: "",
  voipExtension: "",
  address: "",
  telephone: "",
  postalCode: "",
  hireFrom: "",
  hireTo: "",
  saleFrom: "",
  saleTo: "",
  rentFrom: "",
  rentTo: "",
};
type Filters = typeof EMPTY_FILTERS;

/** فیلترهای چندانتخابی چیپی — PN-011 ثالثاً (همانند دسته‌بندی؛ اعمال خودکار) */
interface ChipFilters {
  branchTitle: string[];
  roleTitle: string[];
  employmentType: string[];
  active: string[];
  headManager: string[];
  city: string[];
}
const EMPTY_CHIPS: ChipFilters = {
  branchTitle: [],
  roleTitle: [],
  employmentType: [],
  active: [],
  headManager: [],
  city: [],
};

export function ExpertsPage({ settings, onSettingsChange: _osc, userRole: _role, onBack: _back }: TilePageProps) {
  const { toast } = useToast();
  // PN-047/گام اول-۲ — فهرست مختص کسب‌وکار ملکتون (M10): ستون‌های سمت/شهر از CRM ·
  // ستون‌های تبریز-محور (مبایعه/اجاره/استخدام/آدرس/مدیر/تلفن ثابت/…) پنهان
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  // PN-011 ثالثاً — فیلترهای چندانتخابی چیپی (اعمال خودکار با هر کلیک)
  const [chips, setChips] = useState<ChipFilters>(EMPTY_CHIPS);
  const toggleChip = useCallback((k: keyof ChipFilters, v: string) => {
    setChips((prev) => ({ ...prev, [k]: prev[k].includes(v) ? prev[k].filter((x) => x !== v) : [...prev[k], v] }));
  }, []);
  /** PN-087 — دپارتمان‌های انتخاب‌شدهٔ فیلتر چندانتخابی «دپارتمان» (خالی = همهٔ پنج دپارتمان) */
  const [selectedDepartments, setSelectedDepartments] = useState<TenantKey[]>([]);
  // PN-009 مرحله F — آکاردئون موبایل (پیش‌فرض بسته) · همیشه باز در دسکتاپ — الگوی مشترک M1/M2 (قانون ۶.۱)
  const [filtersOpen, setFiltersOpen] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches
  );
  const viewMode = String(settings.viewMode ?? "table");

  const fetchExperts = useCallback(async (): Promise<ExResponse> => {
    const params = new URLSearchParams();
    // PN-044/فاز ۴ — فیلتر چند-مستأجری: داشبورد ملکتون فقط دادهٔ ملکتون می‌بیند
    const set = (k: keyof Filters, v: string) => { if (v) params.set(k, v); };
    set("q", applied.q);
    set("fullName", applied.fullName);
    set("mobile", applied.mobile);
    set("personnelCode", applied.personnelCode);
    set("address", applied.address);
    set("telephone", applied.telephone);
    set("postalCode", applied.postalCode);
    set("voipExtension", applied.voipExtension);
    set("hireFrom", applied.hireFrom);
    set("hireTo", applied.hireTo);
    set("saleFrom", applied.saleFrom);
    set("saleTo", applied.saleTo);
    set("rentFrom", applied.rentFrom);
    set("rentTo", applied.rentTo);
    // PN-011 ثالثاً — فیلترهای چندانتخابی چیپی (تکرار پارامتر = OR درون گروه)
    for (const b of chips.branchTitle) params.append("branchTitle", b);
    for (const r of chips.roleTitle) params.append("roleTitle", r);
    for (const e of chips.employmentType) params.append("employmentType", e);
    for (const a of chips.active) params.append("active", a);
    for (const m of chips.headManager) params.append("headManager", m);
    for (const c of chips.city) params.append("city", c);
    // PN-087 — دپارتمان‌های چندانتخابی (چیپ): خالی = فهرست ادغامی هر پنج دپارتمان
    for (const d of selectedDepartments) params.append("department", d);
    params.set("limit", "5000");
    return api<ExResponse>(`/api/experts?${params.toString()}`);
  }, [applied, chips, selectedDepartments]);

  // PN-083 (بند ۲-۳ · دستور مالک ۱۴۰۵/۰۹/۱۷) — staleTime ۵ دقیقه:
  // فهرست کارشناسان داده‌ای کم‌تغییر است؛ جابجایی بین کاشی‌ها در پنجرهٔ ۵ دقیقه
  // از کش خوانده می‌شود (صفر درخواست مجدد به سرور) — طبق حکم مالک. بازخوانی
  // دستی/رویدادی (reload/اکسل‌ایمپورت) با refetch بypass کش انجام می‌شود.
  const expertsQueryKey = useMemo(
    () => ["pn083", "experts", applied, chips] as const,
    [applied, chips],
  );
  const {
    data: queryData,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: expertsQueryKey,
    queryFn: fetchExperts,
    staleTime: 5 * 60_000, // بند ۲-۳ — پنج دقیقه
    gcTime: 30 * 60_000,
    retry: false,
  });

  // خطا → همان عقدنامهٔ قبلی useTileData: toast مخرب + rows خالی (قابل‌بازگشت)
  const [errorValueData, setErrorValueData] = useState<ExResponse | null>(null);
  useEffect(() => {
    if (isError) {
      toast({
        title: "خطا در دریافت فهرست کارشناسان",
        description: (error as ApiClientError | undefined)?.message ?? "اتصال به سرور برقرار نشد.",
        variant: "destructive",
      });
      setErrorValueData((prev) =>
        prev ??
        ({
            rows: [],
            total: 0,
            filterOptions: { branches: [], employmentTypes: [], managers: [], roles: [], cities: [] },
            dataSource: null,
          } as unknown as ExResponse),
      );
    }
  }, [isError, error, toast]);

  // سازگاری کامل با الگوی قبلی (data/loading/reload با همان معنا)
  const data = (queryData ?? errorValueData) as ExResponse | null;
  const loading = queryData == null && (isFetching || isError);
  const reload = useCallback(() => {
    setErrorValueData(null);
    void refetch();
  }, [refetch]);

  /** اولویت ترتیب عین دستور پیشین مالک: مبایعه ↓ · اجاره ↓ · دارای کدپرسنلی+شعبه · نام */
  const rows = useMemo(() => {
    const list = [...(data?.rows ?? [])];
    list.sort((a, b) => {
      if (b.saleCount !== a.saleCount) return b.saleCount - a.saleCount;
      if (b.rentCount !== a.rentCount) return b.rentCount - a.rentCount;
      const aHas = a.personnelCode && a.branchTitle ? 1 : 0;
      const bHas = b.personnelCode && b.branchTitle ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      return (a.fullName ?? "").localeCompare(b.fullName ?? "", "fa");
    });
    return list;
  }, [data?.rows]);

  const total = data?.total ?? 0;
  const kpis = useMemo(
    () => ({ ...expertFamilyStats(rows), withBranch: expertWithBranchCount(rows) }),
    [rows]
  );
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (ثانیاً — دستور مالک): آمار بینش‌های کاشی M4
  // به تفکیک پنج دپارتمان — همان الگوی M1/M2 (departmentCatalogStats): چیپ‌ها
  // همیشه از شمارش سمت سرور روی کل رجیستری می‌آیند و ارزش اصلی کارت وقتی
  // departmentStats حاضر است از جمع همان سطرهای سرور ساخته می‌شود (دامنهٔ
  // دپارتمان‌های انتخابی) — پایدار و هم‌ارز چیپ‌ها؛ غیبت stats = همان شمارش
  // صفحه‌ای پیشین (سازگار عقبه). جمع چهار ردیف سرور = «کل» بی‌فیلتر = ردیف‌های
  // وضعیت دپارتمان‌ها — یک منبع حقیقت برای «پرسنل ثبت‌شده» در همهٔ نماها.
  const deptStats = data?.departmentStats ?? [];
  const deptStatBy = (key: TenantKey): ExDeptStat | null => {
    const dbv = TENANT_DB_VALUES[key];
    return deptStats.find((s) => s.tenantId === dbv) ?? null;
  };
  const scopeKeys: TenantKey[] = selectedDepartments.length > 0 ? selectedDepartments : [...TENANT_KEYS];
  const deptScopeRows = scopeKeys.map((k) => deptStatBy(k)).filter((s): s is ExDeptStat => s !== null);
  const withBranchServer = deptScopeRows.reduce((acc, s) => acc + s.withBranch, 0);
  const saleTotalServer = deptScopeRows.reduce((acc, s) => acc + s.saleTotal, 0);
  const rentTotalServer = deptScopeRows.reduce((acc, s) => acc + s.rentTotal, 0);
  const withBranch = deptStats.length > 0 ? withBranchServer : kpis.withBranch;
  const saleTotal = deptStats.length > 0 ? saleTotalServer : kpis.saleTotal;
  const rentTotal = deptStats.length > 0 ? rentTotalServer : kpis.rentTotal;
  const deptTotalBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.total ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `پرسنل ثبت‌شدهٔ ${TENANT_FA[k]} — رجیستری کارشناسان (هم‌ارز ردیف وضعیت دپارتمان)`,
  }));
  const deptBranchBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => {
    const s = deptStatBy(k);
    const pct = s && s.total > 0 ? Math.round((s.withBranch / s.total) * 100) : 0;
    return {
      label: TENANT_FA[k],
      value: `${faNumber(pct)}٪`,
      chipClass: TENANT_CHIP_CLASS[k],
      title: `دارای شعبه ${TENANT_FA[k]}: ${faNumber(s?.withBranch ?? 0)} از ${faNumber(s?.total ?? 0)} پرسنل`,
    };
  });
  const deptSaleBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.saleTotal ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `مجموع مبایعه‌نامه‌های کارشناسان ${TENANT_FA[k]} (شامل پیش‌فروش)`,
  }));
  const deptRentBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.rentTotal ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `مجموع اجاره‌نامه‌های کارشناسان ${TENANT_FA[k]} (شامل تمدید اجاره)`,
  }));
  const options = data?.filterOptions ?? { branches: [], employmentTypes: [], managers: [], roles: [], cities: [] };
  const anyFilterActive = Object.values(applied).some((v) => v !== "") || Object.values(chips).some((a) => a.length > 0);
  // PN-009 مرحله F — شمارندهٔ فیلترهای فعال (الگوی [فیلترها ۵] بند ۶.۱) + چیپ‌های PN-011
  const activeFilterCount = Object.values(applied).filter((v) => v !== "").length + Object.values(chips).reduce((s, a) => s + a.length, 0);

  /** DIR-SUPER-UPDATE-001 — گوش دادن به رویداد بخش فوق پیشرفته: پس از پایان هر
   *  اجرای برشی همین فهرست (m4)، فهرست بدون دخالت کاربر تازه می‌شود.
   *  منطق اجرا (زنجیرهٔ سه‌مرحله‌ای PM) در SuperListUpdate بالای همین کاشی است. */
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<{ list?: string }>).detail?.list === "m4") void reload();
    };
    window.addEventListener("melk:super-update", handler);
    return () => window.removeEventListener("melk:super-update", handler);
  }, [reload]);

  const setF = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const applyFilters = () => setApplied(filters);
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setApplied(EMPTY_FILTERS); setChips(EMPTY_CHIPS); setSelectedDepartments([]); };

  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void reload());

  return (
    <div data-negin="yaghut-kabud" className="space-y-6">
      {/* نگین (PN-024) — میلهٔ گوهر yaghut-kabud */}
      <div className="negin-bar" aria-hidden />
      <PtrIndicator innerRef={ptrRef} spinning={ptrSpinning} />
      {/* گام دوم (دستور مالک ۱۴۰۵/۱۰/۱۴ — حذفیات M4): پنل «بینش‌های ایجنت هوشمند»
          از این کاشی حذف شد؛ شاخص «کل کارشناسان و کارکنان» (زیر) طبق همان دستور حفظ شد. */}

      {/* شاخص‌ها — رنگ بخش M4 (فیروزه‌ای) · ملکتون M10: شاخص‌های مختص CRM (PN-047)
          · DIR-ETERNAL-RESILIENCE-PROTOCOL (ثانیاً — دستور مالک): آمار بینش‌ها به
          تفکیک پنج دپارتمان (چیپ‌های تفکیکی + ارزش از شمارش سمت سرور — عین الگوی M1/M2) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiCard label={"کل کارشناسان و کارکنان"} value={loading ? undefined : faNumber(total)} sub={loading ? undefined : "پرسنل ثبت‌شده — تفکیک دپارتمانی در چیپ‌ها"} icon={Users} iconWrapperClassName="bg-sec-m4-50" iconColorClassName="text-sec-m4-700" breakdown={loading || deptStats.length === 0 ? undefined : deptTotalBreakdown} />
        <KpiCard label={"دارای شعبه"} value={loading ? undefined : faNumber(withBranch)} sub={loading ? undefined : "پرسنل دارای شعبهٔ ثبت‌شده"} icon={Network} iconWrapperClassName="bg-sec-m4-50" iconColorClassName="text-sec-m4-700" breakdown={loading || deptStats.length === 0 ? undefined : deptBranchBreakdown} />
        {(
          <>
            <KpiCard label="مجموع مبایعه‌نامه" value={loading ? undefined : faNumber(saleTotal)} sub="شامل پیش‌فروش" icon={FileSignature} iconWrapperClassName="bg-sec-m4-50" iconColorClassName="text-sec-m4-700" breakdown={loading || deptStats.length === 0 ? undefined : deptSaleBreakdown} />
            <KpiCard label="مجموع اجاره‌نامه" value={loading ? undefined : faNumber(rentTotal)} sub="شامل تمدید اجاره" icon={Banknote} iconWrapperClassName="bg-sec-m4-50" iconColorClassName="text-sec-m4-700" breakdown={loading || deptStats.length === 0 ? undefined : deptRentBreakdown} />
          </>
        )}
      </div>

      {/* گام دوم (دستور مالک ۱۴۰۵/۱۰/۱۴ — حذفیات M4): «جدول پوشش اطلاعات فهرست»
          از این کاشی حذف شد (طبق همان دستور — بینش کل کارشناسان و کارکنان در شاخص‌های بالا حفظ شد). */}

      {/* DIR-SUPER-UPDATE-001 (گام دوم — ادغام): بخش بروزرسانی کارشناسان (زنجیرهٔ
          سه‌مرحله‌ای PM + گزارش صادقانهٔ هر مرحله) به «بخش فوق پیشرفته» بالای همین
          کاشی (اولین بخش) منتقل شد — گزارش مرحله‌ای در همان بخش و در توست نمایش
          داده می‌شود؛ این صفحه فقط «فهرست» است. */}
      <Card className="border-sec-m4-200" id="m4-filter-section">
        <CardHeader className="py-4">
          <button
            type="button"
            className="flex items-center gap-2 text-base font-bold w-full"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
          >
            <Filter className="w-4 h-4 text-sec-m4-700" aria-hidden />
            فیلتر فهرست کارشناسان و کارکنان
            {anyFilterActive && <Badge variant="secondary" className="gap-1">فیلترها ({faNumber(activeFilterCount)})</Badge>}
            <span className="text-muted-foreground text-xs me-auto">{filtersOpen ? "بستن" : "باز کردن"}</span>
          </button>
        </CardHeader>
        {filtersOpen && (
        <CardContent className="p-4 pt-0 space-y-4">
          {/* PN-087 — دپارتمان (چندانتخابی چیپی — دستور مالک: «حتماً فیلتر ستون دپارتمان»):
              خالی = فهرست ادغامی هر پنج دپارتمان (MTB + KSH + RLM + AZM + MKT) */}
          <FilterGroup
            label="دپارتمان (چندانتخابی — خالی = هر پنج دپارتمان)"
            hint={selectedDepartments.length > 0 ? `${faNumber(selectedDepartments.length)} دپارتمان انتخاب شده` : "فهرست ادغامی هر پنج دپارتمان (MTB · KSH · RLM · AZM · MKT)"}
            action={
              selectedDepartments.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 gap-1 px-2 text-[10px] text-muted-foreground"
                  onClick={() => setSelectedDepartments([])}
                  aria-label="پاک کردن فیلتر دپارتمان"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden /> پاک کردن دپارتمان
                </Button>
              ) : undefined
            }
          >
            <div className="flex flex-wrap gap-1.5" id="experts-departments-filter">
              {TENANT_KEYS.map((d) => (
                <FilterChip
                  key={d}
                  label={TENANT_FA[d]}
                  active={selectedDepartments.includes(d)}
                  onToggle={() =>
                    setSelectedDepartments((prev) =>
                      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                    )
                  }
                  title={`کارشناسان دپارتمان ${TENANT_FA[d]}`}
                  softClass={TENANT_CHIP_CLASS[d]}
                  solidClass={TENANT_CHIP_CLASS[d]}
                />
              ))}
            </div>
          </FilterGroup>
          {/* جستجوی آزاد — گروه مستقل با عرض کامل */}
          <FilterGroup label="جستجو">
            <div className="relative">
              <Search className="w-4 h-4 absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="exf-q" value={filters.q} onChange={(e) => setF("q", e.target.value)} placeholder="نام، موبایل، کدپرسنلی، آدرس…" className="ps-8" />
            </div>
          </FilterGroup>
          {/* هویت پرسنلی */}
          <FilterGroup label="هویت پرسنلی">
            {/* PN-028/خامساً-ف (دستور مالک) — فیلدهای متنی دوتایی: هر ردیف دو فیلد روبروهم */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exf-name">کارشناس (نام)</Label>
                <Input id="exf-name" value={filters.fullName} onChange={(e) => setF("fullName", e.target.value)} placeholder="نام کارشناس" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exf-mobile">موبایل</Label>
                <Input id="exf-mobile" value={filters.mobile} onChange={(e) => setF("mobile", e.target.value)} placeholder="موبایل" dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exf-code">کدپرسنلی</Label>
                <Input id="exf-code" value={filters.personnelCode} onChange={(e) => setF("personnelCode", e.target.value)} placeholder={"مثل 410031320"} dir="ltr" />
              </div>
              {(
              <div className="space-y-1.5">
                <Label htmlFor="exf-voip">شماره داخلی</Label>
                <Input id="exf-voip" value={filters.voipExtension} onChange={(e) => setF("voipExtension", e.target.value)} placeholder="داخلی" dir="ltr" />
              </div>
              )}
            </div>
          </FilterGroup>
          {/* سازمانی — PN-011 ثالثاً: فیلترهای چندگانه به شکل چیپ (همانند دسته‌بندی — دستور مالک) */}
          <FilterGroup
            label="سازمانی (چندانتخابی)"
            hint={chips.branchTitle.length + chips.roleTitle.length + chips.employmentType.length > 0 ? "اعمال خودکار با هر کلیک" : undefined}
          >
            <div className="space-y-2" id="exf-org-chips">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-muted-foreground w-14 shrink-0">شعبه:</span>
                {options.branches.map((b) => (
                  <FilterChip
                    key={`b:${b}`}
                    label={b}
                    active={chips.branchTitle.includes(b)}
                    onToggle={() => toggleChip("branchTitle", b)}
                    softClass={branchBadgeClass(b)}
                    solidClass={valueSolidClass(b)}
                  />
                ))}
              </div>
              {/* ملکتون M10: سمت‌های CRM · تبریز: سمت‌های PM — هر دو tenant-scoped (PN-047) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-muted-foreground w-14 shrink-0">سمت:</span>
                {options.roles.map((r) => (
                  <FilterChip
                    key={`r:${r}`}
                    label={r}
                    active={chips.roleTitle.includes(r)}
                    onToggle={() => toggleChip("roleTitle", r)}
                    softClass={valueSoftClass(r)}
                    solidClass={valueSolidClass(r)}
                  />
                ))}
              </div>
              {(
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-muted-foreground w-14 shrink-0">همکاری:</span>
                {options.employmentTypes.map((e) => (
                  <FilterChip
                    key={`e:${e.value}`}
                    label={e.label}
                    active={chips.employmentType.includes(String(e.value))}
                    onToggle={() => toggleChip("employmentType", String(e.value))}
                    softClass={valueSoftClass(e.label)}
                    solidClass={valueSolidClass(e.label)}
                  />
                ))}
                <FilterChip
                  label="فعال"
                  active={chips.active.includes("true")}
                  onToggle={() => toggleChip("active", "true")}
                  softClass={valueSoftClass("فروش")}
                  solidClass={valueSolidClass("فروش")}
                />
                <FilterChip
                  label="غیرفعال"
                  active={chips.active.includes("false")}
                  onToggle={() => toggleChip("active", "false")}
                  softClass={valueSoftClass("تعیین نشده")}
                  solidClass={valueSolidClass("تعیین نشده")}
                />
              </div>
              )}
              {options.managers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-muted-foreground w-14 shrink-0">مدیر:</span>
                  {options.managers.map((m) => (
                    <FilterChip
                      key={`m:${m}`}
                      label={m}
                      active={chips.headManager.includes(m)}
                      onToggle={() => toggleChip("headManager", m)}
                      softClass={valueSoftClass(m)}
                      solidClass={valueSolidClass(m)}
                    />
                  ))}
                </div>
              ) : null}
              {options.cities.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-muted-foreground w-14 shrink-0">شهر:</span>
                  {options.cities.map((c) => (
                    <FilterChip
                      key={`c:${c}`}
                      label={c}
                      active={chips.city.includes(c)}
                      onToggle={() => toggleChip("city", c)}
                      softClass={valueSoftClass(c)}
                      solidClass={valueSolidClass(c)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </FilterGroup>
          {/* تماس و نشانی — تبریز؛ ملکتون این فیلدها را در CRM ندارد (PN-047) */}
          {(
          <FilterGroup label="تماس و نشانی">
            {/* PN-028/خامساً-ف — دوتایی */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exf-address">آدرس</Label>
                <Input id="exf-address" value={filters.address} onChange={(e) => setF("address", e.target.value)} placeholder="بخشی از آدرس" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exf-tel">تلفن ثابت</Label>
                <Input id="exf-tel" value={filters.telephone} onChange={(e) => setF("telephone", e.target.value)} placeholder="تلفن" dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exf-postal">کد پستی</Label>
                <Input id="exf-postal" value={filters.postalCode} onChange={(e) => setF("postalCode", e.target.value)} placeholder="کد پستی" dir="ltr" />
              </div>
            </div>
          </FilterGroup>
          )}
          {/* بازهٔ استخدام + شمارش قرارداد — تبریز؛ ملکتون CRM این مفاهیم را ندارد (PN-047) */}
          {(
          <FilterGroup label="بازهٔ استخدام و شمارش قرارداد">
            {/* PN-028/خامساً-ف — دوتایی */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>استخدام</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input id="exf-hire-from" type="date" value={filters.hireFrom} onChange={(e) => setF("hireFrom", e.target.value)} dir="ltr" aria-label="استخدام از" />
                  <Input id="exf-hire-to" type="date" value={filters.hireTo} onChange={(e) => setF("hireTo", e.target.value)} dir="ltr" aria-label="استخدام تا" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>مبایعه‌نامه</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input id="exf-sale-from" inputMode="numeric" value={filters.saleFrom} onChange={(e) => setF("saleFrom", e.target.value)} placeholder="از" dir="ltr" aria-label="مبایعه‌نامه از" />
                  <Input id="exf-sale-to" inputMode="numeric" value={filters.saleTo} onChange={(e) => setF("saleTo", e.target.value)} placeholder="تا" dir="ltr" aria-label="مبایعه‌نامه تا" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>اجاره‌نامه</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input id="exf-rent-from" inputMode="numeric" value={filters.rentFrom} onChange={(e) => setF("rentFrom", e.target.value)} placeholder="از" dir="ltr" aria-label="اجاره‌نامه از" />
                  <Input id="exf-rent-to" inputMode="numeric" value={filters.rentTo} onChange={(e) => setF("rentTo", e.target.value)} placeholder="تا" dir="ltr" aria-label="اجاره‌نامه تا" />
                </div>
              </div>
            </div>
          </FilterGroup>
          )}
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={applyFilters} className="gap-1.5 bg-sec-m4-500 hover:bg-sec-m4-500/90 text-sec-m4-fg"><Search className="w-3.5 h-3.5" aria-hidden /> اعمال فیلتر</Button>
            <Button size="sm" variant="outline" onClick={clearFilters} className="gap-1.5" disabled={!anyFilterActive}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden /> پاک‌کردن
            </Button>
            <span className="text-xs text-muted-foreground">{anyFilterActive ? `نمایش ${faNumber(rows.length)} از ${faNumber(total)} ردیف` : `${faNumber(total)} ردیف`}</span>
          </div>
        </CardContent>
        )}
      </Card>

      {/* ─── فهرست کارشناسان ─── */}
      <Card>
        {/* PN-028/خامساً-ب (دستور مالک) — چیدمان الزامی سربرگ فهرست:
            ردیف ۱: عنوان وسط‌چین · ردیف ۲: اکسل کل فهرست */}
        <CardHeader className="py-4 flex flex-col items-center gap-2">
          <CardTitle className="text-base text-center">فهرست کارشناسان و کارکنان</CardTitle>
          <div className="w-full flex items-center justify-between gap-3 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-7 text-[11px]"
              onClick={() => {
                const params = new URLSearchParams();
                // PN-044/فاز ۴ — خروجی اکسل هم tenant همین رندر را می‌گیرد
                const set = (k: string, v: string) => { if (v && v !== "all") params.set(k, v); };
                set("q", applied.q); set("fullName", applied.fullName); set("mobile", applied.mobile);
                set("personnelCode", applied.personnelCode);
                set("address", applied.address);
                // PN-011 ثالثاً — خروجی اکسل نیز فیلترهای چیپی فعال را رعایت می‌کند
                for (const b of chips.branchTitle) params.append("branchTitle", b);
                for (const r of chips.roleTitle) params.append("roleTitle", r);
                for (const a of chips.active) params.append("active", a);
                for (const m of chips.headManager) params.append("headManager", m);
                for (const e of chips.employmentType) params.append("employmentType", e);
                for (const c of chips.city) params.append("city", c);
                apiBlob(`/api/experts/export?${params.toString()}`)
                  .then((blob) => {
                    downloadBlob(blob, `melka-experts-${new Date().toISOString().slice(0, 10)}.xlsx`);
                    toast({ title: "خروجی اکسل آماده شد", description: "فهرست کارشناسان با تمام ستون‌ها دانلود شد." });
                  })
                  .catch((e) => toast({ title: "خروجی اکسل ناموفق", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" }));
              }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden /> اکسل کل فهرست
            </Button>
            {/* PN-051 (دستور شورا ۱۴۰۵/۰۸/۰۲ — آپلود اکسل «کلیهٔ فهرست‌های چهارگانه») —
                فهرست کارشناسان (M4/M10) هم عین سه فهرست دیگر بارگذاری اکسل دارد */}
            <ExcelImportButton entity="experts" compact onImported={() => void reload()} />
          </div>
          {rows.length > 0 && <Badge variant="secondary">{faNumber(rows.length)} ردیف — تک‌صفحه‌ای</Badge>}
        </CardHeader>
        <CardContent className="p-0">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">ردیف</TableHead>
                  {/* PN-087 — ستون «دپارتمان» (دستور مالک: تفکیک اطلاعات هر دپارتمان) */}
                  <TableHead className="min-w-24">دپارتمان</TableHead>
                  <TableHead className="min-w-40">کارشناس</TableHead>
                  <TableHead className="min-w-24">کد پرسنلی</TableHead>
                  <TableHead className="min-w-24">{"شعبه"}</TableHead>
                  {(
                    <>
                      <TableHead className="min-w-24">مبایعه نامه</TableHead>
                      <TableHead className="min-w-24">اجاره نامه</TableHead>
                      <TableHead className="min-w-24">تاریخ استخدام</TableHead>
                      <TableHead className="min-w-36">آدرس کارشناس</TableHead>
                      <TableHead className="min-w-24">سمت پرسنلی</TableHead>
                      <TableHead className="min-w-24">نوع همکاری</TableHead>
                      <TableHead className="min-w-24">مدیر</TableHead>
                      <TableHead className="min-w-24">تلفن ثابت</TableHead>
                      <TableHead className="min-w-20">کد پستی</TableHead>
                      <TableHead className="min-w-16">داخلی</TableHead>
                    </>
                  )}
                  <TableHead className="min-w-20">وضعیت</TableHead>
                  {/* اطلاعات (PN-046/گام اول-۲: ستون اطلاعات در تمامی فهرست‌ها — فایل متنی کامل هر کد پرسنلی)
                      ⚠ قانون ساختاری (دستور مالک/گام اول-۳): ستون «اطلاعات» همیشه آخرین ستون این فهرست است —
                      هر ستون جدیدی در آینده باید «قبل از» همین ستون افزوده شود. سنجاق چپ (RTL) — همیشه قابل‌رویت. */}
                  <TableHead className="w-24">اطلاعات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBodyVirtual rows={rows} rowKey={(r) => r.id}>
                {(r, i) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-muted-foreground tabular-nums">{faNumber(i + 1)}</TableCell>
                    {/* PN-087 — دپارتمان رکورد (چیپ رنگی — منبع رجیستری tenants.ts) */}
                    <TableCell className="whitespace-nowrap" data-department-cell={r.id}>
                      {r.department ? (
                        <Badge
                          variant="outline"
                          className={`gap-1 text-[10px] ${TENANT_CHIP_CLASS[tenantFaToKey(r.department) ?? "tabriz"]}`}
                          title={`دپارتمان ${tenantFullLabel(tenantFaToKey(r.department) ?? "tabriz")}`}
                        >
                          <Globe className="w-3 h-3" aria-hidden /> {r.department}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* کارشناس — نام + موبایل زیر نام (الزامی مالک) */}
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="inline-flex items-center gap-1.5 truncate max-w-44 font-bold" title={r.fullName ?? undefined}>
                          {r.active ? <CheckCircle2 className="w-3.5 h-3.5 text-sec-m4-700 shrink-0" aria-hidden /> : <UserCheck className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />} {dash(r.fullName)}
                        </span>
                        {r.mobile ? (
                          <a href={`tel:${r.mobile}`} dir="ltr" className="font-mono text-[11px] text-sec-m4-700 hover:underline w-fit tabular-nums" title={`تماس با کارشناس: ${faDigits(r.mobile)}`}>
                            {faDigits(r.mobile)}
                          </a>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    {/* کدپرسنلی (الزامی مالک — مثل 410031320) */}
                    <TableCell className="whitespace-nowrap">
                      {r.personnelCode ? (
                        <span className="inline-flex items-center gap-1 font-bold tabular-nums" dir="ltr" title="کد پرسنلی از سامانهٔ PM (realtors/list — code)">
                          <IdCard className="w-3 h-3 text-sec-m4-700 shrink-0" aria-hidden /> {faDigits(r.personnelCode)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* شعبه (الزامی مالک — عین PM personnelInfo.branchId.title) */}
                    <TableCell>
                      {r.branchTitle ? (
                        <Badge variant="outline" className={`gap-1 text-[11px] border-0 ${branchBadgeClass(r.branchTitle)}`} title="شعبهٔ عین سامانهٔ PM (personnelInfo.branchId.title)">
                          <Network className="w-3 h-3" aria-hidden /> {r.branchTitle}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* مبایعه/اجاره/استخدام/آدرس/سمت/همکاری/مدیر/تلفن/پستی/داخلی — فقط تبریز
                        ملکتون M10: سمت در CRM + شهر (دادهٔ واقعی specialists — PN-047) */}
                    {(<>
                    {/* مبایعه نامه = تعداد + پیش‌فروش (الزامی مالک) */}
                    <TableCell className="text-center font-bold tabular-nums">
                      <span className={r.saleCount > 0 ? "text-sec-m4-700" : "text-muted-foreground"}>{faNumber(r.saleCount)}</span>
                    </TableCell>
                    {/* اجاره نامه = تعداد + تمدید (الزامی مالک) */}
                    <TableCell className="text-center font-bold tabular-nums">
                      <span className={r.rentCount > 0 ? "text-sec-m4-700" : "text-muted-foreground"}>{faNumber(r.rentCount)}</span>
                    </TableCell>
                    {/* تاریخ استخدام (الزامی مالک) */}
                    <TableCell className="whitespace-nowrap">
                      {r.hireDate && /\d{4}-\d{2}-\d{2}/.test(r.hireDate) ? (
                        <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-medium" title={r.hireDate}>
                          <CalendarClock className="w-3 h-3 text-sec-m4-700 shrink-0" aria-hidden /> {faJalaliShort(r.hireDate)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* آدرس (الزامی مالک — دقیق) */}
                    <TableCell className="whitespace-normal text-xs max-w-52">
                      {r.address ? (
                        <span className="inline-flex items-start gap-1" title={r.address}>
                          <MapPin className="w-3 h-3 mt-0.5 text-sec-m4-700 shrink-0" aria-hidden /> <span className="line-clamp-2">{r.address}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* سمت پرسنلی — PN-011 ثانیاً: رنگ از رجیستری (قانون ۱۲: هر سمت رنگ یکتا در ستون) */}
                    <TableCell className="whitespace-nowrap">
                      {r.roleTitle ? (
                        <Badge variant="secondary" className={`gap-1 text-[10px] border-0 ${valueSoftClass(r.roleTitle)}`}>
                          <BriefcaseBusiness className="w-2.5 h-2.5" aria-hidden /> {r.roleTitle}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground font-bold">-</span>
                      )}
                    </TableCell>
                    {/* نوع همکاری */}
                    <TableCell className="whitespace-nowrap text-[11px]">{dash(r.employmentTypeFa)}</TableCell>
                    {/* مدیر */}
                    <TableCell className="whitespace-nowrap text-xs">{dash(r.headManager)}</TableCell>
                    {/* تلفن ثابت */}
                    <TableCell className="whitespace-nowrap text-xs tabular-nums" dir="ltr">{dash(r.telephone)}</TableCell>
                    {/* کد پستی */}
                    <TableCell className="whitespace-nowrap text-xs tabular-nums" dir="ltr">{dash(r.postalCode)}</TableCell>
                    {/* داخلی */}
                    <TableCell className="whitespace-nowrap text-xs tabular-nums" dir="ltr">{dash(r.voipExtension)}</TableCell>
                    </>)}
                    
                    {/* وضعیت */}
                    <TableCell>
                      <Badge variant={r.active ? "default" : "secondary"} className="text-[10px]">{r.active ? "فعال" : "غیرفعال"}</Badge>
                    </TableCell>
                    {/* اطلاعات: همیشه آخرین سلول (قانون ساختاری گام اول-۳) — فایل متنی کامل */}
                    <TableCell>
                      <InfoButton type="expert" code={r.personnelCode ?? ""} />
                    </TableCell>
                  </TableRow>
                )}
              </TableBodyVirtual>
            </Table>
          </div>
          {loading && rows.length === 0 && (
            <div className="p-4 space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          )}
          {!loading && rows.length === 0 && <EmptyState hasFilters={anyFilterActive} onClearFilters={clearFilters} />}
          {viewMode === "cards" && rows.length > 0 && (
            <p className="text-[10px] text-muted-foreground text-center pt-2">{faNumber(rows.length)} ردیف — نمایش جدولی</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ExpertsPage;
