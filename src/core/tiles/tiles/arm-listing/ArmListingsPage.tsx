"use client";

/**
 * کاشی «آگهی ملک تبریز» — صفحه داخلی (P6.5-10 + P6521/M1 + P6530/گام ۱)
 * ------------------------------------------------------
 * DIR-M1-DEPT-001 (دستور مالک — «تغییرات در کاشی‌ها»/گام دوم · ۱۴۰۵/۰۹/۲۲):
 *   · اولاً: پنج بینش/KPI کارت (کل آگهی‌ها · اطلاعات مالک · آدرس تکمیل‌شده ·
 *     آگهی امروز · کارشناسان فعال) آمار را «به تفکیک دپارتمان‌ها» نمایش می‌دهند
 *     (چیپ‌های چهارگانه از departmentStats سرور — semantic صادقانهٔ میدانی).
 * DIR-MASTER-TOUCH (ثانیاً · ۱۴۰۵/۱۰/۰۱): بینش «اطلاعات مالک» که در دوران
 *   DIR-SYNERGY-MASTER (فاز سوم/۱) حذف شده بود، دوباره احیا و رله‌اندازی شد.
 * DIR-OWNER-INSIGHT-SPLIT-001 (گام اول · دستور مالک ۱۴۰۵/۰۹/۲۲ — «شاهکار»):
 *   بینش «اطلاعات مالک و آدرس تکمیل‌شده» به دو بینش مستقل تبدیل شد:
 *   · «اطلاعات مالک» — نام مالک + موبایل مالک (rawOwnerName + ownerMobile)
 *   · «آدرس تکمیل‌شده» — آدرس ملک (address)
 *   → پنج KPI کارت؛ شمارش هر یک صادقانه از ستون‌های واقعی رکورد است.
 * DIR-OWNER-ORDER-001 (اولاً · دستور مالک — «حذف بینش اطلاعات مالک دپارتمان‌های
 *   سه‌گانه»): کارت ششم PN-084 «اطلاعات مالک (دپارتمان‌های سه‌گانه)» به طور کامل
 *   حذف شد — همراه موتور استخراج و خزانهٔ اعتبارنامه (قانون ۲۱ + قانون ۱۶).
 *   · ثالثاً (حذف فراکامل): بینش «توزیع وضعیت آگهی‌ها (نظام ده‌حالته)» +
 *     جدول ۱۰ کارشناسان پرآگهی ملک تبریز + جدول ۱۰ قطب‌های عرضه آگه در مناطق
 *     تبریز + جدول پوشش اطلاعات فهرست — همه حذف شدند (فقط نما؛ داده/فیلتر وضعیت/
 *     اکسل دست‌نخورده — قانون دادهٔ مقدس).
 *
 * فهرست ستون‌ها (PN-020/گام اول-الف — سه ستون به دستور مالک حذف شد:
 *   آخرین وضعیت (status ده‌حالتهٔ ARM) + تصاویر + انتشار؛ فیلتر وضعیت بالای
 *   فهرست باقی است — داده حذف نمی‌شود، فقط ستون):
 *   ردیف · کد آگهی · دپارتمان (PN-087) · کارشناس · شعبه · مالک (نام + موبایل زیر نام) ·
 *   قیمت ملک (کاما + تومان — نکته ۳) · قیمت هر متر · آدرس ملک (منطقه، کوی، پلاک) ·
 *   نوع ملک · متراژ · اتاق · طبقه · ساخت (سال — PN-020: بدون کاما) ·
 *   دسته‌بندی (فروش/پیش فروش/رهن و اجاره/مشارکت در ساخت — نکته ۴) ·
 *   آخرین فعالیت · رهن/اجاره · بازدید · تاریخ وضعیت · لینک
 *   ⚠ DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «یادداشت» از فهرست حذف
 *   شد (فیلد ownerNote در API/اکسل دست‌نخورده ماند) · «اطلاعات» = آخرین ستون.
 *
 * فیلتر بر اساس تمام ستون‌های فهرست (بند ۲): کد · کارشناس · شعبه ·
 * مالک (نام/موبایل) · قیمت از/تا · آدرس/منطقه · دسته‌بندی · وضعیت ·
 * بازهٔ آخرین فعالیت — همه با نرمال‌سازی ارقام فارسی/عربی/لاتین (P6525)
 *
 * بخش بروزرسانی (بند ۴): زنجیرهٔ عین سامانه ARM (لایه ۱ فهرست کامل +
 * لایه ۲ غنی‌سازی مالک/آدرس برش‌به‌برش) + تاریخ و ساعت دقیق آخرین
 * بروزرسانی + ادامه از آخرین صفحهٔ کامل (checkpoint)
 *
 * نکته ۴: ستون مالک عین الگوی فروشنده/خریدار فهرست معاملات — نام + موبایل زیر نام
 * رنگ بخش: سبز یشمی #10B981 (گام صفر — sec-m1)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBodyVirtual, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
// P6549/قانون ۰۳۵-B — کشیدن برای تازه‌سازی + حالت‌های طراحی‌شده
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
// PN-011 خامسا-۲ — پیوند عمیق از کاشی تطبیق (M5): بار یک‌بارمصرف کد از پیش‌جست‌وجوشده
import { useAppStore } from "@/lib/client/store";
import { EmptyState, ErrorState } from "@/components/app/shared/list-states";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, RotateCcw, Search, Home, Users, MapPin, Hash, CheckCircle2, Clock,
  Landmark, Building2, Banknote, Tag, History, Network, Filter, Ruler, BedDouble, Layers,
  CalendarDays, TrendingUp, Globe, FileSpreadsheet, Eye, ExternalLink, Phone,
} from "lucide-react";
import { AgentPanel } from "@/components/app/AgentPanel";
import { KpiCard, type KpiBreakdownItem, ExcelImportButton, FilterChip, FilterGroup, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";
// PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: پنجره‌ای به دادهٔ خام (modal + فایل کامل هر کد)
import { InfoButton } from "@/components/info/InfoButton";
import type { TilePageProps } from "@/core/tiles/tile-contract";
import { api, downloadExcelByTicket } from "@/lib/client/api";
import { faDigits, tehranDayStartMs } from "@/lib/jalali";
import { faDateTime, faNumber, faAmountFull, formatPriceInput, parsePriceInput } from "@/lib/format";
// P6547/گام پنجم-ب — نظام رنگ متمایز هر مقدار + هارمونی فیلتر↔فهرست
// PN-009 مرحله C — رنگ وضعیت‌ها هم از رجیستری یگانه (منبع حقیقت واحد)
import { valueSoftClass, valueSolidClass, branchBadgeClass, listingStateBadgeClass } from "@/lib/value-colors";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانه (رفع باگ تاریخی ۴/۵ در این صفحه)
import { normalizeFilterInput } from "@/lib/normalize-input";
import {
  LISTING_STATES,
  LISTING_STATE_BY_KEY,
  classifyListingStatus,
  listingStatusLabel,
  type ListingStateKey,
} from "@/lib/listing-status";
// DIR-M1-TIER-001 (ثانیاً) — سه وضعیت فرصت فروش (فایل طلایی/نقره‌ای/برنزی) در فیلتر وضعیت آگهی
import { LISTING_TIERS, type ListingTierKey } from "@/lib/listing-tier";
// DIR-M1-PROPTYPE-001 (ثالثاً) — تجمیع انواع ملک تکراری (چیپ واحد + ستون هم‌خانوادهٔ فیلتر)
import { canonicalPropertyType, propertyTypeFacetList } from "@/lib/property-type-registry";
// DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام سوم مالک) — فیلتر شعبه: شعب MTB + MKT (ستون شعبهٔ فهرست ادغامی هر دو را دارد)
import { LISTING_BRANCH_FILTERS, BRANCH_UNSET } from "@/lib/branches";
// PN-087 (دپارتمان‌های چهارگانه) — رجیستری دپارتمان‌ها: ستون + فیلتر «دپارتمان»
// DIR-M1-DEPT-001 (اولاً) — TENANT_DB_VALUES: نگاشت کلید→مقدار DB برای آمار تفکیکی
import { TENANT_KEYS, TENANT_FA, TENANT_CHIP_CLASS, TENANT_DB_VALUES, tenantFaToKey, tenantFullLabel, type TenantKey } from "@/lib/tenants";

interface ListingRow {
  id: string;
  propertyCode: string;
  /** PN-087 — برچسب فارسی دپارتمان (ستون «دپارتمان» — فهرست ادغامی پنج دپارتمان) */
  department: string | null;
  title: string | null;
  status: string | null;
  realtorName: string | null;
  /** DIR-M1-EXPERT-MOBILE-001 (اولاً) — موبایل کارشناس از دیتابیس ملکا (زیر نام کارشناس) */
  realtorMobile?: string | null;
  ownerName: string | null;
  ownerMobile: string | null;
  price: number | null;
  tradeTypeName: string | null;
  address: string | null;
  areaName: string | null;
  lineName: string | null;
  /** P6546/گام یک — ستون‌های غنی‌شده از جزئیات ARM + سامانهٔ عمومی (apu) */
  propertyTypeName: string | null;
  meterage: number | null;
  rooms: number | null;
  floor: number | null;
  buildYear: number | null;
  pricePerMeter: number | null;
  branch: string;
  enrichedAt: string | null;
  createdAt: string | null;
  updatedAt: string;
  // ===================== PN-002 گام ۱ — ستون‌های تازه از خود ردیف فهرست ARM =====================
  isRental: boolean | null;
  depositPrice: number | null;
  rentPrice: number | null;
  viewCount: number | null;
  imageCount: number | null;
  addedToDivar: boolean | null;
  addedToInsta: boolean | null;
  isReposted: boolean | null;
  isTarget: boolean | null;
  armBranchTitle: string | null;
  stateName: string | null;
  cityName: string | null;
  publicUrl: string | null;
  statusDate: string | null;
  /** DIR-CUST-LOG-002 — «یادداشت» از فهرست حذف شد (دستور مالک ۱۴۰۵/۰۹/۱۵)؛ فیلد API دست‌نخورده ماند */
  ownerNote: string | null;
}

