/**
 * PrismaRequestRepository — پیاده‌سازی Prisma قرارداد RequestRepository
 * ------------------------------------------------------
 * کوئری‌ها عین روت‌های قبل از مهاجرت (بدون تغییر معنایی):
 *  • findById            ← db.requestRecord.findUnique({ where: { id } })
 *  • findByIdWithEventsDesc ← findUnique + include events (createdAt نزولی)
 *  • updateEventArmSync  ← db.requestEventRecord.update({ where: { id }, data })
 * P6.5-10: خواندن‌های کاتالوگ «درخواست‌های ملک تبریز» — فیلتر کد/کارشناس،
 * شمارش غنی‌سازی و برش ردیف‌های در انتظار (لایه ۲ تماس درخواست‌دهنده).
 */
import type { Prisma } from "@prisma/client";
import type {
  ArmRequestBulkRow,
  ArmRequestCatalogFilter,
  ArmRequestCatalogRow,
  DepartmentRequestCatalogStat,
  EnrichmentCounts,
  PendingEnrichmentRow,
  RequestEventArmSyncInput,
  RequestRecordDTO,
  RequestRepository,
  RequestWithEventsDTO,
  CatalogProjection,
} from "../interfaces";
import { resolveClient, runBulkUpsert, type PrismaRepoDeps } from "./base";
import { requestNormColumns } from "@/lib/search-norm";
// PN-087 — برچسب فارسی دپارتمان از tenantId (منبع یگانه tenants.ts)
import { tenantDbValueToFa } from "@/lib/tenants";
// P6525 — قانون یکسان‌سازی ورودی: منبع یگانهٔ نگاشت ارقام/حروف (رفع باگ ۴/۵)
import { normalizeFilterInput } from "@/lib/normalize-input";

/** P6525 — سقف اسکن فیلترهای نرمال‌شدهٔ JS (قانون فهرست: تمام ردیف‌ها؛ هم‌راستا با سقف ایمنی روت ۴۰٬۰۰۰)
 *  PN-079 — ارتقای ۲۵٬۰۰۰ → ۴۰٬۰۰۰ (عین property.repository — رفع KPI سقف‌خورده) */
const LIST_SCAN_CAP = 40_000;

/** PN-083 (بند ۱-۳ · ۱۴۰۵/۰۹/۱۷) — ستون‌های مردهٔ نمایش M2 (سنجش rg زنده = صفر استفاده)
 *  DIR-MKT-EXPERT-BRANCH-PURGE-001 (گام سوم مالک) — armBranchTitle از حذف‌شده‌ها برگشت:
 *  fallback شعبهٔ رکوردهای MKT است (آژانس خود رکورد وقتی کارشناس شعبهٔ ثبت‌شده ندارد). */
const M2_UI_DROP_COLUMNS: ReadonlySet<string> = new Set([
  "stateName", "cityName", "platform", "customerDescription", "ownerNote",
  "deposit", "confirmSms", "notifyMe", "changeable",
  "depositBudget", "rentBudget", "userPaymentMethodName", "userSeriousityName",
  "luxury", "occasion", "updatedAt", "extractedAt",
]);

/** ستون‌های کوئری خام نمای کامل (پیش‌فرض — عین رفتار قبل) */
const M2_FULL_COLS =
  "id,requestCode,tenantId,title,status,actorName,customerName,rawCustomerName,customerMobile,areaNamesJson,json_array_length(lineNamesJson) AS lineCount,tradeTypeName,userPaymentMethodName,userSeriousityName,urgent,luxury,changeable,propertyTypeName,buildingTypeName,priceFrom,priceTo,depositBudget,rentBudget,extractedAt,createdAt,updatedAt,spaceFrom,spaceTo,roomsFrom,roomsTo,floorFrom,floorTo,buildYearFrom,buildYearTo,sanadNames,constructTypeNames,sideNames,occasion,deposit,confirmSms,notifyMe,changeWithNames,armBranchTitle,stateName,cityName,platform,customerDescription,ownerNote";

/** ستون‌های کوئری خام نمای ui — همان فهرست منهای ستون‌های مردهٔ نمایش (عین منطق M1) */
const M2_UI_COLS = M2_FULL_COLS.split(",")
  .filter((c) => {
    const bare = c.trim().split(" ")[0]; // "json_array_length(...) AS lineCount" → json_array_length
    return !M2_UI_DROP_COLUMNS.has(bare) && !M2_UI_DROP_COLUMNS.has(c.trim());
  })
  .join(",");

/** P6521/M2 — تجزیهٔ امن areaNamesJson («["ولیعصر","خاوران"]»)؛ ورودی خراب = آرایهٔ خالی */
function parseAreaNamesJson(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  } catch {
    return [];
  }
}

/** PN-082 (فاز ۴-۲ · دستور مالک ۱۴۰۵/۰۹/۱۶) — شکل رکورد کاتالوگ درخواست.
 *  مسیر سریع خام $queryRaw همین شکل را برمی‌گرداند؛ `lineCount` با
 *  json_array_length در خود SQL محاسبه می‌شود (صفر parse جاوااسکریپت).
 *  شاهد PN-082: آرایهٔ lineNames (۶۱٫۷MB — ۴۲٪ پاسخ ۱۴۶MB) هرگز در UI رندر نمی‌شد. */
interface ArmRequestCatalogRecord {
  id: string;
  requestCode: string;
  /** PN-087 — دپارتمان رکورد (tenantId) → برچسب فارسی ستون «دپارتمان» */
  tenantId: string | null;
  title: string | null;
  status: string | null;
  actorName: string | null;
  customerName: string | null;
  rawCustomerName: string | null;
  customerMobile: string | null;
  areaNamesJson: string | null;
  lineNamesJson: string | null;
  /** فقط در مسیر خام (json_array_length در SQL) — مسیر Prisma آن را نمی‌سازد */
  lineCount?: number | null;
  tradeTypeName: string | null;
  userPaymentMethodName: string | null;
  userSeriousityName: string | null;
  urgent: boolean | null;
  luxury: boolean | null;
  changeable: boolean | null;
  propertyTypeName: string | null;
  buildingTypeName: string | null;
  priceFrom: number | null;
  priceTo: number | null;
  depositBudget: number | null;
  rentBudget: number | null;
  extractedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date;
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
  ownerNote: string | null;
}

