/**
 * قرارداد نوشتار انبوه — P6.5-03 (Bulk Import Pipeline)
 * ------------------------------------------------------
 * آمار و گزینه‌های مشترک متدهای upsertBulk مخزن‌ها + قرارداد دو مخزن جدید:
 *   · PropertyRecordRepository — رجیستری آگهی‌های ARM (§۲.۲ طراحی)
 *   · ArmRequestBulkRow — ردیف درخواست ARM برای درون‌ریزی (source='arm' — §۱.۲)
 *
 * اصول (عین §۲.۴ طراحی):
 *  ۱) merge non-null — فیلد تهیِ ورودی جدید، مقدار موجود را بازنویسی نمی‌کند.
 *  ۲) فیلدهای حسابرسی (syncedAt, sourceRunId) همیشه به‌روز می‌شوند.
 *  ۳) خطای رکورد منفرد سد دسته نیست — در errors شمرده می‌شود (PARTIAL در سطح خط لوله).
 *  ۴) متدهای v1 (upsertBatch/replaceAll/...) دست‌نخورده — اینها صرفاً افزودنی‌اند.
 *
 * ✅ این فایل باید ۱۰۰٪ خالص بماند: صفر import از @prisma/client یا @/lib/db.
 */

/** آمار یک دسته نوشتار انبوه */
export interface BulkWriteStats {
  created: number;
  updated: number;
  /** رکورد موجود با محتوای تغییرنیافته (فقط syncedAt/sourceRunId جابه‌جا شد) */
  duplicates: number;
  /** رکوردهایی که نوشتنشان خطا خورد — دسته را نمی‌شکنند */
  errors: number;
}

/** گزینه‌های نوشتار انبوه — ستون sourceRunId در create نوشته و در update همیشه تازه می‌شود */
export interface BulkUpsertOptions {
  sourceRunId: string;
}

/** ورودی درج/به‌روزرسانی انبوه آگهی ARM — PropertyRecord (کلید طبیعی: propertyCode) */
export interface PropertyBulkInput {
  /** شناسه ARM (objectId) — کلید فیزیکی */
  id: string;
  /** کدآگهی ARM — کلید طبیعی یکتا */
  propertyCode: string;
  /** PN-087 (دپارتمان‌ها) — مقدار ستون tenantId (kalanshahr/royalmelk/azarmelk)؛
   * ARM خالی می‌گذارد = default 'melk-tabriz' (رفتار پیشین عیناً ماند). */
  tenantId?: string;
  /** PN-087 — برچسب اتمی وضعیت سینک (P0_DONE | ALL_DONE)؛ دپارتمان‌های جهات
   *  از همان دروازهٔ runBulkUpsert می‌گذرند (v2 = ALL_DONE از تولد · v1 عمق = ALL_DONE). */
  syncStage?: string | null;
  /** CONSTITUTION-2.1 · قانون ۱۹ — updated_at ردیف فهرست مبدا (ملک تبریز)؛
   * فقط mapArmPropertyListRow آن را می‌نویسد (سینک کاتالوگ)؛ غنی‌سازی/ملکتون تهی
   * می‌گذارند = دروازهٔ قانون ۱۹ خاموش (رفتار میراثی). هرگز به Prisma نمی‌رسد.
   * ⚠ سینک دپارتمان‌های جهات (PN-087) updatedAt خود آگهی را همین‌جا می‌گذارد —
   * همان دروازهٔ قانون ۱۹ برای برنده-در-تصادم کارشناس دپارتمان فعال می‌شود. */
  armUpdatedAt?: Date | null;
  title?: string | null;
  status?: string | null;
  ownerCode?: string | null;
  ownerName?: string | null;
  branchId?: string | null;
  cityId?: string | null;
  areaId?: string | null;
  areaName?: string | null;
  lineId?: string | null;
  lineName?: string | null;
  address?: string | null;
  propertyTypeId?: string | null;
  propertyTypeName?: string | null;
  tradeTypeId?: string | null;
  tradeTypeName?: string | null;
  /** ریال — عدد پایه (§۳.۵ مرز واحد پول) */
  price?: number | null;
  pricePerMeter?: number | null;
  meterage?: number | null;
  rooms?: number | null;
  floor?: number | null;
  buildYear?: number | null;
  description?: string | null;
  detailsJson?: string | null;
  ownerMobile?: string | null;
  createdAt?: Date | null;
  /** P6.5-04-e-v2 — لایه ۱ حقیقت (Raw): مقادیر عین منبع؛ هرگز توسط نرمال‌سازی تغییر نمی‌کنند */
  rawPrice?: string | null;
  rawPriceUnit?: string | null;
  rawArea?: string | null;
  /** B.3 (P6.5-04-v2) — لایه ۱ حقیقت: نام/موبایل مالک خام عین منبع */
  rawOwnerName?: string | null;
  rawOwnerMobile?: string | null;
  /** P6.5-04-e-v2 — provenance سه‌لایه حقیقت */
  rawSourceVersion?: string | null;
  extractedAt?: Date | null;
  extractionBatchId?: string | null;
  normalizationVersion?: string | null;
  // ===================== PN-002 گام ۱ — ستون‌های تازه از خود ردیف فهرست ARM =====================
  isRental?: boolean | null;
  depositPrice?: number | null;
  rentPrice?: number | null;
  viewCount?: number | null;
  imageCount?: number | null;
  addedToDivar?: boolean | null;
  addedToInsta?: boolean | null;
  isReposted?: boolean | null;
  isTarget?: boolean | null;
  armBranchTitle?: string | null;
  stateName?: string | null;
  cityName?: string | null;
  publicUrl?: string | null;
  statusDate?: Date | null;
}