interface Enrichment {
  total: number;
  pending: number;
  complete: number;
}

/** DIR-M1-DEPT-001 (اولاً) + DIR-OWNER-INSIGHT-SPLIT-001 (گام اول) — آمار کاتالوگ به
 * تفکیک دپارتمان (پنج KPI کارت M1):
 *  کل · اطلاعات مالک (نام+موبایل) · آدرس تکمیل‌شده · آگهی امروز · کارشناسان فعال —
 *  semantic صادقانهٔ میدانی از ستون‌های واقعی رکورد (rawOwnerName/ownerMobile/address) — قانون ۱۶. */
interface DepartmentStatRow {
  tenantId: string;
  total: number;
  ownerAddressComplete: number;
  ownerComplete: number;
  addressComplete: number;
  todayCount: number;
  activeRealtors: number;
}

/** توزیع ده‌حالته + سایر (گام ۱ بند ۳ — بینش) */
interface StatusCounts {
  traded: number;
  published: number;
  private: number;
  expired: number;
  rejectedByAdmin: number;
  pendingAdmin: number;
  pendingConsultant: number;
  pendingReview: number;
  recoverable: number;
  unrecoverable: number;
  other: number;
  total: number;
}

/** وضعیت بروزرسانی — checkpoint لایه ۱ (بند ۴.۲: تاریخ/ساعت دقیق + نقطهٔ ادامه) */
interface LastUpdate {
  phase: string;
  lastCompletedPage: number;
  totalPages: number;
  totalAtSource: number;
  updatedAt: string;
  completedAt: string | null;
}

interface ListingsResponse {
  rows: ListingRow[];
  total: number;
  enrichment: Enrichment;
  statusCounts?: StatusCounts;
  /** DIR-M1-DEPT-001 (اولاً) — آمار چهار KPI به تفکیک دپارتمان (هر پنج دپارتمان) */
  departmentStats?: DepartmentStatRow[];
  /** DIR-M1-TIER-001 (ثانیاً) — شمارش سه طبقهٔ فرصت فروش + طبقات انتخاب‌شده (راهنمای چیپ‌ها) */
  tier?: { counts: Record<ListingTierKey, number>; selected: ListingTierKey[] };
  lastUpdate?: LastUpdate | null;
}

const EMPTY_FILTERS = {
  code: "",
  realtorName: "",
  branch: "",
  ownerName: "",
  priceFrom: "",
  priceTo: "",
  address: "",
  activityFrom: "",
  activityTo: "",
};

type Filters = typeof EMPTY_FILTERS;

/** دسته‌بندی آگهی ملک تبریز — عین نکته ۴ دستور مالک */
const TRADE_CATEGORIES: readonly string[] = ["فروش", "پیش فروش", "رهن و اجاره", "مشارکت در ساخت"];

/** حداکثر برش‌های خودکار غنی‌سازی در هر باز شدن کاشی (هر برش = ۲۵ آگهی) */
const MAX_AUTO_SLICES = 10;
const AUTO_SLICE_ROWS = 25;

/** DIR-M1-TIER-001 (ثانیاً) — رنگ چیپ هر طبقهٔ فرصت فروش (طلایی=کهربایی · نقره‌ای=خاکستری · برنزی=نارنجی) */
function tierChipSoftClass(key: ListingTierKey): string {
  if (key === "gold") return "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
  if (key === "silver") return "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-900/40 dark:text-slate-300 dark:border-slate-700";
  return "bg-orange-50 text-orange-700 border-orange-300 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800";
}
function tierChipSolidClass(key: ListingTierKey): string {
  if (key === "gold") return "bg-amber-400 text-amber-950 border-amber-500";
  if (key === "silver") return "bg-slate-400 text-white border-slate-500";
  return "bg-orange-500 text-white border-orange-600";
}

