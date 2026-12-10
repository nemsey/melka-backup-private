/**
 * PrismaPropertyRecordRepository — پیاده‌سازی Prisma قرارداد PropertyRecordRepository
 * ------------------------------------------------------
 * P6.5-03: رجیستری آگهی‌های ARM (مدل جدید P6.5-02 §۲.۲) — نوشتار انبوه
 * با merge non-null بر کلید طبیعی propertyCode (@unique).
 * P6.5-10: خواندن‌های کاتالوگ «آگهی‌های ملک تبریز» — فیلتر کد/کارشناس،
 * شمارش غنی‌سازی و برش ردیف‌های در انتظار (لایه ۲ تماس مالک).
 */
import type { Prisma } from "@prisma/client";
import type {
  ArmListingCatalogFilter,
  ArmListingCatalogRow,
  CatalogProjection,
  DepartmentCatalogStat,
  EnrichmentCounts,
  OwnerExtractionStat,
  PendingEnrichmentRow,
  PropertyBulkInput,
  PropertyRecordRepository,
  SaleTierSegmentRow,
} from "../interfaces";
import { resolveClient, runBulkUpsert, type PrismaRepoDeps } from "./base";
import { propertyNormColumns } from "@/lib/search-norm";
// PN-087 — برچسب فارسی دپارتمان از tenantId (منبع یگانه tenants.ts)
// PN-084 (دستور ۳) — TENANT_DB_VALUES: مقادیر DB سه دپارتمان (دامنهٔ آمار استخراج مالک)
import { TENANT_DB_VALUES, tenantDbValueToFa } from "@/lib/tenants";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانهٔ نگاشت ارقام/حروف (رفع باگ ۴/۵)
import { normalizeFilterInput } from "@/lib/normalize-input";

/** P6525 — سقف اسکن فیلترهای نرمال‌شدهٔ JS (قانون فهرست: تمام ردیف‌ها؛ هم‌راستا با سقف ایمنی روت ۴۰٬۰۰۰)
 *  PN-079 — ارتقای ۲۵٬۰۰۰ → ۴۰٬۰۰۰: کاتالوگ از ۲۵٬۰۰۰ عبور کرد (۲۸٬۶۶۸) و سقف کهنه
 *  آمار KPI را به ۲۵٬۰۰۰ سنجاق کرده بود و ردیف‌های قدیمی‌تر از فهرست حذف می‌کرد. */
const LIST_SCAN_CAP = 40_000;

/** PN-083 (بند ۱-۳) — ستون‌های مردهٔ نمایش در نمای «ui» واکشی نمی‌شوند (سنجش rg زنده = صفر استفاده) */
const M1_UI_DROP_COLUMNS: ReadonlySet<string> = new Set([
  "imageCount", "addedToDivar", "addedToInsta", "isReposted", "isTarget",
  "armBranchTitle", "stateName", "cityName", "ownerNote", "updatedAt", "extractedAt",
]);

/** ستون‌های کوئری خام نمای کامل (پیش‌فرض — عین رفتار قبل) */
const M1_FULL_COLS =
  "id,propertyCode,tenantId,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote";

/** ستون‌های کوئری خام نمای ui — همان فهرست منهای ستون‌های مردهٔ نمایش */
const M1_UI_COLS = M1_FULL_COLS.split(",")
  .filter((c) => !M1_UI_DROP_COLUMNS.has(c))
  .join(",");

/** PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶) — شکل رکورد کاتالوگ (عین ستون‌های select قبلی).
 *  مسیر سریع خام ($queryRaw) همین شکل را با احیای انواع (epoch-ms → Date · 0/1 → boolean)
 *  برمی‌گرداند تا نگاشت ردیف‌ها عین کد قبلی روی هر دو مسیر کار کند. */
interface ArmCatalogRecord {
  id: string;
  propertyCode: string;
  /** PN-087 — دپارتمان رکورد (tenantId) → برچسب فارسی ستون «دپارتمان» */
  tenantId: string | null;
  title: string | null;
  status: string | null;
  ownerName: string | null;
  rawOwnerName: string | null;
  ownerMobile: string | null;
  price: number | null;
  pricePerMeter: number | null;
  tradeTypeName: string | null;
  propertyTypeName: string | null;
  meterage: number | null;
  rooms: number | null;
  floor: number | null;
  buildYear: number | null;
  address: string | null;
  areaName: string | null;
  lineName: string | null;
  extractedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date;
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
  statusDate: Date | null;
  ownerNote: string | null;
}