export function toArmRequestData(r: ArmRequestBulkRow): Record<string, unknown> {
  return {
    id: r.id,
    // DIR-M2-REQ-EXTRACT-001 — منبع سینک: دپارتمان جهات یا میراثی 'arm'
    source: r.source ?? "arm",
    // DIR-M2-REQ-EXTRACT-001 — ستون tenantId دپارتمان (فهرست ادغامی M2 از SYNC_SOURCES می‌خواند)
    ...(r.tenantId ? { tenantId: r.tenantId } : {}),
    customerName: r.customerName ?? null,
    customerMobile: r.customerMobile ?? null,
    status: r.status ?? "ready",
    requestCode: r.requestCode,
    actorCode: r.actorCode ?? "arm",
    // P6.5-10 — نام کارشناس ثبت‌کننده و عنوان درخواست عین فهرست ARM
    ...(r.actorName !== undefined ? { actorName: r.actorName } : {}),
    ...(r.title !== undefined ? { title: r.title } : {}),
    ...(r.createdAt ? { createdAt: r.createdAt } : {}),
    // P6521/M2 — منطقه‌های منتخب درخواست (متن ساده) از جزئیات ARM
    ...(r.areaNames !== undefined && r.areaNames !== null && r.areaNames.length > 0
      ? { areaNamesJson: JSON.stringify(r.areaNames) }
      : {}),
    // P6547/گام دوم — محله‌های منتخب درخواست (line[] خود ردیف فهرست ARM)
    ...(r.lineNames !== undefined && r.lineNames !== null && r.lineNames.length > 0
      ? { lineNamesJson: JSON.stringify(r.lineNames) }
      : {}),
    // P6530/گام ۲ — دسته‌بندی درخواست + بازهٔ قیمت متقاضی از جزئیات ARM
    ...(r.tradeTypeName !== undefined ? { tradeTypeName: r.tradeTypeName } : {}),
    // P6546/گام دوم — نوع ملک + نوع ساختمان درخواستی از جزئیات ARM
    ...(r.propertyTypeName !== undefined ? { propertyTypeName: r.propertyTypeName } : {}),
    ...(r.buildingTypeName !== undefined ? { buildingTypeName: r.buildingTypeName } : {}),
    ...(r.priceFrom !== undefined && r.priceFrom !== null ? { priceFrom: r.priceFrom } : {}),
    ...(r.priceTo !== undefined && r.priceTo !== null ? { priceTo: r.priceTo } : {}),
    // P6547/گام دوم — روش پرداخت/جدیت/فوریت/لوکس/قابل معاوضه از خود ردیف فهرست ARM
    ...(r.paymentMethodName !== undefined && r.paymentMethodName !== null ? { userPaymentMethodName: r.paymentMethodName } : {}),
    ...(r.seriousnessName !== undefined && r.seriousnessName !== null ? { userSeriousityName: r.seriousnessName } : {}),
    ...(r.urgent !== undefined && r.urgent !== null ? { urgent: r.urgent } : {}),
    ...(r.luxury !== undefined && r.luxury !== null ? { luxury: r.luxury } : {}),
    ...(r.changeable !== undefined && r.changeable !== null ? { changeable: r.changeable } : {}),
    // B.3 (P6.5-04-v2) — لایه ۱ حقیقت: نام/موبایل مشتری خام
    ...(r.rawCustomerName !== undefined ? { rawCustomerName: r.rawCustomerName } : {}),
    ...(r.rawCustomerMobile !== undefined ? { rawCustomerMobile: r.rawCustomerMobile } : {}),
    // P6.5-04-e-v2 — provenance سه‌لایه حقیقت
    ...(r.rawSourceVersion !== undefined ? { rawSourceVersion: r.rawSourceVersion } : {}),
    ...(r.extractedAt !== undefined ? { extractedAt: r.extractedAt } : {}),
    ...(r.extractionBatchId !== undefined ? { extractionBatchId: r.extractionBatchId } : {}),
    ...(r.normalizationVersion !== undefined ? { normalizationVersion: r.normalizationVersion } : {}),
    // PN-002 گام ۲ — ستون‌های تازه از inputs خود ردیف فهرست ARM
    ...(r.spaceFrom !== undefined && r.spaceFrom !== null ? { spaceFrom: r.spaceFrom } : {}),
    ...(r.spaceTo !== undefined && r.spaceTo !== null ? { spaceTo: r.spaceTo } : {}),
    ...(r.roomsFrom !== undefined && r.roomsFrom !== null ? { roomsFrom: r.roomsFrom } : {}),
    ...(r.roomsTo !== undefined && r.roomsTo !== null ? { roomsTo: r.roomsTo } : {}),
    ...(r.floorFrom !== undefined && r.floorFrom !== null ? { floorFrom: r.floorFrom } : {}),
    ...(r.floorTo !== undefined && r.floorTo !== null ? { floorTo: r.floorTo } : {}),
    ...(r.buildYearFrom !== undefined && r.buildYearFrom !== null ? { buildYearFrom: r.buildYearFrom } : {}),
    ...(r.buildYearTo !== undefined && r.buildYearTo !== null ? { buildYearTo: r.buildYearTo } : {}),
    ...(r.sanadNames !== undefined && r.sanadNames !== null ? { sanadNames: r.sanadNames } : {}),
    ...(r.constructTypeNames !== undefined && r.constructTypeNames !== null ? { constructTypeNames: r.constructTypeNames } : {}),
    ...(r.sideNames !== undefined && r.sideNames !== null ? { sideNames: r.sideNames } : {}),
    ...(r.occasion !== undefined && r.occasion !== null ? { occasion: r.occasion } : {}),
    ...(r.deposit !== undefined && r.deposit !== null ? { deposit: r.deposit } : {}),
    ...(r.confirmSms !== undefined && r.confirmSms !== null ? { confirmSms: r.confirmSms } : {}),
    ...(r.notifyMe !== undefined && r.notifyMe !== null ? { notifyMe: r.notifyMe } : {}),
    ...(r.changeWithNames !== undefined && r.changeWithNames !== null ? { changeWithNames: r.changeWithNames } : {}),
    ...(r.armBranchTitle !== undefined && r.armBranchTitle !== null ? { armBranchTitle: r.armBranchTitle } : {}),
    ...(r.countryName !== undefined && r.countryName !== null ? { countryName: r.countryName } : {}),
    ...(r.stateName !== undefined && r.stateName !== null ? { stateName: r.stateName } : {}),
    ...(r.cityName !== undefined && r.cityName !== null ? { cityName: r.cityName } : {}),
    ...(r.platform !== undefined && r.platform !== null ? { platform: r.platform } : {}),
    ...(r.customerDescription !== undefined && r.customerDescription !== null ? { customerDescription: r.customerDescription } : {}),
    // PN-027 · ۵-پ-۱ — ستون‌های سایهٔ نرمال همیشه با هر نوشتن تازه می‌شوند
    ...requestNormColumns(r),
  };
}