/** ورودی درج/به‌روزرسانی انبوه درخواست ARM — RequestRecord با source='arm' (کلید طبیعی: requestCode) */
export interface ArmRequestBulkRow {
  /** شناسه ARM — کلید فیزیکی */
  id: string;
  /** کد درخواست ARM — کلید طبیعی یکتا (ستون افزودنی P6.5-03) */
  requestCode: string;
  /** DIR-M2-REQ-EXTRACT-001 (رابعاً · شاهکار) — منبع سینک
   *  (arm | kalanshahr | royalmelk | azarmelk)؛ غیبت = 'arm' (رفتار میراثی ARM) */
  source?: string;
  /** DIR-M2-REQ-EXTRACT-001 — مقدار DB ستون tenantId دپارتمان؛
   *  غیبت = default 'melk-tabriz' (رفتار میراثی ARM) */
  tenantId?: string;
  /** CONSTITUTION-2.1 · قانون ۱۹ — updated_at ردیف فهرست مبدا (ملک تبریز)؛
   * فقط mapArmRequestListRow آن را می‌نویسد. هرگز به Prisma نمی‌رسد. */
  armUpdatedAt?: Date | null;
  customerName?: string | null;
  customerMobile?: string | null;
  status?: string | null;
  /** P6521/M2 — منطقه‌های منتخب درخواست (متن ساده از requests/details) */
  areaNames?: string[] | null;
  /** P6547/گام دوم — محله‌های منتخب درخواست (متن ساده — از area/line خود ردیف فهرست ARM) */
  lineNames?: string[] | null;
  /** P6530/گام ۲ — دسته‌بندی درخواست (خرید/پیش خرید/رهن و اجاره/مشارکت در ساخت — از جزئیات ARM) */
  tradeTypeName?: string | null;
  /** P6546/گام دوم — نوع ملک درخواستی (از جزئیات ARM — propertyCategory) */
  propertyTypeName?: string | null;
  /** P6546/گام دوم — نوع ساختمان درخواستی (از جزئیات ARM) */
  buildingTypeName?: string | null;
  /** P6530/گام ۲ — بازهٔ قیمت متقاضی (تومان — از جزئیات ARM؛ inputs فرم پویا) */
  priceFrom?: number | null;
  priceTo?: number | null;
  /** P6547/گام دوم — روش پرداخت متقاضی (userPaymentMethod.name خود ردیف فهرست) */
  paymentMethodName?: string | null;
  /** P6547/گام دوم — جدیت متقاضی (userSeriousity.name خود ردیف فهرست) */
  seriousnessName?: string | null;
  /** P6547/گام دوم — فوریت درخواست (urgent خود ردیف فهرست ARM) */
  urgent?: boolean | null;
  /** P6547/گام دوم — درخواست لوکس (luxury خود ردیف فهرست ARM) */
  luxury?: boolean | null;
  /** P6547/گام دوم — قابل معاوضه (changeable خود ردیف فهرست ARM) */
  changeable?: boolean | null;
  /** کارشناس ثبت‌کننده در ARM؛ نبود → 'arm' (رکورد سیستمی) */
  actorCode?: string | null;
  /** P6.5-10 — نام و نام خانوادگی کارشناس ثبت‌کننده (relatedRealtor ردیف فهرست ARM) */
  actorName?: string | null;
  /** P6.5-10 — عنوان درخواست عین سامانه ARM (مثل «خرید زمین یا ملک کلنگی...») */
  title?: string | null;
  createdAt?: Date | null;
  /** B.3 (P6.5-04-v2) — لایه ۱ حقیقت: نام/موبایل مشتری خام عین منبع */
  rawCustomerName?: string | null;
  rawCustomerMobile?: string | null;
  /** P6.5-04-e-v2 — provenance سه‌لایه حقیقت (خط لوله Bulk پر می‌کند) */
  rawSourceVersion?: string | null;
  extractedAt?: Date | null;
  extractionBatchId?: string | null;
  normalizationVersion?: string | null;
  // ===================== PN-002 گام ۲ — ستون‌های تازه از inputs خود ردیف فهرست ARM =====================
  spaceFrom?: number | null;
  spaceTo?: number | null;
  roomsFrom?: number | null;
  roomsTo?: number | null;
  floorFrom?: number | null;
  floorTo?: number | null;
  buildYearFrom?: number | null;
  buildYearTo?: number | null;
  sanadNames?: string | null;
  constructTypeNames?: string | null;
  sideNames?: string | null;
  occasion?: boolean | null;
  deposit?: boolean | null;
  confirmSms?: boolean | null;
  notifyMe?: boolean | null;
  changeWithNames?: string | null;
  armBranchTitle?: string | null;
  countryName?: string | null;
  stateName?: string | null;
  cityName?: string | null;
  platform?: string | null;
  /** PN-002 گام ۲ — توضیحات مشتری (customerDescription خود ردیف — ۵٪ رکوردها) */
  customerDescription?: string | null;
}