function toPropertyData(p: PropertyBulkInput): Record<string, unknown> {
  return {
    id: p.id,
    propertyCode: p.propertyCode,
    // PN-087 (دپارتمان‌ها) — ستون tenantId دپارتمان؛ ARM خالی = default 'melk-tabriz'
    ...(p.tenantId !== undefined && p.tenantId !== null && p.tenantId !== "" ? { tenantId: p.tenantId } : {}),
    title: p.title ?? null,
    status: p.status ?? null,
    ownerCode: p.ownerCode ?? null,
    ownerName: p.ownerName ?? null,
    branchId: p.branchId ?? null,
    cityId: p.cityId ?? null,
    areaId: p.areaId ?? null,
    areaName: p.areaName ?? null,
    lineId: p.lineId ?? null,
    lineName: p.lineName ?? null,
    address: p.address ?? null,
    propertyTypeId: p.propertyTypeId ?? null,
    propertyTypeName: p.propertyTypeName ?? null,
    tradeTypeId: p.tradeTypeId ?? null,
    tradeTypeName: p.tradeTypeName ?? null,
    price: p.price ?? null,
    pricePerMeter: p.pricePerMeter ?? null,
    meterage: p.meterage ?? null,
    rooms: p.rooms ?? null,
    floor: p.floor ?? null,
    buildYear: p.buildYear ?? null,
    description: p.description ?? null,
    detailsJson: p.detailsJson ?? null,
    ownerMobile: p.ownerMobile ?? null,
    createdAt: p.createdAt ?? null,
    // P6.5-04-e-v2 — لایه ۱ حقیقت (Raw) + provenance — هرگز توسط نرمال‌سازی تغییر نمی‌کنند
    ...(p.rawPrice !== undefined ? { rawPrice: p.rawPrice } : {}),
    ...(p.rawPriceUnit !== undefined ? { rawPriceUnit: p.rawPriceUnit } : {}),
    ...(p.rawArea !== undefined ? { rawArea: p.rawArea } : {}),
    // B.3 (P6.5-04-v2) — لایه ۱ حقیقت: نام/موبایل مالک خام
    ...(p.rawOwnerName !== undefined ? { rawOwnerName: p.rawOwnerName } : {}),
    ...(p.rawOwnerMobile !== undefined ? { rawOwnerMobile: p.rawOwnerMobile } : {}),
    ...(p.rawSourceVersion !== undefined ? { rawSourceVersion: p.rawSourceVersion } : {}),
    ...(p.extractedAt !== undefined ? { extractedAt: p.extractedAt } : {}),
    ...(p.extractionBatchId !== undefined ? { extractionBatchId: p.extractionBatchId } : {}),
    ...(p.normalizationVersion !== undefined ? { normalizationVersion: p.normalizationVersion } : {}),
    // PN-002 گام ۱ — ستون‌های تازه از خود ردیف فهرست ARM
    ...(p.isRental !== undefined && p.isRental !== null ? { isRental: p.isRental } : {}),
    ...(p.depositPrice !== undefined && p.depositPrice !== null ? { depositPrice: p.depositPrice } : {}),
    ...(p.rentPrice !== undefined && p.rentPrice !== null ? { rentPrice: p.rentPrice } : {}),
    ...(p.viewCount !== undefined && p.viewCount !== null ? { viewCount: p.viewCount } : {}),
    ...(p.imageCount !== undefined && p.imageCount !== null ? { imageCount: p.imageCount } : {}),
    ...(p.addedToDivar !== undefined && p.addedToDivar !== null ? { addedToDivar: p.addedToDivar } : {}),
    ...(p.addedToInsta !== undefined && p.addedToInsta !== null ? { addedToInsta: p.addedToInsta } : {}),
    ...(p.isReposted !== undefined && p.isReposted !== null ? { isReposted: p.isReposted } : {}),
    ...(p.isTarget !== undefined && p.isTarget !== null ? { isTarget: p.isTarget } : {}),
    ...(p.armBranchTitle !== undefined && p.armBranchTitle !== null ? { armBranchTitle: p.armBranchTitle } : {}),
    ...(p.stateName !== undefined && p.stateName !== null ? { stateName: p.stateName } : {}),
    ...(p.cityName !== undefined && p.cityName !== null ? { cityName: p.cityName } : {}),
    ...(p.publicUrl !== undefined && p.publicUrl !== null ? { publicUrl: p.publicUrl } : {}),
    ...(p.statusDate !== undefined && p.statusDate !== null ? { statusDate: p.statusDate } : {}),
    // PN-087 (دپارتمان‌های جهات) — برچسب اتمی وضعیت سینک
    ...(p.syncStage !== undefined && p.syncStage !== null && p.syncStage !== "" ? { syncStage: p.syncStage } : {}),
    // PN-027 · ۵-پ-۲ — ستون‌های سایهٔ نرمال همیشه با هر نوشتن تازه می‌شوند
    ...propertyNormColumns(p),
  };
}

export class PrismaPropertyRecordRepository implements PropertyRecordRepository {
  private readonly client;

  constructor(deps?: PrismaRepoDeps) {
    this.client = resolveClient(deps);
  }

  async countAll(): Promise<number> {
    return this.client.propertyRecord.count();
  }

  async upsertBulk(
    rows: PropertyBulkInput[],
    opts: { sourceRunId: string }
  ): Promise<{ created: number; updated: number; duplicates: number; errors: number }> {
    return runBulkUpsert({
      rows,
      toData: toPropertyData,
      findExisting: (p) =>
        this.client.propertyRecord.findUnique({ where: { propertyCode: p.propertyCode } }) as Promise<Record<string, unknown> | null>,
      createRow: (data) => this.client.propertyRecord.create({ data: data as Prisma.PropertyRecordCreateInput }),
      updateRow: (data) =>
        this.client.propertyRecord.update({ where: { propertyCode: data.propertyCode as string }, data: data as Prisma.PropertyRecordUpdateInput }),
      sourceRunId: opts.sourceRunId,
      // CONSTITUTION-2.1 · قانون ۱۹ — دروازهٔ برنده در تصادم (updated_at مبدا vs lastSyncedAt)
      // فقط ردیف‌های کاتالوگ ARM (mapArmPropertyListRow) armUpdatedAt دارند؛ غنی‌سازی/
      // ملکتون بدون آن عین رفتار پیشین می‌مانند.
      authority: {
        rowTimestamp: (p) => (p as PropertyBulkInput).armUpdatedAt ?? null,
      },
    });
  }

