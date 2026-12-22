/**
 * GET /api/crm/arm-catalog/listings — کاتالوگ تک‌صفحه‌ای آگهی‌های سامانه ARM
 * ------------------------------------------------------
 * کاشی «آگهی ملک تبریز» (P6.5-10 + P6521/M1 + P6530/گام ۱):
 *   ستون‌های ده‌گانهٔ فهرست عین دستور مالک:
 *     ردیف · کد آگهی · کارشناس · شعبه · مالک (نام + موبایل زیر نام) ·
 *     قیمت ملک (تومان) · آدرس ملک (منطقه، کوی، پلاک) · دسته‌بندی ·
 *     وضعیت (ده‌حالته) · آخرین فعالیت
 *   فیلتر بر اساس «تمام ستون‌های فهرست» (بند ۲ دستور):
 *     code · realtorName · branch · ownerName · priceFrom/priceTo ·
 *     address · tradeType (چندگانه) · states (ده‌حالته) · activityFrom/To
 *   بینش: توزیع وضعیت ده‌حالته + سایر (بند ۳ دستور)
 *   بروزرسانی (بند ۴): خواندن checkpoint «listings» → تاریخ/ساعت دقیق آخرین
 *   بروزرسانی + نقطهٔ ادامه (remainingPages) برای «شروع از جایی که قطع شد»
 *
 * شعبه (نکته ۲ + P6547/گام یک-۵): زنجیرهٔ تفکیک src/lib/branches.ts —
 *   شعبهٔ PM (personnelInfo.branchId.title — منبع اصلی) → نقشهٔ مالک →
 *   businessId.title سامانه → «تعیین نشده»
 *
 * غنی‌سازی هدفمند: اگر فیلتر کدآگهی داده شده باشد و ردیف‌های یافته هنوز
 * لایه ۲ را نداشته باشند، همان ردیف‌ها زنده غنی می‌شوند (سقف ۵).
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { tenantDbValue, departmentDbValues, parseDepartmentParams, TENANT_DB_VALUES, tenantFaToKey, type TenantKey } from "@/lib/tenants";
import { requireTileAccessFor } from "@/lib/access/personnel-access";
import { ownerLoginPath, resolveEntityAccess, catalogUserScope } from "@/lib/access/scope";
import { witnessScopedRead } from "@/lib/audit";
import { getPropertyRecordRepository, getIntegrationRepository, getExpertRepository } from "@/core/repositories";
import type { ArmListingCatalogFilter } from "@/core/repositories";
import { enrichArmListings } from "@/lib/melk-api/arm-catalog";
import { execWithArmToken } from "@/lib/listing/crm-transfer";
import { listingStateRawValues, parseListingStateFilter, rollupStatusCounts } from "@/lib/listing-status";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانه (رفع باگ تاریخی ۴/۵ در این روت)
import { normalizeFilterInput } from "@/lib/normalize-input";
// P6527 — انتقال فشردهٔ فهرست سنگین (۵٫۹MB → ~۱MB) برای موبایل
import { compressedJson } from "@/lib/http/compressed-json";
// P6530/گام ۱ — شعبه: زنجیرهٔ تفکیک چهار شعبهٔ ملک تبریز
import { resolveExpertBranch, TABRIZ_BRANCHES, BRANCH_UNSET, isMktBranch } from "@/lib/branches";
import { readOwnerBranchMap, readPmBranchMap, readMktBranchMap } from "@/lib/branch-store";
// DIR-M1-DEPT-001 (اولاً) — آمار چهار KPI کارت M1 به تفکیک دپارتمان (روز = نیمه‌شب تهران)
import { tehranDayStartMs } from "@/lib/jalali";
// DIR-M1-TIER-001 (ثانیاً) — رجیستری طبقه‌بندی فرصت فروش (طلایی/نقره‌ای/برنزی)
import {
  parseListingTierFilter,
  computeSaleSegmentMedians,
  classifyListingTier,
  filterRowsByTier,
  type ListingTierKey,
} from "@/lib/listing-tier";
// DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — شاخص مشترک موبایل کارشناس از دو رجیستری:
// ExpertRecord (PM تبریز) + ExpertProfile (M4 — کارشناسان هر چهار دپارتمان KSH/RLM/AZM)
import { buildExpertMobileIndex, expertMobileFor } from "@/lib/experts/expert-mobile-index";
// DIR-MKT-EXPERT-RESOLVE-001 — حل شناسهٔ خام vtiger کارشناس MKT (19xNNN → نام واقعی):
// کانکتور قدیمی نام را حل می‌کرد؛ کانکتور بازنویسی‌شده شناسهٔ خام نوشت → ستون «کارشناس»
// عدد نشان می‌داد. پل محلی M2 (actorCode→actorName) بدون تماس شبکه‌ای حل می‌کند.
// DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم مالک) — مقدار غیر-انسانی (نام آژانس/شعبه/
// حساب سیستمی) نیز هرگز نام نیست → null صادقانه («ثبت نشده در سامانه»).،
import { buildMktSpecialistBridge, resolveMktSpecialistName } from "@/lib/integrations/melketun/mkt-specialist-resolver";
// DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — رجیستری M4 کارشناسان دپارتمان‌ها (منبع موبایل)
import { listExpertProfiles } from "@/lib/experts/profile-store";
// DIR-M1-PROPTYPE-001 (ثالثاً) — رجیستری تجمیع انواع ملک (حذف موارد تکراری فیلتر)
import { expandPropertyTypeFilter } from "@/lib/property-type-registry";
// PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶) — کش ۶۰ثانیه‌ای KPIهای کاشی
import { cachedKpi, cachedKpiServer, stableFilterKey } from "@/lib/http/kpi-cache";

// PN-027 · ۵-پ-۴ — کش ۵ دقیقه‌ای غنی‌سازی هدفمند جست‌وجوی کد (جلسهٔ ۰۳۴)
const ENRICH_CACHE_TTL_MS = 5 * 60 * 1000;
const enrichDoneAt = new Map<string, number>();
function enrichedRecently(code: string): boolean {
  const at = enrichDoneAt.get(code);
  if (at === undefined) return false;
  if (Date.now() - at > ENRICH_CACHE_TTL_MS) {
    enrichDoneAt.delete(code);
    return false;
  }
  return true;
}
function markEnriched(code: string): void {
  if (enrichDoneAt.size > 200) {
    // هرس ساده: قدیمی‌ترین نیمی که منقضی شده‌اند حذف می‌شوند
    const now = Date.now();
    for (const [k, at] of enrichDoneAt) if (now - at > ENRICH_CACHE_TTL_MS) enrichDoneAt.delete(k);
  }
  enrichDoneAt.set(code, Date.now());
}

function num(v: string | null): number | undefined {
  if (v === null || v.trim() === "") return undefined;
  // ارقام فارسی/عربی → لاتین (قانون یکسان‌سازی ورودی قیمت)
  const norm = normalizeFilterInput(v);
  const n = Number(norm);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  // PN-008 BLOCK 7 (بند ۷.۴) — دسترسی کاشی («arm-listings») از PersonnelAccess
  const tileErr = await requireTileAccessFor(guard, "arm-listings");
  if (tileErr) return errorResponse(tileErr);

  try {
    const sp = request.nextUrl.searchParams;
    // PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان» (چندانتخابی چیپی):
    //   · غیبت پارامتر = هر چهار دپارتمان (فهرست ادغامی PN-087)
    //   · department=tabriz&department=kalanshahr = اجتماع انتخابی‌ها
    const departments = parseDepartmentParams(sp.getAll("department"));
    const departmentIn = departments.length > 0 ? departmentDbValues(departments) : undefined;
    // tenantId تك-دپارتمانی قدیمی (سازگاری عقبه — tenantDbValue همیشه 'melk-tabriz')؛
    // غیبت پارامتر = فهرست ادغامی همهٔ دپارتمان‌ها (undefined = بدون شرط tenant — PN-087)
    const tenantId = departmentIn !== undefined ? undefined : sp.get("tenantId") !== null ? tenantDbValue(sp.get("tenantId")) : undefined;
    // P6525 — نرمال‌سازی مرکزی: ارقام فارسی/عربی/لاتین + حروف ي/ك — نتیجه همیشه یکسان
    const code = normalizeFilterInput(sp.get("code")) || undefined;
    const realtorName = normalizeFilterInput(sp.get("realtorName")) || undefined;
    // P6530/گام ۱ — فیلترهای تمام ستون‌ها
    const ownerName = normalizeFilterInput(sp.get("ownerName")) || undefined;
    const address = normalizeFilterInput(sp.get("address")) || undefined;
    // DIR-MULTI-AREA-001 — فیلتر چندمنطقه/چندمحله (تکرارشونده: area=A&area=B&line=C)
    // نام‌ها عین رجیستری آرم‌اند؛ سمت ریپازیتوری با نرمال‌سازی P6525 تطبیق دقیق می‌خورند
    const areaNames = (sp.getAll("area") || []).map((a) => normalizeFilterInput(a)).filter(Boolean);
    const lineNames = (sp.getAll("line") || []).map((l) => normalizeFilterInput(l)).filter(Boolean);
    const priceFrom = num(sp.get("priceFrom"));
    const priceTo = num(sp.get("priceTo"));
    const tradeTypes = (sp.getAll("tradeType") || [])
      .map((t) => normalizeFilterInput(t))
      .filter(Boolean);
    const activityFrom = sp.get("activityFrom") || undefined;
    const activityTo = sp.get("activityTo") || undefined;
    // PN-011 ثالثاً — شعبه چندانتخابی (چیپ): branch تکرارشونده؛ سازگار با branch تک‌مقداری قبلی
    const branchFilters = (sp.getAll("branch") || [])
      .map((b) => normalizeFilterInput(b))
      .filter(Boolean);
    const branchFilter = branchFilters.length > 0 ? branchFilters[0] : normalizeFilterInput(sp.get("branch")) || undefined;
    const branchFilterSet = branchFilters.length > 0 ? new Set(branchFilters) : null;
    // P6521/M1 + P6530 — فیلتر ده‌حالتهٔ چندانتخابی: کلیدهای canonical → مقادیر خام قانون‌مند
    const stateKeys = parseListingStateFilter(sp.get("states"));
    const statuses = stateKeys.length > 0 ? listingStateRawValues(stateKeys) : undefined;
    // P6.5-10 — تک‌صفحه‌ای و بی‌نهایت: سقف سرور فقط گارد ایمنی حافظه است (نه آمار)
    // PN-079 — ارتقای ۲۵٬۰۰۰ → ۴۰٬۰۰۰: کاتالوک از ۲۵٬۰۰۰ عبور کرد و سقف کهنه KPI «کل»
    // را به ۲۵٬۰۰۰ سنجاق کرده بود و ۳٬۶۶۸ ردیف قدیمی از فهرست حذف می‌کرد.
    // آمار کل از countArmCatalog (COUNT واقعی SQL) تغذیه می‌شود — مستقل از این سقف.
    const limit = Math.min(Math.max(num(sp.get("limit")) ?? 40000, 1), 40000);
    // ===================== PN-002 گام ۱ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
    const rentalType = sp.get("rentalType") === "rental" ? "rental" : sp.get("rentalType") === "sale" ? "sale" : undefined;
    const viewCountFrom = num(sp.get("viewCountFrom"));
    const viewCountTo = num(sp.get("viewCountTo"));
    const meterageFrom = num(sp.get("meterageFrom"));
    const meterageTo = num(sp.get("meterageTo"));
    const roomsFrom = num(sp.get("roomsFrom"));
    const roomsTo = num(sp.get("roomsTo"));
    const addedToDivar = sp.get("addedToDivar") === "1" ? true : sp.get("addedToDivar") === "0" ? false : undefined;
    const addedToInsta = sp.get("addedToInsta") === "1" ? true : sp.get("addedToInsta") === "0" ? false : undefined;
    const lineName = normalizeFilterInput(sp.get("lineName")) || undefined;
    const stateName = normalizeFilterInput(sp.get("stateName")) || undefined;
    // DIR-M1-PROPTYPE-001 (ثالثاً) — فیلتر نوع ملک تجمیعی: چیپ = برچسب واحد؛
    // گسترش به همهٔ متغیرهای خام همان گروه برای WHERE IN سرور (حذف موارد تکراری فیلتر)
    const propertyTypeCanonicals = (sp.getAll("propertyType") || []).map((t) => normalizeFilterInput(t)).filter(Boolean);
    const propertyTypes = expandPropertyTypeFilter(propertyTypeCanonicals);
    // DIR-M1-TIER-001 (ثانیاً) — فیلتر «دسته‌بندی فرصت فروش» (طلایی/نقره‌ای/برنزی):
    // طبقه‌بندی از میانهٔ گروه همتا محاسبه می‌شود (ر.ک. listing-tier.ts)؛ فیلتر در روت
    // پس از واکشی اعمال می‌شود (عین الگوی شعبه — مقادیر محاسبه‌ای در SQL نیستند).
    const tierKeys = parseListingTierFilter(sp.get("tier"));

    const repo = getPropertyRecordRepository();

    // ---- غنی‌سازی هدفمند ردیف‌های جست‌وجو‌شده با کد (زنده، سقف ۵) ----
    // PN-027 · ۵-پ-۴ (جلسهٔ ۰۳۴): پیش‌فرض خاموش — فقط با enrich=1 صریح.
    // کش ۵ دقیقه‌ای: همان کد در پنجرهٔ کش دوباره شبکه نمی‌زند (حذف enrichment اضافی).
    // پس‌زمینه: daemon کاتالوگ هر چرخه غنی‌سازی می‌کند — تازگی داده بدون هزینهٔ جست‌وجو.
    // غنی‌سازی هدفمند فقط برای tenant تبریز معنا دارد (زنجیرهٔ ARM) — ملکتون بی‌رابطه است
    const enrichExplicit = sp.get("enrich") === "1" && tenantId === "melk-tabriz";
    if (enrichExplicit && code && guard.armTokens?.accessToken && !enrichedRecently(code)) {
      try {
        const targeted = await repo.listArmCatalog({ code }, 5);
        const incompleteIds = targeted.rows.filter((r) => !r.enrichedAt).slice(0, 5).map((r) => r.id);
        if (incompleteIds.length > 0) {
          await execWithArmToken(guard, (t) => enrichArmListings(t, { maxRows: incompleteIds.length, rowIds: incompleteIds }));
        }
        markEnriched(code);
      } catch {
        /* غنی‌سازی هدفمند بهترین-تلاش است — فهرست بدون آن هم برگردانده می‌شود */
      }
    }

    // P6.5-04-i — دامنه فقط از helper مرکزی (تجمیعی §۵.۳؛ مالک ⇒ شاهد owner.read)
    const access = resolveEntityAccess(guard, "property");
    // PN-049/گام ۲-الف — قانون حساب کاربری: مالک همه؛ کاربر فقط رکوردهای خودش
    const catalogScope = catalogUserScope(guard);
    const catalogFilter: ArmListingCatalogFilter = {
      tenantId,
      // PN-087 — فیلتر ستون «دپارتمان» (فهرست ادغامی چهار دپارتمان)
      departmentIn,
      code, realtorName, ownerName, priceFrom, priceTo, address, tradeTypes, statuses, activityFrom, activityTo,
      // DIR-MULTI-AREA-001 — چندمنطقه/چندمحله (اجتماع OR)
      areaNames: areaNames.length > 0 ? areaNames : undefined,
      lineNames: lineNames.length > 0 ? lineNames : undefined,
      // PN-002 گام ۱ — ستون‌های تازه
      rentalType, viewCountFrom, viewCountTo, meterageFrom, meterageTo, roomsFrom, roomsTo,
      addedToDivar, addedToInsta, lineName, stateName,
      propertyTypes: propertyTypes.length > 0 ? propertyTypes : undefined,
      // PN-049 — دامنهٔ حساب کاربری (مالک: undefined = صفر فیلتر)
      registrarNameNorm: catalogScope.kind === "OWN" ? catalogScope.nameNorm : undefined,
    };
    // PN-083 (بند ۱-۳) — نمای ui: فقط ستون‌های نمایش‌یافته در جدول فهرست (پاسخ سبک‌تر)
    const { rows, total } = await repo.listArmCatalog(catalogFilter, limit, "ui");
    // PN-079 — شمارش حقیقی با همان فیلترهای SQL (بدون سقف ردیف): KPI «کل آگهی‌های ملک تبریز"
    // از این عدد تغذیه می‌شود؛ پیش از این total = filtered.length بود که با رسیدن کاتالوگ
    // به سقف، آمار را به ۲۵٬۰۰۰ سنجاق می‌کرد (شکایت مالک: «یک ماه است تغییر نمی‌کند»).
    const trueTotal = await cachedKpiServer(
      ["listings-total", tenantId ?? "all", stableFilterKey(catalogFilter as unknown as Record<string, unknown>)],
      () => repo.countArmCatalog(catalogFilter),
    );

    // ---- P6530/گام ۱ + P6547/گام یک-۵ — شعبهٔ کارشناس هر ردیف (زنجیرهٔ تفکیک: PM ← مالک ← کسب‌وکار) ----
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — موبایل کارشناس زیر نام او از «دو رجیستری»:
    // ExpertRecord (PM تبریز) + ExpertProfile (M4 — کارشناسان کلانشهر/آذرملک/رویال‌ملک).
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام‌های دوم و سوم مالک ۱۴۰۵/۱۰/۰۱) — تفکیک tenant:
    // رجیستری‌های دپارتمان‌ها هرگز مخلوط نمی‌شوند؛ شعبهٔ MKT از رجیستری M4 خود ملکتون
    // می‌آید نه زنجیرهٔ PM تبریز (شاهد نشت زنده: «جواد فتحی» هم‌نام در دو دپارتمان →
    // شعبهٔ MTB «باغلارباغی» روی رکورد MKT می‌نشست — کد POT۴۴۸۹ مالک).
    const [ownerMap, experts, pmBranchMap, expertProfiles, mktBranchMap] = await Promise.all([
      readOwnerBranchMap().catch(() => ({} as Record<string, string>)),
      getExpertRepository()
        .findAll()
        // DIR-M1-EXPERT-MOBILE-001 (اولاً) — موبایل کارشناس هم در کنار کسب‌وکار خوانده می‌شود
        .catch(() => [] as Array<{ fullName: string; businessTitle: string | null; mobile: string | null; tenantId: string | null }>),
      // P6547 — شعبهٔ واقعی از سامانهٔ PM (branchId.title از personnelInfo) — فقط tenant تبریز
      readPmBranchMap().catch(() => ({} as Record<string, string>)),
      // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — رجیستری M4 برای موبایل کارشناسان دپارتمان‌ها
      listExpertProfiles({})
        .then((r) => r.rows as Array<{ fullName: string | null; mobile: string | null; department: string | null }>)
        .catch(() => [] as Array<{ fullName: string | null; mobile: string | null; department: string | null }>),
      // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شعبهٔ کارشناسان MKT از رجیستری M4 ملکتون
      readMktBranchMap().catch(() => ({} as Record<string, string>)),
    ]);
    // کسب‌وکار/موبایل — تفکیک‌شده بر پایهٔ tenant (هم‌نامی بین دپارتمان‌ها هرگز مخلوط نمی‌شود)
    const businessByExpert = new Map<string, string | null>();
    for (const e of experts) {
      if (e.tenantId !== "melk-tabriz") continue;
      businessByExpert.set(e.fullName, e.businessTitle);
    }
    const tabrizExpertRows = experts
      .filter((e) => e.tenantId === "melk-tabriz")
      .map((e) => ({ fullName: e.fullName, mobile: (e as { mobile?: string | null }).mobile ?? null }));
    const mktExpertRows = experts
      .filter((e) => e.tenantId === "melketun")
      .map((e) => ({ fullName: e.fullName, mobile: (e as { mobile?: string | null }).mobile ?? null }));
    const profileRowsOf = (tenantKey: TenantKey) =>
      expertProfiles
        .filter((p) => tenantFaToKey(p.department) === tenantKey)
        .map((p) => ({ fullName: p.fullName, mobile: p.mobile }));
    const tabrizMobileIndex = buildExpertMobileIndex(tabrizExpertRows, profileRowsOf("tabriz"));
    const mktMobileIndex = buildExpertMobileIndex(mktExpertRows, profileRowsOf("melketun"));
    // DIR-ASHYANEH-EXTRACT-001 (فاز ۴) — شاخص موبایل مشاوران ASH از رجیستری M4 خودشان
    const ashExpertRows = experts
      .filter((e) => e.tenantId === "ashyaneh")
      .map((e) => ({ fullName: e.fullName, mobile: (e as { mobile?: string | null }).mobile ?? null }));
    const ashMobileIndex = buildExpertMobileIndex(ashExpertRows, profileRowsOf("ashyaneh"));
    /** شاخص موبایل ردیف — بر پایهٔ دپارتمان خود رکورد (نه رجیستری مخلوط) */
    const mobileIndexOf = (tenantKey: TenantKey | null): ReturnType<typeof buildExpertMobileIndex> =>
      tenantKey === "melketun"
        ? mktMobileIndex
        : tenantKey === "ashyaneh"
          ? ashMobileIndex // DIR-ASHYANEH-EXTRACT-001 — موبایل مشاور از رجیستری M4 آشیانه
          : tabrizMobileIndex;
    /** شعبهٔ ردیف — تفکیک دپارتمانی:
     *  · tabriz: زنجیرهٔ تفکیک PM ← نقشهٔ مالک ← کسب‌وکار (عین پیشین)
     *  · melketun: شعبهٔ کارشناس از رجیستری M4 ملکتون ← آژانس خود رکورد (اگر شعبهٔ معتبر MKT)
    *  · سایر دپارتمان‌ها: رجیستری شعبه ندارند → «تعیین نشده» صادقانه (قانون ۱۶) */
    const branchOfRow = (
      expertName: string | null,
      tenantKey: TenantKey | null,
      recordAgency: string | null | undefined,
    ): string => {
      if (tenantKey === "melketun") {
        const own = expertName ? mktBranchMap[expertName] : undefined;
        if (own) return own;
        if (isMktBranch(recordAgency)) return recordAgency as string;
        return BRANCH_UNSET;
      }
      if (tenantKey === "tabriz") {
        return expertName
          ? resolveExpertBranch(expertName, ownerMap, businessByExpert.get(expertName) ?? null, pmBranchMap).branch
          : BRANCH_UNSET;
      }
      return BRANCH_UNSET;
    };

    // DIR-MKT-EXPERT-RESOLVE-001 — پل حل شناسهٔ vtiger کارشناس MKT (کش ۶۰ث · صفر تماس شبکه)
    const mktBridge = await buildMktSpecialistBridge().catch(() => null);

    // فیلتر شعبه (نکته ۲) — بعد از تفکیک، روی ستون شعبه
    // PN-011 ثالثاً — چندانتخابی: عضویت در مجموعهٔ شعبه‌های انتخاب‌شده (unset = تعیین‌نشده)
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — realtorMobile: زیر نام کارشناس «هر دپارتمان»
    // (MTB + KSH/RLM/AZM از رجیستری M4) — تطبیق دو-سطحی، نبود = null صادقانه
    // DIR-MKT-EXPERT-RESOLVE-001 — نام کارشناس MKT از پل حل می‌شود؛ شناسهٔ خام هرگز نام نیست
    // (حل‌نشده = null → «ثبت نشده در سامانه»؛ نام‌های واقعی دیگر دپارتمان‌ها دست‌نخورده)
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم) — مقدار غیر-انسانی (نام آژانس/شعبه/سیستمی)
    // هرگز نام کارشناس نیست → null؛ شعبه و موبایل بر پایهٔ دپارتمان خود رکورد.
    const rowsWithBranch = rows.map((r) => {
      const tenantKey = tenantFaToKey(r.department);
      const expertName = mktBridge ? resolveMktSpecialistName(mktBridge, r.realtorName) : r.realtorName;
      return {
        ...r,
        realtorName: expertName,
        branch: branchOfRow(expertName, tenantKey, r.armBranchTitle),
        realtorMobile: expertMobileFor(mobileIndexOf(tenantKey), expertName),
      };
    });
    const filtered = branchFilterSet
      ? rowsWithBranch.filter((r) =>
          branchFilterSet.has("unset") && r.branch === BRANCH_UNSET
            ? true
            : branchFilterSet.has(r.branch)
        )
      : branchFilter
        ? rowsWithBranch.filter((r) => {
            if (branchFilter === "unset") return r.branch === BRANCH_UNSET;
            return r.branch === branchFilter;
          })
        : rowsWithBranch;

    // DIR-M1-TIER-001 (ثانیاً) — میانهٔ گروه‌های همتای فروش (دپارتمان × منطقه × نوع ملک)
    // از کش ۶۰ثانیه‌ای: محاسبه روی کل رکوردهای فروش (مستقل از فیلتر جاری — مبنای مقایسه ثابت).
    const saleMedians = await cachedKpi(
      ["listings-sale-tier-medians", "v1"],
      async () => computeSaleSegmentMedians(await repo.saleTierSegments()),
    );
    // نگاشت برچسب فارسی دپارتمان ردیف → مقدار DB tenant (منبع tenants.ts — صادقانه)
    const departmentToTenantDb = (fa: string | null): string | null =>
      fa ? (tenantFaToKey(fa) ? TENANT_DB_VALUES[tenantFaToKey(fa)!] : null) : null;
    // فیلتر طبقات انتخابی (عین الگوی فیلتر شعبه — پس از واکشی، روی کل ردیف‌های شعبه‌چین‌شده)
    const tierFiltered = filterRowsByTier(filtered, tierKeys, saleMedians, departmentToTenantDb);
    // شمارش هر سه طبقه روی دامنهٔ جاری (پیش از فیلتر طبقه — برای راهنمای چیپ‌ها)
    const tierCounts: Record<ListingTierKey, number> = { gold: 0, silver: 0, bronze: 0 };
    for (const r of filtered) {
      // طبقه‌بندی صادقانه — فقط فروش‌ها؛ غیرفروش در هیچ طبقه‌ای شمرده نمی‌شود (قانون ۱۶)
      const t = classifyListingTier(r, saleMedians, departmentToTenantDb);
      if (t) tierCounts[t] += 1;
    }

    await witnessScopedRead(guard, "property", total, access.isOwnerRead, ownerLoginPath(guard));

    // PN-046/گام اول-۱ — تجمع‌ها tenant-scoped: بینش وضعیت/غنی‌سازی هر داشبورد از دادهٔ خودش
    // PN-087 — دامنهٔ تجمع عین دامنهٔ دپارتمان‌های فهرست (تک/چند/همه — undefined = همه)
    const tenantScope: string | string[] =
      departmentIn !== undefined ? departmentIn : (tenantId ?? ["melk-tabriz", "kalanshahr", "royalmelk", "azarmelk"]);
    const { counts, breakdown } = await cachedKpi(["listings-kpi", JSON.stringify(tenantScope)], async () => {
      const [c, b] = await Promise.all([repo.countEnrichment(tenantScope), repo.statusBreakdown(tenantScope)]);
      return { counts: c, breakdown: b };
    });
    // P6530/گام ۱ — بینش توزیع ده‌حالته (بند ۳ — همیشه از کل کاتالوگ، مستقل از فیلتر فعال)
    const statusCounts = rollupStatusCounts(breakdown.map((b) => [b.status, b.count] as [string | null, number]));

    // DIR-M1-DEPT-001 (اولاً · دستور مالک «تغییرات در کاشی‌ها/گام دوم-اولاً) + DIR-OWNER-INSIGHT-SPLIT-001
    // (گام اول) — آمار به تفکیک دپارتمان برای پنج بینش/KPI کارت M1 (کل · اطلاعات مالک ·
    // آدرس تکمیل‌شده · امروز · کارشناسان فعال).
    // همیشه هر چهار دپارتمان — مستقل از فیلتر جاری؛ semantic صادقانهٔ میدانی از ستون‌های رکورد
    // (قانون ۱۶ — شواهد زندهٔ ۱۴۰۵/۰۹/۲۲: تبریز ۲۹٬۵۳۹/مالک+آدرس ۲۵٬۵۸۷ · کلانشهر ۶۰۹ آدرس ۶۰۹ ·
    // رویال‌ملک ۱۹۵/۱۹۵ · آذرملک ۲٬۲۱۴/آدرس ۱۱ پیش از بک‌فیل گام دوم-ثانیاً).
    const departmentStats = await cachedKpi(
      ["listings-dept-stats", "v2"],
      () => repo.departmentCatalogStats(new Date(tehranDayStartMs())),
    );

    // ---- P6530/گام ۱ — وضعیت بروزرسانی (بند ۴.۲: تاریخ/ساعت دقیق آخرین بروزرسانی + نقطهٔ ادامه) ----
    const checkpoint = await getIntegrationRepository()
      .getSyncCheckpoint("listings")
      .catch(() => null);

    // P6527 — فشردهٔ gzip وقتی کلاینت می‌پذیرد (بدون آن عین Response.json)
    return await compressedJson(
      {
        ok: true,
        rows: tierFiltered,
        total: trueTotal,
        rowsTotal: tierFiltered.length,
        limit,
        enrichment: counts,
        statusCounts,
        // DIR-M1-TIER-001 (ثانیاً) — شمارش سه طبقه فرصت فروش + طبقات انتخاب‌شده (برای راهنمای فیلتر)
        tier: { counts: tierCounts, selected: tierKeys },
        // DIR-M1-DEPT-001 (اولاً) + DIR-OWNER-INSIGHT-SPLIT-001 (گام اول) — آمار پنج KPI
        // به تفکیک دپارتمان (هر چهار دپارتمان، صادقانهٔ میدانی)
        departmentStats,
        branches: {
          registry: TABRIZ_BRANCHES,
          filter: branchFilter ?? null,
          resolvedCount: filtered.filter((r) => r.branch !== BRANCH_UNSET).length,
          // P6547 — تعداد شعبه‌های تفکیک‌شده از سامانهٔ PM (منبع اصلی)
          pmResolvedCount: filtered.filter((r) => Boolean(pmBranchMap[(r as { realtorName: string | null }).realtorName ?? ""])).length,
        },
        lastUpdate: checkpoint
          ? {
              phase: checkpoint.phase,
              lastCompletedPage: checkpoint.lastCompletedPage,
              totalPages: checkpoint.totalPages,
              totalAtSource: checkpoint.totalAtSource,
              updatedAt: checkpoint.updatedAt,
              completedAt: checkpoint.completedAt,
            }
          : null,
        dataSource: {
          system: "سامانه مدیریت آگهی و درخواست MTB (ARM)",
          layer1: "فهرست کامل آگهی‌ها — کد، عنوان، کارشناس، وضعیت، قیمت، دسته‌بندی، موقعیت",
          // DIR-OWNER-INSIGHT-SPLIT-001 (گام اول) — دو بُعد مستقل: مالک (نام+موبایل) · آدرس
          layer2: `اطلاعات مالک (نام + موبایل) و آدرس دقیق (منطقه، کوی، پلاک) — زنجیرهٔ عین سامانه — ${counts.complete} از ${counts.total} تکمیل شده`,
        },
      },
      request.headers.get("accept-encoding")
    );
  } catch (err) {
    if (err instanceof MelkApiError) return errorResponse(err);
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن کاتالوگ آگهی‌های MTB.", 500, false));
  }
}
