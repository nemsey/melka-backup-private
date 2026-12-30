/**
 * غنی‌سازی فهرست معاملات — P6.5-11 (بند پ-۵)
 * ------------------------------------------------------
 * ستون‌های جدید فهرست معاملات کاشی «معاملات و قراردادهای ملک تبریز»:
 *   بعد از ستون کد ملک:      «نام و نام خانوادگی مالک» + «موبایل مالک»
 *   بعد از ستون کد درخواست:  «نام و نام خانوادگی درخواست‌دهنده» + «موبایل درخواست‌دهنده»
 *   ستون‌های تکمیلی:          «متن قرارداد» + «تجمیع حق‌السهم مشاوران»
 *
 * 🔒 قانون دادهٔ مقدس ملک تبریز (بند الف P6.5-11):
 *   این ماژول کاملاً «لایهٔ تحلیل/نمایش» است — فقط می‌خواند و ترکیب می‌کند؛
 *   هرگز هیچ ستونی از لایهٔ دادهٔ خام (raw*) را نمی‌نویسد یا تغییر نمی‌دهد.
 *   «متن قرارداد» از فیلدهای واقعیِ ذخیره‌شده «ساخته» می‌شود (ARM فیلد متن
 *   مستقل ندارد — شاهد Recon: trade-overviews فقط هولوگرام/نوع/طرفین/
 *   مشاوران/تاریخ دارد) و برچسب «تولیدی از داده‌های ثبت‌شده» شفاف است.
 */

import type { ContractRealtorShare } from "./types";

// ==========================================================================
// ورودی/خروجی
// ==========================================================================

/** ردیف معامله عین TransactionRecord (خوانده‌شده از انبار — دست‌نخورده) */
export interface TxSourceRow {
  id: string;
  contractDate: Date | string;
  propertyCode: string;
  propertyCustomer: string | null;
  requestCode: string | null;
  requestCustomer: string | null;
  contractHolo: string | null;
  suggestedPropertyCount: number;
  eventsCount: number;
}

/** تماس مالک ملک از رجیستری آگهی‌های ARM (PropertyRecord — لایه ۲ غنی‌شده) */
export interface OwnerContactLookup {
  propertyCode: string;
  ownerName: string | null;
  ownerMobile: string | null;
}

/** تماس درخواست‌دهنده از کاتالوگ درخواست‌های ARM (RequestRecord source='arm') */
export interface RequesterContactLookup {
  requestCode: string;
  customerName: string | null;
  customerMobile: string | null;
}

/** PN-060 (دستور الف مالک) — کارشناس ثبت‌کنندهٔ آگهی از رجیستری آگهی‌های ARM
 *  (PropertyRecord.ownerCode/ownerName یعنی relatedRealtor — متمایز از rawOwnerName که مالک واقعی است) */
export interface PropertyRegistrarLookup {
  propertyCode: string;
  registrarCode: string | null;
  registrarName: string | null;
}

/** PN-060 (دستور ب مالک) — کارشناس ثبت‌کنندهٔ درخواست از کاتالوگ درخواست‌های ARM
 *  (RequestRecord.actorCode/actorName = relatedRealtor ردیف فهرست ARM) */
export interface RequestRegistrarLookup {
  requestCode: string;
  registrarCode: string | null;
  registrarName: string | null;
}

/** قرارداد مرتبط از انبار قراردادها (فیلدهای لازم برای متن و حق‌السهم) */
export interface ContractLookup {
  contractHolo: string | null;
  propertyCode: string | null;
  requestCode: string | null;
  contractType: string | null;
  contractDate: Date | string | null;
  documentDate: Date | string | null;
  deliveryDate: Date | string | null;
  propertyTitle: string | null;
  propertyAddress: string | null;
  buyerListJson: string | null;
  sellerListJson: string | null;
  realtorListJson: string | null;
  status: string;
  /** P6.5-12 — مبالغ مالی قرارداد */
  contractPrice?: number | null;
  rawContractPrice?: string | null;
  comisionOfContract?: number | null;
  taxOfContract?: number | null;
}

/** P6.5-14 (BLOCK C — ملکا-شورا-۱۴۰۵-۰۱۷) — غنی‌سازی معامله‌محور:
 *  پاسخ نگاشت‌شدهٔ «trade-overviews/info/{txId}» عین منبع؛ بالاترین اولویت
 *  برای نوع/مبلغ/طرفین/حق‌السهم چون مستقیماً به خود معامله گره خورده است.
 *  PN-020/گام اول-ج۱ — rawInfoJson + مبالغ مالی برای «شرایط مالی قرارداد فی‌مابین»:
 *  پاسخ خام ARM شامل جدول‌های پرداخت (نقد/چک طرفین)، جنبی/اداری/دنگ خدمات و
 *  تاریخ سند است که از این‌پس در لایهٔ نمایش تجزیه می‌شوند (دادهٔ خام دست‌نخورده). */
export interface TxInfoLookup {
  txId: string;
  contractType: string | null;
  contractPrice: number | null;
  buyerName: string | null;
  buyerMobile: string | null;
  sellerName: string | null;
  sellerMobile: string | null;
  realtorSharesJson: string | null;
  propertyTitle: string | null;
  propertyAddress: string | null;
  status: string | null;
  documentDate: Date | null;
  deliveryDate: Date | null;
  /** PN-020/گام اول-ج۱ — پاسخ خام عین منبع (فقط سمت سرور؛ هرگز به کلاینت فرستاده نمی‌شود) */
  rawInfoJson?: string | null;
  comisionOfContract?: number | null;
  taxOfContract?: number | null;
  /** PN-081 — تماس مالک رفع‌شده از ARM (properties/owner) برای کد ملک خارج از رجیستری آگهی */
  linkOwnerName?: string | null;
  linkOwnerMobile?: string | null;
  /** PN-081 — تماس درخواست‌دهندهٔ رفع‌شده از ARM (requests/applicant) برای کد درخواست خارج از رجیستری */
  linkRequesterName?: string | null;
  linkRequesterMobile?: string | null;
}

