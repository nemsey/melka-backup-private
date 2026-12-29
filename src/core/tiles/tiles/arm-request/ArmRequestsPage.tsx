"use client";

/**
 * کاشی «درخواست ملک تبریز» — صفحه داخلی (P6.5-10 + P6521/M2 + P6530/گام ۲)
 * ------------------------------------------------------
 * فهرست ستون‌ها (PN-020/گام اول-ب — چهار اصلاح مالک · DIR-EXPERT-PHONE-001 ·
 * DIR-TILES-PURGE-CUST-001 — ستون «ثبت» حذف شده بود ← DIR-CUSTOMERS-TILE-001 (احیا —
 * دستور مالک ۲۰۲۶-۱۲-۲۹ · نکتهٔ بسیار مهم ۳): ستون «ثبت مشتری» با طراحی تازه بازگشت):
 *   ردیف · کد درخواست · کارشناس (نام + موبایل زیر نام — ثانیاً دستور مالک) · شعبه · متقاضی (نام + موبایل زیر نام) ·
 *   قیمت از...تا... (کاما + تومان) ·
 *   ثبت مشتری (DIR-CUSTOMERS-TILE-001 — اولین پروسهٔ اقدام: یک‌ضربه، بدون تایپ؛
 *   با ثبت، مشتری در کاشی «مشتریان» ایجاد می‌شود) ·
 *   مناطق (نکته ۲ — فقط نام مناطق؛
 *   >۳ منطقه = فایل مناطق P6526/ب) · نوع ملک · دسته‌بندی ·
 *   وضعیت (شش‌حالته) · سند · نوع ساخت · جهت · فوریت ·
 *   متراژ · اتاق · طبقه · ساخت · معاوضه · تاریخ ثبت · اطلاعات (آخرین ستون)
 *   ⚠ «یادداشت» به دستور مالک (۱۴۰۵/۰۹/۱۵) از هر دو فهرست حذف شد —
 *   دادهٔ ownerNote در API/اکسل دست‌نخورده ماند.
 *
 * فیلتر بر اساس تمام ستون‌های فهرست (بند ۲): کد · کارشناس · شعبه ·
 * متقاضی (نام/موبایل) · قیمت از/تا · مناطق · دسته‌بندی · وضعیت ·
 * بازهٔ تاریخ ثبت — همه با نرمال‌سازی ارقام فارسی/عربی/لاتین (P6525)
 *
 * بینش توزیع وضعیت شش‌حالته (بند ۳) — کلیک = فیلتر
 *
 * بخش بروزرسانی (بند ۴): زنجیرهٔ عین سامانه ARM (لایه ۱ فهرست + لایه ۲
 * غنی‌سازی متقاضی/مناطق/قیمت/دسته‌بندی برش‌به‌برش) + تاریخ و ساعت دقیق
 * آخرین بروزرسانی + ادامه از نقطهٔ قطع (گارد پوشش ۲۰٬۳۹۲ منبع — مهم ۳)
 *
 * نکتهٔ بسیار مهم ۴: ستون متقاضی عین الگوی فروشنده/خریدار M3 — نام + موبایل زیر نام
 * رنگ بخش: کهربایی روشن #F59E0B (گام صفر — sec-m2)
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBodyVirtual, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
// P6549/قانون ۰۳۵-B — کشیدن برای تازه‌سازی + حالت‌های طراحی‌شده
import { usePullToRefresh, PtrIndicator } from "@/hooks/use-pull-to-refresh";
// PN-011 خامسا-۲ — پیوند عمیق از کاشی تطبیق (M5): بار یک‌بارمصرف کد از پیش‌جست‌وجوشده
import { useAppStore } from "@/lib/client/store";
import { EmptyState, ErrorState } from "@/components/app/shared/list-states";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, RotateCcw, Search, ClipboardList, Phone, Hash, CheckCircle2, Zap, FileSpreadsheet,
  Landmark, Banknote, Tag, CalendarDays, Network, Filter, Building2, Home, Globe, UserPlus, UserRoundCheck, Sparkles,
} from "lucide-react";
import { AgentPanel } from "@/components/app/AgentPanel";
import { KpiCard, type KpiBreakdownItem, ExcelImportButton, FilterChip, FilterGroup, AreaLineFilter, type AreaLineSelection } from "@/components/app/shared";
// PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: پنجره‌ای به دادهٔ خام (modal + فایل کامل هر کد)
import { InfoButton } from "@/components/info/InfoButton";
// PN-011 ثالثاً — شعبه چندانتخابی چیپی؛ Select تک‌انتخابی حذف شد
import type { TilePageProps } from "@/core/tiles/tile-contract";
import { api, ApiClientError, downloadExcelByTicket } from "@/lib/client/api";
import { faDigits, tehranDayStartMs } from "@/lib/jalali";
import { faDateTime, faNumber, faAmountFull, formatPriceInput, parsePriceInput, compactRequestCode, isUuidRequestCode } from "@/lib/format";
// P6547/گام پنجم-ب — نظام رنگ متمایز هر مقدار + هارمونی فیلتر↔فهرست
import { valueSoftClass, valueSolidClass, branchBadgeClass, requestStateBadgeClass } from "@/lib/value-colors";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانه
import { normalizeFilterInput } from "@/lib/normalize-input";
// P6530/گام ۲ — وضعیت شش‌حالتهٔ درخواست‌ها
import {
  REQUEST_STATES,
  REQUEST_STATE_BY_KEY,
  classifyRequestStatus,
  requestStatusLabel,
  type RequestStateKey,
} from "@/lib/request-status";
// DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام سوم مالک) — فیلتر شعبه: شعب MTB + MKT (ستون شعبهٔ فهرست ادغامی هر دو را دارد)
import { LISTING_BRANCH_FILTERS, BRANCH_UNSET } from "@/lib/branches";
// PN-087 (دپارتمان‌های چهارگانه) — رجیستری دپارتمان‌ها: ستون + فیلتر «دپارتمان»
import { TENANT_KEYS, TENANT_FA, TENANT_CHIP_CLASS, TENANT_DB_VALUES, tenantFaToKey, tenantFullLabel, type TenantKey } from "@/lib/tenants";
import { AreasFileCell } from "./AreasFileCell";
import { SideFileCell, parseNameList } from "./SideFileCell";
// DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل): ستون «ثبت» و
// دیالوگ ثبت به‌طور کامل از این فهرست حذف شدند — بی کم و کاست.

// DIR-TILES-PURGE-CUST-001 — ستون «ثبت» حذف شده بود ← DIR-CUSTOMERS-TILE-001 (احیا —
// دستور مالک ۲۰۲۶-۱۲-۲۹ · نکتهٔ بسیار مهم ۳): ستون «ثبت مشتری» با طراحی تازه بازگشت —
// اولین پروسهٔ اقدام: یک‌ضربه و بدون تایپ؛ با ثبت، مشتری در کاشی «مشتریان» ایجاد می‌شود
// (ژورنال بقای زنجیره‌هش + بازپخش خوددرمان — مقاوم در برابر ریست سرور).

/** نرمال‌سازی موبایل — همان منطق سرور (۰۹ + ۱۰ رقم) برای تطبیق مجموعهٔ ثبت‌شده‌ها */
function normMobile(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.startsWith("98") && d.length === 12) return `0${d.slice(2)}`;
  if (d.startsWith("9") && d.length === 10) return `0${d}`;
  return d;
}