export class PrismaRequestRepository implements RequestRepository {
  private readonly client;

  constructor(deps?: PrismaRepoDeps) {
    this.client = resolveClient(deps);
  }

  async findById(id: string): Promise<RequestRecordDTO | null> {
    return this.client.requestRecord.findUnique({ where: { id } });
  }

  async findByIdWithEventsDesc(id: string): Promise<RequestWithEventsDTO | null> {
    return this.client.requestRecord.findUnique({
      where: { id },
      include: { events: { orderBy: { createdAt: "desc" } } },
    });
  }

  async updateEventArmSync(eventId: string, input: RequestEventArmSyncInput): Promise<void> {
    await this.client.requestEventRecord.update({
      where: { id: eventId },
      data: {
        armEventId: input.armEventId,
        armSyncedAt: input.armSyncedAt,
        armPropertyId: input.armPropertyId,
        armSyncJson: input.armSyncJson,
      },
    });
  }

  /**
   * P6.5-03 — درج/به‌روزرسانی انبوه درخواست‌های ARM (§۱.۲ طراحی):
   * source='arm' + کلید طبیعی requestCode (ستون افزودنی @unique).
   * merge non-null: actorCode/id/source هرگز با تهی بازنویسی نمی‌شوند؛
   * رکوردهای دستی موجود (source='manual') با این کلید تصادم نمی‌کنند (requestCode تهی).
   */
  async upsertArmBulk(rows: ArmRequestBulkRow[], opts: { sourceRunId: string }): Promise<{ created: number; updated: number; duplicates: number; errors: number }> {
    return runBulkUpsert({
      rows,
      toData: toArmRequestData,
      findExisting: (r) => this.client.requestRecord.findUnique({ where: { requestCode: r.requestCode } }) as Promise<Record<string, unknown> | null>,
      createRow: (data) => this.client.requestRecord.create({ data: data as Prisma.RequestRecordCreateInput }),
      updateRow: (data) => this.client.requestRecord.update({ where: { requestCode: data.requestCode as string }, data: data as Prisma.RequestRecordUpdateInput }),
      sourceRunId: opts.sourceRunId,
      // P6.5-10 — RequestRecord ستون syncedAt ندارد (کشف تست؛ رفع خطای Unknown argument)
      touchSyncedAt: false,
      // CONSTITUTION-2.1 · قانون ۱۹ — دروازهٔ برنده در تصادم (updated_at مبدا vs lastSyncedAt)؛
      // فقط ردیف‌های کاتالوگ ARM (mapArmRequestListRow) armUpdatedAt دارند.
      authority: {
        rowTimestamp: (r) => (r as ArmRequestBulkRow).armUpdatedAt ?? null,
      },
    });
  }

  // ===================== P6.5-10 — خواندن‌های کاتالوگ درخواست‌های ملک تبریز =====================