/** P6.5-12 — کارگزاری مرتبط با ملک معامله (special-properties سامانه ARM) */
export interface AgencyLookup {
  id: string;
  propertyCode: string | null;
  propertyId: string | null;
  realtorName: string | null;
  creatorName: string | null;
  payPercent: number | null;
  sellPrice: number | null;
  detailsJson: string | null;
  createdAt: Date | null;
}

/** خروجی غنی‌شده — ردیف معامله + ستون‌های جدید (بند پ-۵) */
export type EnrichedTxRow<R extends TxSourceRow = TxSourceRow> = R & {
  /** نام و نام خانوادگی مالک (کد ملک) */
  ownerName: string | null;
  /** موبایل مالک (کد ملک) */
  ownerMobile: string | null;
  /** نام و نام خانوادگی درخواست‌دهنده (کد درخواست) */
  requesterName: string | null;
  /** موبایل درخواست‌دهنده (کد درخواست) */
  requesterMobile: string | null;
  /** P6.5-14 (BLOCK C) — نام فروشنده (sellerList صورت‌وضعیت — ستون مستقل) */
  sellerName: string | null;
  /** P6.5-14 — موبایل فروشنده */
  sellerMobile: string | null;
  /** P6.5-14 — نام خریدار (buyerList صورت‌وضعیت — ستون مستقل) */
  buyerName: string | null;
  /** P6.5-14 — موبایل خریدار */
  buyerMobile: string | null;
  /** متن قرارداد — ترکیب شفاف از فیلدهای واقعیِ ثبت‌شده (لایهٔ نمایش) */
  contractText: string | null;
  /** تجمیع حق‌السهم مشاوران — خلاصهٔ عددی + نام‌ها */
  consultantsShareSummary: {
    count: number;
    totalPercent: number;
    confirmed: number;
    pending: number;
    names: string[];
    /** P6.5-12 — سهم هر مشاور با درصد (بند ب دستور: «در مقابل نام هر مشاور درصد حق السهم")
     *  P6547/گام سوم-۴ — شعبهٔ مشاور نیز در هر سهم (قالب: «سراج میزانی ارتش ۲۵٪» —
     *  شعبه از branchId.title واقعی سامانهٔ PM) */
    shares: { name: string; branch?: string | null; unitPercent: number; confirmation: string }[];
    /** P6.5-15 (رفع F3 — ملکا-شورا-۱۴۰۵-۰۱۸) — فهرست «کامل» نام‌های مشاوران بدون بریدگی؛
     *   فیلتر نام کارشناس سمت سرور روی این فهرست تطبیق می‌خورد (نه خلاصهٔ ۶تایی names) */
    allNames: string[];
  } | null;
  /** منبع تطبیق قرارداد (شفافیت) */
  contractMatchBy: "holo" | "propertyCode" | "requestCode" | null;
  /** P6.5-14 — منبع داده‌های معامله‌محور (trade-overviews/info) */
  infoMatch: boolean;
  /** P6.5-12 — نوع قرارداد (از قرارداد تطبیقی؛ مستقیم یا اجاره) */
  contractType: string | null;
  /** P6.5-12 — مبلغ قرارداد (ریال — از قرارداد تطبیقی) */
  contractAmount: number | null;
  /** P6.5-12 — کارگزاری مرتبط با ملک (سند نمایندگی — منبع فایل قرارداد) */
  agency: AgencyLookup | null;
  // ==========================================================================
  // PN-020/گام اول-ج۱ — شاهکار: ستون‌های تازه از صورت‌وضعیت خام ARM (rawInfoJson)
  // ==========================================================================
  /** عنوان ملک معامله‌شده (property.title صورت‌وضعیت — پوشش ۱۰۰٪ دیتای زنده) */
  propertyTitle: string | null;
  /** آدرس ملک معامله‌شده (property.address) */
  propertyAddress: string | null;
  /** وضعیت معامله در سامانه مبدأ (finished / rescission / waitingFor… — برچسب فارسی در UI) */
  txStatus: string | null;
  /** تاریخ سند رسمی (contractSanadDate — پوشش ۱۰۰٪ دیتای زنده) */
  sanadDate: string | null;
  /** حق‌الزحمه (کمیسیون) کل قرارداد — تومان */
  comisionOfContract: number | null;
  /** مالیات قرارداد — تومان */
  taxOfContract: number | null;
  /** خلاصهٔ شرایط پرداخت برای ستون فهرست (نقد/چک طرفین) — null یعنی داده‌ای ثبت نشده */
  paymentTerms: TxPaymentTermsSummary | null;
  /** جدول کامل پرداخت‌ها + مبالغ جانبی برای سند قرارداد (دیالوگ) */
  paymentSchedule: TxPaymentSchedule | null;
  // ==========================================================================
  // PN-060 (دستورات الف و ب مالک) — کارشناس ثبت‌کننده زیر کدملک و کددرخواست
  // ==========================================================================
  /** PN-060 (دستورات الف و ب مالک) — کارشناس ثبت‌کننده زیر کدملک/کددرخواست فهرست معاملات
   *  DIR-M3-REGISTRAR-COMPLETE-2026-12-26 (گام دوم مالک — فراکامل): نام کارشناس
   *  ثبت‌کننده + «موبایل او» (از رجیستری M4 همان دپارتمان — ExpertRecord/ExpertProfile)
   *  + مسیر پشتیبان صادقانه: وقتی رکورد آگهی/درخواست در مبدأ حذف شده باشد (ARM پس
   *  از انجام معامله رکورد را حذف می‌کند — شاهد زندهٔ ۵۷۲ کد درخواست/۴۷۴ کد ملک)،
   *  نام «ثبت‌کنندهٔ معامله» از صورت‌وضعیت خود معامله (creator.identifier.fullName)
   *  می‌آید و منبع با registrarSource صادقانه برچسب می‌خورد. */
  /** نام کارشناس ثبت‌کنندهٔ آگهی (زیر کد ملک — PropertyRecord.ownerName/relatedRealtor؛
   *  پشتیبان: ثبت‌کنندهٔ معامله از صورت‌وضعیت MTB) */
  propertyRegistrarName: string | null;
  /** موبایل کارشناس ثبت‌کنندهٔ آگهی (رجیستری M4 — تطبیق دو‌سطحی نام) */
  propertyRegistrarMobile: string | null;
  /** منبع نام ثبت‌کنندهٔ آگهی — catalog (رجیستری آگهی) | tx-realtor (مشاور معامله — DIR-ELAHE-ATTR-001) */
  propertyRegistrarSource: "catalog" | "tx-realtor" | null;
  /** نام کارشناس ثبت‌کنندهٔ درخواست (زیر کد درخواست — RequestRecord.actorName/relatedRealtor؛
   *  پشتیبان: ثبت‌کنندهٔ معامله از صورت‌وضعیت MTB) */
  requestRegistrarName: string | null;
  /** موبایل کارشناس ثبت‌کنندهٔ درخواست (رجیستری M4 — تطبیق دو‌سطحی نام) */
  requestRegistrarMobile: string | null;
  /** منبع نام ثبت‌کنندهٔ درخواست — catalog | tx-realtor (مشاور معامله — DIR-ELAHE-ATTR-001) */
  requestRegistrarSource: "catalog" | "tx-realtor" | null;
};