  // ===================== P6.5-10 — خواندن‌های کاتالوگ آگهی‌های ملک تبریز =====================

  /** PN-079 — سازندهٔ مشترک شرط WHERE کاتالوگ (منبع یگانه برای فهرست و شمارش)
   *  عین منطق پیشین listArmCatalog — استخراج‌شده تا countArmCatalog همان فیلترها را
   *  با COUNT واقعی SQL اعمال کند (رفع ریشه‌ای «KPI سقف‌خورده»). */
  private buildArmCatalogWhere(filter: ArmListingCatalogFilter): Prisma.PropertyRecordWhereInput {
    const where: Prisma.PropertyRecordWhereInput = {};
    // PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان» (چندانتخابی):
    //   · departmentIn موجود → tenantId IN (...) (دپارتمان‌های انتخابی)
    //   · غایب و tenantId غایب → بدون شرط tenant = فهرست ادغامی هر چهار دپارتمان
    //   · tenantId موجود → رفتار پیشین (مسیرهای قدیمی/اکسل)
    if (filter.departmentIn && filter.departmentIn.length > 0) {
      where.tenantId = { in: filter.departmentIn };
    } else if (filter.tenantId !== undefined) {
      where.tenantId = filter.tenantId;
    }
    // PN-049/گام ۲-الف (قانون حساب کاربری) — کاربر غیر-مالک فقط رکوردهای
    // ثبت‌شده توسط خودش را می‌بیند (مالک = صفر فیلتر؛ نام تهی = fail-closed هیچ).
    if (filter.registrarNameNorm !== undefined) {
      if (filter.registrarNameNorm === "") where.id = "__pn049_deny_all__";
      else where.realtorNameNorm = filter.registrarNameNorm;
    }
    // P6521/M1 + P6530 — فیلتر وضعیت: مقادیر خام قانون‌مند (listingStateRawValues) — دقیق، بدون تخمین
    if (filter.statuses && filter.statuses.length > 0) where.status = { in: filter.statuses };
    // P6530/گام ۱ — دسته‌بندی (دقیق — مقادیر خام سامانه)
    if (filter.tradeTypes && filter.tradeTypes.length > 0) where.tradeTypeName = { in: filter.tradeTypes };
    // P6530/گام ۱ — قیمت ملک (تومان) و بازهٔ آخرین فعالیت در SQL (عدد/تاریخ — بدون نرمال‌سازی لازم)
    if (filter.priceFrom !== undefined || filter.priceTo !== undefined) {
      where.price = {};
      if (filter.priceFrom !== undefined) where.price.gte = filter.priceFrom;
      if (filter.priceTo !== undefined) where.price.lte = filter.priceTo;
    }
    if (filter.activityFrom || filter.activityTo) {
      where.createdAt = {};
      if (filter.activityFrom) where.createdAt.gte = new Date(filter.activityFrom);
      if (filter.activityTo) {
        // پایان روز شامل شود (مرز تاریخ تهران — عین الگوی M3)
        const to = new Date(filter.activityTo);
        to.setHours(23, 59, 59, 999);
        where.createdAt.lte = to;
      }
    }
    // ===================== PN-002 گام ۱ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
    if (filter.rentalType === "rental") where.isRental = true;
    if (filter.rentalType === "sale") where.isRental = false;
    if (filter.viewCountFrom !== undefined || filter.viewCountTo !== undefined) {
      where.viewCount = {};
      if (filter.viewCountFrom !== undefined) where.viewCount.gte = filter.viewCountFrom;
      if (filter.viewCountTo !== undefined) where.viewCount.lte = filter.viewCountTo;
    }
    if (filter.meterageFrom !== undefined || filter.meterageTo !== undefined) {
      where.meterage = {};
      if (filter.meterageFrom !== undefined) where.meterage.gte = filter.meterageFrom;
      if (filter.meterageTo !== undefined) where.meterage.lte = filter.meterageTo;
    }
    if (filter.roomsFrom !== undefined || filter.roomsTo !== undefined) {
      where.rooms = {};
      if (filter.roomsFrom !== undefined) where.rooms.gte = filter.roomsFrom;
      if (filter.roomsTo !== undefined) where.rooms.lte = filter.roomsTo;
    }
    if (filter.addedToDivar !== undefined) where.addedToDivar = filter.addedToDivar;
    if (filter.addedToInsta !== undefined) where.addedToInsta = filter.addedToInsta;
    if (filter.propertyTypes && filter.propertyTypes.length > 0) where.propertyTypeName = { in: filter.propertyTypes };

    // P6525 — نرمال‌سازی ورودی فیلترهای کدی/متنی با منبع یگانه
    const realtorNorm = normalizeFilterInput(filter.realtorName);
    const ownerNorm = normalizeFilterInput(filter.ownerName);
    const addrNorm = normalizeFilterInput(filter.address);

    // PN-027 · ۵-پ-۲ — فیلترهای متنی سنگین روی ستون‌های سایهٔ نرمال در سطح SQL
    // (هم‌ارز عینی JS قدیم: مالک = rawOwnerName+موبایل · آدرس = آدرس+محله+خط با ␟)
    if (realtorNorm !== "") where.realtorNameNorm = { contains: realtorNorm };
    if (ownerNorm !== "") where.ownerSearchNorm = { contains: ownerNorm };
    if (addrNorm !== "") where.addressSearchNorm = { contains: addrNorm };
    return where;
  }