  /** کاتالوگ تک‌صفحه‌ای درخواست‌های ARM — P6530/گام ۲: فیلتر تمام ستون‌های فهرست؛ جدیدترین اول
   *
   * P6525 — قانون یکسان‌سازی (رفع باگ تاریخی ۴/۵ + هم‌ارزی ي/ی و ك/ک):
   * فیلترهای کد و نام کارشناس با نرمال‌سازی دوطرفه در JS اعمال می‌شوند
   * (نرمال هر دو سمت) ⇒ نتیجهٔ ارقام فارسی/عربی/لاتین و حروف همیشه یکسان است. */
  /** PN-079 — سازندهٔ مشترک شرط WHERE کاتالوگ درخواست (منبع یگانه فهرست/شمارش)
   *  عین منطق پیشین listArmCatalog — استخراج‌شده تا countArmCatalog همان فیلترها را
   *  با COUNT واقعی SQL اعمال کند (رفع ریشه‌ای «KPI سقف‌خورده»). */
  private buildArmCatalogWhere(filter: ArmRequestCatalogFilter): Prisma.RequestRecordWhereInput {
    // PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان» + منابع سینک چهار دپارتمان:
    //   · departmentIn موجود → tenantId IN (...) · source در منابع سینک
    //   · غیب و tenantId غایب → فهرست ادغامی هر چهار دپارتمان (بدون شرط tenant)
    //   · tenantId موجود → رفتار پیشین (تبریز + source='arm')
    // منابع سینک: arm (تبریز) + کلیدهای سه دپارتمان جهات (درخواست‌های ثبت‌شده
    // توسط کارشناسان دپارتمان — نیازمند اعتبارنامه، رزرو پذیرایی آینده).
    // DIR-MKT-EXPAND-002 · گام سوم — + melketun (MKT — CRM اختصاصی Vtiger)
    const SYNC_SOURCES = ["arm", "kalanshahr", "royalmelk", "azarmelk", "melketun"];
    const where: Prisma.RequestRecordWhereInput = {} as Prisma.RequestRecordWhereInput;
    if (filter.departmentIn && filter.departmentIn.length > 0) {
      where.tenantId = { in: filter.departmentIn };
      where.source = { in: SYNC_SOURCES };
    } else if (filter.tenantId !== undefined) {
      where.tenantId = filter.tenantId;
      where.source = "arm";
    } else {
      // فهرست ادغادی PN-087 — هر چهار دپارتمان؛ درخواست‌های دستی (manual/auto) جدا می‌مانند
      where.source = { in: SYNC_SOURCES };
    }

    // PN-049/گام ۲-الف (قانون حساب کاربری) — کاربر غیر-مالک فقط رکوردهای
    // ثبت‌شده توسط خودش را می‌بیند (مالک = صفر فیلتر؛ نام تهی = fail-closed هیچ).
    if (filter.registrarNameNorm !== undefined) {
      if (filter.registrarNameNorm === "") where.id = "__pn049_deny_all__";
      else where.actorNameNorm = filter.registrarNameNorm;
    }

    // P6530/گام ۲ — فیلترهای SQL: وضعیت (IN یا NOT IN برای «سایر») · دسته‌بندی · تاریخ · قیمت
    const statuses = filter.statuses ?? [];
    if (filter.statusesIncludesOther && (filter.statusesExcluded ?? []).length > 0) {
      // «سایر» = نقیض پنج‌گانهٔ اصلی — NOT IN با فهرست کامل مستثنی‌شده‌ها
      // (هرگز خالی NOT IN نمی‌شود؛ آرایهٔ خالی = بدون فیلتر — رفع باگ گام ۲)
      where.NOT = { status: { in: filter.statusesExcluded! } };
    } else if (statuses.length > 0) {
      where.status = { in: statuses };
    }
    if (filter.tradeTypes && filter.tradeTypes.length > 0) where.tradeTypeName = { in: filter.tradeTypes };
    if (filter.dateFrom || filter.dateTo) {
      where.createdAt = {};
      if (filter.dateFrom) where.createdAt.gte = new Date(filter.dateFrom);
      if (filter.dateTo) {
        const to = new Date(filter.dateTo);
        to.setHours(23, 59, 59, 999); // مرز روز فراگیر (عین الگوی M1/M3)
        where.createdAt.lte = to;
      }
    }
    // قیمت متقاضی — هم‌پوشانی بازه‌ها (ردیف [از۱،تا۱] با فیلتر [از۲،تا۲] اگر تا۱ ≥ از۲ و از۱ ≤ تا۲)
    // نکته: بدون Infinity (Prisma serial نمی‌کند) — بندها شرطی ساخته می‌شوند؛
    // ردیف بدون هیچ کران قیمتی با فیلتر قیمت تطبیق نمی‌خورد
    if (filter.priceFrom !== undefined || filter.priceTo !== undefined) {
      const f = filter.priceFrom;
      const t = filter.priceTo;
      const priceAnd: Prisma.RequestRecordWhereInput[] = [
        // ردیف باید دست‌کم یک کران قیمت داشته باشد
        { OR: [{ priceFrom: { not: null } }, { priceTo: { not: null } }] },
      ];
      // کران پایین ردیف با کران بالای فیلتر: priceFrom تهی یا ≤ t (فقط وقتی t تعریف شده)
      if (t !== undefined) {
        priceAnd.push({ OR: [{ priceFrom: null }, { priceFrom: { lte: t } }] });
      }
      // کران بالای ردیف با کران پایین فیلتر: priceTo تهی یا ≥ f (فقط وقتی f تعریف شده)
      if (f !== undefined) {
        priceAnd.push({ OR: [{ priceTo: null }, { priceTo: { gte: f } }] });
      }
      where.AND = priceAnd;
    }

    // ===================== PN-002 گام ۲ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
    const extraAnd: Prisma.RequestRecordWhereInput[] = [];
    if (filter.spaceFrom !== undefined || filter.spaceTo !== undefined) {
      const spaceAnd: Prisma.RequestRecordWhereInput[] = [{ OR: [{ spaceFrom: { not: null } }, { spaceTo: { not: null } }] }];
      if (filter.spaceTo !== undefined) spaceAnd.push({ OR: [{ spaceFrom: null }, { spaceFrom: { lte: filter.spaceTo } }] });
      if (filter.spaceFrom !== undefined) spaceAnd.push({ OR: [{ spaceTo: null }, { spaceTo: { gte: filter.spaceFrom } }] });
      extraAnd.push(...spaceAnd);
    }
    if (filter.roomsFrom !== undefined || filter.roomsTo !== undefined) {
      where.roomsFrom = {};
      if (filter.roomsFrom !== undefined) where.roomsFrom.gte = filter.roomsFrom;
      if (filter.roomsTo !== undefined) where.roomsFrom.lte = filter.roomsTo;
    }
    if (filter.floorFrom !== undefined || filter.floorTo !== undefined) {
      where.floorFrom = {};
      if (filter.floorFrom !== undefined) where.floorFrom.gte = filter.floorFrom;
      if (filter.floorTo !== undefined) where.floorFrom.lte = filter.floorTo;
    }
    if (filter.buildYearFrom !== undefined || filter.buildYearTo !== undefined) {
      where.buildYearFrom = {};
      if (filter.buildYearFrom !== undefined) where.buildYearFrom.gte = filter.buildYearFrom;
      if (filter.buildYearTo !== undefined) where.buildYearFrom.lte = filter.buildYearTo;
    }
    if (filter.urgentOnly) where.urgent = true;
    if (filter.luxuryOnly) where.luxury = true;
    if (filter.occasionOnly) where.occasion = true;
    if (filter.propertyTypes && filter.propertyTypes.length > 0) where.propertyTypeName = { in: filter.propertyTypes };
    if (filter.buildingTypes && filter.buildingTypes.length > 0) where.buildingTypeName = { in: filter.buildingTypes };
    if (extraAnd.length > 0) where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...extraAnd];

    // P6525 — نرمال‌سازی ورودی فیلترهای کدی/متنی با منبع یگانه + P6530/گام ۲ (متقاضی/مناطق)
    const realtorNorm = normalizeFilterInput(filter.realtorName);
    const customerNorm = normalizeFilterInput(filter.customerName);
    const sanadNorm = normalizeFilterInput(filter.sanad);