// ==========================================================================
// PN-020/گام اول-ج۱ — تجزیهٔ «شرایط مالی قرارداد فی‌مابین طرفین» از rawInfoJson
// ---------------------------------------------------------------------------
// شاهکار دستور مالک: «یافتن متن قرارداد فی‌مابین خریدار و فروشنده (فروش،
// رهن و اجاره، پیش فروش و …)». سامانه ARM متنِ واحدی برای قرارداد ندارد؛
// اما «صورت‌وضعیت» هر معامله (trade-overviews/info — عین پاسخ خام در
// rawInfoJson) همهٔ مؤلفه‌های مالیِ توافقِ طرفین را دارد:
//   · buyerCashList / sellerCashList — پرداخت‌های نقدی با مبلغ + تاریخ + شماره پیگیری
//   · buyerChequeList / sellerChequeList — چک‌های صادره (فهرست شناسه؛ تعدادش معتبر است)
//   · janebiPrice (جنبی) · edariPrice (اداری) · serviceDong (دنگ خدمات)
//   · comisionOfContract (حق‌الزحمه) · taxOfContract (مالیات)
//   · contractSanadDate (تاریخ سند) · status (وضعیت: finished/rescission/…)
// این لایه «تحلیل/نمایش» است — قانون دادهٔ مقدس: rawInfoJson هرگز تغییر نمی‌کند.
// ==========================================================================

/** یک فقره پرداخت نقدی طرف قرارداد (عین فیلدهای سامانه مبدأ) */
export interface TxCashPayment {
  amount: number;
  date: string | null;
  trackingNumber: string | null;
}

/** خلاصهٔ ستون «شرایط پرداخت» در فهرست */
export interface TxPaymentTermsSummary {
  buyerCashCount: number;
  buyerCashTotal: number;
  sellerCashCount: number;
  sellerCashTotal: number;
  buyerChequeCount: number;
  sellerChequeCount: number;
}

/** جدول کامل پرداخت‌ها برای سند قرارداد (دیالوگ فایل قرارداد) */
export interface TxPaymentSchedule {
  buyerCash: TxCashPayment[];
  sellerCash: TxCashPayment[];
  buyerChequeCount: number;
  sellerChequeCount: number;
  janebiPrice: number | null;
  edariPrice: number | null;
  serviceDong: number | null;
}

/** خروجی کامل تجزیهٔ مالی — همهٔ فیلدهای تازهٔ PN-020 */
export interface TxFinancialTerms {
  sanadDate: string | null;
  txStatus: string | null;
  comisionOfContract: number | null;
  taxOfContract: number | null;
  paymentTerms: TxPaymentTermsSummary | null;
  paymentSchedule: TxPaymentSchedule | null;
}

/** عدد امن از فیلد خام (در وجه تومان؛ مقادیر منفی/نامعتبر → null) */
function toAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.replace(/[٬,،\s]/g, ""));
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