/** ردیف کاتالوگ آگهی‌های ARM — نمای نمایشی کاشی «آگهی ملک تبریز» (P6.5-10 + P6530/گام ۱)
 *  ستون‌های ده‌گانهٔ فهرست عین دستور مالک:
 *  ردیف · کد آگهی · کارشناس · شعبه · مالک (نام + موبایل زیر نام) · قیمت ملک ·
 *  آدرس ملک (منطقه، کوی، پلاک) · دسته‌بندی · وضعیت (ده‌حالته) · آخرین فعالیت */
export interface ArmListingCatalogRow {
  /** شناسه ARM (objectId) */
  id: string;
  /** کدآگهی */
  propertyCode: string;
  /** PN-087 — برچسب فارسی دپارتمان (از tenantId — ستون «دپارتمان» فهرست) */
  department: string | null;
  title: string | null;
  status: string | null;
  /** نام و نام خانوادگی کارشناس مسؤول (relatedRealtor — ستون ownerName) */
  realtorName: string | null;
  /** نام و نام خانوادگی مالک ملک (لایه ۲ غنی‌سازی — rawOwnerName) */
  ownerName: string | null;
  /** شماره تماس مالک ملک (نرمال‌شده 09xxxxxxxxx) */
  ownerMobile: string | null;
  /** P6530/گام ۱ — قیمت ملک (تومان — عدد پایهٔ سامانه) */
  price: number | null;
  /** P6530/گام ۱ — دسته‌بندی آگهی (فروش/پیش فروش/رهن و اجاره/مشارکت در ساخت) */
  tradeTypeName: string | null;
  /** آدرس ملک (دقیق از جزئیات یا ترکیبی از موقعیت فهرست) */
  address: string | null;
  areaName: string | null;
  lineName: string | null;
  /** P6546/گام یک — نوع ملک (آپارتمان/زمین یا کلنگی/...) از properties/details + APU عمومی */
  propertyTypeName: string | null;
  /** P6546/گام یک — متراژ (مترمربع) */
  meterage: number | null;
  /** P6546/گام یک — تعداد اتاق */
  rooms: number | null;
  /** P6546/گام یک — طبقه */
  floor: number | null;
  /** P6546/گام یک — سال ساخت */
  buildYear: number | null;
  /** P6546/گام یک — قیمت هر متر (تومان) */
  pricePerMeter: number | null;
  /** زمان غنی‌سازی تماس — تهی = در انتظار */
  enrichedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date;
  // ===================== PN-002 گام ۱ — ستون‌های نمایشی تازه =====================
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
}