export function ArmListingsPage({ settings, onSettingsChange: _osc, userRole, onBack: _back }: TilePageProps) {
  const { toast } = useToast();
  // PN-011 خامسا-۲ — بار کاشی از M5 (کد ملک) یک‌بار در ساخت مقصد مصرف می‌شود؛
  // فیلتر و اعمال هر دو از همان ابتدا پر می‌شوند ⇒ اولین واکشی خودش جست‌وجو است.
  const initialDeepCode = useRef<string | null>(null);
  if (initialDeepCode.current === null) {
    const p = useAppStore.getState().consumeTileParams("arm-listings");
    initialDeepCode.current = typeof p?.code === "string" && p.code.trim() ? p.code.trim() : "";
  }
  const [filters, setFilters] = useState<Filters>(() => ({ ...EMPTY_FILTERS, code: initialDeepCode.current ?? "" }));
  const [applied, setApplied] = useState<Filters>(() => ({ ...EMPTY_FILTERS, code: initialDeepCode.current ?? "" }));
  /** وضعیت‌های انتخاب‌شدهٔ فیلتر چندانتخابی (کلیدهای canonical ده‌حالته) */
  const [selectedStates, setSelectedStates] = useState<ListingStateKey[]>([]);
  /** DIR-M1-TIER-001 (ثانیاً) — طبقات فرصت فروش انتخاب‌شده (طلایی/نقره‌ای/برنزی — اعمال خودکار) */
  const [selectedTiers, setSelectedTiers] = useState<ListingTierKey[]>([]);
  /** دسته‌بندی‌های انتخاب‌شدهٔ فیلتر چندانتخابی */
  const [selectedTrades, setSelectedTrades] = useState<string[]>([]);
  /** شعبه‌های انتخاب‌شدهٔ فیلتر چندانتخابی (PN-011 ثالثاً — چیپ همانند دسته‌بندی) */
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  /** PN-039 (گام ۶) — نوع‌های ملک انتخاب‌شدهٔ فیلتر چندانتخابی (چیپ) */
  const [selectedPropertyTypes, setSelectedPropertyTypes] = useState<string[]>([]);
  /** PN-087 — دپارتمان‌های انتخاب‌شدهٔ فیلتر چندانتخابی «دپارتمان» (خالی = همهٔ پنج دپارتمان) */
  const [selectedDepartments, setSelectedDepartments] = useState<TenantKey[]>([]);
  /** DIR-MULTI-AREA-001 — فیلتر چندمنطقه/چندمحله (عین رجیستری آرم — اعمال خودکار) */
  const [areaLine, setAreaLine] = useState<AreaLineSelection>({ areas: [], lines: [] });
  const [filtersOpen, setFiltersOpen] = useState(
    // قانون ۰۳۵-B/ت-۵: آکاردئون در موبایل (پیش‌فرض بسته) · همیشه باز در دسکتاپ
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches
  );
  const [data, setData] = useState<ListingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const autoSliceCount = useRef(0);
  const autoSliceBusy = useRef(false);
  const showTitles = settings.showTitles !== false;

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    // PN-044/فاز ۴ — فیلتر چند-مستأجری: داشبورد ملکتون فقط دادهٔ ملکتون می‌بیند
    // P6525 — نرمال‌سازی مرکزی: نتیجهٔ ارقام فارسی/عربی/لاتین همیشه یکسان
    if (applied.code) params.set("code", normalizeFilterInput(applied.code));
    if (applied.realtorName) params.set("realtorName", normalizeFilterInput(applied.realtorName));
    if (applied.branch) params.set("branch", applied.branch);
    if (applied.ownerName) params.set("ownerName", normalizeFilterInput(applied.ownerName));
    if (applied.address) params.set("address", normalizeFilterInput(applied.address));
    if (applied.priceFrom) params.set("priceFrom", parsePriceInput(applied.priceFrom));
    if (applied.priceTo) params.set("priceTo", parsePriceInput(applied.priceTo));
    if (applied.activityFrom) params.set("activityFrom", applied.activityFrom);
    if (applied.activityTo) params.set("activityTo", applied.activityTo);
    // فیلترهای چندانتخابی — اعمال خودکار با هر کلیک
    if (selectedStates.length > 0) params.set("states", selectedStates.join(","));
    // DIR-M1-TIER-001 (ثانیاً) — طبقات فرصت فروش (چندانتخابی — اعمال خودکار)
    if (selectedTiers.length > 0) params.set("tier", selectedTiers.join(","));
    for (const t of selectedTrades) params.append("tradeType", t);
    // PN-087 — دپارتمان‌های چندانتخابی (چیپ): خالی = فهرست ادغامی هر پنج دپارتمان
    for (const d of selectedDepartments) params.append("department", d);
    // PN-011 ثالثاً — شعبه چندانتخابی (چیپ): چند مقدار هم‌زمان
    for (const b of selectedBranches) params.append("branch", b);
    // PN-039 (گام ۶) — نوع ملک چندانتخابی (چیپ)
    for (const t of selectedPropertyTypes) params.append("propertyType", t);
    // DIR-MULTI-AREA-001 — مناطق/محله‌های چندانتخابی (اعمال خودکار؛ اجتماع OR سمت سرور)
    for (const a of areaLine.areas) params.append("area", a);
    for (const l of areaLine.lines) params.append("line", l);
    try {
      const res = await api<ListingsResponse>(`/api/crm/arm-catalog/listings?${params.toString()}`);
      setData(res);
      setLoadError(false);
    } catch {
      setData({ rows: [], total: 0, enrichment: { total: 0, pending: 0, complete: 0 }, lastUpdate: null });
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [applied, selectedStates, selectedTiers, selectedTrades, selectedBranches, selectedPropertyTypes, selectedDepartments, areaLine]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  /** برش خودکار غنی‌سازی — تا MAX_AUTO_SLICES برش در هر باز شدن کاشی
   *  P6527: پس از هر برش فقط شمارنده‌ها به‌روز می‌شود؛ بار کامل فقط پس از آخرین برش */
  const autoEnrichSlice = useCallback(async (): Promise<void> => {
    if (autoSliceBusy.current || autoSliceCount.current >= MAX_AUTO_SLICES) return;
    autoSliceBusy.current = true;
    autoSliceCount.current += 1;
    setEnriching(true);
    try {
      const res = await api<{ enrich?: Array<{ entity: string; enriched: number; remaining: number }> }>(
        "/api/crm/arm-catalog/sync",
        { method: "POST", body: { entity: "listings", mode: "enrich", maxRows: AUTO_SLICE_ROWS } },
      );
      const e = res.enrich?.find((x) => x.entity === "listings");
      if (e) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                enrichment: {
                  total: prev.enrichment.total,
                  complete: Math.min(prev.enrichment.complete + (e.enriched ?? 0), prev.enrichment.total),
                  pending: e.remaining ?? Math.max(0, prev.enrichment.pending - (e.enriched ?? 0)),
                },
              }
            : prev,
        );
        if ((e.remaining ?? 0) === 0) await load();
      }
    } catch {
      /* برش خودکار بهترین-تلاش است — با شکست، حلقه در همین‌جا می‌ایستد */
    } finally {
      setEnriching(false);
      autoSliceBusy.current = false;
    }
  }, [load]);

  // تکمیل خودکار: اگر ردیف در انتظار غنی‌سازی هست، برش بعدی را بی‌صدا پیش ببر
  useEffect(() => {
    if (loading || !data) return;
    if (data.enrichment.pending > 0 && autoSliceCount.current < MAX_AUTO_SLICES) {
      const t = setTimeout(() => void autoEnrichSlice(), 1500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [loading, data, autoEnrichSlice]);

  /** تاگل یک حالت در فیلتر چندانتخابی وضعیت (اعمال خودکار) */
  const toggleState = useCallback((key: ListingStateKey) => {
    setSelectedStates((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }, []);

  /** DIR-M1-TIER-001 (ثانیاً) — تاگل یک طبقهٔ فرصت فروش در فیلتر چندانتخابی (اعمال خودکار) */
  const toggleTier = useCallback((key: ListingTierKey) => {
    setSelectedTiers((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }, []);

  /** تاگل یک دسته‌بندی در فیلتر چندانتخابی (اعمال خودکار) */
  const toggleTrade = useCallback((t: string) => {
    setSelectedTrades((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }, []);

  /** تاگل یک شعبه در فیلتر چندانتخابی (اعمال خودکار — PN-011 ثالثاً) */
  const toggleBranch = useCallback((b: string) => {
    setSelectedBranches((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  }, []);

  /** PN-039 (گام ۶) — تاگل یک نوع ملک در فیلتر چندانتخابی (اعمال خودکار) */
  const togglePropertyType = useCallback((t: string) => {
    setSelectedPropertyTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }, []);



  /** DIR-M1-PROPTYPE-001 (ثالثاً) — وجه نوع ملک برای چیپ‌ها: برچسب تجمیعی واحد
   *  (۴۲ مقدار خام → ۲۷ برچسب — موارد تکراری فیلتر حذف شدند؛ دادهٔ خام مقدس است) */
  const propertyTypeFacet = useMemo(
    () => propertyTypeFacetList(data?.rows ?? [], selectedPropertyTypes).map((f) => f.label),
    [data, selectedPropertyTypes],
  );

  /** DIR-SUPER-UPDATE-001 — گوش دادن به رویداد بخش فوق پیشرفته: پس از پایان هر
   *  اجرای برشی همین فهرست (m1)، دادهٔ صفحه بدون دخالت کاربر تازه می‌شود.
   *  منطق اجرا در SuperListUpdate بالای همین کاشی است — صفحه فقط «فهرست» است. */
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<{ list?: string }>).detail?.list === "m1") void load();
    };
    window.addEventListener("melk:super-update", handler);
    return () => window.removeEventListener("melk:super-update", handler);
  }, [load]);


  const rows = data?.rows ?? [];
  const enrichment = data?.enrichment ?? { total: 0, pending: 0, complete: 0 };
  // DIR-M1-DEPT-001 (اولاً) — آمار تفکیکی دپارتمان‌ها (منبع: departmentStats سرور —
  // semantic صادقانهٔ میدانی از ستون‌های رکورد؛ همیشه هر پنج دپارتمان، مستقل از فیلتر)
  const deptStats = data?.departmentStats ?? [];
  const deptStatBy = (key: TenantKey): DepartmentStatRow | null => {
    const dbv = TENANT_DB_VALUES[key];
    return deptStats.find((s) => s.tenantId === dbv) ?? null;
  };
  // DIR-M1-DEPT-001 — شاخص «اطلاعات مالک و آدرس تکمیل‌شده» اکنون صادقانهٔ میدانی است:
  // شمارش رکوردهای دارای نام مالک + موبایل مالک + آدرس (هر سه پر). پیش از این عدد از
  // برچسب دستهٔ استخراج (extractionBatchId) تغذیه می‌شد و ۱۰۰٪ کاذب نشان می‌داد در حالی که
  // پوشش آدرس واقعی تبریز ۲۶٬۰۱۷ از ۲۹٬۵۳۹ بود (قانون ۱۶ — شواهد مقدم بر ادعا).
  const scopeKeys: TenantKey[] = selectedDepartments.length > 0 ? selectedDepartments : [...TENANT_KEYS];
  const ownerAddrScope = scopeKeys
    .map((k) => deptStatBy(k))
    .filter((s): s is DepartmentStatRow => s !== null);
  const ownerAddrComplete = ownerAddrScope.reduce((acc, s) => acc + s.ownerAddressComplete, 0);
  const ownerAddrTotal = ownerAddrScope.reduce((acc, s) => acc + s.total, 0);
  const coveragePct = ownerAddrTotal > 0 ? Math.round((ownerAddrComplete / ownerAddrTotal) * 100) : 0;
  // DIR-MASTER-TOUCH (ثانیاً — احیا): بینش «اطلاعات مالک» پس از حذف دوران
  // DIR-SYNERGY-MASTER (فاز سوم/۱) دوباره احیا شد — پنجمین کارت KPI (گرید پنج‌تایی).
  // دادهٔ ownerComplete همچنان از همان API می‌آید (semantic صادقانهٔ میدانی — قانون ۱۶).
  const ownerInfoComplete = ownerAddrScope.reduce((acc, s) => acc + s.ownerComplete, 0);
  const ownerInfoPct = ownerAddrTotal > 0 ? Math.round((ownerInfoComplete / ownerAddrTotal) * 100) : 0;
  const addressComplete = ownerAddrScope.reduce((acc, s) => acc + s.addressComplete, 0);
  const addressPct = ownerAddrTotal > 0 ? Math.round((addressComplete / ownerAddrTotal) * 100) : 0;
  // DIR-M1-DEPT-001 — خرده‌آمارهای تفکیکی برای کارت‌های KPI (کل · مالک · آدرس · امروز · کارشناسان)
  // DIR-SETTINGS-INSIGHTS-001 (رابعاً) — tooltipهای تفکیکی صیقل نوشتاری خوردند (زیبایی نوشتاری)
  const deptTotalBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.total ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `شمار آگهی‌های ${TENANT_FA[k]}`,
  }));
  // DIR-OWNER-INSIGHT-SPLIT-001 (گام اول — احیاشده در DIR-MASTER-TOUCH/ثانیاً) —
  // تفکیک «اطلاعات مالک» (نام + موبایل)
  const deptOwnerInfoBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => {
    const s = deptStatBy(k);
    const pct = s && s.total > 0 ? Math.round((s.ownerComplete / s.total) * 100) : 0;
    return {
      label: TENANT_FA[k],
      value: `${faNumber(pct)}٪`,
      chipClass: TENANT_CHIP_CLASS[k],
      title: `اطلاعات مالک ${TENANT_FA[k]}: ${faNumber(s?.ownerComplete ?? 0)} از ${faNumber(s?.total ?? 0)} — نام + موبایل`,
    };
  });
  // DIR-OWNER-INSIGHT-SPLIT-001 (گام اول) — تفکیک «آدرس تکمیل‌شده»
  const deptAddressBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => {
    const s = deptStatBy(k);
    const pct = s && s.total > 0 ? Math.round((s.addressComplete / s.total) * 100) : 0;
    return {
      label: TENANT_FA[k],
      value: `${faNumber(pct)}٪`,
      chipClass: TENANT_CHIP_CLASS[k],
      title: `آدرس ${TENANT_FA[k]}: ${faNumber(s?.addressComplete ?? 0)} از ${faNumber(s?.total ?? 0)} آگهی دارای آدرس کامل ملک`,
    };
  });
  const deptTodayBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.todayCount ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `آگهی امروز ${TENANT_FA[k]} — شمارش از نیمه‌شب تهران`,
  }));
  const deptRealtorsBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.activeRealtors ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `کارشناسان فعال ${TENANT_FA[k]} — دارای آگهی ثبت‌شده`,
  }));
  // DIR-TODAY-DROP-001 — «آگهی امروز» = رکوردهای دارای ثبت/فعالیت ARM از نیمه‌شب تهران.
  // پنجرهٔ غلتان ۲۴ساعتهٔ قبلی باعث می‌شد رکوردهای بعدازظهر دیروز ظرف روز از
  // شمارنده بیروند بیفتند و «امروز» کم شود (۶۸←۳۴ پس از ریست — بدون اتلاف داده).
  // با مرز نیمه‌شب، شمارنده در طول روز تک‌شاخص رشد است و صرفاً در نیمه‌شب صفر می‌شود.
  // (نکتهٔ داده: createdAt آگهی = updatedAt منبع ARM است — فهرست لایه ۱ تاریخ ثبت
  // مستقل ندارد؛ این عدد یعنی «آگهی‌های دارای جریان ثبت/فعالیت امروز».)
  const todayStartMs = tehranDayStartMs();
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً — یکسان‌سازی منبع آمار):
  //   «آگهی امروز» نیز از همان شمارش سمت سرور (departmentCatalogStats.todayCount —
  //   مرز نیمه‌شب تهران) جمع دامنهٔ جاری می‌آید، نه از ردیف‌های بارگذاری‌شدهٔ صفحه؛
  //   با غیبت departmentStats همان شمارش صفحه‌ای پیشین می‌ماند (سازگار عقبه).
  const todayCountServer = ownerAddrScope.reduce((acc, s) => acc + s.todayCount, 0);
  const todayCount = deptStats.length > 0 ? todayCountServer : rows.filter((r) => r.createdAt && new Date(r.createdAt).getTime() >= todayStartMs).length;
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً — ریشه‌یابی اختلاف آمار کارشناسان):
  //   ارزش اصلی کارت «کارشناسان فعال» پیش از این از «ردیف‌های بارگذاری‌شدهٔ صفحه» در
  //   JS (Set نام کارشناس) ساخته می‌شد — عددی وابسته به فیلتر/حجم صفحه که با چیپ‌های
  //   همان کارت (شمارش سمت سرور روی کل کاتالوگ) هم‌خوان نبود و در سه نما ۲۶۱/۲۳۵/۳۲۲
  //   را نشان می‌داد. اکنون همان منبع یگانهٔ سرور (departmentCatalogStats.activeRealtors —
  //   نام‌های یکتای کارشناسِ دارای آگهی روی کل کاتالوگ هر دپارتمان) جمع دامنهٔ جاری
  //   را می‌دهد؛ پایدار و هم‌ارز چیپ‌های همان کارت.
  const activeRealtorsServer = ownerAddrScope.reduce((acc, s) => acc + s.activeRealtors, 0);
  const activeRealtors = deptStats.length > 0 ? activeRealtorsServer : new Set(rows.map((r) => r.realtorName).filter(Boolean)).size;
  const stateFilterActive = selectedStates.length > 0;
  // DIR-M1-TIER-001 (ثانیاً) — فیلتر طبقات فرصت فروش فعال؟
  const tierFilterActive = selectedTiers.length > 0;
  const areaLineActive = areaLine.areas.length > 0 || areaLine.lines.length > 0;
  const anyFilterActive =
    stateFilterActive ||
    tierFilterActive ||
    selectedTrades.length > 0 ||
    selectedBranches.length > 0 ||
    areaLineActive ||
    Object.values(applied).some((v) => v !== "");
  // PN-009 مرحله C — شمارندهٔ فیلترهای فعال برای سربرگ آکاردئون موبایل (الگوی [فیلترها ۵] دستور بند ۶.۱)
  const activeFilterCount =
    selectedStates.length +
    selectedTiers.length +
    selectedTrades.length +
    selectedBranches.length +
    areaLine.areas.length +
    areaLine.lines.length +
    Object.values(applied).filter((v) => v !== "").length;

  // DIR-M1-DEPT-001 (ثالثاً — دستور مالک): بینش/جدول‌های حذف‌شده — توزیع وضعیت
  // ده‌حالته (Card بالای فهرست)، جدول ۱۰ کارشناسان پرآگهی (topRealtors)، جدول ۱۰
  // قطب‌های عرضه (topHubs) و جدول پوشش اطلاعات فهرست (TileCoverageTable).
  // داده‌های status/فیلتر وضعیت/اکسل دست‌نخورده ماندند — فقط نما حذف شد (قانون دادهٔ مقدس).

  const setF = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  // قانون ۰۳۵-B/ج-۸ — کشیدن برای تازه‌سازی (فهرست در پنجرهٔ لمسی)
  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void load());

  return (
    <div data-negin="zomorrod-koohi" className="space-y-6">
      {/* نگین (PN-024) — میلهٔ گوهر zomorrod-koohi */}
      <div className="negin-bar" aria-hidden />
      <PtrIndicator innerRef={ptrRef} spinning={ptrSpinning} />
      {/* ایجنت هوشمند یادگیرندهٔ مولتی‌بینش */}
      <AgentPanel tileId="arm-listings" />

      {/* شاخص‌ها — رنگ بخش M1 (سبز یشمی) · DIR-M1-DEPT-001 (اولاً): آمار به تفکیک دپارتمان‌ها
          · DIR-OWNER-INSIGHT-SPLIT-001 (گام اول): تفکیک بینش مالک/آدرس
          · DIR-MASTER-TOUCH (ثانیاً): کارت «اطلاعات مالک» دوباره احیا شد — پنج کارت:
          کل · اطلاعات مالک · آدرس تکمیل‌شده · امروز · کارشناسان
          · DIR-SETTINGS-INSIGHTS-001 (ثانیاً + رابعاً): برچسب «کل آگهی ها» + صیقل فراژرف زیبایی نوشتاری و ظاهری */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4" id="m1-kpi-section">
        <KpiCard
          label={"کل آگهی ها"}
          value={loading ? undefined : faNumber(data?.total ?? 0)}
          sub={loading ? undefined : "همهٔ دپارتمان‌ها — MTB · KSH · RLM · AZM · MKT"}
          icon={Home}
          iconWrapperClassName="bg-sec-m1-50"
          iconColorClassName="text-sec-m1-700"
          breakdown={loading ? undefined : deptTotalBreakdown}
        />
        {/* DIR-OWNER-INSIGHT-SPLIT-001 (گام اول — احیاشده DIR-MASTER-TOUCH/ثانیاً) — بینش «اطلاعات مالک» (نام + موبایل) */}
        <KpiCard
          label={"اطلاعات مالک"}
          value={loading ? undefined : `${faNumber(ownerInfoPct)}٪`}
          sub={loading ? undefined : `نام و موبایل مالک در ${faNumber(ownerInfoComplete)} از ${faNumber(ownerAddrTotal)} آگهی`}
          icon={Phone}
          iconWrapperClassName="bg-sec-m1-50"
          iconColorClassName="text-sec-m1-700"
          breakdown={loading ? undefined : deptOwnerInfoBreakdown}
        />
        {/* DIR-OWNER-INSIGHT-SPLIT-001 (گام اول) — بینش «آدرس تکمیل‌شده» */}
        <KpiCard
          label={"آدرس تکمیل‌شده"}
          value={loading ? undefined : `${faNumber(addressPct)}٪`}
          sub={loading ? undefined : `آدرس دقیق ملک (منطقه، کوی، پلاک) در ${faNumber(addressComplete)} از ${faNumber(ownerAddrTotal)} آگهی`}
          icon={MapPin}
          iconWrapperClassName="bg-sec-m1-50"
          iconColorClassName="text-sec-m1-700"
          breakdown={loading ? undefined : deptAddressBreakdown}
        />
        <KpiCard
          label={"آگهی امروز"}
          value={loading ? undefined : faNumber(todayCount)}
          sub={loading ? undefined : "شمارش از نیمه‌شب امروز — تقویم تهران"}
          icon={Clock}
          iconWrapperClassName="bg-sec-m1-50"
          iconColorClassName="text-sec-m1-700"
          breakdown={loading ? undefined : deptTodayBreakdown}
        />
        <KpiCard
          label={"کارشناسان فعال"}
          value={loading ? undefined : faNumber(activeRealtors)}
          sub={loading ? undefined : "کارشناس دارای آگهی ثبت‌شده در دامنهٔ جاری — تفکیک دپارتمانی در چیپ‌ها"}
          icon={Users}
          iconWrapperClassName="bg-sec-m1-50"
          iconColorClassName="text-sec-m1-700"
          breakdown={loading ? undefined : deptRealtorsBreakdown}
        />
      </div>

      {/* DIR-M1-DEPT-001 (ثالثاً · دستور مالک): بینش «توزیع وضعیت آگهی‌ها (نظام
          ده‌حالته)» حذف شد. دادهٔ status در API/اکسل/فیلتر وضعیت (بالای فهرست)
          دست‌نخورده ماند — فقط نما حذف شد (قانون دادهٔ مقدس).
          PN-047/گام اول-۴ — بینش توزیع شعب ملکتون نیز پیش‌تر حذف شده بود. */}

      {/* DIR-M1-DEPT-001 (ثالثاً · دستور مالک): جدول‌های حذف‌شده —
          · جدول ۱۰ کارشناسان پرآگهی ملک تبریز (m1-top-realtors)
          · جدول ۱۰ قطب‌های عرضه آگه در مناطق تبریز (m1-top-hubs)
          · جدول پوشش اطلاعات فهرست (TileCoverageTable)
          داده‌های پشتیبان آن‌ها در API/ایجنت/اکسل مقدس و ماندگارند (قانون دادهٔ مقدس). */}

      {/* DIR-SUPER-UPDATE-001 (گام دوم — ادغام): بخش بروزرسانی آگهی به «بخش فوق
          پیشرفته» بالای همین کاشی (اولین بخش) منتقل شد؛ اینجا فقط نشانگر زندهٔ
          تکمیل خودکار برش‌های همین صفحه می‌ماند (غنی‌سازی خودکار ماندگار صفحه) */}
      {enriching && (
        <div className="flex items-center gap-1.5 rounded-lg border border-sec-m1-200 bg-sec-m1-50 px-3 py-2 text-xs text-sec-m1-700" role="status" data-testid="m1-auto-enrich-indicator">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />
          در حال تکمیل خودکار اطلاعات ({faNumber(enrichment.complete)} / {faNumber(enrichment.total)} — {faNumber(coveragePct)}٪) — بروزرسانی فهرست از بخش فوق پیشرفته بالای کاشی
        </div>
      )}

      {/* فیلترها — تمام ستون‌های فهرست (گام ۱ بند ۲) */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-bold w-full"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
          >
            <Filter className="w-4 h-4 text-sec-m1-700" aria-hidden />
            فیلتر فهرست آگهی
            {anyFilterActive && <Badge variant="secondary" className="gap-1">فیلترها ({faNumber(activeFilterCount)})</Badge>}
            <span className="text-muted-foreground text-xs me-auto">{filtersOpen ? "بستن" : "باز کردن"}</span>
          </button>

          {filtersOpen && (
            <>
              {/* PN-009 مرحله C — گروه‌بندی منطقی فیلترها (قانون ۶.۱): وضعیت → دسته‌بندی → شناسه و اشخاص → قیمت و بازه
                  PN-046/گام اول-۱ — ده‌حالتهٔ ARM مختص تبریز است؛ برای ملکتون پنهان می‌شود */}
              {(
              <FilterGroup
                label="وضعیت آگهی (چندانتخابی — ده‌حالته + سه طبقهٔ فرصت فروش)"
                hint={
                  stateFilterActive || tierFilterActive
                    ? `${faNumber(selectedStates.length + selectedTiers.length)} وضعیت انتخاب شده — ${faNumber(rows.length)} آگهی مطابق`
                    : undefined
                }
                action={
                  stateFilterActive || tierFilterActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[10px] text-muted-foreground"
                      onClick={() => {
                        setSelectedStates([]);
                        setSelectedTiers([]);
                      }}
                      aria-label="پاک کردن فیلتر وضعیت"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden /> پاک کردن وضعیت
                    </Button>
                  ) : undefined
                }
              >
                <div className="flex flex-wrap gap-1.5" id="arm-listing-states-filter">
                  {LISTING_STATES.map((s) => (
                    <FilterChip
                      key={s.key}
                      label={s.label}
                      active={selectedStates.includes(s.key)}
                      onToggle={() => toggleState(s.key)}
                      title={s.hint}
                      softClass={listingStateBadgeClass(s.key)}
                      solidClass={listingStateBadgeClass(s.key)}
                    />
                  ))}
                </div>
                {/* DIR-M1-TIER-001 (ثانیاً · دستور مالک) — سه وضعیت افزوده‌شده به بخش فیلتر وضعیت آگهی:
                    فروش فوری زیر قیمت (طلایی 🥇) · فرصت خرید مزیت رقابتی (نقره‌ای 🥈) · فروش عادی (برنزی 🥉).
                    معیار صادقانه (قانون ۱۶): فاصلهٔ قیمت هر متر از میانهٔ گروه همتا — ر.ک. lib/listing-tier.ts */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-dashed" id="arm-listing-tier-filter">
                  <span className="text-[10px] text-muted-foreground font-medium">دسته‌بندی فرصت فروش:</span>
                  {LISTING_TIERS.map((t) => (
                    <FilterChip
                      key={t.key}
                      label={t.label}
                      active={selectedTiers.includes(t.key)}
                      onToggle={() => toggleTier(t.key)}
                      title={`${t.hint}${data?.tier ? ` — ${faNumber(data.tier.counts[t.key])} آگهی در دامنهٔ جاری` : ""}`}
                      softClass={tierChipSoftClass(t.key)}
                      solidClass={tierChipSolidClass(t.key)}
                    />
                  ))}
                </div>
              </FilterGroup>
              )}

              {/* دسته‌بندی — چندانتخابی (نکته ۴) */}
              <FilterGroup
                label="دسته‌بندی آگهی (چندانتخابی)"
                hint={selectedTrades.length > 0 ? `${faNumber(selectedTrades.length)} دسته انتخاب شده` : undefined}
              >
                <div className="flex flex-wrap gap-1.5" id="arm-listing-trades-filter">
                  {/* P6547/گام پنجم-ب-نکته ۱ — رنگ متمایز هر دسته از رجیستری (فروش=سبز روشن، پیش فروش=آبی، رهن و اجاره=بنفش، مشارکت=کهربایی) */}
                  {TRADE_CATEGORIES.map((t) => (
                    <FilterChip
                      key={t}
                      label={t}
                      active={selectedTrades.includes(t)}
                      onToggle={() => toggleTrade(t)}
                      softClass={valueSoftClass(t)}
                      solidClass={valueSolidClass(t)}
                    />
                  ))}
                </div>
              </FilterGroup>

              {/* PN-039 (گام ۶) — نوع ملک — چندانتخابی چیپی (مقادیر از کاتالوگ زنده) */}
              <FilterGroup
                label="نوع ملک (چندانتخابی)"
                hint={selectedPropertyTypes.length > 0 ? `${faNumber(selectedPropertyTypes.length)} نوع انتخاب شده` : undefined}
              >
                <div className="flex flex-wrap gap-1.5" id="arm-listing-property-types-filter">
                  {propertyTypeFacet.map((t) => (
                    <FilterChip
                      key={t}
                      label={t}
                      active={selectedPropertyTypes.includes(t)}
                      onToggle={() => togglePropertyType(t)}
                      softClass={valueSoftClass(t)}
                      solidClass={valueSolidClass(t)}
                    />
                  ))}
                </div>
              </FilterGroup>

              {/* شعبه — PN-011 ثالثاً: فیلتر چندانتخابی چیپی (همانند دسته‌بندی — دستور مالک)
                  DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام سوم مالک): رجیستری شعب = MTB (ارتش ·
                  باغلارباغی · ملکی تبریزی · هتل مرمر) + MKT (آسمان تبریز · رضانژاد تبریز) —
                  تفکیک دپارتمانی در روت؛ شعبهٔ MTB هرگز برای رکورد MKT حل نمی‌شود */}
              {(
              <FilterGroup
                label="شعبهٔ کارشناس (چندانتخابی)"
                hint={selectedBranches.length > 0 ? `${faNumber(selectedBranches.length)} شعبه انتخاب شده` : undefined}
                action={
                  selectedBranches.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[10px] text-muted-foreground"
                      onClick={() => setSelectedBranches([])}
                      aria-label="پاک کردن فیلتر شعبه"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden /> پاک کردن شعبه
                    </Button>
                  ) : undefined
                }
              >
                <div className="flex flex-wrap gap-1.5" id="arm-listing-branches-filter">
                  {LISTING_BRANCH_FILTERS.map((b) => (
                    <FilterChip
                      key={b}
                      label={b}
                      active={selectedBranches.includes(b)}
                      onToggle={() => toggleBranch(b)}
                      title={`شعبهٔ ${b}`}
                      softClass={branchBadgeClass(b)}
                      solidClass={valueSolidClass(b)}
                    />
                  ))}
                  <FilterChip
                    label={BRANCH_UNSET}
                    active={selectedBranches.includes("unset")}
                    onToggle={() => toggleBranch("unset")}
                    title="آگهی‌های بدون شعبهٔ مشخص"
                    softClass={branchBadgeClass(BRANCH_UNSET)}
                    solidClass={valueSolidClass(BRANCH_UNSET)}
                  />
                </div>
              </FilterGroup>
              )}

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
                <div className="flex flex-wrap gap-1.5" id="arm-listing-departments-filter">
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
                      title={`آگهی‌های دپارتمان ${TENANT_FA[d]}`}
                      softClass={TENANT_CHIP_CLASS[d]}
                      solidClass={TENANT_CHIP_CLASS[d]}
                    />
                  ))}
                </div>
              </FilterGroup>

              {/* فیلترهای متنی/عددی تمام ستون‌ها — P6546/گام پنجم-ب: چیدمان جمع‌وجور + بازه‌های روبروهم */}
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  setApplied({ ...filters });
                }}
              >
              <FilterGroup label="شناسه و اشخاص">
                {/* PN-028/خامساً-ف (دستور مالک) — فیلدهای متنی دوتایی: هر ردیف دو فیلد روبروهم */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="arm-listing-code">کد آگهی</Label>
                  <Input
                    id="arm-listing-code"
                    value={filters.code}
                    onChange={(e) => setF("code", e.target.value)}
                    placeholder="نمونه: ۵۹۱۱۵"
                    inputMode="numeric"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-listing-realtor">{"کارشناس"}</Label>
                  <Input
                    id="arm-listing-realtor"
                    value={filters.realtorName}
                    onChange={(e) => setF("realtorName", e.target.value)}
                    placeholder="نمونه: شهریار بابایان"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-listing-owner">مالک (نام یا موبایل)</Label>
                  <Input
                    id="arm-listing-owner"
                    value={filters.ownerName}
                    onChange={(e) => setF("ownerName", e.target.value)}
                    placeholder="نمونه: علی محمدی یا ۰۹۱۴…"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-listing-address">آدرس ملک (جست‌وجوی متنی)</Label>
                  <Input
                    id="arm-listing-address"
                    value={filters.address}
                    onChange={(e) => setF("address", e.target.value)}
                    placeholder="نمونه: خاوران یا خیابان دانش"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                </div>
              </FilterGroup>
              {/* DIR-ARM-TICK-002 (گام دوم مالک) — «آدرس ملک/منطقه» فهرست آگهی: عین منطقه‌بندی ARM + تیک چندمنطقه‌ای همزمان */}
              <FilterGroup
                label="آدرس ملک / منطقه (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)"
                hint={areaLineActive ? `${faDigits(String(areaLine.areas.length))} منطقه و ${faDigits(String(areaLine.lines.length))} محله تیک خورده — اعمال خودکار (اجتماع)` : undefined}
                action={
                  areaLineActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[10px] text-muted-foreground"
                      onClick={() => setAreaLine({ areas: [], lines: [] })}
                      aria-label="پاک کردن فیلتر مناطق و محله‌ها"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden /> پاک کردن مناطق
                    </Button>
                  ) : undefined
                }
              >
                <AreaLineFilter
                  idPrefix="arm-listing"
                  selection={areaLine}
                  onChange={setAreaLine}
                />
              </FilterGroup>
              {/* P6546/گام پنجم-ب-۲ — فیلد دوعاملی بازه‌ای روبروهم: قیمت: از … تا … */}
              <FilterGroup label="قیمت و بازهٔ فعالیت">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1.5">
                    <Label>قیمت (تومان)</Label>
                    <div className="grid grid-cols-2 gap-2">
                    <Input
                      id="arm-listing-price-from"
                      aria-label="قیمت از (تومان)"
                      value={filters.priceFrom}
                      onChange={(e) => setF("priceFrom", formatPriceInput(e.target.value))}
                      placeholder="از ۹،۰۰۰،۰۰۰،۰۰۰"
                      inputMode="numeric"
                      autoComplete="off"
                      className="font-bold text-[11px]"
                    />
                    <Input
                      id="arm-listing-price-to"
                      aria-label="قیمت تا (تومان)"
                      value={filters.priceTo}
                      onChange={(e) => setF("priceTo", formatPriceInput(e.target.value))}
                      placeholder="تا ۱۲،۰۰۰،۰۰۰،۰۰۰"
                      inputMode="numeric"
                      autoComplete="off"
                      className="font-bold text-[11px]"
                    />
                    </div>
                  </div>
                {/* بازهٔ آخرین فعالیت — روبروهم */}
                <div className="space-y-1.5">
                  <Label>آخرین فعالیت</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <JalaliDatePicker
                      value={filters.activityFrom}
                      onChange={(v) => setF("activityFrom", v)}
                      placeholder="از تاریخ"
                      id="arm-listing-activity-from"
                    />
                    <JalaliDatePicker
                      value={filters.activityTo}
                      onChange={(v) => setF("activityTo", v)}
                      placeholder="تا تاریخ"
                      id="arm-listing-activity-to"
                    />
                  </div>
                </div>
                </div>
              </FilterGroup>
                <div className="flex gap-2">
                  <Button type="submit" className="gap-2 flex-1 bg-sec-m1-500 hover:bg-sec-m1-500/90 text-sec-m1-fg">
                    <Search className="w-4 h-4" aria-hidden /> اعمال فیلتر
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFilters(EMPTY_FILTERS);
                      setApplied(EMPTY_FILTERS);
                      setSelectedStates([]);
                      setSelectedTiers([]);
                      setSelectedTrades([]);
                      setSelectedBranches([]);
                      setSelectedPropertyTypes([]);
                      setSelectedDepartments([]);
                      setAreaLine({ areas: [], lines: [] });
                    }}
                    className="gap-2"
                    aria-label="پاک کردن فیلترها"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden /> پاک کردن
                  </Button>
                </div>
              </form>
            </>
          )}
        </CardContent>
      </Card>

      {/* لیست تک‌صفحه‌ای — ده ستون عین دستور مالک */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : loadError ? (
        <Card className="border-dashed">
          <CardContent className="p-0">
            <ErrorState onRetry={() => void load()} />
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-0">
            <EmptyState
              hasFilters={Boolean(
                applied.code || applied.realtorName || applied.branch || applied.ownerName || applied.address ||
                applied.priceFrom || applied.priceTo || applied.activityFrom || applied.activityTo ||
                areaLineActive || selectedStates.length > 0 || selectedTiers.length > 0 || selectedTrades.length > 0 || selectedDepartments.length > 0
              )}
              onClearFilters={() => {
                setFilters(EMPTY_FILTERS);
                setApplied(EMPTY_FILTERS);
                setSelectedStates([]);
                setSelectedTiers([]);
                setSelectedTrades([]);
                setSelectedBranches([]);
                setSelectedPropertyTypes([]);
                setSelectedDepartments([]);
                setAreaLine({ areas: [], lines: [] });
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          {/* P6525 — قانون فهرست: عنوان فهرست وسط‌چین (الگوی فهرست معاملات) */}
          {/* PN-028/خامساً-ب (دستور مالک) — چیدمان الزامی سربرگ فهرست:
              ردیف ۱: عنوان «فهرست آگهی» وسط‌چین
              ردیف ۲: «اکسل کل فهرست» (راست) + «بارگذاری اکسل» (چپ) */}
          <CardHeader className="py-4 flex flex-col items-center gap-2">
            <CardTitle className="text-base text-center">فهرست آگهی</CardTitle>
            <div className="w-full flex items-center justify-between gap-3 flex-wrap">
              {/* PN-002 گام ۶-۲ — خروجی اکسل کل فهرست */}
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-7 text-[11px]"
                onClick={() => {
                  const p = new URLSearchParams();
                  // PN-044/فاز ۴ — خروجی اکسل هم tenant همین رندر را می‌گیرد
                  if (filters.code) p.set("code", filters.code);
                  if (filters.realtorName) p.set("realtorName", filters.realtorName);
                  if (filters.ownerName) p.set("ownerName", filters.ownerName);
                  if (filters.address) p.set("address", filters.address);
                  // DIR-EXCEL-FIX-001 — دانلود بومی مرورگر (بلیت امضاشده) — درمان شکست Blob در موبایل
                  downloadExcelByTicket("listings", p)
                    .then(() => {
                      toast({ title: "دانلود اکسل آغاز شد", description: "کل فهرست آگهی‌ها (با فیلترهای فعال) در حال دانلود است — پیشرفت را در نوار دانلود مرورگر ببینید." });
                    })
                    .catch((e) => toast({ title: "خروجی اکسل ناموفق", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" }));
                }}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden /> اکسل کل فهرست
              </Button>
              {/* PN-003 گام ۴-۲ + PN-051 — بارگذاری اکسل کل فهرست (ایمپورت در tenant همین فهرست) */}
              <ExcelImportButton entity="listings" compact onImported={() => void load()} />
            </div>
            {rows.length > 0 && (
              <Badge variant="secondary">{faNumber(rows.length)} ردیف — تک‌صفحه‌ای</Badge>
            )}
            {/* PN-049/گام ۲-الف — قانون حساب کاربری: برای کاربر غیر-مالک، فهرست به
                رکوردهای ثبت‌شده توسط خودش محدود است (مالک = همهٔ رکوردها) */}
            {userRole !== "OWNER" && (
              <Badge variant="outline" className="gap-1 text-[11px] border-amber-300 text-amber-700 bg-amber-50" title="قانون حساب کاربری PN-049 — کنترل حساب کاربر">
                نمای شخصی — فقط رکوردهای ثبت‌شده توسط شما
              </Badge>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {/* جلسهٔ ۰۳۳ (دستور مالک — ثانیاً/ت): ترتیب ستون‌ها + حذف «آخرین فعالیت» */}
                    <TableHead className="w-10">ردیف</TableHead>
                    <TableHead className="min-w-20">کد آگهی</TableHead>
                    {/* PN-087 — ستون «دپارتمان» (دستور مالک: تفکیک اطلاعات هر دپارتمان) */}
                    <TableHead className="min-w-24">دپارتمان</TableHead>
                    {/* PN-046/گام اول-۱ — فهرست ملکتون مختص داده‌های CRM + PN-047/گام اول-۲:
                        realtorName = کارشناس مسئول حل‌شده از vtiger (نه آژانس) · شعبهٔ ملکتون (۳ شعبهٔ فعال)
                        · متراژ جدید (size نمای عمومی — پوشش ۹۹٪) · تصاویر حذف (نمای عمومی تصویر ندارد) */}
                    <TableHead className="min-w-28">{"کارشناس"}</TableHead>
                    <TableHead className="min-w-24">{"شعبه"}</TableHead>
                    <TableHead className="min-w-24">نوع ملک</TableHead>
                    <TableHead className="min-w-24">دسته‌بندی</TableHead>
                    {/* PN-039 (گام ۵) — ستون «وضعیت آگهی» بعد از دسته‌بندی (دستور مالک) */}
                    <TableHead className="min-w-28">{"وضعیت آگهی"}</TableHead>
                    <TableHead className="min-w-36">مالک</TableHead>
                    {/* P6546/گام پنجم-ت-۴ — ستون قیمت با نام «قیمت» و قالب ۹،۰۰۰،۰۰۰،۰۰۰ */}
                    <TableHead className="min-w-32">قیمت</TableHead>
                    {(
                      <>
                        <TableHead className="min-w-28">قیمت هر متر</TableHead>
                        {/* PN-002 گام ۱ — ستون‌های تازه از خود ردیف فهرست ARM */}
                        <TableHead className="min-w-20">رهن / اجاره</TableHead>
                        <TableHead className="min-w-44">آدرس ملک</TableHead>
                        {/* P6546/گام یک — ستون‌های غنی‌شده از ساختار ثبت آگهی ARM + سامانهٔ عمومی */}
                        <TableHead className="min-w-20">متراژ</TableHead>
                        <TableHead className="min-w-16">اتاق</TableHead>
                        <TableHead className="min-w-16">طبقه</TableHead>
                        <TableHead className="min-w-20">ساخت</TableHead>
                        <TableHead className="min-w-16">بازدید</TableHead>
                        <TableHead className="min-w-16">لینک</TableHead>
                        {/* PN-020/گام اول-الف بند ۴ + جلسهٔ ۰۳۳ — تاریخ وضعیت، آخرین ستون فهرست */}
                        <TableHead className="min-w-24">تاریخ وضعیت</TableHead>
                      </>
                    )}
                    {/* PN-039 (گام ۳) — تاریخ دقیق ایجاد آگهی (createdAt) — برای ملکتون = تاریخ ثبت واقعی CRM (شمسی پارس‌شده) */}
                    <TableHead className="min-w-36">تاریخ ثبت</TableHead>
                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — آخرین ستون فهرست (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری: هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود.
                        DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «یادداشت» از هر دو فهرست حذف شد. */}
                    <TableHead className="w-24">اطلاعات</TableHead>
                  </TableRow>
                </TableHeader>
                {/* P6527 — رندر پنجره‌ای: تمام ردیف‌ها در یک اسکرول، فقط دیدنی‌ها در DOM */}
                <TableBodyVirtual rows={rows} rowKey={(r) => r.id}>
                  {(r, i) => {
                    // PN-020/گام اول-الف — stateKey/ستون وضعیت حذف شد؛ classify فقط در فیلتر/بینش (بالای فهرست) کار دارد
                    return (
                      <TableRow key={r.id}>
                        {/* ۱ — ردیف */}
                        <TableCell className="text-muted-foreground tabular-nums">{faNumber(i + 1)}</TableCell>
                        {/* ۲ — کد آگهی */}
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 font-extrabold tabular-nums" dir="ltr">
                            <Hash className="w-3.5 h-3.5 text-sec-m1-700" aria-hidden />
                            {faDigits(r.propertyCode)}
                          </span>
                          {showTitles && r.title && <p className="text-[11px] text-muted-foreground mt-0.5 max-w-44 truncate mx-auto">{r.title}</p>}
                        </TableCell>
                        {/* ۲-ب — PN-087: دپارتمان رکورد (چیپ رنگی — منبع رجیستری tenants.ts) */}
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
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۳ — کارشناس (DIR-M1-EXPERT-MOBILE-001 اولاً: نام + موبایل زیر نام —
                            عین الگوی ستون مالک؛ منبع: دیتابیس ملکا/ExpertRecord) */}
                        <TableCell>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Landmark className="w-3.5 h-3.5 text-sec-m1-700 shrink-0" aria-hidden />
                              {r.realtorName ?? "ثبت نشده در سامانه"}
                            </span>
                            {r.realtorName && r.realtorMobile ? (
                              <a
                                href={`tel:${r.realtorMobile}`}
                                dir="ltr"
                                className="font-mono text-[11px] text-sec-m1-700 hover:underline w-fit tabular-nums"
                                title={`تماس با کارشناس: ${faDigits(r.realtorMobile)} — از دیتابیس ملکا`}
                              >
                                {faDigits(r.realtorMobile)}
                              </a>
                            ) : null}
                          </div>
                        </TableCell>
                        {/* ۴ — تبریز: شعبهٔ کارشناس (PM) · ملکتون M7: شعبهٔ ملکتون (سه شعبهٔ فعال در سطح شهر تبریز — PN-047) */}
                        {(
                        <TableCell>
                          {r.branch && r.branch !== BRANCH_UNSET ? (
                            <Badge variant="outline" className={`gap-1 text-[11px] border-0 ${branchBadgeClass(r.branch)}`} title="شعبهٔ کارشناس — از سامانهٔ PM">
                              <Network className="w-3 h-3" aria-hidden /> {r.branch}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">{BRANCH_UNSET}</span>
                          )}
                        </TableCell>
                        )}
                        {/* ۵ — نوع ملک (P6546/گام یک — propertyTypeName از جزئیات + apu)
                            DIR-M1-PROPTYPE-001 (ثالثاً) — نمایش برچسب تجمیعی واحد (هم‌خانوادهٔ چیپ فیلتر —
                            موارد تکراری خام مانند «زمین » و «زمین» یکسان نمایش می‌گیرند) */}
                        <TableCell className="whitespace-nowrap">
                          {r.propertyTypeName ? (
                            <Badge variant="secondary" className={`gap-1 text-[10px] border-0 ${valueSoftClass(canonicalPropertyType(r.propertyTypeName) ?? r.propertyTypeName)}`}>
                              <Building2 className="w-2.5 h-2.5" aria-hidden /> {canonicalPropertyType(r.propertyTypeName) ?? r.propertyTypeName}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۶ — دسته‌بندی (نکته ۴) — PN-020/گام اول-الف: ستون «آخرین وضعیت» (status ده‌حالتهٔ ARM) به دستور مالک حذف شد؛
                            بینش توزیع وضعیت + فیلتر وضعیت بالای فهرست باقی است و دادهٔ status در API/خروجی اکسل دست‌نخورده است */}
                        <TableCell className="whitespace-nowrap">
                          {r.tradeTypeName ? (
                            <Badge variant="secondary" className={`gap-1 text-[11px] border-0 ${valueSoftClass(r.tradeTypeName)}`}>
                              <Tag className="w-3 h-3" aria-hidden /> {r.tradeTypeName}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">در نوبت تکمیل</span>
                          )}
                        </TableCell>
                        {/* ۶-ب — PN-039 (گام ۵) — وضعیت آگهی: بعد از دسته‌بندی (دستور مالک) —
                            نگاشت قانون ده‌حالتهٔ P6530؛ خارج از ده‌گانه = متن خام با Badge خنثی */}
                        <TableCell className="whitespace-nowrap" data-listing-status-cell={r.id}>
                          {r.status ? (
                            <Badge
                              variant="secondary"
                              className={`gap-1 text-[10px] border-0 ${(() => {
                                const k = classifyListingStatus(r.status);
                                return k ? listingStateBadgeClass(k) : "";
                              })()}`}
                            >
                              <History className="w-2.5 h-2.5" aria-hidden /> {listingStatusLabel(r.status)}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۷ — مالک: نام + موبایل زیر نام (نکته ۱ + نکته بسیار مهم ۴ — عین الگوی فروشنده/خریدار M3) */}
                        <TableCell className="whitespace-normal">
                          {r.ownerName ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="inline-flex items-center gap-1.5 truncate max-w-40 font-medium" title={r.ownerName}>
                                <CheckCircle2 className="w-3.5 h-3.5 text-sec-m1-700 shrink-0" aria-hidden /> {r.ownerName}
                              </span>
                              {r.ownerMobile ? (
                                <a
                                  href={`tel:${r.ownerMobile}`}
                                  dir="ltr"
                                  className="font-mono text-[11px] text-sec-m1-700 hover:underline w-fit tabular-nums"
                                  title={`تماس با مالک: ${faDigits(r.ownerMobile)}`}
                                >
                                  {faDigits(r.ownerMobile)}
                                </a>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">موبایل ثبت‌نشده</span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-sec-m1-700">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> در نوبت تکمیل از سامانه
                            </span>
                          )}
                        </TableCell>
                        {/* ۸ — قیمت (P6546/گام پنجم-ت-۴: نام «قیمت» + قالب ۹،۰۰۰،۰۰۰،۰۰۰ بدون واحد) */}
                        <TableCell className="whitespace-nowrap">
                          {typeof r.price === "number" && r.price > 0 ? (
                            <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[11px]" title={`${faAmountFull(r.price)} — تومان`}>
                              <Banknote className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faAmountFull(r.price, "")}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">ثبت نشده</span>
                          )}
                        </TableCell>
                        {/* ۸-ب — تبریز: قیمت هر متر · ملکتون: پیش‌پرداخت (پیش‌پرداخت CRM — ۰ هم دادهٔ واقعی است) */}
                        {(
                        <TableCell className="whitespace-nowrap">
                          {typeof r.pricePerMeter === "number" && r.pricePerMeter > 0 ? (
                            <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[11px]" title={`${faAmountFull(r.pricePerMeter)} — تومان هر مترمربع`}>
                              <TrendingUp className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faAmountFull(r.pricePerMeter, "")}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        )}
                        {/* ۸-ب-002 گام ۱ — تبریز: رهن / اجاره · ملکتون: اجارهٔ CRM (۰ = فروش) */}
                        {(
                        <TableCell className="whitespace-nowrap">
                          {typeof r.depositPrice === "number" && r.depositPrice > 0 ? (
                            <span className="inline-flex flex-col items-center gap-0.5 tabular-nums text-[10px]" title={`رهن: ${faAmountFull(r.depositPrice)}${typeof r.rentPrice === "number" && r.rentPrice > 0 ? ` — اجاره: ${faAmountFull(r.rentPrice)}` : ""} — تومان`}>
                              <span className="font-bold">{faAmountFull(r.depositPrice, "")}</span>
                              {typeof r.rentPrice === "number" && r.rentPrice > 0 && <span className="text-muted-foreground">اجاره {faAmountFull(r.rentPrice, "")}</span>}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">{r.isRental ? "اجاره‌ای" : "—"}</span>
                          )}
                        </TableCell>
                        )}
                        {/* ۱۰ — تبریز: آدرس ملک · ملکتون: منطقهٔ CRM */}
                        {(
                        <TableCell className="whitespace-normal">
                          <span className="inline-flex items-start gap-1 leading-relaxed">
                            <MapPin className="w-3 h-3 text-sec-m1-700 mt-0.5 shrink-0" aria-hidden />
                            <span className="text-[11px]">
                              {r.address ?? "ثبت نشده در سامانه"}
                              {/* DIR-M1-ADDRESS-FOURPART-001 (گام اول/چهارم مالک): ترکیب کامل
                                  منطقه+محله — هر بخشی که در متن آدرس منبع نیست، صادقانه
                                  از رجیستری موقعیت همان رکورد ضمیمه می‌شود (کوی/پلاک
                                  خودِ متن آدرس استخراج‌شده از جزئیات منبع است). */}
                              {r.areaName && !r.address?.includes(r.areaName) ? (
                                <span className="text-muted-foreground"> ({r.areaName}{r.lineName && !r.address?.includes(r.lineName) && r.lineName !== r.areaName ? `، ${r.lineName}` : ""})</span>
                              ) : r.lineName && !r.address?.includes(r.lineName) ? (
                                <span className="text-muted-foreground"> ({r.lineName})</span>
                              ) : null}
                            </span>
                          </span>
                        </TableCell>
                        )}
                        {/* ۱۰-ب — ملکتون M7: متراژ (فیلد size نمای عمومی CRM — پوشش ۹۹٪ · PN-047)
                            تبریز: متراژ/اتاق/طبقه/ساخت/بازدید/لینک/تاریخ وضعیت */}
                        {(
                          <>
                        {/* ۱۰-ب — متراژ */}
                        <TableCell className="whitespace-nowrap">
                          {typeof r.meterage === "number" && r.meterage > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-medium" title="مترمربع">
                              <Ruler className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faNumber(r.meterage)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۰-پ — اتاق */}
                        <TableCell className="whitespace-nowrap">
                          {typeof r.rooms === "number" && r.rooms > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-medium">
                              <BedDouble className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faNumber(r.rooms)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۰-ت — طبقه */}
                        <TableCell className="whitespace-nowrap">
                          {typeof r.floor === "number" && r.floor > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-medium">
                              <Layers className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faNumber(r.floor)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۰-ث — سال ساخت (PN-020/گام اول-الف: بدون کاما — سال با جداکنندهٔ هزارگان «۱،۴۰۳» غلط است) */}
                        <TableCell className="whitespace-nowrap">
                          {typeof r.buildYear === "number" && r.buildYear > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums text-[11px] font-medium">
                              <CalendarDays className="w-3 h-3 text-sec-m1-700 shrink-0" aria-hidden />
                              {faDigits(r.buildYear)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۱ — بازدید (PN-020/گام اول-الف: ستون‌های «تصاویر» و «انتشار» پس از این حذف شدند) */}
                        <TableCell className="text-center">
                          {typeof r.viewCount === "number" ? (
                            <span className="inline-flex items-center gap-1 tabular-nums font-medium" title="تعداد بازدید آگهی در سامانه ARM">
                              <Eye className="w-3 h-3 text-sec-m1-700" aria-hidden /> {faNumber(r.viewCount)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۲ — لینک عمومی آگهی */}
                        <TableCell className="text-center">
                          {r.publicUrl ? (
                            <a
                              href={`https://www.melketabriz.com${r.publicUrl.startsWith("/") ? "" : "/"}${r.publicUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              title="مشاهدهٔ آگهی در سامانهٔ عمومی MTB"
                              className="inline-flex items-center gap-1 text-sec-m1-700 hover:underline text-[10px]"
                            >
                              <ExternalLink className="w-3 h-3" aria-hidden /> مشاهده
                            </a>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۳ — تاریخ وضعیت (آخرین ستون — دستور جلسهٔ ۰۳۳) */}
                        <TableCell className="text-muted-foreground whitespace-nowrap text-[10px]">
                          {r.statusDate ? faDateTime(r.statusDate) : "—"}
                        </TableCell>
                          </>
                        )}
                        {/* ۱۴ — PN-039 (گام ۳) — تاریخ ثبت: دقیق‌ترین لحظهٔ ایجاد آگهی در سامانهٔ ملکا (createdAt) */}
                        <TableCell className="text-muted-foreground whitespace-nowrap text-[10px]" data-registered-at-cell={r.id}>
                          {r.createdAt ? faDateTime(r.createdAt) : "—"}
                        </TableCell>
                        {/* ۱۵ — PN-045/فاز ۳ — ستون «اطلاعات»: دکمهٔ 📋 نمایش → فایل کامل در modal
                            چسبندهٔ ماقبل آخر (RTL: بلافاصله راستِ یادداشت) · lazy fetch — فقط هنگام کلیک */}
                        <TableCell>
                          <InfoButton type="listing" code={r.propertyCode} />
                        </TableCell>
</TableRow>
                    );
                  }}
                </TableBodyVirtual>
              </Table>
            </div>
            <p className="p-3 text-xs text-muted-foreground text-center border-t">
              {faNumber(rows.length)} آگهی در یک صفحه — لیست تک‌صفحه‌ای و بی‌نهایت (بدون صفحه‌بندی)
              {stateFilterActive && ` · فیلتر وضعیت: ${selectedStates.map((k) => LISTING_STATE_BY_KEY.get(k)!.label).join(" + ")}`}
              {tierFilterActive && ` · طبقهٔ فرصت فروش: ${selectedTiers.map((k) => LISTING_TIERS.find((t) => t.key === k)!.shortLabel).join(" + ")}`}
              {selectedTrades.length > 0 && ` · دسته‌بندی: ${selectedTrades.join(" + ")}`}
              {enrichment.pending > 0 && ` · ${faNumber(enrichment.pending)} آگهی در نوبت تکمیل اطلاعات مالک و آدرس`}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}


/** P6549 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default ArmListingsPage;