    // PN-027 · ۵-پ-۱ — فیلترهای متنی سنگین روی ستون‌های سایهٔ نرمال در سطح SQL
    // (هم‌ارز عینی JS قدیم: نام+موبایل با ␟ ترکیب شده‌اند — تطبیق کاذب بین‌مرزی ناممکن)
    if (customerNorm !== "") where.customerNameNorm = { contains: customerNorm };
    if (sanadNorm !== "") where.sanadNamesNorm = { contains: sanadNorm };
    if (realtorNorm !== "") where.actorNameNorm = { contains: realtorNorm };
    return where;
  }

  /** PN-079 — شمارش حقیقی کاتالوگ درخواست با همان فیلترهای SQL (COUNT — بدون واکشی ردیف)
   *  KPI «کل درخواست‌های ملک تبریز» از این عدد تغذیه می‌کند — هرگز سقف ردیف نمی‌خورد. */
  async countArmCatalog(filter: ArmRequestCatalogFilter): Promise<number> {
    return this.client.requestRecord.count({ where: this.buildArmCatalogWhere(filter) });
  }

  /** DIR-step2-GOLDEN300 (بهینه‌سازی فراژرف ایجنت M2 — سرعت + دقت):
   *  شمارش مستقیم درخواست‌های ثبت‌شده از تاریخ مرجع — جایگزین واکشی نمونهٔ
   *  ۲٬۰۰۰ ردیف کامل (بینش «هفت روز گذشته» هم‌اکنون بدون سقف و بدون واکشی).
   *  tenantId اختیاری — غیبت = همه (ایجنت M2 برای عین دامنهٔ پیشین tabriz می‌فرستد). */
  async countCreatedSince(since: Date, tenantId?: string): Promise<number> {
    return this.client.requestRecord.count({
      where: { createdAt: { gte: since }, ...(tenantId ? { tenantId } : {}) },
    });
  }

  async listArmCatalog(
    filter: ArmRequestCatalogFilter,
    limit: number,
    /** PN-083 (بند ۱-۳) — «ui» = فقط ستون‌های فهرست (روت M2) · «full» = همه (پیش‌فرض: اکسل/ایجنت) */
    projection: CatalogProjection = "full"
  ): Promise<{ rows: ArmRequestCatalogRow[]; total: number }> {
    const where = this.buildArmCatalogWhere(filter);

    // P6525 — نرمال‌سازی ورودی فیلترهای کدی/متنی با منبع یگانه + P6530/گام ۲ (متقاضی/مناطق)
    const codeNorm = normalizeFilterInput(filter.code);
    const areaNorm = normalizeFilterInput(filter.areaName);
    const lineNorm = normalizeFilterInput(filter.lineName);
    const constructNorm = normalizeFilterInput(filter.constructType);
    const sideNorm = normalizeFilterInput(filter.side);
    // DIR-MULTI-AREA-001 — مجموعه‌های نرمال‌شدهٔ مناطق/محله‌های انتخابی (تطبیق دقیق با رجیستری آرم)
    const areaSet = new Set((filter.areaNames ?? []).map(normalizeFilterInput).filter(Boolean));
    const lineSet = new Set((filter.lineNames ?? []).map(normalizeFilterInput).filter(Boolean));

    // فیلترهای باقی‌مانده (JSON آرایه‌ای یا کد) همچنان در JS — فقط این‌ها اسکن کامل می‌خواهند
    const needsJsFilter = codeNorm !== "" || areaNorm !== "" || lineNorm !== "" || constructNorm !== "" || sideNorm !== "" || areaSet.size > 0 || lineSet.size > 0;
    const fetchTake = needsJsFilter ? LIST_SCAN_CAP : limit;

    // PN-082 (فاز ۴-۲) — مسیر سریع خام برای نمای پیش‌فرض مالک (بدون هیچ فیلتر):
    // شاخص‌ها با json_array_length در خود SQL (سرعت C — صفر parse JS) · حذف materialization
    // خط‌به‌خط Prisma. شاهد سنجش زنده: findMany (۶ ستون) ۱۲۲۳ms · $queryRaw همین کار ~۰٫۹s.
    // شرایط محافظ: صفر فیلتر JS + شرط‌های قاعدهٔ پایه — هر فیلتر → مسیر Prisma دست‌نخورده.
    const fastEligible =
      !needsJsFilter &&
      filter.registrarNameNorm === undefined &&
      Object.keys(where).every((k) => k === "tenantId" || k === "source");

    // PN-087 — شرط tenant مسیر خام: تک (رشته) | چند (IN) | بدون شرط (فهرست ادغامی)
    const tenantCondRaw =
      typeof where.tenantId === "string"
        ? where.tenantId
        : where.tenantId && typeof where.tenantId === "object" && "in" in (where.tenantId as Record<string, unknown>)
          ? ((where.tenantId as { in: string[] }).in ?? [])
          : null;
    const sourceIn =
      typeof where.source === "string"
        ? [where.source]
        : where.source && typeof where.source === "object" && "in" in (where.source as Record<string, unknown>)
          ? ((where.source as { in: string[] }).in ?? ["arm"])
          : ["arm"];

    const records: ArmRequestCatalogRecord[] = fastEligible
      ? await this.fetchArmCatalogRaw(tenantCondRaw, sourceIn, fetchTake, projection)
      : await this.client.requestRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: fetchTake,
      select: this.armCatalogSelect(projection),
    });

    // P6525 — تطبیق نرمال‌شده: نتیجهٔ فارسی = لاتین = عربی (ارقام) و ي = ی، ك = ک (حروف)
    // P6530/گام ۲ — متقاضی: نام یا موبایل · مناطق: عضویت نام منطقه
    // PN-027 · ۵-پ-۱ — نام مشتری/سند/کارشناس اکنون در SQL روی ستون‌های نرمال اعمال می‌شود؛
    // اینجا فقط فیلترهای JS باقی‌مانده (کد · مناطق · خط · نوع ساخت · جهت)
    const matched = needsJsFilter
      ? records.filter((r) => {
          if (codeNorm !== "" && !normalizeFilterInput(r.requestCode).includes(codeNorm)) return false;
          if (areaNorm !== "") {
            const areas = parseAreaNamesJson(r.areaNamesJson).map((a) => normalizeFilterInput(a));
            if (!areas.some((a) => a.includes(areaNorm))) return false;
          }
          if (lineNorm !== "") {
            const lines = parseAreaNamesJson(r.lineNamesJson).map((a) => normalizeFilterInput(a));
            if (!lines.some((a) => a.includes(lineNorm))) return false;
          }
          // DIR-MULTI-AREA-001 — اجتماع (OR): هر یک از مناطق یا محله‌های درخواست در انتخاب‌ها باشد
          if (areaSet.size > 0 || lineSet.size > 0) {
            const inArea = areaSet.size > 0
              ? parseAreaNamesJson(r.areaNamesJson).some((a) => areaSet.has(normalizeFilterInput(a)))
              : false;
            const inLine = lineSet.size > 0
              ? parseAreaNamesJson(r.lineNamesJson).some((l) => lineSet.has(normalizeFilterInput(l)))
              : false;
            if (!inArea && !inLine) return false;
          }
          if (constructNorm !== "" && !normalizeFilterInput(r.constructTypeNames).includes(constructNorm)) return false;
          if (sideNorm !== "" && !normalizeFilterInput(r.sideNames).includes(sideNorm)) return false;
          return true;
        })
      : records;

    const rows: ArmRequestCatalogRow[] = matched.slice(0, limit).map((r) => ({
      id: r.id,
      requestCode: r.requestCode ?? "",
      // PN-087 — برچسب فارسی دپارتمان (ستون «دپارتمان» فهرست M2)
      department: tenantDbValueToFa(r.tenantId),
      title: r.title,
      status: r.status,
      actorName: r.actorName,
      customerName: r.customerName ?? r.rawCustomerName,
      customerMobile: r.customerMobile,
      // P6521/M2 — منطقه‌های منتخب (متن ساده؛ تهی = هنوز از منبع تکمیل نشده)
      areaNames: parseAreaNamesJson(r.areaNamesJson),
      // PN-082 (فاز ۴-۲) — شمار محله‌ها به‌جای آرایهٔ کامل (۶۱٫۷MB مرده روی سیم):
      // مسیر خام از خود SQL (json_array_length) · مسیر Prisma از طول آرایهٔ parse‌شده
      lineCount: typeof r.lineCount === "number" ? r.lineCount : parseAreaNamesJson(r.lineNamesJson).length,
      // P6530/گام ۲ — دسته‌بندی + بازهٔ قیمت متقاضی
      tradeTypeName: r.tradeTypeName,
      // P6546/گام دوم — نوع ملک + نوع ساختمان درخواستی
      propertyTypeName: r.propertyTypeName,
      buildingTypeName: r.buildingTypeName,
      priceFrom: r.priceFrom,
      priceTo: r.priceTo,
      // PN-046/گام اول-۱ — بودجهٔ رهن/اجارهٔ ملکتون
      depositBudget: r.depositBudget,
      rentBudget: r.rentBudget,
      paymentMethodName: r.userPaymentMethodName,
      seriousnessName: r.userSeriousityName,
      urgent: r.urgent,
      luxury: r.luxury,
      changeable: r.changeable,
      enrichedAt: r.extractedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      // PN-002 گام ۲ — ستون‌های تازه
      spaceFrom: r.spaceFrom,
      spaceTo: r.spaceTo,
      roomsFrom: r.roomsFrom,
      roomsTo: r.roomsTo,
      floorFrom: r.floorFrom,
      floorTo: r.floorTo,
      buildYearFrom: r.buildYearFrom,
      buildYearTo: r.buildYearTo,
      sanadNames: r.sanadNames,
      constructTypeNames: r.constructTypeNames,
      sideNames: r.sideNames,
      occasion: r.occasion,
      deposit: r.deposit,
      confirmSms: r.confirmSms,
      notifyMe: r.notifyMe,
      changeWithNames: r.changeWithNames,
      armBranchTitle: r.armBranchTitle,
      stateName: r.stateName,
      cityName: r.cityName,
      platform: r.platform,
      customerDescription: r.customerDescription,
      ownerNote: r.ownerNote ?? null,
    }));
    return { rows, total: matched.length };
  }

  /** PN-083 (بند ۱-۳) — select پراگماتیک: نمای «ui» ستون‌های مردهٔ نمایش را واکشی نمی‌کند. */
  private armCatalogSelect(projection: CatalogProjection): Prisma.RequestRecordSelect {
    const select: Prisma.RequestRecordSelect = {
      id: true,
      requestCode: true,
      // PN-087 — ستون دپارتمان رکورد (→ برچسب ستون «دپارتمان» فهرست M2)
      tenantId: true,
      title: true,
      status: true,
      actorName: true,
      customerName: true,
      rawCustomerName: true,
      customerMobile: true,
      areaNamesJson: true,
      lineNamesJson: true,
      tradeTypeName: true,
      userPaymentMethodName: true,
      userSeriousityName: true,
      urgent: true,
      luxury: true,
      changeable: true,
      propertyTypeName: true,
      buildingTypeName: true,
      priceFrom: true,
      priceTo: true,
      // PN-046/گام اول-۱ — بودجهٔ رهن/اجارهٔ ملکتون (افزودنی §۱۴)
      depositBudget: true,
      rentBudget: true,
      extractedAt: true,
      createdAt: true,
      updatedAt: true,
      // PN-002 گام ۲ — ستون‌های تازه
      spaceFrom: true,
      spaceTo: true,
      roomsFrom: true,
      roomsTo: true,
      floorFrom: true,
      floorTo: true,
      buildYearFrom: true,
      buildYearTo: true,
      sanadNames: true,
      constructTypeNames: true,
      sideNames: true,
      occasion: true,
      deposit: true,
      confirmSms: true,
      notifyMe: true,
      changeWithNames: true,
      armBranchTitle: true,
      stateName: true,
      cityName: true,
      platform: true,
      customerDescription: true,
      // PN-039 (گام ۴) — یادداشت مالک (فقط از مسیر PATCH مالک نوشته می‌شود)
      ownerNote: true,
    };
    if (projection === "full") return select;
    for (const col of M2_UI_DROP_COLUMNS) delete (select as Record<string, unknown>)[col];
    return select;
  }

  /** PN-082 (فاز ۴-۲) — خواندن خام کاتالوگ درخواست‌ها با $queryRawUnsafe.
   *  عین ستون‌های select قبلی + json_array_length(lineNamesJson) AS lineCount
   *  (شمارش محله در سرعت C — بدون parse JS و بدون فرستادن آرایهٔ ۱۲KB روی سیم).
   *  نکتهٔ وزن: آرایهٔ lineNames در پاسخ کامل ۶۱٫۷MB از ۱۴۶MB بود (۴۲٪) در حالی که
   *  UI هرگز آن را رندر نمی‌کرد — شاهد سنجش: scripts/pn082/db-profile.py.
   *  PN-083 (بند ۱-۳): projection="ui" ستون‌های مردهٔ نمایش را از خود SQL حذف می‌کند.
   *  PN-087: tenantCond = string | string[] | null (فهرست ادغامی) · sourceIn = منابع سینک. */
  private async fetchArmCatalogRaw(
    tenantCond: string | string[] | null,
    sourceIn: string[],
    take: number,
    projection: CatalogProjection = "full",
  ): Promise<ArmRequestCatalogRecord[]> {
    // نمای ui: ستون‌های مردهٔ نمایش از خود SQL حذف می‌شوند
    const cols = projection === "ui" ? M2_UI_COLS : M2_FULL_COLS;
    // شرط‌ها: tenant (تک = · چند IN · غایب = بدون شرط) + source IN (منابع سینک)
    const conds: string[] = [];
    const params: unknown[] = [];
    if (typeof tenantCond === "string") {
      conds.push("tenantId = ?");
      params.push(tenantCond);
    } else if (Array.isArray(tenantCond) && tenantCond.length > 0) {
      conds.push(`tenantId IN (${tenantCond.map(() => "?").join(",")})`);
      params.push(...tenantCond);
    }
    const sources = sourceIn.length > 0 ? sourceIn : ["arm"];
    conds.push(`source IN (${sources.map(() => "?").join(",")})`);
    params.push(...sources);
    const whereSql = conds.length > 0 ? ` WHERE ${conds.join(" AND ")}` : "";
    const raw = (await this.client.$queryRawUnsafe(
      `SELECT ${cols} FROM RequestRecord${whereSql} ORDER BY createdAt DESC, id ASC LIMIT ?`,
      ...params,
      take,
    )) as Array<Record<string, unknown>>;
    // احیای انواع SQLite خام (Prisma این تبدیل را خودش انجام می‌داد)
    for (const r of raw) {
      for (const c of ["extractedAt", "createdAt", "updatedAt"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        if (typeof v === "number") r[c] = new Date(v);
        else if (v instanceof Date) continue;
        else r[c] = null;
      }
      for (const c of ["urgent", "luxury", "changeable", "occasion", "deposit", "confirmSms", "notifyMe"] as const) {
        if (!(c in r)) continue; // PN-083 بند ۱-۳ — ستون غایب (نمای ui) بازنشانی نمی‌شود
        const v = r[c];
        r[c] = v === 0 ? false : v === 1 ? true : null;
      }
      // json_array_length(NULL) → NULL — تهی = صفر محله
      if (typeof r.lineCount !== "number") r.lineCount = 0;
    }
    return raw as unknown as ArmRequestCatalogRecord[];
  }

  /** شمارش غنی‌سازی درخواست‌های ARM — extractionBatchId تهی = در انتظار لایه ۲
   *  PN-059: تک-tenant — شمارش همیشه روی source='arm' (ملکتون حذف شد). */
  async countArmEnrichment(_tenantId: string = "melk-tabriz"): Promise<EnrichmentCounts> {
    const whereArm: Prisma.RequestRecordWhereInput = { source: "arm" };
    const [total, pending] = await Promise.all([
      this.client.requestRecord.count({ where: whereArm }),
      this.client.requestRecord.count({ where: { ...whereArm, extractionBatchId: null } }),
    ]);
    return { total, pending, complete: total - pending };
  }

  /** P6.5-11 (بند ب) — شمارش کل رکوردهای کاتالوگ ARM (source='arm') */
  async countArmSource(): Promise<number> {
    return this.client.requestRecord.count({ where: { source: "arm" } });
  }

  /** DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب · دستور مالک «تغییرات کاشی‌ها/گام دوم») —
   *  آمار کاتالوگ درخواست‌ها به تفکیک دپارتمان برای پنج KPI کارت M2:
   *  کل · اطلاعات متقاضی (نام+موبایل) · مناطق تکمیل‌شده · امروز · کارشناسان ثبت‌کننده.
   *  دامنه = منابع سینک چهار دپارتمان (arm + کلیدهای سه دپارتمان جهات — عین buildArmCatalogWhere).
   *  «امروز» با مرز نیمه‌شب تقویمی تهران (پارامتر dayStart — عین DIR-TODAY-DROP-001).
   *  مناطق تکمیل‌شده = areaNamesJson تهی‌نشد؛ در SQLite با فیلتر JS سبک شمرده می‌شود
   *  (نمایش میدانی: JSON آرایه‌ای — groupBy SQL روی آن معنا ندارد). */
  async departmentRequestCatalogStats(dayStart: Date): Promise<DepartmentRequestCatalogStat[]> {
    // DIR-MKT-EXPAND-002 · گام سوم — + melketun (MKT — CRM اختصاصی Vtiger)
    const SYNC_SOURCES = ["arm", "kalanshahr", "royalmelk", "azarmelk", "melketun"];
    const base = { source: { in: SYNC_SOURCES } } satisfies Prisma.RequestRecordWhereInput;
    const [totalRows, customerRows, todayRows, actorRows, areasRows] = await Promise.all([
      this.client.requestRecord.groupBy({ by: ["tenantId"], where: base, _count: { _all: true } }),
      // اطلاعات متقاضی کامل (نام + موبایل)
      this.client.requestRecord.groupBy({
        by: ["tenantId"],
        where: { ...base, customerName: { not: null }, customerMobile: { not: null } },
        _count: { _all: true },
      }),
      // درخواست امروز (مرز نیمه‌شب تهران)
      this.client.requestRecord.groupBy({
        by: ["tenantId"],
        where: { ...base, createdAt: { gte: dayStart } },
        _count: { _all: true },
      }),
      // کارشناسان ثبت‌کننده — گروه (tenantId × actorName) بعد شمارش متمایز در JS
      this.client.requestRecord.groupBy({ by: ["tenantId", "actorName"], where: { ...base, actorName: { not: null } } }),
      // مناطق تکمیل‌شده — انتخاب سبک فقط ستون‌های لازم (شمارش JS روی JSON)
      this.client.requestRecord.findMany({
        where: base,
        select: { tenantId: true, areaNamesJson: true },
      }),
    ]);
    const map = (rows: Array<{ tenantId: string | null; _count: { _all: number } }>) =>
      new Map(rows.map((r) => [r.tenantId ?? "", r._count._all]));
    const total = map(totalRows);
    const customer = map(customerRows);
    const today = map(todayRows);
    const actorsByTenant = new Map<string, number>();
    for (const r of actorRows) {
      if (r.tenantId === null || !r.actorName) continue;
      actorsByTenant.set(r.tenantId, (actorsByTenant.get(r.tenantId) ?? 0) + 1);
    }
    const areasByTenant = new Map<string, number>();
    for (const r of areasRows) {
      if (r.tenantId === null) continue;
      if (typeof r.areaNamesJson === "string" && r.areaNamesJson.trim().startsWith("[")) {
        areasByTenant.set(r.tenantId, (areasByTenant.get(r.tenantId) ?? 0) + 1);
      }
    }
    const tenants = [...new Set([...total.keys(), ...customer.keys(), ...today.keys()])].filter((t) => t !== "");
    return tenants.map((t) => ({
      tenantId: t,
      total: total.get(t) ?? 0,
      customerComplete: customer.get(t) ?? 0,
      areasComplete: areasByTenant.get(t) ?? 0,
      todayCount: today.get(t) ?? 0,
      activeActors: actorsByTenant.get(t) ?? 0,
    }));
  }

  /** P6530/گام ۲ (بند ۳) — توزیع وضعیت‌های خام درخواست‌های ARM (status × count) برای بینش شش‌حالته
   *  PN-046/گام اول-۱ — tenant-scoped: پیش‌فرض 'melk-tabriz'؛ برای ملکتون روی tenantId */
  async statusBreakdownArm(tenantId: string = "melk-tabriz"): Promise<Array<{ status: string | null; count: number }>> {
    const grouped = await this.client.requestRecord.groupBy({
      by: ["status"],
      where: tenantId === "melk-tabriz" ? { source: "arm" } : { tenantId },
      _count: { _all: true },
    });
    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }

  /** برش ردیف‌های در انتظار غنی‌سازی — جدیدترین اول (بیشترین ارزش فوری) */
  async listPendingArmEnrichment(maxRows: number, rowIds?: string[]): Promise<PendingEnrichmentRow[]> {
    const where: Prisma.RequestRecordWhereInput =
      rowIds && rowIds.length > 0
        ? { source: "arm", id: { in: rowIds } } // P6549 — هدفمند: re-enrichment ستون‌های ناقص (بدون فیلتر pending)
        : { source: "arm", extractionBatchId: null };
    const records = await this.client.requestRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: maxRows,
      select: { id: true, requestCode: true },
    });
    return records.map((r) => ({ id: r.id, naturalKey: r.requestCode ?? "" }));
  }

  /** P6.5-11 (بند پ-۵) — تماس درخواست‌دهنده بر اساس کددرخواست‌ها (دسته‌ای؛ source='arm')
   * فقط خواندن ستون‌های موجود — هیچ نوشتنی انجام نمی‌شود (قانون دادهٔ خام) */
  async findArmRequesterContactsByCodes(
    requestCodes: string[]
  ): Promise<Array<{ requestCode: string; customerName: string | null; customerMobile: string | null }>> {
    if (requestCodes.length === 0) return [];
    const codes = [...new Set(requestCodes)].filter((c) => c !== "");
    if (codes.length === 0) return [];
    const records = await this.client.requestRecord.findMany({
      where: { source: "arm", requestCode: { in: codes } },
      select: { requestCode: true, customerName: true, customerMobile: true },
    });
    return records
      .filter((r): r is { requestCode: string; customerName: string | null; customerMobile: string | null } => r.requestCode !== null)
      .map((r) => ({ requestCode: r.requestCode as string, customerName: r.customerName, customerMobile: r.customerMobile }));
  }

  /** PN-060 (دستور ب مالک) — کارشناس ثبت‌کنندهٔ درخواست بر اساس کددرخواست‌ها (دسته‌ای؛ source='arm')
   * فقط خواندن ستون‌های موجود — هیچ نوشتنی انجام نمی‌شود (قانون دادهٔ خام/مقدس).
   * actorCode/actorName = relatedRealtor ردیف فهرست ARM (کارشناس ثبت‌کننده عین سامانه). */
  async findArmRegistrarNamesByCodes(
    requestCodes: string[]
  ): Promise<Array<{ requestCode: string; registrarCode: string | null; registrarName: string | null }>> {
    if (requestCodes.length === 0) return [];
    const codes = [...new Set(requestCodes)].filter((c) => c !== "");
    if (codes.length === 0) return [];
    const records = await this.client.requestRecord.findMany({
      where: { source: "arm", requestCode: { in: codes } },
      select: { requestCode: true, actorCode: true, actorName: true },
    });
    return records
      .filter((r): r is { requestCode: string; actorCode: string | null; actorName: string | null } => r.requestCode !== null)
      .map((r) => ({ requestCode: r.requestCode as string, registrarCode: r.actorCode, registrarName: r.actorName }));
  }

  /** PN-039 (گام ۴) — یادداشت مالک: تنها مسیر نوشتن این ستون — سینک ARM هرگز نمی‌نویسد */
  async updateOwnerNote(id: string, note: string | null): Promise<{ id: string; ownerNote: string | null }> {
    const row = await this.client.requestRecord.update({
      where: { id },
      data: { ownerNote: note },
      select: { id: true, ownerNote: true },
    });
    return { id: row.id, ownerNote: row.ownerNote ?? null };
  }
}