/** ردیف کاتالوگ درخواست‌های ARM — نمای نمایشی کاشی «درخواست ملک تبریز» (P6.5-10 + P6530/گام ۲)
 *  ستون‌های ده‌گانهٔ فهرست عین دستور مالک:
 *  ردیف · کد درخواست · کارشناس · شعبه · متقاضی (نام + موبایل زیر نام) ·
 *  قیمت از...تا... · مناطق · دسته‌بندی · وضعیت (شش‌حالته) · تاریخ ثبت */
export interface ArmRequestCatalogRow {
  /** شناسه ARM (objectId) */
  id: string;
  /** کد درخواست */
  requestCode: string;
  /** PN-087 — برچسب فارسی دپارتمان (از tenantId — ستون «دپارتمان» فهرست) */
  department: string | null;
  title: string | null;
  status: string | null;
  /** نام و نام خانوادگی کارشناس ثبت‌کننده */
  actorName: string | null;
  /** نام و نام خانوادگی درخواست‌دهنده */
  customerName: string | null;
  /** شماره تماس درخواست‌دهنده (نرمال‌شده 09xxxxxxxxx) */
  customerMobile: string | null;
  /** P6521/M2 — منطقه‌های منتخب (متن ساده؛ تهی = هنوز از منبع تکمیل نشده) */
  areaNames: string[];
  /** PN-082 (فاز ۴-۲) — شمار محله‌های منتخب (json_array_length(lineNamesJson)).
   * پیش از این کل آرایهٔ lineNames (تا ۱۲٫۵KB در ردیف‌های تمام-منطقه — ۶۱٫۷MB از پاسخ ۱۴۶MB!)
   * فرستاده می‌شد در حالی که UI هرگز آن را رندر نمی‌کرد و ایجنت فقط «غیرتهی بودن» را می‌خواست. */
  lineCount: number;
  /** P6530/گام ۲ — دسته‌بندی درخواست (خرید/پیش خرید/رهن و اجاره/مشارکت در ساخت) */
  tradeTypeName: string | null;
  /** P6546/گام دوم — نوع ملک درخواستی (از جزئیات ARM) */
  propertyTypeName: string | null;
  /** P6546/گام دوم — نوع ساختمان درخواستی (از جزئیات ARM) */
  buildingTypeName: string | null;
  /** P6530/گام ۲ — بازهٔ قیمت متقاضی (تومان): از / تا (از جزئیات ARM — inputsJson قیمت کل) */
  priceFrom: number | null;
  priceTo: number | null;
  /** PN-046/گام اول-۱ — بودجهٔ رهن/پیش‌پرداخت درخواست ملکتون (CRM prepayment) */
  depositBudget: number | null;
  /** PN-046/گام اول-۱ — بودجهٔ اجارهٔ درخواست ملکتون (CRM rent) */
  rentBudget: number | null;
  /** P6547/گام دوم — روش پرداخت متقاضی (userPaymentMethod.name خود ردیف فهرست) */
  paymentMethodName: string | null;
  /** P6547/گام دوم — جدیت متقاضی (userSeriousity.name خود ردیف فهرست) */
  seriousnessName: string | null;
  /** P6547/گام دوم — فوریت درخواست (urgent خود ردیف فهرست ARM) */
  urgent: boolean | null;
  /** P6547/گام دوم — درخواست لوکس (luxury خود ردیف فهرست ARM) */
  luxury: boolean | null;
  /** P6547/گام دوم — قابل معاوضه (changeable خود ردیف فهرست ARM) */
  changeable: boolean | null;
  /** زمان غنی‌سازی تماس — تهی = در انتظار */
  enrichedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date;
  // ===================== PN-002 گام ۲ — ستون‌های نمایشی تازه =====================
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
}

/** فیلتر کاتالوگ آگهی‌های ARM — P6530/گام ۱: فیلتر بر اساس «تمام ستون‌های فهرست»
 *  (بند ۲ دستور): کد، کارشناس، مالک (نام/موبایل)، قیمت (از/تا)، آدرس/منطقه،
 *  دسته‌بندی، وضعیت (ده‌حالته)، بازهٔ آخرین فعالیت */