/** فهرست نقدیِ یک طرف → آرایهٔ پرداخت‌ها (مرتب بر تاریخ صعودی — قدیمی‌ترین اول) */
function parseCashList(list: unknown): TxCashPayment[] {
  if (!Array.isArray(list)) return [];
  const out: TxCashPayment[] = [];
  for (const item of list) {
    if (item === null || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const amount = toAmount(r.amount);
    if (amount === null || amount === 0) continue;
    const dateRaw = typeof r.date === "string" ? r.date : null;
    const d = dateRaw && !Number.isNaN(new Date(dateRaw).getTime()) ? dateRaw : null;
    out.push({
      amount,
      date: d,
      trackingNumber: typeof r.trackingNumber === "string" && r.trackingNumber.trim() ? r.trackingNumber.trim() : null,
    });
  }
  out.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  return out;
}

/** فهرست چک‌های یک طرف → فقط تعداد معتبر (آیتم‌ها شناسهٔ محض در مبدأند؛ جزئیات در سند نیست) */
function parseChequeCount(list: unknown): number {
  return Array.isArray(list) ? list.length : 0;
}

/* DIR-M3-REGISTRAR-COMPLETE-2026-12-26 (گام دوم مالک) — نام «ثبت‌کنندهٔ معامله» از
 * صورت‌وضعیت خام ARM: creator.identifier.fullName (شاهد زندهٔ ۸۸۴/۸۸۵ ردیف دارای
 * creator). وقتی رکورد آگهی/درخواستِ مرتبط در مبدأ حذف شده باشد، همین فیلدِ خودِ
 * معامله تنها منبع صادقانهٔ نام ثبت‌کننده است. */
export function parseTxCreatorFullName(rawInfoJson: string | null | undefined): string | null {
  if (!rawInfoJson) return null;
  try {
    const d = JSON.parse(rawInfoJson) as { creator?: { identifier?: { fullName?: unknown } } };
    const name = d?.creator?.identifier?.fullName;
    return typeof name === "string" && name.trim() !== "" ? name.trim() : null;
  } catch {
    return null;
  }
}

/** ساختار هر سهم مشاور در realtorSharesJson (عین mapTxInfoPayload) */
interface TxShareEntry {
  name?: unknown;
  role?: unknown;
}

/**
 * DIR-ELAHE-ATTR-001 (۲۰۲۶-۱۲-۳۰ · گام اول مالک) — مشاور اصلی خود معامله.
 * ریشه‌یابی زنده: ۸۴۴/۸۹۱ معامله در ARM توسط «الهه عبدالهی» (کارشناس پشت‌صحنهٔ
 * ثبت صورت‌وضعیت) ایجاد شده‌اند؛ fallback قبلی (tx-creator) نام او را به‌عنوان
 * «کارشناس ثبت‌کنندهٔ آگهی/درخواست» زیر ~۴۶۰ کد ملک و ~۵۵۱ کد درخواست می‌چسباند —
 * سوگیری نادرست (او ثبت‌کنندهٔ «معامله» است، نه آگهی/درخواست). درمان صادقانه:
 * وقتی رکورد آگهی/درخواست در مبدأ حذف شده و رجیستری محلی کارشناس ندارد،
 * «مشاور اصلی خود معامله» (primaryRealtorList — شاهد زنده: ۷۹۴/۸۴۴ معاملهٔ
 * ثبت‌الهه دارای مشاور تأییدشده) به‌عنوان «مشاور معامله» نمایش داده می‌شود —
 * با برچسب منبع tx-realtor که در UI صادقانه از «کارشناس ثبت‌کننده» تفکیک می‌شود.
 * خالص: نام اولین سهم نقش primary (پشتیبان: اولین سهم هر نقش) یا null.
 */
export function txPrimaryRealtorName(realtorSharesJson: string | null | undefined): string | null {
  if (!realtorSharesJson) return null;
  let shares: TxShareEntry[] = [];
  try {
    const parsed = JSON.parse(realtorSharesJson) as unknown;
    if (Array.isArray(parsed)) shares = parsed as TxShareEntry[];
  } catch {
    return null;
  }
  if (shares.length === 0) return null;
  const primary = shares.find((s) => s && typeof s === "object" && s.role === "primary");
  const chosen = primary ?? shares[0];
  const name = chosen && typeof chosen.name === "string" ? chosen.name.trim() : "";
  return name !== "" ? name : null;
}

/**
 * تجزیهٔ شرایط مالی قرارداد از پاسخ خام صورت‌وضعیت — خالص و قابل تست.
 * خروجی همه-null فقط وقتی است که rawInfoJson تهی/نامعتبر باشد؛ اگر داده هست ولی
 * هیچ پرداختی ثبت نشده، paymentTerms=null می‌ماند (صادقانه: «ثبت نشده»).
 */
export function parseTxFinancialTerms(rawInfoJson: string | null | undefined): TxFinancialTerms {
  const empty: TxFinancialTerms = {
    sanadDate: null,
    txStatus: null,
    comisionOfContract: null,
    taxOfContract: null,
    paymentTerms: null,
    paymentSchedule: null,
  };
  if (!rawInfoJson) return empty;
  let d: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawInfoJson) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    d = parsed as Record<string, unknown>;
  } catch {
    return empty;
  }

  const sanadRaw = typeof d.contractSanadDate === "string" ? d.contractSanadDate : null;
  const buyerCash = parseCashList(d.buyerCashList);
  const sellerCash = parseCashList(d.sellerCashList);
  const buyerChequeCount = parseChequeCount(d.buyerChequeList);
  const sellerChequeCount = parseChequeCount(d.sellerChequeList);
  const janebiPrice = toAmount(d.janebiPrice);
  const edariPrice = toAmount(d.edariPrice);
  const serviceDong = toAmount(d.serviceDong);
  const comision = toAmount(d.comisionOfContract);
  const tax = toAmount(d.taxOfContract);

  const hasSchedule =
    buyerCash.length > 0 || sellerCash.length > 0 || buyerChequeCount > 0 || sellerChequeCount > 0 ||
    janebiPrice !== null || edariPrice !== null || serviceDong !== null;

  return {
    sanadDate: sanadRaw && !Number.isNaN(new Date(sanadRaw).getTime()) ? sanadRaw : null,
    txStatus: typeof d.status === "string" && d.status.trim() ? d.status.trim() : null,
    comisionOfContract: comision,
    taxOfContract: tax,
    paymentTerms: hasSchedule
      ? {
          buyerCashCount: buyerCash.length,
          buyerCashTotal: buyerCash.reduce((s, p) => s + p.amount, 0),
          sellerCashCount: sellerCash.length,
          sellerCashTotal: sellerCash.reduce((s, p) => s + p.amount, 0),
          buyerChequeCount,
          sellerChequeCount,
        }
      : null,
    paymentSchedule: hasSchedule
      ? { buyerCash, sellerCash, buyerChequeCount, sellerChequeCount, janebiPrice, edariPrice, serviceDong }
      : null,
  };
}

// ==========================================================================
// PN-020/گام اول-ج۱ — برچسب فارسی وضعیت معامله (عین واژگان سامانه مبدأ)
// ==========================================================================

const TX_STATUS_LABELS: Readonly<Record<string, string>> = {
  finished: "تکمیل شده",
  rescission: "فسخ شده",
  deletedByFinance: "حذف شده توسط مالی",
  waitingForAddRealtors: "در انتظار افزودن مشاور",
  waitingForRealtors: "در انتظار تایید مشاوران",
  waitingForFinance: "در انتظار تایید مالی",
  preDefined: "پیش‌نویس",
  NOT_FOUND_AT_SOURCE: "در مبدأ یافت نشد",
};

/** برچسب فارسی وضعیت؛ مقدار ناشناخته عین متن خام برمی‌گردد (هیچ اختراعی نیست) */
export function txStatusLabel(status: string | null | undefined): string | null {
  if (!status) return null;
  return TX_STATUS_LABELS[status] ?? status;
}

// ==========================================================================
// تجمیع حق‌السهم مشاوران (بند پ-۵ — ستون «تجمیع حق السهم مشاوران»)
// ==========================================================================