interface RequestRow {
  id: string;
  requestCode: string;
  /** PN-087 — برچسب فارسی دپارتمان (ستون «دپارتمان» — فهرست ادغامی پنج دپارتمان) */
  department: string | null;
  title: string | null;
  status: string | null;
  actorName: string | null;
  /** DIR-EXPERT-PHONE-001 (ثانیاً · دستور مالک) — موبایل کارشناس زیر نام او (ستون کارشناس) */
  actorMobile: string | null;
  /** P6547/گام دوم — فوریت درخواست (urgent خود ردیف فهرست ARM) */
  urgent: boolean | null;
  /** P6547/گام دوم — جدیت متقاضی (userSeriousity.name از رجیستری ARM) */
  seriousnessName: string | null;
  customerName: string | null;
  customerMobile: string | null;
  priceFrom: number | null;
  priceTo: number | null;
  /** PN-046/گام اول-۱ — بودجهٔ رهن/پیش‌پرداخت درخواست ملکتون (CRM prepayment) */
  depositBudget: number | null;
  /** PN-046/گام اول-۱ — بودجهٔ اجارهٔ درخواست ملکتون (CRM rent) */
  rentBudget: number | null;
  tradeTypeName: string | null;
  /** P6546/گام دوم — نوع ملک درخواستی + نوع ساختمان (از جزئیات ARM) */
  propertyTypeName: string | null;
  buildingTypeName: string | null;
  /** DIR-CUST-LOG-002 — «یادداشت» از فهرست حذف شد؛ فیلد API دست‌نخورده ماند */
  ownerNote: string | null;
  areaNames: string[];
  /** PN-082 (فاز ۴-۲) — شمار محله‌ها (آرایهٔ کامل lineNames از سیم حذف شد: ۶۱٫۷MB مرده) */
  lineCount: number;
  branch: string;
  enrichedAt: string | null;
  createdAt: string | null;
  updatedAt: string;
  // ===================== PN-002 گام ۲ — ستون‌های تازه از inputs خود ردیف فهرست ARM =====================
  spaceFrom: number | null;
  spaceTo: number | null;
  roomsFrom: number | null;
  roomsTo: number | null;
  floorFrom: number | null;
  floorTo: number | null;
  buildYearFrom: number | null;
  buildYearTo: number | null;
  sanadNames: string | null;
  constructTypeNames: string | null;
  sideNames: string | null;
  occasion: boolean | null;
  deposit: boolean | null;
  confirmSms: boolean | null;
  notifyMe: boolean | null;
  changeWithNames: string | null;
  armBranchTitle: string | null;
  stateName: string | null;
  cityName: string | null;
  platform: string | null;
  customerDescription: string | null;
  luxury: boolean | null;
  changeable: boolean | null;
  paymentMethodName: string | null;
  // ===================== DIR-TILES-PURGE-CUST-001 — فیلدهای تجمع ثبت حذف شدند =====================
  // (فیلدهای شمار/آخرین ثبتِ ستون «ثبت» بودند — گام اول مالک ۱۴۰۵/۱۰/۰۴؛ حذف فراکامل)
}

interface Enrichment {
  total: number;
  pending: number;
  complete: number;
}

/** توزیع شش‌حالته (گام ۲ بند ۳ — بینش) */
interface StatusCounts {
  traded: number;
  pendingTrade: number;
  lead: number;
  pendingApproval: number;
  lostToCompetitors: number;
  other: number;
  total: number;
}

/** وضعیت بروزرسانی — checkpoint لایه ۱ (بند ۴.۲) */
interface LastUpdate {
  phase: string;
  lastCompletedPage: number;
  totalPages: number;
  totalAtSource: number;
  updatedAt: string;
  completedAt: string | null;
}

interface RequestsResponse {
  rows: RequestRow[];
  total: number;
  enrichment: Enrichment;
  statusCounts?: StatusCounts;
  /** DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب) — آمار پنج KPI به تفکیک دپارتمان
   *  (کل · اطلاعات متقاضی · مناطق تکمیل‌شده · امروز · کارشناسان ثبت‌کننده) */
  departmentStats?: DepartmentRequestStatRow[];
  lastUpdate?: LastUpdate | null;
}

/** DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب · دستور مالک «تغییرات کاشی‌ها/گام دوم») —
 *  آمار کاتالوگ درخواست‌ها به تفکیک دپارتمان (پنج KPI کارت M2):
 *  کل · اطلاعات متقاضی (نام+موبایل) · مناطق تکمیل‌شده · امروز · کارشناسان ثبت‌کننده —
 *  semantic صادقانهٔ میدانی از ستون‌های واقعی رکورد (customerName/customerMobile/areaNamesJson) */
interface DepartmentRequestStatRow {
  tenantId: string;
  total: number;
  customerComplete: number;
  areasComplete: number;
  todayCount: number;
  activeActors: number;
}

const EMPTY_FILTERS = {
  code: "",
  realtorName: "",
  branch: "",
  customerName: "",
  priceFrom: "",
  priceTo: "",
  areaName: "",
  dateFrom: "",
  dateTo: "",
};

type Filters = typeof EMPTY_FILTERS;

/** دسته‌بندی درخواست‌های ملک تبریز — عین نکته ۴ دستور مالک */
const TRADE_CATEGORIES: readonly string[] = ["خرید", "پیش خرید", "رهن و اجاره", "مشارکت در ساخت"];

/** حداکثر برش‌های خودکار غنی‌سازی در هر باز شدن کاشی (هر برش = ۲۵ درخواست) */
const MAX_AUTO_SLICES = 10;
const AUTO_SLICE_ROWS = 25;