/**
 * PN-083 (بند ۱-۳ · دستور مالک ۱۴۰۵/۰۹/۱۷) — پرتابل سبک کاتالوگ‌ها:
 *  «ui» = فقط ستون‌های نمایش‌یافته در جدول فهرست (مسیر روت‌های M1/M2)؛
 *  «full» = تمام ستون‌ها (پیش‌فرض — اکسل/ایجنت/تست‌ها دست‌نخورده).
 */
export type CatalogProjection = "ui" | "full";

export interface ArmListingCatalogFilter {
  /** PN-044/فاز ۴ — مقدار ستون tenantId در DB ('melk-tabriz' | 'melketun'). undefined → تبریز */
  tenantId?: string;
  /** PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان»: مقادیر DB دپارتمان‌های انتخابی
   *  (kalanshahr/royalmelk/azarmelk/melk-tabriz). غیبت = هر دو معنا: tenantId باقی می‌ماند
   *  (سازگاری مسیرهای قدیمی) — روت‌های فهرست tenantId را با undefined می‌فرستند وقتی
   *  departmentIn غایب است ⇒ هر چهار دپارتمان دیده می‌شوند (فهرست ادغامی PN-087). */
  departmentIn?: string[];
  code?: string;
  realtorName?: string;
  /** مالک: نام یا موبایل (contains نرمال‌شده) */
  ownerName?: string;
  /** قیمت ملک — تومان */
  priceFrom?: number;
  priceTo?: number;
  /** آدرس ملک / منطقه (contains نرمال‌شده روی address + areaName) */
  address?: string;
  /** DIR-MULTI-AREA-001 — فیلتر چندمنطقه‌ای (چندانتخابی): نام مناطق عین رجیستری آرم؛
   *  ردیف عبور می‌کند اگر areaName آن در این مجموعه باشد (یا یکی از lineNames). */
  areaNames?: string[];
  /** DIR-MULTI-AREA-001 — فیلتر چندمحله‌ای (چندانتخابی): نام محله‌ها عین رجیستری آرم */
  lineNames?: string[];
  /** دسته‌بندی — مقادیر خام (فروش/پیش فروش/رهن و اجاره/مشارکت در ساخت) */
  tradeTypes?: string[];
  /** ده‌حالته: مقادیر خام وضعیت (خروجی listingStateRawValues) */
  statuses?: string[];
  /** آخرین فعالیت — از / تا (ISO) */
  activityFrom?: string;
  activityTo?: string;
  // ===================== PN-002 گام ۱ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
  /** نوع آگهی: خرید/فروش | رهن و اجاره (بر اساس isRental) */
  rentalType?: "sale" | "rental";
  /** بازدید — از / تا */
  viewCountFrom?: number;
  viewCountTo?: number;
  /** متراژ — از / تا */
  meterageFrom?: number;
  meterageTo?: number;
  /** تعداد اتاق — از / تا */
  roomsFrom?: number;
  roomsTo?: number;
  /** منتشرشده در دیوار؟ */
  addedToDivar?: boolean;
  /** منتشرشده در اینستاگرام؟ */
  addedToInsta?: boolean;
  /** محله (contains نرمال‌شده روی lineName) */
  lineName?: string;
  /** استان */
  stateName?: string;
  /** نوع ملک (propertyTypeName) */
  propertyTypes?: string[];
  /** PN-049/گام ۲-الف (قانون حساب کاربری) — نام نرمال‌شدهٔ ثبت‌کننده:\n   *  برای نشست‌های غیر-مالک، فهرست فقط به رکوردهای ثبت‌شده توسط خود کاربر محدود می‌شود
   *  (مطابقت دقیق با realtorNameNorm)؛ مالک (کد مستر) هرگز فیلتر نمی‌خورد. */
  registrarNameNorm?: string;
}

/** فیلتر کاتالوگ درخواست‌های ARM — P6530/گام ۲: فیلتر بر اساس «تمام ستون‌های فهرست»
 *  (بند ۲ دستور): کد، کارشناس، متقاضی (نام/موبایل)، قیمت (از/تا)، مناطق،
 *  دسته‌بندی، وضعیت (شش‌حالته)، بازهٔ تاریخ ثبت */