export function aggregateConsultantShares(
  realtorListJson: string | null | undefined,
  /** P6547/گام سوم-۴ — نقشهٔ نام→شعبه (از branchId.title سامانهٔ PM) — اختیاری */
  branchByConsultant?: Record<string, string> | null
): EnrichedTxRow["consultantsShareSummary"] {
  if (!realtorListJson) return null;
  let shares: ContractRealtorShare[] = [];
  try {
    const parsed = JSON.parse(realtorListJson) as ContractRealtorShare[];
    if (Array.isArray(parsed)) shares = parsed;
  } catch {
    return null;
  }
  if (shares.length === 0) return null;
  const names = shares.map((s) => s.name).filter((n): n is string => Boolean(n));
  const totalPercent = shares.reduce((sum, s) => sum + (Number.isFinite(s.unitPercent) ? s.unitPercent : 0), 0);
  const confirmed = shares.filter((s) => s.confirmation === "confirm").length;
  const pending = shares.filter((s) => s.confirmation !== "confirm" && s.confirmation !== "reject").length;
  return {
    count: shares.length,
    totalPercent: Math.round(totalPercent * 100) / 100,
    confirmed,
    pending,
    names: [...new Set(names)].slice(0, 6),
    // P6.5-12 — سهم‌های تفکیکی با درصد هر مشاور + شعبهٔ PM (P6547)
    shares: shares
      .filter((s) => s.name)
      .slice(0, 8)
      .map((s) => ({
        name: s.name,
        // P6547/گام سوم-۴ — شعبهٔ مشاور از سامانهٔ PM (اگر تفکیک شده باشد)
        branch: branchByConsultant?.[s.name] ?? null,
        unitPercent: Number.isFinite(s.unitPercent) ? s.unitPercent : 0,
        confirmation: s.confirmation ?? "",
      })),
    // P6.5-15 (رفع F3) — نام‌های کامل برای فیلتر سمت سرور (بدون slice)
    allNames: [...new Set(names)],
  };
}

// ==========================================================================
// متن قرارداد — تولید شفاف از فیلدهای واقعی (لایهٔ تحلیل؛ نه دادهٔ خام)
// ==========================================================================

interface Party {
  fullName?: string | null;
  mobileNumber?: string | null;
}