  /** PN-079 — شمارش حقیقی کاتالوگ با همان فیلترهای SQL (COUNT — بدون واکشی ردیف)
   *  KPI «کل آگهی‌های ملک تبریز» از این عدد تغذیه می‌کند — هرگز سقف ردیف نمی‌خورد. */
  async countArmCatalog(filter: ArmListingCatalogFilter): Promise<number> {
    return this.client.propertyRecord.count({ where: this.buildArmCatalogWhere(filter) });
  }

  /** کاتالوگ تک‌صفحه‌ای — فیلتر کدآگهی/نام کارشناس (contains) + وضعیت‌های خام شش‌حالته (P6521/M1)؛ جدیدترین فعالیت اول
   *
   * P6525 — قانون یکسان‌سازی (رفع باگ تاریخی ۴/۵ + هم‌ارزی ي/ی و ك/ک):
   * فیلترهای کد و نام کارشناس به‌جای contains خام SQL، با نرمال‌سازی دوطرفه در JS
   * اعمال می‌شوند (نرمال هر دو سمت: ورودی و رکورد) ⇒ نتیجهٔ ارقام فارسی/عربی/لاتین
   * و حروف عربی/فارسی همیشه یکسان است. statuses در SQL می‌ماند (مقادیر خام دقیق).
   * PN-079 — total برگشتی = شمارش ردیف‌های واکشی‌شده (سقف‌خور)؛ شمارش حقیقی ← countArmCatalog. */
  async listArmCatalog(
    filter: ArmListingCatalogFilter,
    limit: number,
    /** PN-083 (بند ۱-۳) — «ui» = فقط ستون‌های فهرست (روت M1) · «full» = همه (پیش‌فرض: اکسل/ایجنت) */
    projection: CatalogProjection = "full"
  ): Promise<{ rows: ArmListingCatalogRow[]; total: number }> {
    const where = this.buildArmCatalogWhere(filter);

    // P6525 — نرمال‌سازی ورودی فیلترهای کدی/متنی با منبع یگانه
    const codeNorm = normalizeFilterInput(filter.code);
    const lineNorm = normalizeFilterInput(filter.lineName);
    const stateNorm = normalizeFilterInput(filter.stateName);
    // DIR-MULTI-AREA-001 — مجموعه‌های نرمال‌شدهٔ مناطق/محله‌های انتخابی (تطبیق دقیق با رجیستری آرم)
    const areaSet = new Set((filter.areaNames ?? []).map(normalizeFilterInput).filter(Boolean));
    const lineSet = new Set((filter.lineNames ?? []).map(normalizeFilterInput).filter(Boolean));

    // فیلترهای باقی‌مانده (کد · خط · استان · چندمنطقه) همچنان در JS — فقط این‌ها اسکن کامل می‌خواهند
    const needsJsFilter = codeNorm !== "" || lineNorm !== "" || stateNorm !== "" || areaSet.size > 0 || lineSet.size > 0;
    // با فیلتر JS، کل کاتالوگ اسکن می‌شود (قانون فهرست: تمام ردیف‌ها؛ سقف = گارد ایمنی سرور)
    const fetchTake = needsJsFilter ? LIST_SCAN_CAP : limit;

    // PN-082 (فاز ۴-۲) — مسیر سریع خام برای نمای پیش‌فرض مالک (بدون هیچ فیلتر):
    // سنجش زنده: prisma.findMany برای ۲۹٬۳۹۷ ردیف ۱۳۰۵ms صرف materialization خط‌به-خط
    // می‌کرد؛ همان SELECT با $queryRaw ۶۷۳ms است (شاهد: scripts/pn082/queryraw-profile.ts).
    // شرایط محافظ: صفر فیلتر JS + شرط tenant تنها (تک یا IN یا غایب = فهرست ادغامی PN-087)
    // — هر فیلتر/دامنهٔ کاربری → مسیر Prisma دست‌نخورده.
    const tenantCondRaw =
      typeof where.tenantId === "string"
        ? where.tenantId
        : where.tenantId && typeof where.tenantId === "object" && "in" in (where.tenantId as Record<string, unknown>)
          ? ((where.tenantId as { in: string[] }).in ?? [])
          : null;
    const fastEligible =
      !needsJsFilter &&
      filter.registrarNameNorm === undefined &&
      Object.keys(where).every((k) => k === "tenantId");

    const records: ArmCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(tenantCondRaw, fetchTake, projection)
      : await this.client.propertyRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: this.armCatalogSelect(projection),
    });

    // P6525 — تطبیق نرمال‌شده: نتیجهٔ فارسی = لاتین = عربی (ارقام) و ي = ی، ك = ک (حروف)
    // P6530/گام ۱ — مالک: نام یا موبایل · آدرس: متن کامل یا منطقه
    // PN-027 · ۵-پ-۲ — کارشناس/مالک/آدرس اکنون در SQL روی ستون‌های نرمال اعمال می‌شود؛
    // اینجا فقط فیلترهای JS باقی‌مانده (کد · خط · استان)
    const matched = needsJsFilter
      ? records.filter((r) => {
          if (codeNorm !== "" && !normalizeFilterInput(r.propertyCode).includes(codeNorm)) return false;
          if (lineNorm !== "" && !normalizeFilterInput(r.lineName).includes(lineNorm)) return false;
          if (stateNorm !== "" && !normalizeFilterInput(r.stateName).includes(stateNorm)) return false;
          // DIR-MULTI-AREA-001 — اجتماع (OR): منطقهٔ آگهی یا محلهٔ آن در انتخاب‌ها باشد
          if (areaSet.size > 0 || lineSet.size > 0) {
            const inArea = areaSet.size > 0 && areaSet.has(normalizeFilterInput(r.areaName ?? ""));
            const inLine = lineSet.size > 0 && lineSet.has(normalizeFilterInput(r.lineName ?? ""));
            if (!inArea && !inLine) return false;
          }
          return true;
        })
      : records;

    const rows: ArmListingCatalogRow[] = matched.slice(0, limit).map((r) => ({
      id: r.id,
      propertyCode: r.propertyCode,
      // PN-087 — برچسب فارسی دپارتمان (ستون «دپارتمان» فهرست M1)
      department: tenantDbValueToFa(r.tenantId),
      title: r.title,
      status: r.status,
      realtorName: r.ownerName,
      ownerName: r.rawOwnerName,
      ownerMobile: r.ownerMobile,
      price: typeof r.price === "number" ? r.price : null,
      pricePerMeter: typeof r.pricePerMeter === "number" ? r.pricePerMeter : null,
      tradeTypeName: r.tradeTypeName,
      propertyTypeName: r.propertyTypeName,
      meterage: typeof r.meterage === "number" ? r.meterage : null,
      rooms: typeof r.rooms === "number" ? r.rooms : null,
      floor: typeof r.floor === "number" ? r.floor : null,
      buildYear: typeof r.buildYear === "number" ? r.buildYear : null,
      address: r.address,
      areaName: r.areaName,
      lineName: r.lineName,
      enrichedAt: r.extractedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      // PN-002 گام ۱ — ستون‌های تازه
      isRental: r.isRental,
      depositPrice: typeof r.depositPrice === "number" ? r.depositPrice : null,
      rentPrice: typeof r.rentPrice === "number" ? r.rentPrice : null,
      viewCount: typeof r.viewCount === "number" ? r.viewCount : null,
      imageCount: typeof r.imageCount === "number" ? r.imageCount : null,
      addedToDivar: r.addedToDivar,
      addedToInsta: r.addedToInsta,
      isReposted: r.isReposted,
      isTarget: r.isTarget,
      armBranchTitle: r.armBranchTitle,
      stateName: r.stateName,
      cityName: r.cityName,
      publicUrl: r.publicUrl,
      statusDate: r.statusDate,
      ownerNote: r.ownerNote ?? null,
    }));
    return { rows, total: matched.length };
  }

  /** PN-083 (بند ۱-۳) — select پراگماتیک: نمای «ui» ستون‌های مردهٔ نمایش را واکشی نمی‌کند.
   *  نگاشت ردیف‌ها همان می‌ماند — فیلد غایب = undefined = در JSON حذف می‌شود. */
  private armCatalogSelect(projection: CatalogProjection): Prisma.PropertyRecordSelect {
    const select: Prisma.PropertyRecordSelect = {
      id: true,
      propertyCode: true,
      // PN-087 — ستون دپارتمان رکورد (→ برچسب ستون «دپارتمان» فهرست)
      tenantId: true,
      title: true,
      status: true,
      ownerName: true,
      rawOwnerName: true,
      ownerMobile: true,
      price: true,
      pricePerMeter: true,
      tradeTypeName: true,
      propertyTypeName: true,
      meterage: true,
      rooms: true,
      floor: true,
      buildYear: true,
      address: true,
      areaName: true,
      lineName: true,
      extractedAt: true,
      createdAt: true,
      updatedAt: true,
      // PN-002 گام ۱ — ستون‌های تازه
      isRental: true,
      depositPrice: true,
      rentPrice: true,
      viewCount: true,
      imageCount: true,
      addedToDivar: true,
      addedToInsta: true,
      isReposted: true,
      isTarget: true,
      armBranchTitle: true,
      stateName: true,
      cityName: true,
      publicUrl: true,
      statusDate: true,
      // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
      ownerNote: true,
    };
    if (projection === "full") return select;
    for (const col of M1_UI_DROP_COLUMNS) delete (select as Record<string, unknown>)[col];
    return select;
  }

  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ: عین select قبلی با $queryRawUnsafe.
   *  Prisma برای هر ۲۹k ردیف شیء typed می‌سازد (~۱٫۳s)؛ موتور خام SQLite همین
   *  خواندن را در ~۰٫۶s انجام می‌دهد. انواع احیا می‌شوند: تاریخ epoch-ms → Date ·
   *  بولین 0/1 → boolean — خروجی از نظر نوع عین findMany قبلی است.
   *  PN-083 (بند ۱-۳): projection="ui" ستون‌های مردهٔ نمایش را از خود SQL حذف می‌کند.
   *  PN-087: tenantCond = string (تک-دپارتمان) | string[] (چند-دپارتمان) | null (همه). */
  private async fetchArmCatalogRaw(
    tenantCond: string | string[] | null,
    take: number,
    projection: CatalogProjection = "full",
  ): Promise<ArmCatalogRecord[]> {
    const cols = projection === "ui" ? M1_UI_COLS : M1_FULL_COLS;
    // شرط tenant: رشته → =؟ · آرایه → IN (…،…) · null → بدون شرط (فهرست ادغامی)
    let tenantSql = "";
    const params: unknown[] = [];
    if (typeof tenantCond === "string") {
      tenantSql = " WHERE tenantId = ?";
      params.push(tenantCond);
    } else if (Array.isArray(tenantCond) && tenantCond.length > 0) {
      tenantSql = ` WHERE tenantId IN (${tenantCond.map(() => "?").join(",")})`;
      params.push(...tenantCond);
    }
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM PropertyRecord${tenantSql} ORDER BY createdAt DESC, id ASC LIMIT ?`,
      ...params,
      take,
    )) as Array<Record<string, unknown>>;
    // احیای انواع SQLite خام (Prisma این تبدیل را خودش انجام می‌داد)
    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt", "statusDate"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }
      for (const c of ["isRental", "addedToDivar", "addedToInsta", "isReposted", "isTarget"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }
    }
    return raw as unknown as ArmCatalogRecord[];
  }

  /** P6521/M1 — توزیع وضعیت‌های خام برای بینش شش‌حالته (groupBy status)
   *  PN-046/گام اول-۱ — tenant-scoped: پیش‌فرض 'melk-tabriz'؛ پیش از این بدون فیلتر
   *  بود و بینش وضعیت داشبورد ملکتون اعداد تبریز را نشان می‌داد (نشت بین-tenant).
   *  PN-087 — دامنهٔ tenant می‌تواند آرایهٔ دپارتمان‌ها هم باشد (فهرست ادغامی). */
  async statusBreakdown(tenantScope: string | string[] = "melk-tabriz"): Promise<Array<{ status: string | null; count: number }>> {
    const tenantId = Array.isArray(tenantScope) ? { in: tenantScope } : tenantScope;
    const grouped = await this.client.propertyRecord.groupBy({
      by: ["status"],
      where: { tenantId },
      _count: { _all: true },
    });
    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }

  /** شمارش غنی‌سازی — extractionBatchId تهی = در انتظار لایه ۲
   *  PN-046/گام اول-۱ — tenant-scoped: پیش‌فرض 'melk-tabriz' (سازگار عقبه)
   *  PN-087 — دامنهٔ tenant می‌تواند آرایهٔ دپارتمان‌ها هم باشد (فهرست ادغامی). */
  async countEnrichment(tenantScope: string | string[] = "melk-tabriz"): Promise<EnrichmentCounts> {
    const tenantId = Array.isArray(tenantScope) ? { in: tenantScope } : tenantScope;
    const [total, pending] = await Promise.all([
      this.client.propertyRecord.count({ where: { tenantId } }),
      this.client.propertyRecord.count({ where: { tenantId, extractionBatchId: null } }),
    ]);
    return { total, pending, complete: total - pending };
  }

  /** DIR-M1-DEPT-001 (اولاً · دستور مالک «تغییرات در کاشی‌ها/گام دوم») — آمار کاتالوگ
   *  به تفکیک دپارتمان برای چهار KPI کارت M1:
   *  کل آگهی‌ها · اطلاعات مالک و آدرس تکمیل‌شده · آگهی امروز · کارشناسان فعال.
   *  semantic صادقانهٔ میدانی (قانون ۱۶): پوشش هر شاخص از ستون‌های واقعی رکورد —
   *  rawOwnerName + ownerMobile (تماس مالک) و address (آدرس) — نه برچسب دستهٔ استخراج.
   *  «امروز» با مرز نیمه‌شب تقویمی تهران (عین DIR-TODAY-DROP-001 — پارامتر dayStart).
   *  همیشه هر چهار دپارتمان برگردانده می‌شود — مستقل از فیلتر جاری فهرست. */
  async departmentCatalogStats(dayStart: Date): Promise<DepartmentCatalogStat[]> {
    // tenantهای کاتالوگ (چهار دپارتمان رجیستری + هر tenant دیگرِ ممکن) — مقادیر DB یکتا
    const tenantRows = await this.client.propertyRecord.groupBy({
      by: ["tenantId"],
      _count: { _all: true },
    });
    const tenants = tenantRows
      .map((g) => g.tenantId)
      .filter((t): t is string => t !== null && t !== "");
    if (tenants.length === 0) return [];

    const ownerFields = { rawOwnerName: { not: null }, ownerMobile: { not: null } } as const;
    const [ownerCompleteRows, addressRows, bothRows, todayRows, realtorRows] = await Promise.all([
      // تماس مالک کامل (نام + موبایل)
      this.client.propertyRecord.groupBy({ by: ["tenantId"], where: { ...ownerFields }, _count: { _all: true } }),
      // آدرس پر
      this.client.propertyRecord.groupBy({ by: ["tenantId"], where: { address: { not: null } }, _count: { _all: true } }),
      // مالک + آدرس هر دو (شاخص KPI «اطلاعات مالک و آدرس تکمیل‌شده»)
      this.client.propertyRecord.groupBy({
        by: ["tenantId"],
        where: { ...ownerFields, address: { not: null } },
        _count: { _all: true },
      }),
      // آگهی امروز (مرز نیمه‌شب تهران)
      this.client.propertyRecord.groupBy({
        by: ["tenantId"],
        where: { tenantId: { in: tenants }, createdAt: { gte: dayStart } },
        _count: { _all: true },
      }),
      // کارشناسان فعال — گروه (tenantId × ownerName) بعد شمارش متمایز در JS
      this.client.propertyRecord.groupBy({
        by: ["tenantId", "ownerName"],
        where: { tenantId: { in: tenants }, ownerName: { not: null } },
      }),
    ]);

    const map = (rows: Array<{ tenantId: string | null; _count: { _all: number } }>) =>
      new Map(rows.map((r) => [r.tenantId ?? "", r._count._all]));
    const ownerComplete = map(ownerCompleteRows);
    const addressComplete = map(addressRows);
    const bothComplete = map(bothRows);
    const today = map(todayRows);
    const realtorsByTenant = new Map<string, number>();
    for (const r of realtorRows) {
      if (r.tenantId === null || !r.ownerName) continue;
      realtorsByTenant.set(r.tenantId, (realtorsByTenant.get(r.tenantId) ?? 0) + 1);
    }
    const totalByTenant = new Map(tenantRows.map((g) => [g.tenantId ?? "", g._count._all]));

    return tenants.map((t) => ({
      tenantId: t,
      total: totalByTenant.get(t) ?? 0,
      ownerComplete: ownerComplete.get(t) ?? 0,
      addressComplete: addressComplete.get(t) ?? 0,
      ownerAddressComplete: bothComplete.get(t) ?? 0,
      todayCount: today.get(t) ?? 0,
      activeRealtors: realtorsByTenant.get(t) ?? 0,
    }));
  }

  /** PN-084 (دستور ۳) — آمار «اطلاعات مالک (دپارتمان‌های سه‌گانه)» برای KPI ششم M1:
   *  شمار رکوردهای دارای موبایل مالک (withOwnerMobile) + مالکان متمایز
   *  (distinctOwners — groupBy tenantId × ownerMobile) + آخرین Worker استخراج
   *  هر دپارتمان از SyncJobState (dept-extract-*). صدقانه از ستون واقعی رکورد —
   *  قانون ۱۶: بی‌اعتبارنامه صفر واقعی (صفر جعل)؛ موبایل کارشناس جا زده نمی‌شود. */
  async ownerExtractionStats(): Promise<OwnerExtractionStat[]> {
    const deptTenants = [TENANT_DB_VALUES.kalanshahr, TENANT_DB_VALUES.royalmelk, TENANT_DB_VALUES.azarmelk];
    // آخرین Worker استخراج هر دپارتمان (dept-extract-* — قانون ۹: Worker مستقل)
    type DeptExtractJob = { jobId: string; status: string; updatedAt: Date };
    const jobRows: DeptExtractJob[] = await this.client.syncJobState
      .findMany({
        where: { jobId: { in: ["dept-extract-kalanshahr", "dept-extract-royalmelk", "dept-extract-azarmelk"] } },
        select: { jobId: true, status: true, updatedAt: true },
      })
      .catch(() => [] as DeptExtractJob[]);
    const [distinctRows, withMobileRows] = await Promise.all([
      // مالکان متمایز — گروه (tenantId × ownerMobile)، سپس شمارش در JS
      this.client.propertyRecord.groupBy({
        by: ["tenantId", "ownerMobile"],
        where: { tenantId: { in: deptTenants }, ownerMobile: { not: null } },
      }),
      // رکوردهای واقعی دارای موبایل مالک
      this.client.propertyRecord.groupBy({
        by: ["tenantId"],
        where: { tenantId: { in: deptTenants }, ownerMobile: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const withOwnerMobileMap = new Map<string, number>(
      withMobileRows.map((r) => [r.tenantId ?? "", r._count._all] as [string, number]),
    );
    const distinctOwnersMap = new Map<string, number>();
    for (const r of distinctRows) {
      if (r.tenantId) distinctOwnersMap.set(r.tenantId, (distinctOwnersMap.get(r.tenantId) ?? 0) + 1);
    }
    const jobByTenant = new Map<string, DeptExtractJob>(jobRows.map((j) => [j.jobId.replace("dept-extract-", ""), j]));
    return deptTenants.map((t) => {
      const job = jobByTenant.get(t);
      return {
        tenantId: t,
        fa: tenantDbValueToFa(t) ?? t,
        withOwnerMobile: withOwnerMobileMap.get(t) ?? 0,
        distinctOwners: distinctOwnersMap.get(t) ?? 0,
        lastWorkerAt: job ? job.updatedAt.toISOString() : null,
        lastWorkerStatus: job?.status ?? null,
      };
    });
  }

  /** DIR-M1-TIER-001 (ثانیاً · دستور مالک — سه وضعیت فایل طلایی/نقره‌ای/برنزی) —
   *  رکوردهای فروش هر چهار دپارتمان (tenantId × منطقه × نوع ملک × قیمت هر متر)
   *  برای میانهٔ گروه همتا. فیلتر SQL سبک: فقط فروش + قیمت هر متر مثبت (ستون ایندکسی price/meterage).
   *  محاسبهٔ میانه در computeSaleSegmentMedians (رجیستری listing-tier.ts) — کش ۶۰ث روت دور آن می‌نشیند. */
  async saleTierSegments(): Promise<SaleTierSegmentRow[]> {
    const records = await this.client.propertyRecord.findMany({
      where: { tradeTypeName: "فروش", pricePerMeter: { gt: 0 } },
      select: { tenantId: true, areaName: true, propertyTypeName: true, pricePerMeter: true },
    });
    return records.map((r) => ({
      tenantId: r.tenantId,
      areaName: r.areaName,
      propertyTypeName: r.propertyTypeName,
      pricePerMeter: r.pricePerMeter,
    }));
  }

  /** برش ردیف‌های در انتظار غنی‌سازی — جدیدترین اول (بیشترین ارزش فوری) */
  async listPendingEnrichment(maxRows: number, rowIds?: string[]): Promise<PendingEnrichmentRow[]> {
    const where: Prisma.PropertyRecordWhereInput =
      rowIds && rowIds.length > 0
        ? { id: { in: rowIds } }
        : { extractionBatchId: null };
    const records = await this.client.propertyRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: maxRows,
      select: { id: true, propertyCode: true },
    });
    return records.map((r) => ({ id: r.id, naturalKey: r.propertyCode }));
  }

  /** P6.5-11 (بند پ-۵) — تماس مالک ملک بر اساس کدآگهی‌ها (دسته‌ای)
   * فقط خواندن ستون‌های موجود: rawOwnerName (لایه ۱ حقیقت) + ownerMobile (نرمال‌شده) */
  async findOwnerContactsByCodes(
    propertyCodes: string[]
  ): Promise<Array<{ propertyCode: string; ownerName: string | null; ownerMobile: string | null }>> {
    if (propertyCodes.length === 0) return [];
    const codes = [...new Set(propertyCodes)];
    const records = await this.client.propertyRecord.findMany({
      where: { propertyCode: { in: codes } },
      select: { propertyCode: true, rawOwnerName: true, ownerMobile: true },
    });
    return records.map((r) => ({ propertyCode: r.propertyCode, ownerName: r.rawOwnerName, ownerMobile: r.ownerMobile }));
  }

  // ---- PN-060 (دستور الف مالک) — کارشناس ثبت‌کنندهٔ آگهی (relatedRealtor رجیستری آگهی‌ها)
  // فقط خواندن ستون‌های موجود — هیچ نوشتنی انجام نمی‌شود (قانون دادهٔ خام/مقدس).
  // نکتهٔ نگاشت: ownerName = کارشناس ثبت‌کننده · rawOwnerName = مالک واقعی (عین unified-graph-service).
  async findRegistrarNamesByCodes(
    propertyCodes: string[]
  ): Promise<Array<{ propertyCode: string; registrarCode: string | null; registrarName: string | null }>> {
    if (propertyCodes.length === 0) return [];
    const codes = [...new Set(propertyCodes)];
    const records = await this.client.propertyRecord.findMany({
      where: { propertyCode: { in: codes } },
      select: { propertyCode: true, ownerCode: true, ownerName: true },
    });
    return records.map((r) => ({
      propertyCode: r.propertyCode,
      registrarCode: r.ownerCode,
      registrarName: r.ownerName,
    }));
  }

  // ---- P6546/گام صفر — تشخیص کدهای غایب از سامانهٔ عمومی ----
  async findExistingCodes(codes: string[]): Promise<string[]> {
    if (codes.length === 0) return [];
    const uniq = [...new Set(codes)];
    const records = await this.client.propertyRecord.findMany({
      where: { propertyCode: { in: uniq } },
      select: { propertyCode: true },
    });
    return records.map((r) => r.propertyCode);
  }

  // ---- P6546/گام پنجم — به‌روزرسانی هدفمند (غنی‌سازی چند-منبعی) ----
  async updateCatalogFields(propertyCode: string, patch: Record<string, string | number | null>): Promise<void> {
    await this.client.propertyRecord.update({
      where: { propertyCode },
      data: patch as Prisma.PropertyRecordUpdateInput,
    });
  }

  /** PN-039 (گام ۴) — یادداشت مالک: تنها مسیر نوشتن این ستون — سینک ARM هرگز نمی‌نویسد */
  async updateOwnerNote(id: string, note: string | null): Promise<{ id: string; ownerNote: string | null }> {
    const row = await this.client.propertyRecord.update({
      where: { id },
      data: { ownerNote: note },
      select: { id: true, ownerNote: true },
    });
    return { id: row.id, ownerNote: row.ownerNote ?? null };
  }
}