export interface ArmRequestCatalogFilter {
  /** PN-044/فاز ۴ — مقدار ستون tenantId در DB ('melk-tabriz' | 'melketun'). undefined → تبریز */
  tenantId?: string;
  /** PN-087 (دپارتمان‌ها) — فیلتر ستون «دپارتمان» (عین ArmListingCatalogFilter) */
  departmentIn?: string[];
  code?: string;
  realtorName?: string;
  /** متقاضی: نام یا موبایل (contains نرمال‌شده) */
  customerName?: string;
  /** قیمت متقاضی — تومان (هم‌پوشانی با بازهٔ از/تای ردیف) */
  priceFrom?: number;
  priceTo?: number;
  /** مناطق (contains نرمال‌شده روی areaNames) */
  areaName?: string;
  /** DIR-MULTI-AREA-001 — فیلتر چندمنطقه‌ای (چندانتخابی): نام مناطق عین رجیستری آرم؛
   *  ردیف عبور می‌کند اگر هر یک از areaNames آن در این مجموعه باشد (یا lineNames). */
  areaNames?: string[];
  /** دسته‌بندی — مقادیر خام (خرید/پیش خرید/رهن و اجاره/مشارکت در ساخت) */
  tradeTypes?: string[];
  /** شش‌حالتهٔ M2: مقادیر خام وضعیت */
  statuses?: string[];
  /** «سایر» انتخاب شده؟ → فیلتر به‌صورت NOT IN فهرست مستثنی‌شده‌ها اعمال می‌شود */
  statusesIncludesOther?: boolean;
  /** فهرست مقادیر خام مستثنی‌شده برای «سایر» (پنج‌گانهٔ کامل منهای انتخاب‌شده‌ها) */
  statusesExcluded?: string[];
  /** تاریخ ثبت — از / تا (ISO) */
  dateFrom?: string;
  dateTo?: string;
  // ===================== PN-002 گام ۲ — فیلتر ستون‌های تازه (تمام ستون‌ها) =====================
  /** متراژ متقاضی — از / تا (هم‌پوشانی با بازهٔ ردیف) */
  spaceFrom?: number;
  spaceTo?: number;
  /** اتاق — از / تا */
  roomsFrom?: number;
  roomsTo?: number;
  /** طبقه — از / تا */
  floorFrom?: number;
  floorTo?: number;
  /** سال ساخت — از / تا (جلالی) */
  buildYearFrom?: number;
  buildYearTo?: number;
  /** سند (مقادیر نمایشی مثل «شش‌دانگ») */
  sanad?: string;
  /** نوع ساخت */
  constructType?: string;
  /** جهت */
  side?: string;
  /** فوریت */
  urgentOnly?: boolean;
  /** لوکس */
  luxuryOnly?: boolean;
  /** فرصت */
  occasionOnly?: boolean;
  /** نوع ملک درخواستی */
  propertyTypes?: string[];
  /** نوع ساختمان */
  buildingTypes?: string[];
  /** محله (contains روی lineNames) */
  lineName?: string;
  /** DIR-MULTI-AREA-001 — فیلتر چندمحله‌ای (چندانتخابی): نام محله‌ها عین رجیستری آرم */
  lineNames?: string[];
  /** PN-049/گام ۲-الف (قانون حساب کاربری) — نام نرمال‌شدهٔ ثبت‌کننده:
   *  برای نشست‌های غیر-مالک، فهرست فقط به رکوردهای ثبت‌شده توسط خود کاربر محدود می‌شود
   *  (مطابقت دقیق با actorNameNorm)؛ مالک (کد مستر) هرگز فیلتر نمی‌خورد. */
  registrarNameNorm?: string;
}

/** شمارش وضعیت غنی‌سازی کاتالوگ */
export interface EnrichmentCounts {
  total: number;
  /** در انتظار غنی‌سازی لایه ۲ (تماس/آدرس) */
  pending: number;
  /** تکمیل‌شده (extractionBatchId ثبت شده) */
  complete: number;
}