function parseParties(json: string | null | undefined): Party[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as Party[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function faDatePart(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * ساخت «متن قرارداد» از فیلدهای واقعیِ ثبت‌شدهٔ قرارداد:
 * نوع قرارداد + هولوگرام + طرفین (خریداران/فروشندگان) + ملک + تاریخ‌ها.
 * هیچ داده‌ای جعل نمی‌شود — اگر فیلدی نباشد، همان بند حذف می‌شود؛
 * اگر «هیچ» فیلدی نباشد خروجی null است (نه متن خالی/ساختگی).
 */
export function synthesizeContractText(
  contract: ContractLookup | null,
  fallback: { propertyCode?: string; requestCode?: string | null; contractHolo?: string | null; contractDate?: Date | string }
): string | null {
  if (!contract) return null;
  const parts: string[] = [];

  const type = contract.contractType?.trim();
  if (type) parts.push(type);

  const holo = contract.contractHolo?.trim() || fallback.contractHolo?.trim();
  if (holo) parts.push(`شماره هولوگرام ${holo}`);

  const sellers = parseParties(contract.sellerListJson).map((p) => p.fullName).filter((n): n is string => Boolean(n));
  const buyers = parseParties(contract.buyerListJson).map((p) => p.fullName).filter((n): n is string => Boolean(n));
  if (sellers.length > 0) parts.push(`فروشنده/مالک: ${sellers.join("، ")}`);
  if (buyers.length > 0) parts.push(`خریدار: ${buyers.join("، ")}`);

  const title = contract.propertyTitle?.trim();
  if (title) parts.push(`ملک: ${title}`);

  const cDate = faDatePart(contract.contractDate ?? fallback.contractDate);
  if (cDate) parts.push(`تاریخ قرارداد: ${cDate}`);
  const dDate = faDatePart(contract.documentDate);
  if (dDate) parts.push(`تاریخ تنظیم سند: ${dDate}`);
  const delivery = faDatePart(contract.deliveryDate);
  if (delivery) parts.push(`تحویل: ${delivery}`);

  const shares = aggregateConsultantShares(contract.realtorListJson);
  if (shares && shares.count > 0) {
    parts.push(`مشاوران (${shares.count} نفر — مجموع ${shares.totalPercent}٪): ${shares.names.join("، ")}`);
  }

  return parts.length > 0 ? parts.join("؛ ") : null;
}

// ==========================================================================
// هستهٔ غنی‌سازی — ترکیب منابع (خالص و قابل تست)
// ==========================================================================

export interface EnrichContext {
  owners: OwnerContactLookup[];
  requesters: RequesterContactLookup[];
  contracts: ContractLookup[];
  /** P6.5-12 — کارگزاری‌های مرتبط (بر اساس کد ملک) */
  agencies?: AgencyLookup[];
  /** P6.5-14 (BLOCK C) — غنی‌سازی معامله‌محور (بر اساس txId — بالاترین اولویت) */
  txInfo?: TxInfoLookup[];
  /** PN-060 (دستور الف) — کارشناس ثبت‌کنندهٔ آگهی بر اساس کد ملک (دسته‌ای) */
  propertyRegistrars?: PropertyRegistrarLookup[];
  /** PN-060 (دستور ب) — کارشناس ثبت‌کنندهٔ درخواست بر اساس کد درخواست (دسته‌ای) */
  requestRegistrars?: RequestRegistrarLookup[];
  /** DIR-M3-REGISTRAR-COMPLETE-2026-12-26 (گام دوم مالک) — موبایل کارشناس ثبت‌کننده
   *  از رجیستری M4 همان دپارتمان (تطبیق دو‌سطحی نام — ExpertRecord/ExpertProfile)؛
   *  غایب = null صادقانه (موبایل در هیچ رجیستری نیست) */
  registrarMobileLookup?: (name: string) => string | null;
  /** P6547/گام سوم-۴ — نقشهٔ نام→شعبهٔ مشاوران (branchId.title سامانهٔ PM)
   *  برای درج شعبه در هر رکورد ستون «تجمیع حق‌السهم مشاوران» (قالب: نام + شعبه + درصد) */
  branchByConsultant?: Record<string, string> | null;
}

/** ایندکس قرارداد بر اساس سه کلید طبیعی — اولویت: هولوگرام > کد ملک > کد درخواست */
export function buildContractIndex(contracts: ContractLookup[]): {
  byHolo: Map<string, ContractLookup>;
  byProperty: Map<string, ContractLookup>;
  byRequest: Map<string, ContractLookup>;
} {
  const byHolo = new Map<string, ContractLookup>();
  const byProperty = new Map<string, ContractLookup>();
  const byRequest = new Map<string, ContractLookup>();
  for (const c of contracts) {
    if (c.contractHolo) byHolo.set(c.contractHolo, c);
    if (c.propertyCode && !byProperty.has(c.propertyCode)) byProperty.set(c.propertyCode, c);
    if (c.requestCode && !byRequest.has(c.requestCode)) byRequest.set(c.requestCode, c);
  }
  return { byHolo, byProperty, byRequest };
}

/** یافتن قرارداد مرتبط یک معامله — اولویت: هولوگرام > کد ملک > کد درخواست */
export function matchContractForTx(
  tx: Pick<TxSourceRow, "contractHolo" | "propertyCode" | "requestCode">,
  index: ReturnType<typeof buildContractIndex>
): { contract: ContractLookup | null; by: EnrichedTxRow["contractMatchBy"] } {
  if (tx.contractHolo && index.byHolo.has(tx.contractHolo)) {
    return { contract: index.byHolo.get(tx.contractHolo) ?? null, by: "holo" };
  }
  if (tx.propertyCode && index.byProperty.has(tx.propertyCode)) {
    return { contract: index.byProperty.get(tx.propertyCode) ?? null, by: "propertyCode" };
  }
  if (tx.requestCode && index.byRequest.has(tx.requestCode)) {
    return { contract: index.byRequest.get(tx.requestCode) ?? null, by: "requestCode" };
  }
  return { contract: null, by: null };
}

/**
 * غنی‌سازی دسته‌ای ردیف‌های معاملات — بند پ-۵:
 * نام/موبایل مالک (رجیستری آگهی ARM) · نام/موبایل درخواست‌دهنده (کاتالوگ ARM)
 * · متن قرارداد · تجمیع حق‌السهم مشاوران.
 * ترکیب نام‌ها: نام داخل خود معامله (گزارش تطابق) اولویت دارد؛
 * کاتالوغ‌ها مکمل‌اند (پرکردن جای خالی — نه جایگزینی دادهٔ موجود).
 */
export function enrichTransactionRows<R extends TxSourceRow>(rows: R[], ctx: EnrichContext): EnrichedTxRow<R>[] {
  const ownerByCode = new Map(ctx.owners.map((o) => [o.propertyCode, o]));
  const requesterByCode = new Map(ctx.requesters.map((r) => [r.requestCode, r]));
  // PN-060 — ایندکس کارشناسان ثبت‌کننده: کد ملک → آگهی · کد درخواست → درخواست
  const propertyRegistrarByCode = new Map((ctx.propertyRegistrars ?? []).map((p) => [p.propertyCode, p]));
  const requestRegistrarByCode = new Map((ctx.requestRegistrars ?? []).map((r) => [r.requestCode, r]));
  const contractIndex = buildContractIndex(ctx.contracts);
  // P6.5-14 (BLOCK C) — ایندکس غنی‌سازی معامله‌محور بر اساس txId
  const txInfoById = new Map((ctx.txInfo ?? []).map((t) => [t.txId, t]));

  // P6.5-12 — ایندکس کارگزاری‌ها بر اساس کد ملک (جدیدترین اول)
  const agencyByProperty = new Map<string, AgencyLookup>();
  for (const a of ctx.agencies ?? []) {
    if (a.propertyCode && !agencyByProperty.has(a.propertyCode)) agencyByProperty.set(a.propertyCode, a);
  }

  // موبایل‌های طرفین از قراردادها (خریداران/فروشندگان) — مکمل تماس‌های کاتالوگ
  const buyerMobileByRequest = new Map<string, string>();
  const sellerMobileByProperty = new Map<string, string>();
  const buyerNameByRequest = new Map<string, string>();
  const sellerNameByProperty = new Map<string, string>();
  for (const c of ctx.contracts) {
    if (c.requestCode) {
      const buyer = parseParties(c.buyerListJson).find((p) => p.mobileNumber);
      if (buyer?.mobileNumber) buyerMobileByRequest.set(c.requestCode, buyer.mobileNumber);
      const buyerNamed = parseParties(c.buyerListJson).find((p) => p.fullName);
      if (buyerNamed?.fullName) buyerNameByRequest.set(c.requestCode, buyerNamed.fullName);
    }
    if (c.propertyCode) {
      const seller = parseParties(c.sellerListJson).find((p) => p.mobileNumber);
      if (seller?.mobileNumber) sellerMobileByProperty.set(c.propertyCode, seller.mobileNumber);
      const sellerNamed = parseParties(c.sellerListJson).find((p) => p.fullName);
      if (sellerNamed?.fullName) sellerNameByProperty.set(c.propertyCode, sellerNamed.fullName);
    }
  }

  return rows.map((tx) => {
    const owner = tx.propertyCode ? ownerByCode.get(tx.propertyCode) : undefined;
    const requester = tx.requestCode ? requesterByCode.get(tx.requestCode) : undefined;
    const { contract, by } = matchContractForTx(tx, contractIndex);
    const agency = tx.propertyCode ? agencyByProperty.get(tx.propertyCode) ?? null : null;
    const info = txInfoById.get(tx.id) ?? null;
    // PN-060 — کارشناس ثبت‌کنندهٔ آگهی/درخواست (فقط خواندن؛ نام عین سامانه ARM)
    // DIR-ELAHE-ATTR-001 (گام اول مالک · ۲۰۲۶-۱۲-۳۰) — درمان سوگیری «الهه عبدالهی»:
    // fallback قبلی نام «خالق معامله» (creator.identifier.fullName — ثبت‌کنندهٔ
    // پشت‌صحنهٔ صورت‌وضعیت؛ ۹۴٫۷٪ معاملات به نام یک نفر) را به‌جای کارشناس ثبت‌کنندهٔ
    // آگهی می‌چسباند. نردبان جدید صادقانه:
    //   ۱) catalog — رجیستری آگهی/درخواست (relatedRealtor عین سامانه)
    //   ۲) tx-realtor — مشاور اصلی خود معامله (primaryRealtorList صورت‌وضعیت؛
    //      شاهد زنده: ۷۹۴/۸۴۴ معاملهٔ ثبت‌الهه دارای مشاور) — با برچسب «مشاور معامله»
    //   ۳) null — بی‌کارشناس صادقانه («—»)؛ هرگز نام خالق معامله به کارشناس ثبت‌کننده
    //      تبدیل نمی‌شود (صفر جعل — قانون ۱۶).
    const propertyRegistrar = tx.propertyCode ? propertyRegistrarByCode.get(tx.propertyCode) : undefined;
    const requestRegistrar = tx.requestCode ? requestRegistrarByCode.get(tx.requestCode) : undefined;
    const txRealtorName = txPrimaryRealtorName(info?.realtorSharesJson ?? null);
    const propertyRegistrarName = propertyRegistrar?.registrarName?.trim() || txRealtorName || null;
    const propertyRegistrarSource: EnrichedTxRow["propertyRegistrarSource"] = propertyRegistrar?.registrarName?.trim()
      ? "catalog"
      : txRealtorName ? "tx-realtor" : null;
    const requestRegistrarName = requestRegistrar?.registrarName?.trim() || txRealtorName || null;
    const requestRegistrarSource: EnrichedTxRow["requestRegistrarSource"] = requestRegistrar?.registrarName?.trim()
      ? "catalog"
      : txRealtorName ? "tx-realtor" : null;
    // موبایل ثبت‌کننده — رجیستری M4 همان دپارتمان (تطبیق دو‌سطحی نام)
    const propertyRegistrarMobile = ctx.registrarMobileLookup ? (propertyRegistrarName ? ctx.registrarMobileLookup(propertyRegistrarName) : null) : null;
    const requestRegistrarMobile = ctx.registrarMobileLookup ? (requestRegistrarName ? ctx.registrarMobileLookup(requestRegistrarName) : null) : null;

    // P6.5-14 (BLOCK C) — طرفین مستقل از صورت‌وضعیت خود معامله (بالاترین اولویت):
    // فروشنده = sellerList · خریدار = buyerList؛ مالک/درخواست‌دهنده از رجیستری‌ها.
    const infoSellerName = info?.sellerName?.trim() || null;
    const infoSellerMobile = info?.sellerMobile?.trim() || null;
    const infoBuyerName = info?.buyerName?.trim() || null;
    const infoBuyerMobile = info?.buyerMobile?.trim() || null;
    // PN-081 — تماس‌های رفع‌شده از ARM برای کدهای غیرمنطبقه (عین مبدأ؛ نه رجیستری)
    const infoLinkOwnerName = info?.linkOwnerName?.trim() || null;
    const infoLinkOwnerMobile = info?.linkOwnerMobile?.trim() || null;
    const infoLinkRequesterName = info?.linkRequesterName?.trim() || null;
    const infoLinkRequesterMobile = info?.linkRequesterMobile?.trim() || null;

    // P6.5-12 — نام واقعی مالک: فیلد propertyCustomer خود گزارش فقط «برچسب نقش» است
    // (فروشنده/موجر — شاهد داده: ۷۲۷/۷۲۷ = فروشنده)؛ اولویت: رجیستری آگهی‌ها >
    // تماس رفع‌شده از ARM (PN-081) > فروشندهٔ صورت‌وضعیت خود معامله (P6.5-14) >
    // طرف فروشندهٔ قرارداد > برچسب نقش
    const ownerName =
      owner?.ownerName?.trim() ||
      infoLinkOwnerName ||
      infoSellerName ||
      (tx.propertyCode ? sellerNameByProperty.get(tx.propertyCode)?.trim() ?? null : null) ||
      tx.propertyCustomer?.trim() ||
      null;
    const ownerMobile =
      owner?.ownerMobile?.trim() ||
      infoLinkOwnerMobile ||
      infoSellerMobile ||
      (tx.propertyCode ? sellerMobileByProperty.get(tx.propertyCode) ?? null : null);

    // P6.5-14 — فروشندهٔ مستقل: صورت‌وضعیت خود معامله > قرارداد تطبیقی > رجیستری آگهی
    const sellerName =
      infoSellerName ||
      (tx.propertyCode ? sellerNameByProperty.get(tx.propertyCode)?.trim() ?? null : null) ||
      owner?.ownerName?.trim() ||
      null;
    const sellerMobile =
      infoSellerMobile ||
      (tx.propertyCode ? sellerMobileByProperty.get(tx.propertyCode) ?? null : null) ||
      owner?.ownerMobile?.trim() ||
      null;

    // P6.5-12 — نام واقعی درخواست‌دهنده: اولویت: کاتالوگ درخواست‌ها > تماس رفع‌شده از
    // ARM (PN-081) > خریدار صورت‌وضعیت خود معامله (P6.5-14) > طرف خریدار قرارداد > برچسب نقش
    const requesterName =
      requester?.customerName?.trim() ||
      infoLinkRequesterName ||
      infoBuyerName ||
      (tx.requestCode ? buyerNameByRequest.get(tx.requestCode) ?? null : null) ||
      tx.requestCustomer?.trim() ||
      null;
    const requesterMobile =
      requester?.customerMobile?.trim() ||
      infoLinkRequesterMobile ||
      infoBuyerMobile ||
      (tx.requestCode ? buyerMobileByRequest.get(tx.requestCode) ?? null : null);

    // P6.5-14 — خریدار مستقل: صورت‌وضعیت خود معامله > قرارداد تطبیقی > کاتالوگ درخواست‌ها
    const buyerName =
      infoBuyerName ||
      (tx.requestCode ? buyerNameByRequest.get(tx.requestCode) ?? null : null) ||
      requester?.customerName?.trim() ||
      null;
    const buyerMobile =
      infoBuyerMobile ||
      (tx.requestCode ? buyerMobileByRequest.get(tx.requestCode) ?? null : null) ||
      requester?.customerMobile?.trim() ||
      null;

    // P6.5-14 — نوع/مبلغ/حق‌السهم: غنی‌سازی معامله‌محور > قرارداد تطبیقی
    const contractType = info?.contractType?.trim() || contract?.contractType?.trim() || null;
    const contractAmount = info?.contractPrice ?? contract?.contractPrice ?? null;
    const shareSource = info?.realtorSharesJson ?? contract?.realtorListJson ?? null;

    // PN-020/گام اول-ج۱ — شاهکار: تجزیهٔ شرایط مالی قرارداد از صورت‌وضعیت خام خود معامله.
    // حق‌الزحمه/مالیات: ستون جدول غنی‌سازی معتبرتر است (نرمال‌شده هنگام نوشتن)؛
    // rawInfoJson مکمل است (فقط وقتی ستون خالی است).
    const financial = parseTxFinancialTerms(info?.rawInfoJson);
    if (financial.comisionOfContract === null && info?.comisionOfContract != null) financial.comisionOfContract = info.comisionOfContract;
    if (financial.taxOfContract === null && info?.taxOfContract != null) financial.taxOfContract = info.taxOfContract;

    // P6.5-14 — متن قرارداد: اولویت با داده‌های معامله‌محور (عین خود معامله)
    const contractLike: ContractLookup | null = info
      ? {
          contractHolo: tx.contractHolo,
          propertyCode: tx.propertyCode,
          requestCode: tx.requestCode,
          contractType,
          contractDate: tx.contractDate,
          documentDate: info.documentDate,
          deliveryDate: info.deliveryDate,
          propertyTitle: info.propertyTitle,
          propertyAddress: info.propertyAddress,
          buyerListJson: infoBuyerName ? JSON.stringify([{ fullName: infoBuyerName }]) : null,
          sellerListJson: infoSellerName ? JSON.stringify([{ fullName: infoSellerName }]) : null,
          realtorListJson: info.realtorSharesJson,
          status: info.status ?? contract?.status ?? "",
        }
      : contract;

    return {
      ...tx,
      ownerName,
      ownerMobile,
      requesterName,
      requesterMobile,
      sellerName,
      sellerMobile,
      buyerName,
      buyerMobile,
      contractText: synthesizeContractText(contractLike, tx),
      consultantsShareSummary: aggregateConsultantShares(shareSource, ctx.branchByConsultant),
      contractMatchBy: by,
      infoMatch: info !== null,
      // P6.5-14 — نوع و مبلغ با اولویت معامله‌محور
      contractType,
      contractAmount,
      agency,
      // PN-020/گام اول-ج۱ — ستون‌های تازه از صورت‌وضعیت خام (rawInfoJson فقط سمت سرور تجزیه می‌شود؛
      // خودِ پاسخ خام هرگز در ردیف خروجی نمی‌نشیند — قانون دادهٔ مقدس + بار پاسخ سبک می‌ماند)
      propertyTitle: info?.propertyTitle?.trim() || contract?.propertyTitle?.trim() || null,
      propertyAddress: info?.propertyAddress?.trim() || contract?.propertyAddress?.trim() || null,
      ...financial,
      // PN-060 (دستورات الف و ب) — کارشناس ثبت‌کننده زیر کدملک/کددرخواست فهرست معاملات
      // DIR-ELAHE-ATTR-001 — نام + موبایل + منبع (catalog/tx-realtor)
      propertyRegistrarName,
      propertyRegistrarMobile,
      propertyRegistrarSource,
      requestRegistrarName,
      requestRegistrarMobile,
      requestRegistrarSource,
    };
  });
}

// ==========================================================================
// P6.5-14 (BLOCK A.۴ — ملکا-شورا-۱۴۰۵-۰۱۷) — پوشش اطلاعات فهرست معاملات
// ==========================================================================

/** هفت معیار پوشش — عین جدول A.۴ (ترتیب الزامی) */
export interface TxInfoCoverageCriteria {
  key: "ownerName" | "ownerMobile" | "buyerName" | "buyerMobile" | "contractType" | "contractAmount" | "shareAggregate";
  label: string;
  filled: number;
  total: number;
  /** درصد با یک رقم اعشار */
  pct: number;
}

export type TxInfoCoverageRow = Pick<
  EnrichedTxRow,
  "ownerName" | "ownerMobile" | "buyerName" | "buyerMobile" | "contractType" | "contractAmount" | "consultantsShareSummary"
>;

/** محاسبهٔ هفت معیار پوشش — خالص و قابل تست (هر فرمول عین جدول A.۴) */
export function computeTxInfoCoverage(rows: TxInfoCoverageRow[]): { total: number; criteria: TxInfoCoverageCriteria[] } {
  const total = rows.length;
  const pct1 = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);
  const defs: { key: TxInfoCoverageCriteria["key"]; label: string; filled: number }[] = [
    { key: "ownerName", label: "نام مالک", filled: rows.filter((r) => Boolean(r.ownerName?.trim())).length },
    { key: "ownerMobile", label: "موبایل مالک", filled: rows.filter((r) => Boolean(r.ownerMobile?.trim())).length },
    { key: "buyerName", label: "نام خریدار", filled: rows.filter((r) => Boolean(r.buyerName?.trim())).length },
    { key: "buyerMobile", label: "موبایل خریدار", filled: rows.filter((r) => Boolean(r.buyerMobile?.trim())).length },
    { key: "contractType", label: "نوع قرارداد", filled: rows.filter((r) => Boolean(r.contractType?.trim())).length },
    { key: "contractAmount", label: "مبلغ قرارداد", filled: rows.filter((r) => (r.contractAmount ?? 0) > 0).length },
    { key: "shareAggregate", label: "تجمیع حق‌السهم مشاوران", filled: rows.filter((r) => (r.consultantsShareSummary?.totalPercent ?? 0) > 0).length },
  ];
  return { total, criteria: defs.map((d) => ({ ...d, total, pct: pct1(d.filled) })) };
}