export function ArmRequestsPage({ settings, onSettingsChange: _osc, userRole, onBack: _back }: TilePageProps) {
  const { toast } = useToast();
  // PN-011 خامسا-۲ — بار کاشی از M5 (کد درخواست) یک‌بار در ساخت مقصد مصرف می‌شود؛
  // فیلتر و اعمال هر دو از همان ابتدا پر می‌شوند ⇒ اولین واکشی خودش جست‌وجو است.
  const initialDeepCode = useRef<string | null>(null);
  if (initialDeepCode.current === null) {
    const p = useAppStore.getState().consumeTileParams("arm-requests");
    initialDeepCode.current = typeof p?.code === "string" && p.code.trim() ? p.code.trim() : "";
  }
  const [filters, setFilters] = useState<Filters>(() => ({ ...EMPTY_FILTERS, code: initialDeepCode.current ?? "" }));
  const [applied, setApplied] = useState<Filters>(() => ({ ...EMPTY_FILTERS, code: initialDeepCode.current ?? "" }));
  /** وضعیت‌های انتخاب‌شدهٔ فیلتر چندانتخابی (کلیدهای canonical شش‌حالته) */
  const [selectedStates, setSelectedStates] = useState<RequestStateKey[]>([]);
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
  const [data, setData] = useState<RequestsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const autoSliceCount = useRef(0);
  const autoSliceBusy = useRef(false);
  const showTitles = settings.showTitles !== false;

  // ===================== DIR-CUSTOMERS-TILE-001 — ستون «ثبت مشتری» =====================
  /** مجموعهٔ موبایل‌های ثبت‌شده در کاشی مشتریان — برای وضعیت ستون «ثبت» هر ردیف */
  const [registeredMobiles, setRegisteredMobiles] = useState<Set<string>>(new Set());
  /** ردیفِ در حال ثبت (بازخورد دکمه) */
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const openTile = useAppStore((s) => s.openTile);

  const loadRegistered = useCallback(async () => {
    try {
      const res = await api<{ registeredMobiles: string[] }>("/api/customer-follow");
      setRegisteredMobiles(new Set(res.registeredMobiles));
    } catch {
      /* بهترین-تلاش — ستون ثبت با حالت «ثبت‌نشده» می‌ماند */
    }
  }, []);

  useEffect(() => {
    void loadRegistered();
  }, [loadRegistered]);

  /** «ثبت مشتری» — اولین پروسهٔ اقدام: یک‌ضربه، بدون تایپ؛ مشتری در کاشی «مشتریان» ایجاد می‌شود */
  const registerCustomer = useCallback(
    async (r: RequestRow) => {
      if (!r.customerMobile || r.customerMobile.replace(/\D/g, "").length < 10) {
        toast({
          title: "موبایل متقاضی ثبت نشده",
          description: "برای ساخت پروندهٔ پیگیری، موبایل مشتری لازم است — این ردیف هنوز «در نوبت تکمیل از سامانه» است.",
          variant: "destructive",
        });
        return;
      }
      setRegisteringId(r.id);
      try {
        const res = await api<{ ok: boolean; created: boolean; message: string; mobile: string }>(
          "/api/customer-follow",
          { method: "POST", body: { op: "register", requestId: r.id } },
        );
        setRegisteredMobiles((prev) => new Set(prev).add(res.mobile));
        toast({
          title: res.created ? "مشتری ثبت شد" : "این مشتری از قبل ثبت بود",
          description: res.created
            ? "پرونده در کاشی «مشتریان» ایجاد شد — پیگیری اولیه: تماس آشنایی، فردا (خودکار)."
            : res.message,
        });
      } catch (err) {
        const e = err as ApiClientError;
        toast({ title: "ثبت مشتری ناموفق", description: e.message, variant: "destructive" });
      } finally {
        setRegisteringId(null);
      }
    },
    [toast],
  );

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    // PN-044/فاز ۴ — فیلتر چند-مستأجری: داشبورد ملکتون فقط دادهٔ ملکتون می‌بیند
    // P6525 — نرمال‌سازی مرکزی
    if (applied.code) params.set("code", normalizeFilterInput(applied.code));
    if (applied.realtorName) params.set("realtorName", normalizeFilterInput(applied.realtorName));
    if (applied.branch) params.set("branch", applied.branch);
    if (applied.customerName) params.set("customerName", normalizeFilterInput(applied.customerName));
    if (applied.areaName) params.set("areaName", normalizeFilterInput(applied.areaName));
    if (applied.priceFrom) params.set("priceFrom", parsePriceInput(applied.priceFrom));
    if (applied.priceTo) params.set("priceTo", parsePriceInput(applied.priceTo));
    if (applied.dateFrom) params.set("dateFrom", applied.dateFrom);
    if (applied.dateTo) params.set("dateTo", applied.dateTo);
    // فیلترهای چندانتخابی — اعمال خودکار
    if (selectedStates.length > 0) params.set("states", selectedStates.join(","));
    for (const t of selectedTrades) params.append("tradeType", t);
    // PN-011 ثالثاً — شعبه چندانتخابی (چیپ): چند مقدار هم‌زمان
    for (const b of selectedBranches) params.append("branch", b);
    // PN-039 (گام ۶) — نوع ملک چندانتخابی (چیپ)
    for (const t of selectedPropertyTypes) params.append("propertyType", t);
    // PN-087 — دپارتمان‌های چندانتخابی (چیپ): خالی = فهرست ادغامی هر پنج دپارتمان
    for (const d of selectedDepartments) params.append("department", d);
    // DIR-MULTI-AREA-001 — مناطق/محله‌های چندانتخابی (اعمال خودکار؛ اجتماع OR سمت سرور)
    for (const a of areaLine.areas) params.append("area", a);
    for (const l of areaLine.lines) params.append("line", l);
    try {
      const res = await api<RequestsResponse>(`/api/crm/arm-catalog/requests?${params.toString()}`);
      setData(res);
      setLoadError(false);
    } catch {
      setData({ rows: [], total: 0, enrichment: { total: 0, pending: 0, complete: 0 }, lastUpdate: null });
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [applied, selectedStates, selectedTrades, selectedBranches, selectedPropertyTypes, selectedDepartments, areaLine]);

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
        { method: "POST", body: { entity: "requests", mode: "enrich", maxRows: AUTO_SLICE_ROWS } },
      );
      const e = res.enrich?.find((x) => x.entity === "requests");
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
  const toggleState = useCallback((key: RequestStateKey) => {
    setSelectedStates((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }, []);

  /** تاگل یک دسته‌بندی (اعمال خودکار) */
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

  /** DIR-TILES-PURGE-CUST-001 — applyCustLogSaved حذف شد (ستون «ثبت» منحل — گام اول مالک ۱۴۰۵/۱۰/۰۴) */

  /** PN-039 (گام ۶) — وجه نوع ملک برای چیپ‌ها: مقادیر یکتای فهرست بارخورده + انتخاب‌های جاری */
  const propertyTypeFacet = useMemo(() => {
    const set = new Set<string>(selectedPropertyTypes);
    for (const r of data?.rows ?? []) if (r.propertyTypeName) set.add(r.propertyTypeName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fa"));
  }, [data, selectedPropertyTypes]);

  /** DIR-SUPER-UPDATE-001 — گوش دادن به رویداد بخش فوق پیشرفته: پس از پایان هر
   *  اجرای برشی همین فهرست (m2)، دادهٔ صفحه بدون دخالت کاربر تازه می‌شود.
   *  منطق اجرا در SuperListUpdate بالای همین کاشی است — صفحه فقط «فهرست» است. */
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<{ list?: string }>).detail?.list === "m2") void load();
    };
    window.addEventListener("melk:super-update", handler);
    return () => window.removeEventListener("melk:super-update", handler);
  }, [load]);


  const rows = data?.rows ?? [];
  const enrichment = data?.enrichment ?? { total: 0, pending: 0, complete: 0 };
  const coveragePct = enrichment.total > 0 ? Math.round((enrichment.complete / enrichment.total) * 100) : 0;
  // DIR-TODAY-DROP-001 — «درخواست امروز» = درخواست‌های ثبت‌شده از نیمه‌شب تقویمی تهران.
  // (درخواست‌ها createdAt واقعی منبع ARM را دارند — برخلاف آگهی که لایهٔ ۱ فقط updatedAt می‌دهد؛
  // اینجا مرزِ روز است که عوض شد: پنجرهٔ غلتان ۲۴ساعته باعث «کم‌شدنِ امروز» می‌شد.)
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً): ارزش «درخواست امروز» و «کارشناسان ثبت‌کننده»
  // اکنون پس از departmentStats از «شمارش سمت سرور روی کل کاتالوگ» جمع دامنهٔ جاری
  // ساخته می‌شوند (هم‌ارز چیپ‌های همان کارت) — نه از ردیف‌های بارگذاری‌شدهٔ صفحه
  // (عدد وابسته به فیلتر/حجم صفحه — ریشهٔ اختلاف آماری سه‌گانهٔ ۲۶۱/۲۳۵/۳۲۲).
  const todayStartMs = tehranDayStartMs();
  const stateFilterActive = selectedStates.length > 0;
  const areaLineActive = areaLine.areas.length > 0 || areaLine.lines.length > 0;
  const anyFilterActive =
    stateFilterActive ||
    selectedTrades.length > 0 ||
    selectedBranches.length > 0 ||
    selectedDepartments.length > 0 ||
    areaLineActive ||
    Object.values(applied).some((v) => v !== "");
  // PN-009 مرحله D — شمارندهٔ فیلترهای فعال برای سربرگ آکاردئون موبایل (الگوی [فیلترها ۵] دستور بند ۶.۱)
  const activeFilterCount =
    selectedStates.length +
    selectedTrades.length +
    selectedBranches.length +
    selectedDepartments.length +
    areaLine.areas.length +
    areaLine.lines.length +
    Object.values(applied).filter((v) => v !== "").length;

  const setF = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  // ── DIR-M2-DEPT-STATS-001 (اولاً/ثالثا‌ب) — خرده‌آمارهای تفکیکی دپارتمان‌ها برای پنج KPI کارت M2 ──
  // (semantic صادقانهٔ میدانی از ستون‌های واقعی رکورد — عین الگوی M1 DIR-M1-DEPT-001)
  const deptStats = data?.departmentStats ?? [];
  const deptStatBy = (key: TenantKey): DepartmentRequestStatRow | null => {
    const dbv = TENANT_DB_VALUES[key];
    return deptStats.find((s) => s.tenantId === dbv) ?? null;
  };
  const scopeReqKeys: TenantKey[] = selectedDepartments.length > 0 ? selectedDepartments : [...TENANT_KEYS];
  const deptScopeRows = scopeReqKeys.map((k) => deptStatBy(k)).filter((s): s is DepartmentRequestStatRow => s !== null);
  const deptTotal = deptScopeRows.reduce((acc, s) => acc + s.total, 0);
  // DIR-ETERNAL-RESILIENCE-PROTOCOL (اولاً — یکسان‌سازی منبع آمار، عین الگوی M1):
  //   «درخواست امروز» و «کارشناسان ثبت‌کننده» از شمارش سمت سرور روی کل کاتالوگ
  //   (departmentRequestCatalogStats: todayCount/activeActors) جمع دامنهٔ جاری
  //   می‌شوند — پایدار و هم‌ارز چیپ‌های همان کارت؛ با غیبت departmentStats همان
  //   شمارش صفحه‌ای پیشین می‌ماند (سازگار عقبه).
  const todayCountServer = deptScopeRows.reduce((acc, s) => acc + s.todayCount, 0);
  const todayCount = deptStats.length > 0 ? todayCountServer : rows.filter((r) => r.createdAt && new Date(r.createdAt).getTime() >= todayStartMs).length;
  // DIR-step2-GOLDEN300 (گام صفر مالک) — کارت «کارشناسان ثبت‌کننده» از فهرست M2 حذف شد
  // (عین دستور مالک: «بینش کارشناسان ثبت‌کننده را از فهرست M2 حذف کن»). آمار پشتیبان
  // (departmentRequestCatalogStats.activeActors) در API/ایجنت مقدس است — فقط نما حذف
  // شد (قانون دادهٔ مقدس)؛ ستون «کارشناس ثبت‌کننده» خود فهرست همچنان زنده است.
  // DIR-M2-INSIGHT-SPLIT-001 (ثالثا‌ب) — دو بینش مستقل از همان departmentStats:
  //   · اطلاعات متقاضی ← customerComplete (customerName + customerMobile)
  //   · مناطق تکمیل‌شده ← areasComplete (areaNamesJson دست‌کم یک منطقه)
  const customerInfoComplete = deptScopeRows.reduce((acc, s) => acc + s.customerComplete, 0);
  const areasComplete = deptScopeRows.reduce((acc, s) => acc + s.areasComplete, 0);
  const customerInfoPct = deptTotal > 0 ? Math.round((customerInfoComplete / deptTotal) * 100) : 0;
  const areasPct = deptTotal > 0 ? Math.round((areasComplete / deptTotal) * 100) : 0;
  const deptTotalBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.total ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `شمار درخواست‌های ${TENANT_FA[k]}`,
  }));
  const deptCustomerBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => {
    const s = deptStatBy(k);
    const pct = s && s.total > 0 ? Math.round((s.customerComplete / s.total) * 100) : 0;
    return {
      label: TENANT_FA[k],
      value: `${faNumber(pct)}٪`,
      chipClass: TENANT_CHIP_CLASS[k],
      title: `اطلاعات متقاضی ${TENANT_FA[k]}: ${faNumber(s?.customerComplete ?? 0)} از ${faNumber(s?.total ?? 0)} درخواست دارای نام و موبایل متقاضی`,
    };
  });
  const deptAreasBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => {
    const s = deptStatBy(k);
    const pct = s && s.total > 0 ? Math.round((s.areasComplete / s.total) * 100) : 0;
    return {
      label: TENANT_FA[k],
      value: `${faNumber(pct)}٪`,
      chipClass: TENANT_CHIP_CLASS[k],
      title: `مناطق ${TENANT_FA[k]}: ${faNumber(s?.areasComplete ?? 0)} از ${faNumber(s?.total ?? 0)} درخواست دارای منطقهٔ منتخب`,
    };
  });
  const deptTodayBreakdown: KpiBreakdownItem[] = TENANT_KEYS.map((k) => ({
    label: TENANT_FA[k],
    value: faNumber(deptStatBy(k)?.todayCount ?? 0),
    chipClass: TENANT_CHIP_CLASS[k],
    title: `درخواست امروز ${TENANT_FA[k]} — شمارش از نیمه‌شب تهران`,
  }));

  // DIR-M2-INSIGHT-DEL-001 (ثالثاً · دستور مالک) — بینش‌های حذف‌شده:
  //  · بینش ۱۰ کارشناس پردرخواست (تجمع زندهٔ فهرست — جدولش حذف شد)
  //  · بینش ۱۰ قطب درخواست در مناطق تبریز (تجمیع زنده از مناطق — جدولش حذف شد)
  // داده/ایجنت/اکسل مقدس و ماندگارند (قانون دادهٔ مقدس) — فقط نما حذف شد.

  /** نمایش بازهٔ قیمت متقاضی — PN-009 مرحله D (بند ۹ دستور): دوخطی «از X» / «تا Y» — نه تک‌خط با خط تیره/اسلش */
  const priceRange = (r: RequestRow): { from: string | null; to: string | null } => ({
    from: r.priceFrom !== null ? faAmountFull(r.priceFrom, "") : null,
    to: r.priceTo !== null ? faAmountFull(r.priceTo, "") : null,
  });
  const hasPriceRange = (r: RequestRow): boolean => r.priceFrom !== null || r.priceTo !== null;
  const priceRangeTooltip = (r: RequestRow): string => {
    if (r.priceFrom !== null && r.priceTo !== null) return `از ${faAmountFull(r.priceFrom, "")} تا ${faAmountFull(r.priceTo, "")} — تومان`;
    if (r.priceFrom !== null) return `از ${faAmountFull(r.priceFrom, "")} — تومان`;
    return `تا ${faAmountFull(r.priceTo!, "")} — تومان`;
  };

  // قانون ۰۳۵-B/ج-۸ — کشیدن برای تازه‌سازی
  const { ptrRef, refreshing: ptrSpinning } = usePullToRefresh(() => void load());

  return (
    <div data-negin="marjan-daryayi" className="space-y-6">
      {/* نگین (PN-024) — میلهٔ گوهر marjan-daryayi */}
      <div className="negin-bar" aria-hidden />
      <PtrIndicator innerRef={ptrRef} spinning={ptrSpinning} />
      {/* ایجنت هوشمند یادگیرندهٔ مولتی‌بینش */}
      <AgentPanel tileId="arm-requests" />

      {/* شاخص‌ها — رنگ بخش M2 (کهربایی روشن)
          · DIR-M2-DEPT-STATS-001 (اولاً): آمار به تفکیک دپارتمان‌ها (چیپ‌های چهارگانه)
          · DIR-M2-INSIGHT-SPLIT-001 (ثالثا‌ب): بینش «اطلاعات متقاضی و مناطق تکمیل‌شده»
            به دو بینش مستقل تبدیل شد: «اطلاعات متقاضی» + «مناطق تکمیل‌شده»
            → چهار KPI کارت: کل · اطلاعات متقاضی · مناطق تکمیل‌شده · امروز
          · DIR-SETTINGS-INSIGHTS-001 (ثالثاً + رابعاً): برچسب «کل درخواست ها» + صیقل فراژرف زیبایی نوشتاری و ظاهری
          · DIR-step2-GOLDEN300 (گام صفر مالک): کارت «کارشناسان ثبت‌کننده» حذف شد */}
      {/* DIR-M2-INSIGHT-DEL-001 (ثالثاً · دستور مالک): بینش «توزیع وضعیت درخواست‌ها
          (نظام شش‌حالته)» حذف شد. دادهٔ status در API/اکسل/فیلتر وضعیت (بالای فهرست)
          دست‌نخورده ماند — فقط نما حذف شد (قانون دادهٔ مقدس). */}

      {/* DIR-M2-DEPT-STATS-001 — خرده‌آمارهای تفکیکی برای کارت‌های KPI (هر پنج دپارتمان) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4" id="m2-kpi-section">
        <KpiCard
          label={"کل درخواست ها"}
          value={loading ? undefined : faNumber(data?.total ?? 0)}
          sub={loading ? undefined : "همهٔ دپارتمان‌ها — MTB · KSH · RLM · AZM · MKT"}
          icon={ClipboardList}
          iconWrapperClassName="bg-sec-m2-50"
          iconColorClassName="text-sec-m2-700"
          breakdown={loading ? undefined : deptTotalBreakdown}
        />
        {/* DIR-M2-INSIGHT-SPLIT-001 (ثالثا‌ب) — بینش «اطلاعات متقاضی» (نام + موبایل) */}
        <KpiCard
          label={"اطلاعات متقاضی"}
          value={loading ? undefined : `${faNumber(customerInfoPct)}٪`}
          sub={loading ? undefined : `نام و موبایل متقاضی ثبت‌شده در ${faNumber(customerInfoComplete)} از ${faNumber(deptTotal)} درخواست`}
          icon={Phone}
          iconWrapperClassName="bg-sec-m2-50"
          iconColorClassName="text-sec-m2-700"
          breakdown={loading ? undefined : deptCustomerBreakdown}
        />
        {/* DIR-M2-INSIGHT-SPLIT-001 (ثالثا‌ب) — بینش «مناطق تکمیل‌شده» (areaNames منتخب) */}
        <KpiCard
          label={"مناطق تکمیل‌شده"}
          value={loading ? undefined : `${faNumber(areasPct)}٪`}
          sub={loading ? undefined : `مناطق منتخب ثبت‌شده در ${faNumber(areasComplete)} از ${faNumber(deptTotal)} درخواست`}
          icon={Globe}
          iconWrapperClassName="bg-sec-m2-50"
          iconColorClassName="text-sec-m2-700"
          breakdown={loading ? undefined : deptAreasBreakdown}
        />
        <KpiCard
          label="درخواست امروز"
          value={loading ? undefined : faNumber(todayCount)}
          sub={loading ? undefined : "شمارش از نیمه‌شب امروز — تقویم تهران"}
          icon={CalendarDays}
          iconWrapperClassName="bg-sec-m2-50"
          iconColorClassName="text-sec-m2-700"
          breakdown={loading ? undefined : deptTodayBreakdown}
        />
      </div>

      {/* DIR-M2-INSIGHT-DEL-001 (ثالثاً · دستور مالک «تغییرات کاشی‌ها/گام دوم») —
          بینش/جدول‌های حذف‌شده:
          · بینش توزیع وضعیت درخواست‌ها (نظام شش‌حالته — کارت بالای فهرست)
          · جدول ۱۰ کارشناس در درخواست ملک تبریز
          · جدول ۱۰ قطب‌های درخواست در مناطق تبریز
          · جدول پوشش اطلاعات فهرست (کامپوننت پوشش)
          داده‌های status/فیلتر وضعیت/اکسل دست‌نخورده ماندند — فقط نما حذف شد (قانون دادهٔ مقدس). */}

      {/* DIR-SUPER-UPDATE-001 (گام دوم — ادغام): بخش بروزرسانی درخواست‌ها به «بخش
          فوق پیشرفته» بالای همین کاشی (اولین بخش) منتقل شد؛ اینجا فقط نشانگر زندهٔ
          تکمیل خودکار برش‌های همین صفحه می‌ماند (غنی‌سازی خودکار ماندگار صفحه) */}
      {enriching && (
        <div className="flex items-center gap-1.5 rounded-lg border border-sec-m2-200 bg-sec-m2-50 px-3 py-2 text-xs text-sec-m2-700" role="status" data-testid="m2-auto-enrich-indicator">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />
          در حال تکمیل خودکار اطلاعات ({faNumber(enrichment.complete)} / {faNumber(enrichment.total)} — {faNumber(coveragePct)}٪) — بروزرسانی فهرست از بخش فوق پیشرفته بالای کاشی
        </div>
      )}

      {/* فیلترها — تمام ستون‌های فهرست (گام ۲ بند ۲) */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-bold w-full"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
          >
            <Filter className="w-4 h-4 text-sec-m2-700" aria-hidden />
            فیلتر فهرست درخواست
            {anyFilterActive && <Badge variant="secondary" className="gap-1">فیلترها ({faNumber(activeFilterCount)})</Badge>}
            <span className="text-muted-foreground text-xs me-auto">{filtersOpen ? "بستن" : "باز کردن"}</span>
          </button>

          {filtersOpen && (
            <>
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
                <div className="flex flex-wrap gap-1.5" id="arm-request-departments-filter">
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
                      title={`درخواست‌های دپارتمان ${TENANT_FA[d]}`}
                      softClass={TENANT_CHIP_CLASS[d]}
                      solidClass={TENANT_CHIP_CLASS[d]}
                    />
                  ))}
                </div>
              </FilterGroup>
              {/* PN-009 مرحله D — گروه‌بندی منطقی فیلترها (قانون ۶.۱): وضعیت → دسته‌بندی → شناسه و اشخاص → قیمت و بازه
                  PN-046/گام اول-۱ — شش‌حالتهٔ ARM مختص تبریز؛ برای ملکتون پنهان */}
              {(
              <FilterGroup
                label="وضعیت درخواست (چندانتخابی — شش‌حالته)"
                hint={stateFilterActive ? `${faNumber(selectedStates.length)} حالت انتخاب شده — ${faNumber(rows.length)} درخواست مطابق` : undefined}
                action={
                  stateFilterActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[10px] text-muted-foreground"
                      onClick={() => setSelectedStates([])}
                      aria-label="پاک کردن فیلتر وضعیت"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden /> پاک کردن وضعیت
                    </Button>
                  ) : undefined
                }
              >
                <div className="flex flex-wrap gap-1.5" id="arm-request-states-filter">
                  {REQUEST_STATES.map((s) => (
                    <FilterChip
                      key={s.key}
                      label={s.label}
                      active={selectedStates.includes(s.key)}
                      onToggle={() => toggleState(s.key)}
                      title={s.hint}
                      softClass={requestStateBadgeClass(s.key)}
                      solidClass={requestStateBadgeClass(s.key)}
                    />
                  ))}
                </div>
              </FilterGroup>
              )}

              {/* دسته‌بندی — چندانتخابی (نکته ۴) */}
              <FilterGroup
                label="دسته‌بندی درخواست (چندانتخابی)"
                hint={selectedTrades.length > 0 ? `${faNumber(selectedTrades.length)} دسته انتخاب شده` : undefined}
              >
                <div className="flex flex-wrap gap-1.5" id="arm-request-trades-filter">
                  {/* P6547/گام پنجم-ب — رنگ متمایز هر دسته از رجیستری (خرید=سبز روشن، پیش خرید=آبی، رهن و اجاره=بنفش، مشارکت=کهربایی) */}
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
                <div className="flex flex-wrap gap-1.5" id="arm-request-property-types-filter">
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
                label="شعبهٔ ثبت‌کننده (چندانتخابی)"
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
                <div className="flex flex-wrap gap-1.5" id="arm-request-branches-filter">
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
                    title="درخواست‌های بدون شعبهٔ مشخص"
                    softClass={branchBadgeClass(BRANCH_UNSET)}
                    solidClass={valueSolidClass(BRANCH_UNSET)}
                  />
                </div>
              </FilterGroup>
              )}

              {/* فیلترهای متنی/عددی تمام ستون‌ها — P6546/گام پنجم-ب: چیدمان جمع‌وجور + بازه‌های روبروهم */}
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  setApplied({ ...filters });
                }}
              >
              <FilterGroup label="شناسه، اشخاص و مناطق">
                {/* PN-028/خامساً-ف (دستور مالک) — فیلدهای متنی دوتایی: هر ردیف دو فیلد روبروهم */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="arm-request-code">کد درخواست</Label>
                  <Input
                    id="arm-request-code"
                    value={filters.code}
                    onChange={(e) => setF("code", e.target.value)}
                    placeholder="نمونه: ۹۹۸۸۷۷"
                    inputMode="numeric"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-request-realtor">کارشناس</Label>
                  <Input
                    id="arm-request-realtor"
                    value={filters.realtorName}
                    onChange={(e) => setF("realtorName", e.target.value)}
                    placeholder="نمونه: شهریار بابایان"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-request-customer">متقاضی (نام یا موبایل)</Label>
                  <Input
                    id="arm-request-customer"
                    value={filters.customerName}
                    onChange={(e) => setF("customerName", e.target.value)}
                    placeholder="نمونه: رضا محمدی یا ۰۹۱۴…"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="arm-request-area">مناطق (جست‌وجوی متنی آزاد)</Label>
                  <Input
                    id="arm-request-area"
                    value={filters.areaName}
                    onChange={(e) => setF("areaName", e.target.value)}
                    placeholder="نمونه: خاوران (بخشی از نام منطقه)"
                    autoComplete="off"
                    className="font-bold"
                  />
                </div>
                </div>
              </FilterGroup>
              {/* DIR-ARM-TICK-002 (گام دوم مالک) — «مناطق» فهرست درخواست: عین منطقه‌بندی ARM + تیک چندمنطقه‌ای همزمان */}
              <FilterGroup
                label="مناطق (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)"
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
                  idPrefix="arm-request"
                  selection={areaLine}
                  onChange={setAreaLine}
                />
              </FilterGroup>
              {/* P6546/گام پنجم-ب-۲ — فیلد دوعاملی بازه‌ای روبروهم: قیمت: از … تا … */}
              <FilterGroup label="قیمت و بازهٔ ثبت">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <Label>قیمت (تومان)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      id="arm-request-price-from"
                      aria-label="قیمت از (تومان)"
                      value={filters.priceFrom}
                      onChange={(e) => setF("priceFrom", formatPriceInput(e.target.value))}
                      placeholder="از ۹،۰۰۰،۰۰۰،۰۰۰"
                      inputMode="numeric"
                      autoComplete="off"
                      className="font-bold text-[11px]"
                    />
                    <Input
                      id="arm-request-price-to"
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
                {/* بازهٔ تاریخ ثبت — روبروهم */}
                <div className="space-y-1.5">
                  <Label>تاریخ ثبت</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <JalaliDatePicker
                      value={filters.dateFrom}
                      onChange={(v) => setF("dateFrom", v)}
                      placeholder="از تاریخ"
                      id="arm-request-date-from"
                    />
                    <JalaliDatePicker
                      value={filters.dateTo}
                      onChange={(v) => setF("dateTo", v)}
                      placeholder="تا تاریخ"
                      id="arm-request-date-to"
                    />
                  </div>
                </div>
                </div>
              </FilterGroup>
                <div className="flex gap-2">
                  <Button type="submit" className="gap-2 flex-1 bg-sec-m2-500 hover:bg-sec-m2-500/90 text-sec-m2-fg">
                    <Search className="w-4 h-4" aria-hidden /> اعمال فیلتر
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFilters(EMPTY_FILTERS);
                      setApplied(EMPTY_FILTERS);
                      setSelectedStates([]);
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
                applied.code || applied.realtorName || applied.branch || applied.customerName ||
                applied.areaName || applied.priceFrom || applied.priceTo || applied.dateFrom || applied.dateTo ||
                areaLineActive || selectedStates.length > 0 || selectedTrades.length > 0
              )}
              onClearFilters={() => {
                setFilters(EMPTY_FILTERS);
                setApplied(EMPTY_FILTERS);
                setSelectedStates([]);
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
          {/* PN-028/خامساً-ب (دستور مالک) — چیدمان الزامی سربرگ فهرست:
              ردیف ۱: عنوان «فهرست درخواست» وسط‌چین
              ردیف ۲: «اکسل کل فهرست» (راست) + «بارگذاری اکسل» (چپ) */}
          <CardHeader className="py-4 flex flex-col items-center gap-2">
            <CardTitle className="text-base text-center">فهرست درخواست</CardTitle>
            <div className="w-full flex items-center justify-between gap-3 flex-wrap">
              {/* PN-002 گام ۶-۲ — خروجی اکسل کل فهرست */}
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-7 text-[11px]"
                onClick={() => {
                  const p = new URLSearchParams();
                  // PN-044/فاز ۴ — خروجی اکسل هم tenant همین رندر را می‌گیرد
                  if (applied.code) p.set("code", applied.code);
                  if (applied.realtorName) p.set("realtorName", applied.realtorName);
                  if (applied.customerName) p.set("customerName", applied.customerName);
                  if (applied.areaName) p.set("areaName", applied.areaName);
                  // DIR-EXCEL-FIX-001 — دانلود بومی مرورگر (بلیت امضاشده) — درمان شکست Blob در موبایل
                  downloadExcelByTicket("requests", p)
                    .then(() => {
                      toast({ title: "دانلود اکسل آغاز شد", description: "کل فهرست درخواست‌ها (با فیلترهای فعال) در حال دانلود است — پیشرفت را در نوار دانلود مرورگر ببینید." });
                    })
                    .catch((e) => toast({ title: "خروجی اکسل ناموفق", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" }));
                }}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden /> اکسل کل فهرست
              </Button>
              {/* PN-003 گام ۴-۲ — بارگذاری اکسل کل فهرست (ایمپورت) */}
              <ExcelImportButton entity="requests" compact onImported={() => void load()} />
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
                    <TableHead className="w-10">ردیف</TableHead>
                    <TableHead className="min-w-20">کد درخواست</TableHead>
                    {/* PN-087 — ستون «دپارتمان» (دستور مالک: تفکیک اطلاعات هر دپارتمان) */}
                    <TableHead className="min-w-24">دپارتمان</TableHead>
                    {/* PN-046/گام اول-۱ + PN-047/گام اول-۲ — ملکتون: عنوان درخواست + کارشناس مسئول حل‌شده + شعبهٔ ملکتون */}
                    
                    <TableHead className="min-w-28">{"کارشناس"}</TableHead>
                    {(
                      <TableHead className="min-w-24">شعبه</TableHead>
                    )}
                    <TableHead className="min-w-36">متقاضی</TableHead>
                    {/* P6546/گام پنجم-ت-۴ — ستون قیمت و قالب از/تا · ملکتون: بودجه خرید */}
                    <TableHead className="min-w-40">{"قیمت"}</TableHead>
                    {/* DIR-CUSTOMERS-TILE-001 (احیا — نکتهٔ بسیار مهم ۱ و ۳): ستون «ثبت مشتری» —
                        اولین پروسهٔ اقدام؛ با ثبت، مشتری در کاشی «مشتریان» ایجاد می‌شود */}
                    <TableHead className="min-w-32">ثبت مشتری</TableHead>
                    {/* PN-046/گام اول-۱ — ملکتون: بودجهٔ رهن و اجاره (هر دو از دادهٔ واقعی CRM پُر) */}
                    
                    <TableHead className="min-w-36">مناطق</TableHead>
                    {/* P6546/گام دوم — ستون‌های غنی‌شده از ساختار ثبت درخواست ARM */}
                    <TableHead className="min-w-24">نوع ملک</TableHead>
                    {/* PN-039 (گام ۷) — ستون «نوع ساختمان» به دستور مالک حذف شد (داده در API/اکسل دست‌نخورده) */}
                    <TableHead className="min-w-24">دسته‌بندی</TableHead>
                    <TableHead className="min-w-28">{"وضعیت"}</TableHead>
                    {(
                      <>
                    {/* P6547/گام دوم — ستون سند/نوع ساخت/جهت (PN-028/خامساً-پ — دستور مالک:
                        سند، نوع ساخت و جهت بی‌درنگ پس از وضعیت و پیش از فوریت) */}
                    <TableHead className="min-w-28">سند</TableHead>
                    <TableHead className="min-w-24">نوع ساخت</TableHead>
                    <TableHead className="min-w-28">جهت</TableHead>
                    {/* P6547/گام دوم — ستون فوریت (urgent خود ردیف فهرست ARM — PN-020/گام اول-ب: رنگی) */}
                    <TableHead className="min-w-20">فوریت</TableHead>
                    {/* PN-002 گام ۲ — ستون‌های تازه از inputs خود ردیف فهرست ARM */}
                    <TableHead className="min-w-24">متراژ</TableHead>
                    <TableHead className="min-w-20">اتاق</TableHead>
                    <TableHead className="min-w-20">طبقه</TableHead>
                    <TableHead className="min-w-24">ساخت</TableHead>
                    <TableHead className="min-w-24">معاوضه</TableHead>
                      </>
                    )}
                    {/* PN-020/گام اول-ب (بند ۴) — تاریخ ثبت، آخرین ستونِ داده‌ای فهرست است */}
                    <TableHead className="min-w-28">تاریخ ثبت</TableHead>
                    {/* PN-045/فاز ۳ (شورا-ن۰۸۹) — ستون «اطلاعات»: نمایش فایل کامل دادهٔ هر کد
                        (سند رسمی + دادهٔ خام + متادیتا) — آخرین ستون (غیرچسبنده — PN-047)
                        ⚠ قانون ساختاری: هر ستون جدید در آینده باید «قبل از» ستون اطلاعات افزوده شود.
                        DIR-CUST-LOG-002 (دستور مالک ۱۴۰۵/۰۹/۱۵): ستون «ثبت» به ستون عادی مابین
                        «قیمت» و «مناطق» منتقل شد؛ ستون «یادداشت» از فهرست حذف شد. */}
                    <TableHead className="w-24">اطلاعات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBodyVirtual rows={rows} rowKey={(r) => r.id}>
                  {(r, i) => {
                    const stateKey = classifyRequestStatus(r.status);
                    return (
                      <TableRow key={r.id}>
                        {/* ۱ — ردیف */}
                        <TableCell className="text-muted-foreground tabular-nums">{faNumber(i + 1)}</TableCell>
                        {/* ۲ — کد درخواست — DIR-MKT-EXPAND-002 · گام اول: کدهای UUID-پایهٔ
                            دپارتمانی (آذرملک) فشرده و خوانا نمایش می‌یابند (AZM-4ff95080)؛
                            کد کامل عین منبع همیشه در تولتیپ سلول دیده می‌شود (فیلتر کد نیز
                            با جستجوی همان هشت‌هگز، ردیف را پیدا می‌کند — عین منبع است).
                            DIR-REQ-CODE-OWNER-2026-12-26 (گام اول): برچسب تولتیپ دیگر
                            هاردکد «سامانهٔ AZM» نیست — نام کامل دپارتمان خودِ ردیف. */}
                        <TableCell>
                          <span
                            className="inline-flex items-center gap-1.5 font-extrabold tabular-nums"
                            dir="ltr"
                            title={
                              isUuidRequestCode(r.requestCode)
                                ? `${r.requestCode} — کد کامل درخواست در سامانهٔ منبع (سامانهٔ ${r.department ?? "دپارتمان"} برای درخواست‌ها کد عددی ندارد؛ شناسهٔ یگانهٔ منبع همین است)`
                                : undefined
                            }
                          >
                            <Hash className="w-3.5 h-3.5 text-sec-m2-700" aria-hidden />
                            {isUuidRequestCode(r.requestCode) ? compactRequestCode(r.requestCode) : faDigits(r.requestCode)}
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
                        {/* PN-046/گام اول-۱ — ملکتون: عنوان درخواست (potentialName خود CRM) */}
                        
                        {/* ۳ — کارشناس — DIR-EXPERT-PHONE-001: شمارهٔ کارشناس زیر نام او (عین الگوی ستون متقاضی) */}
                        <TableCell>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Landmark className="w-3.5 h-3.5 text-sec-m2-700 shrink-0" aria-hidden />
                              {r.actorName ?? "ثبت نشده در سامانه"}
                            </span>
                            {r.actorName && r.actorMobile ? (
                              <a
                                href={`tel:${r.actorMobile}`}
                                dir="ltr"
                                className="font-mono text-[11px] text-sec-m2-700 hover:underline w-fit tabular-nums"
                                title={`تماس با کارشناس: ${faDigits(r.actorMobile)}`}
                              >
                                {faDigits(r.actorMobile)}
                              </a>
                            ) : r.actorName ? (
                              <span className="text-[10px] text-muted-foreground">موبایل ثبت‌نشده</span>
                            ) : null}
                          </div>
                        </TableCell>
                        {/* ۴ — تبریز: شعبهٔ کارشناس (PM) · ملکتون M8: شعبهٔ ملکتون (سه شعبهٔ سطح تبریز — PN-047) */}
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
                        {/* ۵ — متقاضی: نام + موبایل زیر نام (نکته ۱ + مهم ۴ — عین الگوی M3) */}
                        <TableCell className="whitespace-normal">
                          {r.customerName ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="inline-flex items-center gap-1.5 truncate max-w-40 font-medium" title={r.customerName}>
                                <CheckCircle2 className="w-3.5 h-3.5 text-sec-m2-700 shrink-0" aria-hidden /> {r.customerName}
                              </span>
                              {r.customerMobile ? (
                                <a
                                  href={`tel:${r.customerMobile}`}
                                  dir="ltr"
                                  className="font-mono text-[11px] text-sec-m2-700 hover:underline w-fit tabular-nums"
                                  title={`تماس با متقاضی: ${faDigits(r.customerMobile)}`}
                                >
                                  {faDigits(r.customerMobile)}
                                </a>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">موبایل ثبت‌نشده</span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-sec-m2-700">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> در نوبت تکمیل از سامانه
                            </span>
                          )}
                        </TableCell>
                        {/* ۶ — قیمت — PN-009 مرحله D (بند ۹ دستور): نمایش دوخطی «از X» / «تا Y» */}
                        <TableCell>
                          {hasPriceRange(r) ? (
                            (() => { const pr = priceRange(r); return (
                            <span className="inline-flex flex-col items-start leading-tight font-bold tabular-nums text-[11px]" title={priceRangeTooltip(r)}>
                              {pr.from !== null && <span>از {pr.from}</span>}
                              {pr.to !== null && <span>تا {pr.to}</span>}
                            </span>
                            ); })()
                          ) : (
                            <span className="text-muted-foreground text-[10px]">در نوبت تکمیل</span>
                          )}
                        </TableCell>
                        {/* DIR-CUSTOMERS-TILE-001 (احیا — نکتهٔ بسیار مهم ۱ و ۳): سلول ستون «ثبت مشتری» —
                            یک‌ضربه و بدون تایپ: ثبت ← مشتری در کاشی مشتریان؛ ثبت‌شده ← پرش مستقیم به پیگیری همان مشتری */}
                        <TableCell className="whitespace-nowrap">
                          {!r.customerMobile || r.customerMobile.replace(/\D/g, "").length < 10 ? (
                            <span className="text-[10px] text-muted-foreground" title="موبایل متقاضی هنوز از سامانه نرسیده — در نوبت تکمیل">
                              موبایل ندارد
                            </span>
                          ) : registeredMobiles.has(normMobile(r.customerMobile)) ? (
                            <div className="flex flex-col items-center gap-1">
                              <Badge className="gap-1 text-[9px] bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300" title="پروندهٔ پیگیری این مشتری در کاشی «مشتریان» فعال است">
                                <UserRoundCheck className="w-3 h-3" aria-hidden /> در پیگیری
                              </Badge>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 gap-1 text-[10px]"
                                onClick={() => openTile("customers", null, { mobile: normMobile(r.customerMobile!) })}
                                title="رفتن به کاشی مشتریان — ثبت اقدام/نتیجه برای همین مشتری"
                              >
                                <Sparkles className="w-3 h-3" aria-hidden /> ثبت اقدام
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              className="h-8 gap-1 text-[10px] bg-gradient-to-l from-teal-600 to-cyan-500 text-white hover:from-teal-700 hover:to-cyan-600"
                              disabled={registeringId === r.id}
                              onClick={() => void registerCustomer(r)}
                              title="اولین پروسهٔ اقدام — با یک ضربه، پروندهٔ پیگیری این مشتری در کاشی «مشتریان» ساخته می‌شود"
                            >
                              {registeringId === r.id ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : <UserPlus className="w-3 h-3" aria-hidden />}
                              ثبت مشتری
                            </Button>
                          )}
                        </TableCell>
                        {/* PN-046/گام اول-۱ — ملکتون: بودجهٔ رهن/اجاره از CRM (هر دو از دادهٔ واقعی پُر) */}
                        
                        {/* ۷ — مناطق (نکته ۲: فقط نام مناطق؛ >۳ = فایل مناطق P6526/ب) */}
                        <TableCell className="whitespace-normal">
                          <AreasFileCell requestCode={r.requestCode} areaNames={r.areaNames} />
                        </TableCell>
                        {/* ۷-ب — نوع ملک درخواستی (P6546/گام دوم — از جزئیات ARM) */}
                        {/* PN-011 ثانیاً — رنگ از رجیستری (قانون ۱۲): هر مقدار نوع ملک رنگ یکتای خود را دارد */}
                        <TableCell className="whitespace-nowrap">
                          {r.propertyTypeName ? (
                            <Badge variant="secondary" className={`gap-1 text-[10px] border-0 ${valueSoftClass(r.propertyTypeName)}`}>
                              <Building2 className="w-2.5 h-2.5" aria-hidden /> {r.propertyTypeName}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* PN-039 (گام ۷) — سلول «نوع ساختمان» به دستور مالک حذف شد */}
                        {/* ۸ — دسته‌بندی (نکته ۴) */}
                        <TableCell className="whitespace-nowrap">
                          {r.tradeTypeName ? (
                            <Badge variant="secondary" className={`gap-1 text-[11px] border-0 ${valueSoftClass(r.tradeTypeName)}`}>
                              <Tag className="w-3 h-3" aria-hidden /> {r.tradeTypeName}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">در نوبت تکمیل</span>
                          )}
                        </TableCell>
                        {/* ۹ — وضعیت (شش‌حالته) · ملکتون: وضعیت خام CRM خودش (PN-046/گام اول-۱) */}
                        {(
                        <TableCell>
                          {r.status ? (
                            <Badge variant="secondary" className={`text-[11px] border ${requestStateBadgeClass(stateKey)}`} title={REQUEST_STATE_BY_KEY.get(stateKey)?.hint}>
                              {requestStatusLabel(r.status)}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        )}
                        {/* ۱۰ تا معاوضه — ستون‌های تبریز (PN-046: ملکتون معادل CRM ندارد) */}
                        {(
                          <>{/* ۱۰ — سند (جلسهٔ ۰۳۳ / ثانیاً-الف: رنگی — هر سند رنگ یکتای خود از رجیستری: شش‌دانگ/در دست اقدام/قراردادی/قولنامه) */}
                        <TableCell className="whitespace-normal max-w-32">
                          {r.sanadNames ? (
                            <span className="inline-flex flex-wrap items-center justify-center gap-1 leading-relaxed">
                              {parseNameList(r.sanadNames).map((name, idx) => (
                                <Badge key={`${name}-${idx}`} variant="secondary" className={`gap-1 text-[10px] border-0 ${valueSoftClass(name)}`} title={`نوع سند درخواستی: ${name} — عین فرم ثبت ARM`}>
                                  {name}
                                </Badge>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۱ — نوع ساخت (PN-020/گام اول-ب: رنگی — هر مقدار نشان رنگی یکتا از رجیستری: شخصی/مجتمع/برج) */}
                        <TableCell className="whitespace-normal max-w-28">
                          {r.constructTypeNames ? (
                            <span className="inline-flex flex-wrap items-center justify-center gap-1 leading-relaxed">
                              {parseNameList(r.constructTypeNames).map((name, idx) => (
                                <Badge key={`${name}-${idx}`} variant="secondary" className={`gap-1 text-[10px] border-0 ${valueSoftClass(name)}`} title={`نوع ساخت: ${name} — عین فرم ثبت ARM`}>
                                  {name}
                                </Badge>
                              ))}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۲ — جهت (PN-020/گام اول-ب: رنگی + فایل‌گونه برای موارد زیاد — عین الگوی فایل مناطق) */}
                        <TableCell className="whitespace-normal max-w-32">
                          <SideFileCell requestCode={r.requestCode} sideNames={r.sideNames} />
                        </TableCell>
                        {/* P6547/گام دوم — فوریت + جدیت (PN-020/گام اول-ب: هر دو حالت رنگی از رجیستری — فوری=نارنجی · عادی=خاکستری) */}
                        <TableCell className="whitespace-nowrap">
                          <div className="flex flex-col items-center gap-0.5">
                            {r.urgent ? (
                              <Badge variant="secondary" className={`gap-0.5 text-[10px] border-0 ${valueSoftClass("فوری")}`} title="درخواست فوری (urgent در سامانه ARM)">
                                <Zap className="w-2.5 h-2.5" aria-hidden /> فوری
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className={`text-[10px] border-0 ${valueSoftClass("عادی")}`} title="درخواست عادی — غیرفوری (urgent در سامانه ARM)">
                                عادی
                              </Badge>
                            )}
                            {r.seriousnessName ? (
                              <span className="text-[9px] text-muted-foreground" title="جدیت متقاضی از رجیستری ARM">جدیت: {r.seriousnessName}</span>
                            ) : null}
                          </div>
                        </TableCell>
                        {/* PN-002 گام ۲ — ستون‌های تازه از inputs خود ردیف فهرست ARM */}
                        {/* ۱۴ — متراژ (از/تا) */}
                        <TableCell className="whitespace-nowrap text-[10px]">
                          {r.spaceFrom !== null || r.spaceTo !== null ? (
                            <span className="tabular-nums font-medium" title="متراژ درخواستی (از/تا) — عین فرم ثبت سامانه ARM">
                              {r.spaceFrom !== null ? faNumber(r.spaceFrom) : "۰"} — {r.spaceTo !== null ? faNumber(r.spaceTo) : "∞"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۵ — اتاق (از/تا) */}
                        <TableCell className="whitespace-nowrap text-[10px]">
                          {r.roomsFrom !== null || r.roomsTo !== null ? (
                            <span className="tabular-nums">
                              {r.roomsFrom !== null ? faNumber(r.roomsFrom) : "۰"} — {r.roomsTo !== null ? faNumber(r.roomsTo) : "∞"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۶ — طبقه (از/تا) */}
                        <TableCell className="whitespace-nowrap text-[10px]">
                          {r.floorFrom !== null || r.floorTo !== null ? (
                            <span className="tabular-nums">
                              {r.floorFrom !== null ? faNumber(r.floorFrom) : "۰"} — {r.floorTo !== null ? faNumber(r.floorTo) : "∞"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۷ — سال ساخت (از/تا — جلالی · PN-020/گام اول-ب: بدون کاما — سال با جداکنندهٔ هزارگان «۱،۴۰۳» غلط است) */}
                        <TableCell className="whitespace-nowrap text-[10px]">
                          {r.buildYearFrom !== null || r.buildYearTo !== null ? (
                            <span className="tabular-nums">
                              {r.buildYearFrom !== null ? faDigits(r.buildYearFrom) : "—"} — {r.buildYearTo !== null ? faDigits(r.buildYearTo) : "∞"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                        {/* ۱۸ — معاوضه */}
                        <TableCell className="whitespace-normal text-[10px] max-w-24">
                          {r.changeWithNames && r.changeWithNames !== "مایل نیستم" ? (
                            <span className="font-medium" title="مایل به معاوضه با">{r.changeWithNames}</span>
                          ) : (
                            <span className="text-muted-foreground text-[10px]">—</span>
                          )}
                        </TableCell>
                          </>
                        )}
                        {/* ۱۹ — تاریخ ثبت (PN-020/گام اول-ب بند ۴: عین دستور مالک — اکنون پیش از یادداشت) */}
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden />
                            {r.createdAt ? faDateTime(r.createdAt) : "—"}
                          </span>
                        </TableCell>
                        {/* ۲۰ — PN-045/فاز ۳ — ستون «اطلاعات»: دکمهٔ 📋 نمایش → فایل کامل در modal
                            (آخرین ستون — DIR-CUST-LOG-002) · lazy fetch — فقط هنگام کلیک */}
                        <TableCell>
                          <InfoButton type="request" code={r.requestCode} />
                        </TableCell>
                      </TableRow>
                    );
                  }}
                </TableBodyVirtual>
              </Table>
            </div>
            <p className="p-3 text-xs text-muted-foreground text-center border-t">
              {faNumber(rows.length)} درخواست در یک صفحه — لیست تک‌صفحه‌ای و بی‌نهایت (بدون صفحه‌بندی)
              {stateFilterActive && ` · فیلتر وضعیت: ${selectedStates.map((k) => REQUEST_STATE_BY_KEY.get(k)!.label).join(" + ")}`}
              {selectedTrades.length > 0 && ` · دسته‌بندی: ${selectedTrades.join(" + ")}`}
              {enrichment.pending > 0 && ` · ${faNumber(enrichment.pending)} درخواست در نوبت تکمیل اطلاعات متقاضی و مناطق`}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}


/** P6549 — خروجی پیش‌فرض برای بارگذاری تنبل (lazyPage) */
export default ArmRequestsPage;