/** DIR-M1-DEPT-001 (اولاً) — آمار کاتالوگ آگهی به تفکیک دپارتمان (چهار KPI کارت M1)
 *  semantic صادقانهٔ میدانی: پوشش هر شاخص از ستون‌های واقعی رکورد (نه برچسب دستهٔ استخراج):
 *  · total              = کل آگهی‌های دپارتمان
 *  · ownerAddressComplete = رکوردهای دارای نام مالک + موبایل مالک + آدرس (هر سه پر)
 *  · ownerComplete       = رکوردهای دارای تماس مالک (نام + موبایل)
 *  · addressComplete    = رکوردهای دارای آدرس
 *  · todayCount          = آگهی‌های امروز (مرز نیمه‌شب تقویمی تهران — DIR-TODAY-DROP-001)
 *  · activeRealtors      = کارشناسان فعال (متمایز ownerName = کارشناس ثبت‌کننده) */
export interface DepartmentCatalogStat {
  /** مقدار DB ستون tenantId (مثلاً 'melk-tabriz' · 'kalanshahr' · …) */
  tenantId: string;
  total: number;
  ownerAddressComplete: number;
  ownerComplete: number;
  addressComplete: number;
  todayCount: number;
  activeRealtors: number;
}

/** PN-084 (دستور ۳) — آمار استخراج اطلاعات مالک دپارتمان‌های سه‌گانه (KPI ششم M1):
 *  شمارش صادقانه از ستون واقعی رکورد (ownerMobile — قانون ۱۶ — عدد جعل نمی‌شود). */
export interface OwnerExtractionStat {
  /** مقدار DB ستون tenantId (kalanshahr · royalmelk · azarmelk) */
  tenantId: string;
  fa: string;
  /** رکوردهای واقعی دارای موبایل مالک (groupBy tenantId + _count) */
  withOwnerMobile: number;
  /** مالکان متمایز (groupBy tenantId × ownerMobile — شمارش واقعی) */
  distinctOwners: number;
  /** آخرین اجرای Worker استخراج (SyncJobState dept-extract-*) */
  lastWorkerAt: string | null;
  lastWorkerStatus: string | null;
}

/** DIR-M1-TIER-001 (ثانیاً) — رکورد خام گروه همتا برای میانهٔ قیمت هر متر (فروش) */
export interface SaleTierSegmentRow {
  tenantId: string | null;
  areaName: string | null;
  propertyTypeName: string | null;
  pricePerMeter: number | null;
}

/** DIR-M2-DEPT-STATS-001 (اولاً/ثالثاً-ب · دستور مالک «تغییرات کاشی‌ها/گام دوم») —
 *  آمار کاتالوگ درخواست‌ها به تفکیک دپارتمان (پنج KPI کارت M2):
 *  semantic صادقانهٔ میدانی از ستون‌های واقعی رکورد:
 *  · total              = کل درخواست‌های دپارتمان (منابع سینک چهارگانه)
 *  · customerComplete   = رکوردهای دارای نام متقاضی + موبایل متقاضی (هر دو پر)
 *  · areasComplete      = رکوردهای دارای دست‌کم یک منطقه منتخب (areaNamesJson)
 *  · todayCount         = درخواست‌های امروز (مرز نیمه‌شب تقویمی تهران)
 *  · activeActors       = کارشناسان ثبت‌کنندهٔ متمایز (actorName) */
export interface DepartmentRequestCatalogStat {
  /** مقدار DB ستون tenantId (مثلاً 'melk-tabriz' · 'kalanshahr' · …) */
  tenantId: string;
  total: number;
  customerComplete: number;
  areasComplete: number;
  todayCount: number;
  activeActors: number;
}

/** ردیف در انتظار غنی‌سازی — شناسه ARM + کلید طبیعی (برش‌های لایه ۲) */
export interface PendingEnrichmentRow {
  id: string;
  /** کلید طبیعی: propertyCode برای آگهی، requestCode برای درخواست */
  naturalKey: string;
}

