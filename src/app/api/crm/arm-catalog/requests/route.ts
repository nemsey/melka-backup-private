/**
 * GET /api/crm/arm-catalog/requests — کاتالوگ تک‌صفحه‌ای درخواست‌های سامانه ARM
 * ------------------------------------------------------
 * کاشی «درخواست ملک تبریز» (P6.5-10 + P6521/M2 + P6530/گام ۲):
 *   ستون‌های ده‌گانهٔ فهرست عین دستور مالک:
 *     ردیف · کد درخواست · کارشناس (نام + موبایل زیر نام — DIR-EXPERT-PHONE-001) · شعبه ·
 *     متقاضی (نام + موبایل زیر نام) ·
 *     قیمت از...تا... (تومان) · مناطق · دسته‌بندی (خرید/پیش خرید/رهن و اجاره/
 *     مشارکت در ساخت) · وضعیت (شش‌حالته) · تاریخ ثبت
 *   فیلتر بر اساس «تمام ستون‌های فهرست» (بند ۲ دستور):
 *     code · realtorName · branch · customerName · priceFrom/priceTo ·
 *     areaName · tradeType (چندگانه) · states (شش‌حالته + سایر) · dateFrom/To
 *   بینش: توزیع وضعیت شش‌حالته (بند ۳)
 *   بروزرسانی (بند ۴): زنجیرهٔ عین سامانه ARM (لایه ۱ فهرست + لایه ۲ غنی‌سازی
 *   متقاضی/مناطق/قیمت/دسته‌بندی) + تاریخ و ساعت دقیق آخرین بروزرسانی + ادامه از
 *   آخرین صفحهٔ کامل (checkpoint) + گارد پوشش ۲۰٬۳۹۲ منبع (نکتهٔ بسیار مهم ۳)
 *
 * دامنه (P6.5-10): موجودیت arm-request تجمیعی است — مالک همه را بدون فیلتر
 * می‌بیند (شاهد owner.read).
 * PN-049/گام ۲-الف (قانون حساب کاربری): کاربر غیر-مالک فقط رکوردهای
 * ثبت‌شده توسط خودش را می‌بیند (registrarNameNorm از catalogUserScope).
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { tenantDbValue, departmentDbValues, parseDepartmentParams, TENANT_KEYS, TENANT_DB_VALUES, tenantFaToKey, type TenantKey } from "@/lib/tenants";
// PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶) — کش ۶۰ثانیه‌ای KPI کل (unstable_cache)
import { cachedKpi, cachedKpiServer, stableFilterKey } from "@/lib/http/kpi-cache";
import { requireTileAccessFor } from "@/lib/access/personnel-access";
import { ownerLoginPath, resolveEntityAccess, catalogUserScope } from "@/lib/access/scope";
import { witnessScopedRead } from "@/lib/audit";
import { getRequestRepository, getIntegrationRepository, getExpertRepository } from "@/core/repositories";
import type { ArmRequestCatalogFilter, DepartmentRequestCatalogStat } from "@/core/repositories";
import { enrichArmRequests } from "@/lib/melk-api/arm-catalog";
import { execWithArmToken } from "@/lib/listing/crm-transfer";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانه (رفع باگ تاریخی ۴/۵ در این روت)
import { normalizeFilterInput } from "@/lib/normalize-input";
// P6527 — انتقال فشردهٔ فهرست سنگین (۲٫۸MB → ~۰٫۵MB) برای موبایل
import { compressedJson } from "@/lib/http/compressed-json";
// P6530/گام ۲ — وضعیت شش‌حالته + شعبه
import {
  parseRequestStateFilter,
  requestFilterIncludesOther,
  requestStateRawValues,
  rollupRequestStatusCounts,
  RequestStateKeyValues,
} from "@/lib/request-status";
import { resolveExpertBranch, TABRIZ_BRANCHES, BRANCH_UNSET, isMktBranch } from "@/lib/branches";
import { readOwnerBranchMap, readPmBranchMap, readMktBranchMap } from "@/lib/branch-store";
// DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل): تجمع ثبت‌های
// ستون «ثبت» از این روت حذف شد — ستون و ویژگی ثبت دیگر وجود ندارند.
// DIR-EXPERT-PHONE-001 — رجیستری M4 کارشناسان هر چهار دپارتمان (منبع موبایل کارشناس)
import { listExpertProfiles } from "@/lib/experts/profile-store";
// DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — شاخص مشترک موبایل کارشناس (تطبیق دقیق + نرمال‌شده)
import { buildExpertMobileIndex, expertMobileFor } from "@/lib/experts/expert-mobile-index";
// DIR-MKT-EXPERT-RESOLVE-001 — حل شناسهٔ خام vtiger کارشناس MKT (19xNNN → نام واقعی)
// در ستون «کارشناس» M2 — پل محلی actorCode→actorName بدون تماس شبکه‌ای.
import { buildMktSpecialistBridge, resolveMktSpecialistName } from "@/lib/integrations/melketun/mkt-specialist-resolver";
// DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب) — آمار تفکیکی دپارتمان + مرز نیمه‌شب تهران
import { tehranDayStartMs } from "@/lib/jalali";
import { ensureListsReplayedOnce } from "@/lib/lists-survival/replay";

// PN-027 · ۵-پ-۶ (جلسهٔ ۰۳۴) — کش تجمع‌های کمکی فهرست M2 (۶۰ ثانیه):
// شمارش غنی‌سازی (۲× count روی ۲۵٫۵k) + توزیع وضعیت (groupBy) در هر درخواست
// تکرار نمی‌شود؛ daemon کاتالوگ هر چرخه داده را تازه می‌کند — ۶۰ث << چرخهٔ daemon.
// قید: صفر تغییر شکل پاسخ — فقط منبع محاسبهٔ همان فیلدها کش می‌شود.
type M2Aggregates = { counts: { total: number; pending: number; complete: number }; breakdown: Array<{ status: string | null; count: number }> };
// PN-046/گام اول-۱ — کش per-tenant (پیش از این کش سراسری بود و عدد تبریز به ملکتون نشت می‌کرد)
let m2AggCache: Map<string, { data: M2Aggregates; expiresAt: number }> = new Map();
const M2_AGG_TTL_MS = 60 * 1000;
async function getM2Aggregates(
  repo: { countArmEnrichment(tenantId?: string): Promise<M2Aggregates["counts"]>; statusBreakdownArm(tenantId?: string): Promise<M2Aggregates["breakdown"]> },
  tenantId: string,
): Promise<M2Aggregates> {
  const hit = m2AggCache.get(tenantId);
  if (hit && hit.expiresAt > Date.now()) return hit.data;
  const [counts, breakdown] = await Promise.all([repo.countArmEnrichment(tenantId), repo.statusBreakdownArm(tenantId)]);
  const data: M2Aggregates = { counts, breakdown };
  m2AggCache.set(tenantId, { data, expiresAt: Date.now() + M2_AGG_TTL_MS });
  return data;
}

function num(v: string | null): number | undefined {
  if (v === null || v.trim() === "") return undefined;
  const norm = normalizeFilterInput(v); // ارقام فارسی/عربی → لاتین
  const n = Number(norm);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  // PN-008 BLOCK 7 (بند ۷.۴) — دسترسی کاشی («arm-requests») از PersonnelAccess
  const tileErr = await requireTileAccessFor(guard, "arm-requests");
  if (tileErr) return errorResponse(tileErr);
  // گام سوم — بازپخش خوددرمان ژورنال بقای فهرستهای چهارگانه در نخستین GET (پوشش دوم پس از بوت)
  await ensureListsReplayedOnce();

  try {
    const sp = request.nextUrl.searchParams;
    // PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان» (چندانتخابی چیپی):
    //   · غیبت پارامتر = هر چهار دپارتمان (فهرست ادغامی PN-087)
    //   · department=tabriz&department=azarmelk = اجتماع انتخابی‌ها
    const departments = parseDepartmentParams(sp.getAll("department"));
    const departmentIn = departments.length > 0 ? departmentDbValues(departments) : undefined;
    // tenantId قدیمی (سازگاری عقبه)؛ غیبت department = بدون شرط tenant (فهرست ادغامی)
    const tenantId = departmentIn !== undefined ? undefined : (sp.get("tenantId") !== null ? tenantDbValue(sp.get("tenantId")) : undefined);
    // P6525 — نرمال‌سازی مرکزی
    const code = normalizeFilterInput(sp.get("code")) || undefined;
    const realtorName = normalizeFilterInput(sp.get("realtorName")) || undefined;
    // P6530/گام ۲ — فیلترهای تمام ستون‌ها
    const customerName = normalizeFilterInput(sp.get("customerName")) || undefined;
    const areaName = normalizeFilterInput(sp.get("areaName")) || undefined;
    // DIR-MULTI-AREA-001 — فیلتر چندمنطقه/چندمحله (تکرارشونده: area=A&area=B&line=C)
    // نام‌ها عین رجیستری آرم‌اند؛ سمت ریپازیتوری با نرمال‌سازی P6525 تطبیق دقیق می‌خورند
    const areaNames = (sp.getAll("area") || []).map((a) => normalizeFilterInput(a)).filter(Boolean);
    const lineNames = (sp.getAll("line") || []).map((l) => normalizeFilterInput(l)).filter(Boolean);
    const priceFrom = num(sp.get("priceFrom"));
    const priceTo = num(sp.get("priceTo"));
    const tradeTypes = (sp.getAll("tradeType") || []).map((t) => normalizeFilterInput(t)).filter(Boolean);
    const dateFrom = sp.get("dateFrom") || undefined;
    const dateTo = sp.get("dateTo") || undefined;
    // PN-011 ثالثاً — شعبه چندانتخابی (چیپ): branch تکرارشونده؛ سازگار با branch تک‌مقداری قبلی
    const branchFilters = (sp.getAll("branch") || [])
      .map((b) => normalizeFilterInput(b))
      .filter(Boolean);
    const branchFilter = branchFilters.length > 0 ? branchFilters[0] : normalizeFilterInput(sp.get("branch")) || undefined;
    const branchFilterSet = branchFilters.length > 0 ? new Set(branchFilters) : null;
    // P6530/گام ۲ — فیلتر شش‌حالته + «سایر» (NOT IN):
    // «سایر» = نقیض پنج‌گانهٔ اصلی؛ فهرست مستثنی‌شده‌ها = پنج‌گانهٔ کامل منهای انتخاب‌شده‌ها
    const stateKeys = parseRequestStateFilter(sp.get("states"));
    const statuses = stateKeys.length > 0 ? requestStateRawValues(stateKeys) : undefined;
    const statusesIncludesOther = stateKeys.length > 0 ? requestFilterIncludesOther(stateKeys) : false;
    const allFiveRaws = requestStateRawValues(RequestStateKeyValues.filter((k) => k !== "other") as any);
    const statusesExcluded = statusesIncludesOther
      ? allFiveRaws.filter((v) => !(statuses ?? []).includes(v))
      : undefined;
    // PN-079 — ارتقای سقف ۲۵٬۰۰۰ → ۴۰٬۰۰۰ (عین listings) + آمار کل از countArmCatalog
    const limit = Math.min(Math.max(num(sp.get("limit")) ?? 40000, 1), 40000);
    // ===================== PN-002 گام ۲ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
    const lineName = normalizeFilterInput(sp.get("lineName")) || undefined;
    const sanad = normalizeFilterInput(sp.get("sanad")) || undefined;
    const constructType = normalizeFilterInput(sp.get("constructType")) || undefined;
    const side = normalizeFilterInput(sp.get("side")) || undefined;
    const spaceFrom = num(sp.get("spaceFrom"));
    const spaceTo = num(sp.get("spaceTo"));
    const roomsFrom = num(sp.get("roomsFrom"));
    const roomsTo = num(sp.get("roomsTo"));
    const floorFrom = num(sp.get("floorFrom"));
    const floorTo = num(sp.get("floorTo"));
    const buildYearFrom = num(sp.get("buildYearFrom"));
    const buildYearTo = num(sp.get("buildYearTo"));
    const urgentOnly = sp.get("urgentOnly") === "1" || sp.get("urgentOnly") === "true";
    const luxuryOnly = sp.get("luxuryOnly") === "1" || sp.get("luxuryOnly") === "true";
    const occasionOnly = sp.get("occasionOnly") === "1" || sp.get("occasionOnly") === "true";
    const propertyTypes = (sp.getAll("propertyType") || []).map((t) => normalizeFilterInput(t)).filter(Boolean);
    const buildingTypes = (sp.getAll("buildingType") || []).map((t) => normalizeFilterInput(t)).filter(Boolean);

    const repo = getRequestRepository();

    // ---- غنی‌سازی هدفمند ردیف‌های جست‌وجو‌شده با کد (زنده، سقف ۵) ----
    if (code && guard.armTokens?.accessToken) {
      try {
        const targeted = await repo.listArmCatalog({ code }, 5);
        const incompleteIds = targeted.rows.filter((r) => !r.enrichedAt).slice(0, 5).map((r) => r.id);
        if (incompleteIds.length > 0) {
          await execWithArmToken(guard, (t) => enrichArmRequests(t, { maxRows: incompleteIds.length, rowIds: incompleteIds }));
        }
      } catch {
        /* بهترین-تلاش — فهرست بدون آن هم برگردانده می‌شود */
      }
    }

    const access = resolveEntityAccess(guard, "arm-request");
    // PN-049/گام ۲-الف — قانون حساب کاربری: مالک همه؛ کاربر فقط رکوردهای خودش
    const catalogScope = catalogUserScope(guard);
    const catalogFilter: ArmRequestCatalogFilter = {
      tenantId,
      // PN-087 — فیلتر ستون «دپارتمان» (فهرست ادغامی چهار دپارتمان)
      departmentIn,
      code, realtorName, customerName, areaName, priceFrom, priceTo, tradeTypes, statuses, statusesIncludesOther, statusesExcluded, dateFrom, dateTo,
      // DIR-MULTI-AREA-001 — چندمنطقه/چندمحله (اجتماع OR)
      areaNames: areaNames.length > 0 ? areaNames : undefined,
      lineNames: lineNames.length > 0 ? lineNames : undefined,
      // PN-002 گام ۲ — ستون‌های تازه
      lineName, sanad, constructType, side,
      spaceFrom, spaceTo, roomsFrom, roomsTo, floorFrom, floorTo, buildYearFrom, buildYearTo,
      urgentOnly, luxuryOnly, occasionOnly,
      propertyTypes: propertyTypes.length > 0 ? propertyTypes : undefined,
      buildingTypes: buildingTypes.length > 0 ? buildingTypes : undefined,
      // PN-049 — دامنهٔ حساب کاربری (مالک: undefined = صفر فیلتر)
      registrarNameNorm: catalogScope.kind === "OWN" ? catalogScope.nameNorm : undefined,
    };
    // PN-083 (بند ۱-۳) — نمای ui: فقط ستون‌های نمایش‌یافته در جدول فهرست (پاسخ سبک‌تر)
    const { rows, total } = await repo.listArmCatalog(catalogFilter, limit, "ui");
    // PN-079 — شمارش حقیقی با همان فیلترهای SQL (بدون سقف ردیف) برای KPI «کل درخواست‌های ملک تبریز»
    // PN-082 — شمارش با کش ۶۰s (کلید = اثر انگشت همان فیلترها؛ پس از هر پنجره دوباره COUNT زنده)
    const trueTotal = await cachedKpiServer(
      ["requests-total", tenantId ?? "all", stableFilterKey(catalogFilter as unknown as Record<string, unknown>)],
      () => repo.countArmCatalog(catalogFilter),
    );

    // ---- P6530/گام ۲ + P6547/گام دوم — شعبهٔ کارشناس هر ردیف (زنجیرهٔ تفکیک: PM ← مالک ← کسب‌وکار) ----
    // DIR-EXPERT-PHONE-001 (ثانیاً · دستور مالک «شماره کارشناس زیر نام او در ستون کارشناس") —
    // موبایل کارشناس از دو رجیستری با تطبیق نام: ExpertRecord (PM تبریز) +
    // ExpertProfile (M4 هر چهار دپارتمان — منبع یگانهٔ موبایل کارشناسان دپارتمان‌ها).
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام‌های دوم و سوم مالک ۱۴۰۵/۱۰/۰۱) — تفکیک tenant:
    // رجیستری‌ها هرگز بین دپارتمان‌ها مخلوط نمی‌شوند؛ شعبهٔ MKT از رجیستری M4 ملکتون
    // می‌آید نه زنجیرهٔ PM تبریز (شاهد نشت زندهٔ کد POT۴۴۸۹: کارشناس هم‌نام «جواد فتحی»
    // در تبریز شعبهٔ باغلارباغی داشت → روی رکورد MKT می‌نشست که در MKT چنین شعبه‌ای نیست).
    const [ownerMap, experts, pmBranchMap, expertProfiles, mktBranchMap] = await Promise.all([
      readOwnerBranchMap().catch(() => ({} as Record<string, string>)),
      getExpertRepository()
        .findAll()
        .catch(() => [] as Array<{ fullName: string; businessTitle: string | null; mobile: string | null; tenantId: string | null }>),
      // P6547 — شعبهٔ واقعی از سامانهٔ PM (personnelInfo.branchId.title) — فقط tenant تبریز
      readPmBranchMap().catch(() => ({} as Record<string, string>)),
      // DIR-EXPERT-PHONE-001 — رجیستری M4 (هر چهار دپارتمان) برای موبایل کارشناس
      listExpertProfiles({})
        .then((r) => r.rows as Array<{ fullName: string | null; mobile: string | null; department: string | null }>)
        .catch(() => [] as Array<{ fullName: string | null; mobile: string | null; department: string | null }>),
      // DIR-MKT-EXPERT-BRANCH-PURGE-001 — شعبهٔ کارشناسان MKT از رجیستری M4 ملکتون
      readMktBranchMap().catch(() => ({} as Record<string, string>)),
    ]);
    // کسب‌وکار — فقط tenant تبریز (ورودی زنجیرهٔ تبریز)
    const businessByExpert = new Map<string, string | null>();
    for (const e of experts) {
      if (e.tenantId !== "melk-tabriz") continue;
      businessByExpert.set(e.fullName, e.businessTitle);
    }
    // DIR-MASTER-ECOSYSTEM-ORCHESTRATOR (اولاً) — شاخص مشترک با M1 (فهرست آگهی): تطبیق دو-سطحی
    // (دقیق + نرمال‌شدهٔ فاصله/ی/ک) — اما تفکیک‌شده بر پایهٔ tenant (هم‌نامی ≠ هم‌شخص).
    const profileRowsOf = (tenantKey: TenantKey) =>
      expertProfiles
        .filter((p) => tenantFaToKey(p.department) === tenantKey)
        .map((p) => ({ fullName: p.fullName, mobile: p.mobile }));
    // DIR-M4-EXPERT-COMPLETE-001 (گام هفتم مالک — تکمیل ستون کارشناس M2 از M4):
    // شاخص موبایل برای «هر شش دپارتمان» از رجیستری M4 خودشان (عین M1) — پیش از
    // این KSH/RLM/AZM/ASH در شاخص تبریز جست‌وجو می‌شدند و موبایلشان خالی می‌ماند.
    const deptMobileIndex = new Map<TenantKey, ReturnType<typeof buildExpertMobileIndex>>();
    for (const key of TENANT_KEYS) {
      const ownRows = experts
        .filter((e) => e.tenantId === TENANT_DB_VALUES[key])
        .map((e) => ({ fullName: e.fullName, mobile: e.mobile ?? null }));
      deptMobileIndex.set(key, buildExpertMobileIndex(ownRows, profileRowsOf(key)));
    }
    const tabrizMobileIndex = deptMobileIndex.get("tabriz")!;
    /** شاخص موبایل ردیف — بر پایهٔ دپارتمان خود رکورد (نه رجیستری مخلوط) */
    const mobileIndexOf = (tenantKey: TenantKey | null): ReturnType<typeof buildExpertMobileIndex> =>
      (tenantKey ? deptMobileIndex.get(tenantKey) : undefined) ?? tabrizMobileIndex;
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

    const rowsWithBranch = rows.map((r) => {
      const tenantKey = tenantFaToKey(r.department);
      // DIR-MKT-EXPERT-RESOLVE-001 — نام واقعی کارشناس MKT (شناسهٔ خام هرگز نام نیست؛
      // حل‌نشده = null → «—» صادقانه. نام‌های واقعی دیگر دپارتمان‌ها دست‌نخورده)
      // DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام دوم) — نام آژانس/شعبه/حساب سیستمی نیز هرگز
      // نام کارشناس نیست (شاهد POT۴۳۸۷: «شعبه رضانژاد») → null؛ شعبه/موبایل از دپارتمان خود رکورد.
      const expertName = mktBridge ? resolveMktSpecialistName(mktBridge, r.actorName) : r.actorName;
      return {
        ...r,
        actorName: expertName,
        // DIR-EXPERT-PHONE-001 — شمارهٔ کارشناس زیر نام او (ستون کارشناس — عین الگوی ستون متقاضی)
        actorMobile: expertMobileFor(mobileIndexOf(tenantKey), expertName),
        branch: branchOfRow(expertName, tenantKey, r.armBranchTitle),
      };
    });
    // PN-011 ثالثاً — چندانتخابی: عضویت در مجموعهٔ شعبه‌های انتخاب‌شده (unset = تعیین‌نشده)
    const filtered = branchFilterSet
      ? rowsWithBranch.filter((r) =>
          branchFilterSet.has("unset") && r.branch === BRANCH_UNSET
            ? true
            : branchFilterSet.has(r.branch)
        )
      : branchFilter
        ? rowsWithBranch.filter((r) => (branchFilter === "unset" ? r.branch === BRANCH_UNSET : r.branch === branchFilter))
        : rowsWithBranch;

    await witnessScopedRead(guard, "arm-request", total, access.isOwnerRead, ownerLoginPath(guard));

    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴): تجمع ثبت‌های ستون «ثبت» به‌طور
    // کامل حذف شد — ستون و ویژگی ثبت منحل‌اند؛ ردیف‌های فهرست عین فیلترشده بازمی‌گردند.

    // PN-027 · ۵-پ-۶ — تجمع‌های کمکی از کش ۶۰ثانه (زیر چرخهٔ daemon)؛ در سرد = همان دو کوئری
    // PN-087 — تجمع‌های لایه‌های غنی‌سازی/وضعیت ARM مقدم بر منبع arm؛ دپارتمان‌ها فعلاً رکوردی ندارند
    const { counts, breakdown } = await getM2Aggregates(repo, tenantId ?? "melk-tabriz");
    // P6530/گام ۲ (بند ۳) — بینش توزیع شش‌حالته از کل کاتالوگ
    const statusCounts = rollupRequestStatusCounts(breakdown.map((b) => [b.status, b.count] as [string | null, number]));

    // DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب · دستور مالک «تغییرات کاشی‌ها/گام دوم») —
    // آمار کاتالوگ درخواست‌ها به تفکیک دپارتمان برای پنج KPI کارت M2
    // (کل · اطلاعات متقاضی · مناطق تکمیل‌شده · امروز · کارشناسان ثبت‌کننده).
    // همیشه هر چهار دپارتمان — مستقل از فیلتر جاری؛ کش ۶۰ثانیه‌ای (عین الگوی M1).
    const departmentStats: DepartmentRequestCatalogStat[] = await cachedKpi(
      ["requests-dept-stats", "v1"],
      () => repo.departmentRequestCatalogStats(new Date(tehranDayStartMs())),
    );

    // ---- P6530/گام ۲ (نکتهٔ بسیار مهم ۳ + بند ۴.۲) — وضعیت بروزرسانی و پوشش منبع ----
    const checkpoint = await getIntegrationRepository()
      .getSyncCheckpoint("requests")
      .catch(() => null);

    return await compressedJson(
      {
        ok: true,
        rows: filtered,
        total: trueTotal,
        rowsTotal: filtered.length,
        limit,
        enrichment: counts,
        statusCounts,
        // DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب) — آمار پنج KPI به تفکیک دپارتمان
        // (کل · اطلاعات متقاضی · مناطق تکمیل‌شده · امروز · کارشناسان ثبت‌کننده)
        departmentStats,
        branches: {
          registry: TABRIZ_BRANCHES,
          filter: branchFilter ?? null,
          resolvedCount: filtered.filter((r) => r.branch !== BRANCH_UNSET).length,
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
          layer1: "فهرست کامل درخواست‌ها — کد، عنوان، کارشناس، وضعیت، تاریخ ثبت",
          layer2: `متقاضی و تماس او + مناطق + قیمت از/تا + دسته‌بندی — ${counts.complete} از ${counts.total} تکمیل شده`,
        },
      },
      request.headers.get("accept-encoding")
    );
  } catch (err) {
    if (err instanceof MelkApiError) return errorResponse(err);
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در خواندن کاتالوگ درخواست‌های MTB.", 500, false));
  }
}