/** مخزن رجیستری آگهی‌های ARM — نوشتار انبوه + شمارش + کاتالوگ P6.5-10 */
export interface PropertyRecordRepository {
  countAll(): Promise<number>;
  /** upsert انبوه بر کلید طبیعی propertyCode با merge non-null */
  upsertBulk(rows: PropertyBulkInput[], opts: BulkUpsertOptions): Promise<BulkWriteStats>;
  /** P6.5-10 — کاتالوگ تک‌صفحه‌ای با فیلتر کدآگهی/نام کارشناس (جدیدترین اول) */
  listArmCatalog(filter: ArmListingCatalogFilter, limit: number, projection?: CatalogProjection): Promise<{ rows: ArmListingCatalogRow[]; total: number }>;
  /** PN-079 — شمارش حقیقی کاتالوگ با همان فیلترهای SQL (COUNT — بدون واکشی ردیف؛ بدون سقف) */
  countArmCatalog(filter: ArmListingCatalogFilter): Promise<number>;
  /** P6521/M1 — توزیع وضعیت‌های خام (status × count) برای بینش شش‌حالته
   *  PN-046/گام اول-۱ — tenant-scoped: پیش‌فرض 'melk-tabriz' (سازگار عقبه) */
  statusBreakdown(tenantId?: string | string[]): Promise<Array<{ status: string | null; count: number }>>;
  /** P6.5-10 — شمارش غنی‌سازی: total / pending / complete
   *  PN-046/گام اول-۱ — tenant-scoped: پیش‌فرض 'melk-tabriz' (سازگار عقبه) */
  countEnrichment(tenantId?: string | string[]): Promise<EnrichmentCounts>;
  /** DIR-M1-DEPT-001 (اولاً) — آمار کاتالوگ به تفکیک دپارتمان برای چهار KPI کارت M1
   *  (کل · مالک+آدرس · امروز · کارشناسان فعال) — همیشه هر چهار دپارتمان، مستقل از فیلتر. */
  departmentCatalogStats(dayStart: Date): Promise<DepartmentCatalogStat[]>;
  /** PN-084 (دستور ۳) — آمار «اطلاعات مالک (دپارتمان‌های سه‌گانه)» برای KPI ششم M1:
   *  شمار رکوردهای دارای موبایل مالک + مالکان متمایز + آخرین Worker استخراج
   *  (dept-extract-*) — صادقانه از ستون واقعی رکورد (قانون ۱۶). */
  ownerExtractionStats(): Promise<OwnerExtractionStat[]>;
  /** DIR-M1-TIER-001 (ثانیاً · دستور مالک «سه وضعیت فایل طلایی/نقره‌ای/برنزی») —
   *  رکوردهای فروش هر چهار دپارتمان (tenantId × منطقه × نوع ملک × قیمت هر متر)
   *  برای محاسبهٔ میانهٔ گروه همتا در روت (کش ۶۰ثانیه‌ای) — مبنای طبقه‌بندی فرصت فروش. */
  saleTierSegments(): Promise<SaleTierSegmentRow[]>;
  /** P6.5-10 — برش ردیف‌های در انتظار غنی‌سازی (جدیدترین اول؛ rowIds = هدفگذاری دقیق) */
  listPendingEnrichment(maxRows: number, rowIds?: string[]): Promise<PendingEnrichmentRow[]>;
  /** P6.5-11 (بند پ-۵) — تماس مالک ملک بر اساس کدآگهی‌ها (دسته‌ای؛ برای ستون‌های فهرست معاملات) */
  findOwnerContactsByCodes(propertyCodes: string[]): Promise<Array<{ propertyCode: string; ownerName: string | null; ownerMobile: string | null }>>;
  /** PN-060 (دستور الف) — کارشناس ثبت‌کنندهٔ آگهی بر اساس کدآگهی‌ها (دسته‌ای؛ فقط خواندن).
   *  منبع: ownerCode/ownerName رجیستری آگهی‌ها (relatedRealtor — کارشناس ثبت‌کننده عین سامانه ARM؛
   *  متمایز از rawOwnerName = مالک واقعی ملک). */
  findRegistrarNamesByCodes(propertyCodes: string[]): Promise<Array<{ propertyCode: string; registrarCode: string | null; registrarName: string | null }>>;
  /** P6546/گام صفر — کدهای موجود از میان فهرست داده‌شده (تشخیص کدهای غایب از سامانهٔ عمومی) */
  findExistingCodes(codes: string[]): Promise<string[]>;
  /** P6546/گام پنجم — به‌روزرسانی هدفمند ردیف‌ها (فقط فیلدهای داده‌شده؛ برای غنی‌سازی چند-منبعی) */
  updateCatalogFields(propertyCode: string, patch: Record<string, string | number | null>): Promise<void>;
  /** PN-039 (گام ۴) — ثبت/پاک‌سازی یادداشت مالک — تنها مسیر نوشتن این ستون (قانون دادهٔ مقدس) */
  updateOwnerNote(id: string, note: string | null): Promise<{ id: string; ownerNote: string | null }>;
}
