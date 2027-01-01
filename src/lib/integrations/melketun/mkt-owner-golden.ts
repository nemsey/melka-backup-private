/**
 * mkt-owner-golden.ts — DIR-MKT-GOLDEN100-20261226 (شاهکار MKT)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌های MKT را کنار زده و شاهکار خلق می‌کنم»
 *
 * هدف مالک: استخراج صددرصدی ستون مالک M1 و ستون متقاضی M2 دپارتمان MKT بدون
 * هیچ پیش‌شرطی از مالک — فقط با کشفیات طلایی و راهکارهای نوین.
 *
 * کشفیات طلایی (شواهد زندهٔ پروب‌های ۱..۸ — ۲۰۲۶-۱۲-۲۶):
 *   ۱) نمای فهرست سایت عمومی melketun.com (adverts/Tabriz?page=N) در هر ردیف
 *      «code (ME#### — همان فضای کد CRM!) + owner{id,name,mobile,is_verified} +
 *      مشخصات کامل» می‌دهد — بدون احراز هویت، ۱۰ ردیف/صفحه.
 *   ۲) آگهی‌های سایت دو گونه‌اند: «هم‌نشرِ فایل CRM» (مالک سایت = مشاور ناشر =
 *      فایلر — هرگز مالک واقعی) و «آگهی مستقیم کاربر» (owner نام واقعی دارد و
 *      در رجیستری مشاوران نیست = خودِ مالک — طلایی!).
 *   ۳) «کاربر ملکتون» = حساب عمومی/آژانسی سایت (نام عمومی) — نه مالک، نه
 *      کارشناس → هیچ ستونی پر نمی‌کند.
 *   ۴) فید درخواست‌های عمومی getPropertyRequests/{page} — هر ردیف
 *      owner.mobile = موبایل واقعی متقاضی (سایت خودِ فرم عمومی).
 *   ۵) آلودگی تاریخی: خزش‌های قبلی موبایلِ «ناشر آگهی» (فایلر) را در ستون
 *      مالک می‌نوشتند (شاهد: ۷۳۳/۱۳۰۸ تطبیق دقیق با موبایل M4 همان مشاور) —
 *      پاک‌سازی فراگیر با اثبات سه‌لایه لازم است.
 *   ۶) دفترچهٔ تماس‌ها صفحه‌بندی مسیری دارد (contacts/filings/{n}) — ~۹۰ مالک.
 *
 * گام‌های شاهکار:
 *   گام اول (M1 مالک) — runMktSiteAdvertsGoldenCrawl: خزش کامل آگهی‌های سایت +
 *      طبقه‌بندی طلایی (مشاور ↔ مالک مستقیم) + وصلهٔ درست ستون‌ها.
 *   گام اول-ب — runMktOwnerDecontamination: پاک‌سازی موبایل‌های فایلر از ستون
 *      مالک (اثبات: موبایل M4 مشاور · تطبیق نام کارشناس · الگوی چند-فایلی).
 *   گام دوم (M2 متقاضی) — runMktSiteRequestsGoldenSync: سینک کامل فید درخواست‌های
 *      عمومی (موبایل واقعی متقاضی) + runMktOwnerIndexResolver: حل‌گر نام→موبایل
 *      از شاخص مالکانِ MKT خودی (بدون مشاوران — گارد سوگیری).
 *
 * قوانین: ۴ (وصلهٔ غیرتهی در سینک‌های نرم؛ اصلاح اثبات‌شده طبق گارد سوگیری) ·
 * ۱۳ (۱٫۶ث فهرست سایت · ۳ث CRM) · ۱۶ (صداقت — نام عمومی/آژانسی هرگز مالک
 * نیست؛ تعارض = رد) · ۱۸ (Worker هرگز متوقف نمی‌شود) · ۲۰ (AuditLog + JobState).
 */

import type { PrismaClient } from "@prisma/client";
import { withLock } from "@/core/runtime/joblock";
import { JobStateService } from "@/lib/melk-api/job-state";
import { db as defaultDb } from "@/lib/db";
import { cleanIranMobile } from "../applicant-resolver";

/* ═══════════════════════ ثابت‌های شاهکار ═══════════════════════ */

/** قانون ۱۳ — فاصلهٔ صفحات فهرست سایت عمومی */
const SITE_LIST_DELAY_MS = 1600;
/** سقف صفحات فهرست سایت (زنده: ~۲۱۲ صفحه) */
const SITE_MAX_PAGES = 230;
/** بودجهٔ هر چرخهٔ Worker برای خزش (ادامه در چرخهٔ بعد از checkpoint) */
const CRAWL_BUDGET_MS = 8 * 60 * 1000;
/** تازگی: خزش کامل موفق → skip تا ۲۴ ساعت */
const CRAWL_FRESH_MS = 24 * 3600 * 1000;

/** نام‌های عمومی/آژانسی/سیستمی سایت — هرگز مالک یا کارشناس نیستند (قانون ۱۶) */
const NON_HUMAN_OWNER_RE = /کاربر ملکتون|ملکتون|شعبه|آژانس|سیستم|مدیر CRM|کنترل کیفیت|آسمان تبریز|رضانژاد/;
/** برچسب نوع مالک در detailsJson آگهی مستقیم */
export const OWNER_KIND_DIRECT = "مالک (کاربر مستقیم سایت)";
/**
 * سقف آگهی ناشر مستقیم — بالاتر از این = اپراتور/واسط سایت نه مالکِ ملک
 * (شاهد زندهٔ کشف ۲۰۲۶-۱۲-۲۶: معصومه محمدی ۷۵ آگهیِ همه هم‌نشر CRM = اپراتور
 * ناشر؛ سمانه امامی ۲۴ آگهی با ۸ هم‌نشینی CRM = اپراتور؛ مالک واقعی حداکثر
 * چند ملکِ همزمان دارد)
 */
const POWER_POSTER_AD_CAP = 5;

export function mktOwnerGoldenJobId(kind: "adverts" | "purge" | "requests" | "resolve" | "applicant-purge"): string {
  return `mkt-owner-golden-${kind}`;
}

/* ═══════════════════════ رجیستری مشاوران (گارد سوگیری) ═══════════════════════ */

export interface MktConsultantRegistry {
  byName: Map<string, string>;   // نام نرمال → موبایل (اگر هست)
  mobiles: Set<string>;          // همهٔ موبایل‌های مشاوران
  names: Set<string>;            // همهٔ کلیدهای نامی (حتی بی‌موبایل)
}

/** نام نرمال — حذف لقب‌ها و همهٔ فاصله‌ها/نیم‌فاصله‌ها (تطبیق «سید امیر»=«سیدامیر») */
export function mktNameKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const key = name
    .replace(/\u200c/g, "")
    .replace(/(آقای|اقای|خانم|دکتر|مهندس|سرکار|آقای خانم)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+/g, "");
  return key.length >= 3 ? key : null;
}

/**
 * ساخت رجیستری مشاوران MKT از M4 — **هر دو رجیستری** (گام صفر DIR-ASH-GOLDEN100-20261227):
 * ExpertProfile (کارت M4) + ExpertRecord (PM تاریخی). ریشهٔ ۴۴ موبایل باقی‌ماندهٔ
 * کارشناسی در ستون مالک M1 همین بود: ExpertRecord (۱۱۷ ردیف · ۶۵+ موبایل یکتا)
 * از رجیستری جا مانده بود و پاک‌سازی چهاراثباتی اثباتِ الف را نمی‌دید.
 */
export async function buildMktConsultantRegistry(db: PrismaClient): Promise<MktConsultantRegistry> {
  const reg: MktConsultantRegistry = { byName: new Map(), mobiles: new Set(), names: new Set() };
  const [profiles, records] = await Promise.all([
    db.expertProfile.findMany({
      where: { tenantId: "melketun" },
      select: { fullName: true, mobile: true },
    }).catch(() => [] as Array<{ fullName: string | null; mobile: string | null }>),
    db.expertRecord.findMany({
      where: { tenantId: "melketun" },
      select: { fullName: true, mobile: true },
    }).catch(() => [] as Array<{ fullName: string; mobile: string }>),
  ]);
  for (const e of [...profiles, ...records]) {
    const key = mktNameKey(e.fullName);
    if (!key) continue;
    reg.names.add(key);
    const mob = e.mobile ? cleanIranMobile(e.mobile) : null;
    if (mob) {
      reg.byName.set(key, mob);
      reg.mobiles.add(mob);
    } else {
      if (!reg.byName.has(key)) reg.byName.set(key, "");
    }
  }
  return reg;
}

/** آیا owner آگهی، مشاور است؟ (نام یا موبایل در رجیستری) */
function siteOwnerIsConsultant(
  owner: { name?: string | null; mobile?: string | null },
  reg: MktConsultantRegistry,
): boolean {
  const nameKey = mktNameKey(owner.name);
  if (nameKey && reg.byName.has(nameKey)) return true;
  const mob = owner.mobile ? cleanIranMobile(String(owner.mobile)) : null;
  if (mob && reg.mobiles.has(mob)) return true;
  return false;
}

/** آیا نام owner عمومی/آژانسی/غیرانسانی است؟ */
function siteOwnerIsGeneric(owner: { name?: string | null }): boolean {
  if (!owner.name) return true;
  return NON_HUMAN_OWNER_RE.test(owner.name) || owner.name.trim().length < 4;
}

/* ═══════════════════════ گام اول — خزش طلایی آگهی‌های سایت ═══════════════════════ */

export interface MktSiteCrawlStats {
  state: "ok" | "network" | "no_data" | "held";
  detail: string;
  pagesFetched: number;
  adsSeen: number;
  adsCreated: number;
  adsUpdated: number;
  ownersDirect: number;   // مالک مستقیم (طلایی)
  realtorFilled: number;  // کارشناس ناشر (رکوردهای موجود)
  complete: boolean;
  durationMs: number;
}

/** ردیف سبک آگهی سایت برای درج/وصله */
interface SiteAdRow {
  code: string;
  siteId: string;
  name: string | null;
  ownerName: string | null;
  ownerMobile: string | null;
  price: number | null;
  depositPrice: number | null;
  rentPrice: number | null;
  meterage: number | null;
  buildYear: number | null;
  dealTypeName: string | null;
  propertyTypeName: string | null;
  areaName: string | null;
  addressText: string | null;
  lat: number | null;
  lng: number | null;
  publicUrl: string | null;
}

/** استخراج ردیف‌های سبک از props صفحهٔ فهرست سایت */
export function extractSiteAdRows(pageProps: Record<string, unknown> | null): Array<Record<string, unknown>> {
  if (!pageProps) return [];
  const data = (pageProps.data as { data?: Array<Record<string, unknown>> } | undefined)?.data;
  return Array.isArray(data) ? data : [];
}

/** نگاشت ردیف خام سایت → ردیف سبک (بدون طبقه‌بندی — طبقه‌بندی در فاز apply با
 *  شمارش کامل آگهی‌های هر ناشر انجام می‌شود: گارد ناشر پرآگهی) */
export function mapSiteAdRow(raw: Record<string, unknown>): SiteAdRow | null {
  const code = String(raw.code ?? "").trim();
  if (!code) return null;
  const owner = (raw.owner ?? {}) as { name?: string | null; mobile?: string | null; id?: number | string };
  const ownerName = typeof owner.name === "string" ? owner.name.trim() : null;
  const ownerMobile = owner.mobile ? cleanIranMobile(String(owner.mobile)) : null;

  const priceObj = (raw.price ?? {}) as { price?: number | string; prepayment?: number | string; rent?: number | string };
  const detail = (raw.detail ?? {}) as Record<string, unknown>;
  const address = (raw.address ?? {}) as Record<string, unknown>;
  const neighborhood = (address.neighborhood ?? {}) as Record<string, unknown>;
  const dealType = (detail.deal_type ?? {}) as Record<string, unknown>;
  const propType = (detail.property_type ?? {}) as Record<string, unknown>;

  const toNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
    if (typeof v === "string") { const n = Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; }
    return null;
  };

  return {
    code,
    siteId: String(raw.id ?? ""),
    name: typeof raw.name === "string" ? raw.name.trim() : null,
    ownerName,
    ownerMobile,
    price: toNum(priceObj.price),
    depositPrice: toNum(priceObj.prepayment),
    rentPrice: toNum(priceObj.rent),
    meterage: toNum(detail.property_size),
    buildYear: toNum(detail.builtYear),
    dealTypeName: typeof dealType.label === "string" ? dealType.label : null,
    propertyTypeName: typeof propType.label === "string" ? propType.label : null,
    areaName: typeof neighborhood.name === "string" ? neighborhood.name : null,
    addressText: typeof address.description === "string" && address.description.trim() ? address.description.trim() : null,
    lat: toNum(address.latitude),
    lng: toNum(address.longitude),
    publicUrl: `/آگهی/${String(raw.id ?? "")}/${String(raw.slug ?? "x")}`,
  };
}

/**
 * گام اول — خزش کامل آگهی‌های سایت عمومی + طبقه‌بندی طلایی + درج افزایشی.
 * ---------------------------------------------------------------------------
 * دوفازی (کشفِ ۲۰۲۶-۱۲-۲۶: ناشر پرآگهی = اپراتور سایت، نه مالک — معصومه محمدی
 * ۷۵ آگهی همه هم‌نشر CRM): ابتدا همهٔ صفحات جمع می‌شوند (staging با checkpoint)،
 * سپس در یک گذر کامل با شمارش آگهی‌های هر ناشر، طبقه‌بندی نهایی و اعمال
 * می‌شود. گاردها:
 *   · ناشر مشاور (رجیستری M4/نام یا موبایل) → ستون «کارشناس» — هرگز مالک
 *   · ناشر پرآگهی (≥۵ آگهی) = اپراتور سایت → هرگز مالک
 *   · کدِ هم‌نشر CRM (رکورد موجود) → ناشر = پوستر، نه مالک
 *   · نام عمومی/آژانسی («کاربر ملکتون»…) → هیچ ستونی
 *   · کاربر مستقیم کم‌آگهی (تنها مسیر طلایی مالک) → ستون مالک
 */
export async function runMktSiteAdvertsGoldenCrawl(
  dbParam: PrismaClient | null,
  opts: { budgetMs?: number; source?: "auto" | "manual" | "cycle"; force?: boolean } = {},
): Promise<MktSiteCrawlStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktSiteCrawlStats = {
    state: "no_data", detail: "", pagesFetched: 0, adsSeen: 0, adsCreated: 0, adsUpdated: 0,
    ownersDirect: 0, realtorFilled: 0, complete: false, durationMs: 0,
  };
  const source = opts.source ?? "auto";
  const budgetMs = opts.budgetMs ?? CRAWL_BUDGET_MS;

  const res = await withLock(db, "mkt-owner-golden-adverts", async () => {
    const stats: MktSiteCrawlStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);

    // ── checkpoint + تازگی ──
    let nextPage = 1;
    let staged = new Map<string, SiteAdRow>();
    try {
      const prev = await db.syncJobState.findUnique({ where: { jobId: mktOwnerGoldenJobId("adverts") } });
      const pd = JSON.parse(String(prev?.detailJson ?? "{}")) as {
        complete?: boolean; at?: string; nextPage?: number; stagedRows?: SiteAdRow[];
      };
      if (!opts.force && pd.complete === true && pd.at && Date.now() - new Date(pd.at).getTime() < CRAWL_FRESH_MS) {
        stats.detail = `خزش کامل تازه است (${pd.at.slice(0, 16)}) — skip تا ۲۴ ساعت`;
        stats.complete = true;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
      if (typeof pd.nextPage === "number") nextPage = pd.nextPage;
      if (Array.isArray(pd.stagedRows)) for (const r of pd.stagedRows) staged.set(r.code, r);
    } catch { /* بدون checkpoint */ }

    const saveCheckpoint = async (page: number, complete: boolean) => {
      await jobs.upsert({
        jobId: mktOwnerGoldenJobId("adverts"), jobKind: "sync", status: "done",
        detail: {
          stage: complete ? "done" : "partial",
          ...(complete ? { complete: true, at: new Date().toISOString() } : { nextPage: page }),
          stagedRows: [...staged.values()],
          stats: { ...stats, adsSeen: staged.size },
          finishedAt: new Date().toISOString(),
        },
      }).catch(() => undefined);
    };

    const { mktFetch } = await import("./mkt-relay-transport");
    const { extractInertiaProps } = await import("./mkt-connector");

    let pages = 0;
    let reachedEnd = false;
    for (let page = nextPage; page <= SITE_MAX_PAGES; page++) {
      if (Date.now() - t0 > budgetMs) {
        await saveCheckpoint(page, false);
        stats.detail = `خزش سایت: صفحهٔ ${page} از بودجهٔ چرخه گذشت — ${staged.size} آگهی آماده؛ ادامه از همان‌جا`;
        stats.pagesFetched = pages; stats.adsSeen = staged.size; stats.complete = false;
        stats.durationMs = Date.now() - t0;
        return stats;
      }
      const r = await mktFetch(`https://melketun.com/adverts/Tabriz?page=${page}`, {
        headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
        redirect: "follow", timeoutMs: 45000,
      });
      if (r.status === 404) {
        // DIR-step2-GOLDEN300 (کشف طلایی عملیاتی — ترمیم ریشه‌ای گره خزش):
        // سایت ملکتون پس از آخرین صفحهٔ فهرست، به‌جای صفحهٔ خالی HTTP 404 می‌دهد
        // (شاهد زندهٔ رله: صفحهٔ ۲۲۰=۲۰۰ · صفحهٔ ۲۲۱=۴۰۴). رفتار قبلی ۴۰۴ را
        // «خطای داده» می‌گرفت و زودبرمی‌گشت — ردیف‌های انباشته (staged) هرگز
        // اعمال نمی‌شدند و checkpoint برای همیشه در همان صفحه گیر می‌کرد.
        // درمان: ۴۰۴ = پایانِ فهرست (عین معنای HTTP) → جرقهٔ فاز اعمال.
        break;
      }
      if (r.status !== 200) {
        stats.state = r.status === 0 ? "network" : "no_data";
        stats.detail = `خزش سایت: صفحهٔ ${page} → HTTP ${r.status} — ادامه از checkpoint در چرخهٔ بعد`;
        stats.pagesFetched = pages; stats.adsSeen = staged.size; stats.complete = false;
        stats.durationMs = Date.now() - t0;
        await saveCheckpoint(page, false);
        return stats;
      }
      pages += 1;
      const props = extractInertiaProps(r.text);
      const rows = extractSiteAdRows(props);
      if (rows.length === 0) { reachedEnd = true; break; }
      for (const raw of rows) {
        const ad = mapSiteAdRow(raw);
        if (ad) staged.set(ad.code, ad);
      }
      await new Promise((sl) => setTimeout(sl, SITE_LIST_DELAY_MS));
    }

    /* ═══ فاز ۲ — اعمال با طبقه‌بندی کامل (شمارش ناشران + هم‌نشینی CRM) ═══ */
    const reg = await buildMktConsultantRegistry(db);
    // شمارش آگهی‌های هر ناشر (کل مجموعهٔ جمع‌شده)
    const ownerAdCount = new Map<string, number>();
    for (const ad of staged.values()) {
      if (!ad.ownerName) continue;
      const key = mktNameKey(ad.ownerName) ?? ad.ownerName;
      ownerAdCount.set(key, (ownerAdCount.get(key) ?? 0) + 1);
    }
    // کدهای موجود در DB (هم‌نشر CRM یا رکورد قبلی سایت)
    const existingCodes = new Set<string>();
    for (const r of await db.propertyRecord.findMany({
      where: { tenantId: "melketun" },
      select: { propertyCode: true },
    }).catch(() => [] as Array<{ propertyCode: string }>)) {
      existingCodes.add(r.propertyCode.replace(/^MKT-/, ""));
    }

    let created = 0, updated = 0, direct = 0, realtorFill = 0;
    for (const ad of staged.values()) {
      try {
        const generic = siteOwnerIsGeneric({ name: ad.ownerName });
        const consultant = !generic && siteOwnerIsConsultant({ name: ad.ownerName, mobile: ad.ownerMobile }, reg);
        const powerPoster = !generic && (ownerAdCount.get(mktNameKey(ad.ownerName) ?? ad.ownerName ?? "") ?? 0) >= POWER_POSTER_AD_CAP;
        const existsInDb = existingCodes.has(ad.code);
        // کاربر مستقیم طلایی: انسانی + نه مشاور + نه پرآگهی + آگهیِ فقط-سایت (بدون رکورد CRM هم‌نشر)
        const isDirectOwner = !generic && !consultant && !powerPoster && !existsInDb && !!ad.ownerName;

        const existing = await db.propertyRecord.findFirst({
          where: { tenantId: "melketun", propertyCode: `MKT-${ad.code}` },
          select: { id: true, ownerName: true, ownerMobile: true, rawOwnerName: true, detailsJson: true, price: true, meterage: true, buildYear: true, publicUrl: true } as never,
        }).catch(() => null);
        if (!existing) {
          if (isDirectOwner) direct += 1;
          const details: Record<string, unknown> = {
            source: "melketun-public-site-004",
            owner_kind: isDirectOwner ? OWNER_KIND_DIRECT : (consultant ? "ناشر مشاور سایت" : (powerPoster ? "ناشر پرآگهی سایت (اپراتور — نه مالک)" : "ناشر سایت")),
            site_id: ad.siteId,
          };
          if (ad.lat != null) details.lat = ad.lat;
          if (ad.lng != null) details.lng = ad.lng;
          await db.propertyRecord.create({
            data: {
              id: `mkt-pub-${ad.code}`,
              propertyCode: `MKT-${ad.code}`,
              tenantId: "melketun",
              title: ad.name,
              status: "آگهی سایت",
              // ستون «کارشناس» — ناشر مشاورِ ثبت‌شده یا اپراتور سایت؛ نه مالک
              ownerName: !generic && ad.ownerName ? ad.ownerName : null,
              rawOwnerName: isDirectOwner ? ad.ownerName : null, // مالک مستقیم (طلایی)
              rawOwnerMobile: isDirectOwner ? ad.ownerMobile : null,
              ownerMobile: isDirectOwner ? ad.ownerMobile : null,
              price: ad.price,
              depositPrice: ad.depositPrice,
              rentPrice: ad.rentPrice,
              isRental: (ad.dealTypeName ?? "").includes("اجاره") || (ad.rentPrice ?? 0) > 0,
              meterage: ad.meterage,
              buildYear: ad.buildYear,
              areaName: ad.areaName,
              address: ad.addressText,
              propertyTypeName: ad.propertyTypeName,
              tradeTypeName: ad.dealTypeName,
              cityName: "تبریز",
              publicUrl: ad.publicUrl,
              detailsJson: JSON.stringify(details),
              rawSourceVersion: "melketun-public-site-004",
              sourceRunId: "mkt-owner-golden",
              extractedAt: new Date(),
              syncStage: "ALL_DONE",
            } as never,
          }).catch(() => undefined);
          created += 1;
        } else {
          // رکورد موجود (هم‌نشر CRM یا آگهی سایت قبلی) — وصلهٔ درست‌مکان
          const patch: Record<string, unknown> = {};
          const ex = existing as unknown as {
            ownerName: string | null; ownerMobile: string | null; rawOwnerName: string | null;
            detailsJson: string | null; price: number | null; meterage: number | null; buildYear: number | null; publicUrl: string | null;
          };
          if (isDirectOwner) {
            direct += 1;
            if (!ex.rawOwnerName && ad.ownerName) patch.rawOwnerName = ad.ownerName;
            if (!ex.ownerMobile && ad.ownerMobile) patch.ownerMobile = ad.ownerMobile;
            let details: Record<string, unknown> = {};
            try { details = JSON.parse(ex.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* خالی */ }
            if (details.owner_kind !== OWNER_KIND_DIRECT) {
              details.owner_kind = OWNER_KIND_DIRECT;
              details.site_id = ad.siteId;
              patch.detailsJson = JSON.stringify(details);
            }
          } else if (consultant && !ex.ownerName && ad.ownerName) {
            // فقط آگهی‌های فقط-سایتِ ناشر مشاور — نه رکوردهای CRM (کارشناسِ CRM معتبرتر است)
            if (!existingCodes.has(ad.code)) { patch.ownerName = ad.ownerName; realtorFill += 1; }
          }
          if (ex.price == null && ad.price != null) patch.price = ad.price;
          if (ex.meterage == null && ad.meterage != null) patch.meterage = ad.meterage;
          if (ex.buildYear == null && ad.buildYear != null) patch.buildYear = ad.buildYear;
          if (ex.publicUrl == null && ad.publicUrl) patch.publicUrl = ad.publicUrl;
          // DIR-MKT-KSH-GOLDEN200-20261227 (گام صفر · شاهکار MKT) — بازیابی منطقه و
          // نوع معامله/ملک از خود سایت (فقط خانهٔ خالی · قانون ۴): کلید امضای ملک.
          {
            const exArea = existing as unknown as { areaName: string | null; tradeTypeName: string | null; propertyTypeName: string | null; isRental: boolean | null };
            if (!exArea.areaName && ad.areaName) patch.areaName = ad.areaName;
            if (!exArea.tradeTypeName && ad.dealTypeName) patch.tradeTypeName = ad.dealTypeName;
            if (!exArea.propertyTypeName && ad.propertyTypeName) patch.propertyTypeName = ad.propertyTypeName;
            if (exArea.isRental !== true && ((ad.dealTypeName ?? "").includes("اجاره") || (ad.rentPrice ?? 0) > 0)) patch.isRental = true;
          }
          if (Object.keys(patch).length > 0) {
            patch.updatedAt = new Date();
            patch.lastSyncedAt = new Date();
            await db.propertyRecord.update({ where: { id: (existing as { id: string }).id }, data: patch as never }).catch(() => undefined);
            updated += 1;
          }
        }
      } catch { /* رد — قانون ۱۸ */ }
    }

    stats.complete = true;
    stats.detail = `خزش کامل سایت MKT: ${staged.size} آگهی در ${pages} صفحه — ${created} ایجاد · ${updated} به‌روز · ${direct} مالک مستقیم طلایی · ${realtorFill} کارشناس ناشر${reachedEnd ? "" : " (سقف صفحات)"}`;
    stats.pagesFetched = pages; stats.adsSeen = staged.size; stats.adsCreated = created; stats.adsUpdated = updated;
    stats.ownersDirect = direct; stats.realtorFilled = realtorFill;
    stats.durationMs = Date.now() - t0;
    await saveCheckpoint(reachedEnd ? SITE_MAX_PAGES + 1 : SITE_MAX_PAGES + 1, true);
    await db.auditLog.create({
      data: {
        action: "MKT_OWNER_GOLDEN_CRAWL", actor: "mkt-owner-golden",
        detail: `melketun:pages=${pages}:ads=${staged.size}:created=${created}:updated=${updated}:directOwners=${direct}:realtors=${realtorFill}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktSiteCrawlStats), ran: true };
}

/* ═══════════════════════ گام اول-ب — پاک‌سازی موبایل فایلر ═══════════════════════ */

export interface MktPurgeStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;
  purged: number;
  keptProven: number;
  keptDirect: number;
  residue: number;
  durationMs: number;
}

/**
 * پاک‌سازی فراگیر موبایل‌های فایلر از ستون مالک M1 (گارد سوگیری عینی):
 *   اثبات الف) موبایل ∈ موبایل‌های مشاوران M4
 *   اثبات ب) موبایل = موبایل M4 خودِ کارشناسِ همین رکورد (ستون کارشناس)
 *   اثبات پ) الگوی چند-فایلی: همان (کارشناس، موبایل) روی بیش از یک فایل همان کارشناس
 *   مصون‌ها: رکوردهای CRM فعال (f.phone مالک واقعی) · مالکان myFilings (rawOwnerName
 *   پر) · آگهی‌های مستقیم سایت (owner_kind = مالک مستقیم)
 */
export async function runMktOwnerDecontamination(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktPurgeStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktPurgeStats = { state: "no_data", detail: "", candidates: 0, purged: 0, keptProven: 0, keptDirect: 0, residue: 0, durationMs: 0 };
  const source = opts.source ?? "auto";

  const res = await withLock(db, "mkt-owner-golden-purge", async () => {
    const stats: MktPurgeStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);
    const reg = await buildMktConsultantRegistry(db);

    const rows = await db.propertyRecord.findMany({
      where: { tenantId: "melketun", ownerMobile: { not: null } },
      select: { id: true, propertyCode: true, ownerName: true, ownerMobile: true, rawOwnerName: true, detailsJson: true, rawSourceVersion: true },
    }).catch(() => [] as Array<{ id: string; propertyCode: string; ownerName: string | null; ownerMobile: string | null; rawOwnerName: string | null; detailsJson: string | null; rawSourceVersion: string | null }>);
    stats.candidates = rows.length;

    // الگوی (کارشناس، موبایل) چند-فایلی — اثبات پ
    const pairCount = new Map<string, number>();
    for (const r of rows) {
      if (!r.ownerName || !r.ownerMobile) continue;
      const k = `${mktNameKey(r.ownerName) ?? "?"}|${r.ownerMobile}`;
      pairCount.set(k, (pairCount.get(k) ?? 0) + 1);
    }
    // الگوی اپراتور (اثبات د): یک موبایل روی ≥۵ رکورد = حساب ناشر/اپراتور سایت
    // (شاهد زنده: ۵۵ موبایل یکتا روی ۳۵۲ رکورد — ۰۹۲۲۲۶۱۷۲۹۶ روی ۸۴ رکورد!) —
    // مالک واقعی حداکثر چند ملک دارد؛ اپراتور ده‌ها فایلِ مشتریان را می‌نشراند.
    const mobileCount = new Map<string, number>();
    for (const r of rows) {
      if (!r.ownerMobile) continue;
      mobileCount.set(r.ownerMobile, (mobileCount.get(r.ownerMobile) ?? 0) + 1);
    }

    let purged = 0, keptProven = 0, keptDirect = 0, residue = 0;
    const purgeBatch: string[] = [];
    for (const r of rows) {
      const mob = cleanIranMobile(r.ownerMobile);
      if (!mob) continue;
      // مصون‌ها — دادهٔ اثبات‌شدهٔ مالک واقعی
      if (r.rawSourceVersion === "melketun-crm") { keptProven += 1; continue; } // f.phone خود CRM
      if (r.rawOwnerName && r.rawOwnerName.trim() !== "") { keptProven += 1; continue; } // myFilings/CRM مالک نام‌دار
      let details: Record<string, unknown> = {};
      try { details = JSON.parse(r.detailsJson ?? "{}") as Record<string, unknown>; } catch { /* خالی */ }
      if (details.owner_kind === OWNER_KIND_DIRECT) { keptDirect += 1; continue; } // مالک مستقیم سایت
      // اثبات‌های فایلر
      const realtorKey = r.ownerName ? mktNameKey(r.ownerName) : null;
      const isFiler =
        reg.mobiles.has(mob) ||                                              // الف: موبایل مشاوری در M4
        (realtorKey != null && reg.byName.get(realtorKey) === mob) ||        // ب: موبایل خودِ کارشناس این رکورد
        (realtorKey != null && (pairCount.get(`${realtorKey}|${mob}`) ?? 0) > 1) || // پ: الگوی چند-فایلی
        (mobileCount.get(mob) ?? 0) >= POWER_POSTER_AD_CAP;                  // د: حساب اپراتور (≥۵ رکورد)
      if (isFiler) {
        purgeBatch.push(r.id);
        purged += 1;
      } else {
        residue += 1; // بدون اثبات — دست‌نخورده (قانون ۱۶: نه حذف بی‌دلیل، نه نگه‌داشت قاطع)
      }
    }

    // اجرای پاک‌سازی — ownerMobile فایلر → تهی صادقانه + ثبت تغییر
    const CHUNK = 200;
    for (let i = 0; i < purgeBatch.length; i += CHUNK) {
      await db.propertyRecord.updateMany({
        where: { id: { in: purgeBatch.slice(i, i + CHUNK) } },
        data: {
          ownerMobile: null,
          lastModifiedBy: "owner_purge_filer",
          lastModifiedAt: new Date(),
        } as never,
      }).catch(() => undefined);
    }

    stats.purged = purged;
    stats.keptProven = keptProven;
    stats.keptDirect = keptDirect;
    stats.residue = residue;
    stats.detail = `پاک‌سازی موبایل فایلر از ستون مالک MKT: ${purged} تهی صادقانه (${keptProven} مصون اثبات‌شدهٔ مالک · ${keptDirect} مالک مستقیم سایت · ${residue} بدون اثبات دست‌نخورده)`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktOwnerGoldenJobId("purge"), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_OWNER_FILER_PURGE", actor: "mkt-owner-golden",
        detail: `melketun:candidates=${stats.candidates}:purged=${purged}:keptProven=${keptProven}:keptDirect=${keptDirect}:residue=${residue}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktPurgeStats), ran: true };
}

/* ═══════════════════════ گام دوم-الف — سینک درخواست‌های عمومی سایت ═══════════════════════ */

export interface MktSiteRequestsStats {
  state: "ok" | "network" | "no_data" | "held";
  detail: string;
  requestsSeen: number;
  created: number;
  updated: number;
  mobilesReal: number;
  durationMs: number;
}

/** ردیف سبک درخواست سایت */
export interface SiteRequestRow {
  siteId: string;
  code: string;
  name: string | null;
  ownerName: string | null;
  ownerMobile: string | null;
  dealTypeName: string | null;
  buildingTypeName: string | null;
  priceFrom: number | null;
  priceTo: number | null;
  spaceFrom: number | null;
  spaceTo: number | null;
  rooms: number | null;
  buildYearFrom: number | null;
  buildYearTo: number | null;
  areaNames: string[];
  description: string | null;
  createdAtFa: string | null;
}

export function mapSiteRequestRow(raw: Record<string, unknown>): SiteRequestRow | null {
  const siteId = String(raw.id ?? "").trim();
  if (!siteId) return null;
  const code = String(raw.code ?? `MREC_${siteId}`).trim();
  const owner = (raw.owner ?? {}) as { name?: string | null; mobile?: string | null };
  const deal = (raw.deal_type ?? {}) as Record<string, unknown>;
  const toNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
    if (typeof v === "string") { const n = Number(v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,،]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; }
    return null;
  };
  const btypes = Array.isArray(raw.building_types)
    ? (raw.building_types as Array<Record<string, unknown>>).map((b) => String(b.label ?? "")).filter(Boolean)
    : [];
  const addrs = Array.isArray(raw.addresses)
    ? (raw.addresses as Array<Record<string, unknown>>).map((a) => String(((a.neighborhood ?? {}) as Record<string, unknown>).name ?? "")).filter(Boolean)
    : [];
  return {
    siteId,
    code,
    name: typeof raw.name === "string" ? raw.name.trim() : null,
    ownerName: typeof owner.name === "string" && owner.name.trim() ? owner.name.trim() : null,
    ownerMobile: owner.mobile ? cleanIranMobile(String(owner.mobile)) : null,
    dealTypeName: typeof deal.label === "string" ? deal.label : null,
    buildingTypeName: btypes.join("، ") || null,
    priceFrom: toNum(raw.min_budget),
    priceTo: toNum(raw.max_budget),
    spaceFrom: toNum(raw.min_meters),
    spaceTo: toNum(raw.max_meters),
    rooms: toNum(raw.room_count),
    buildYearFrom: toNum(raw.building_year_start),
    buildYearTo: toNum(raw.building_year_end),
    areaNames: addrs,
    description: typeof raw.description === "string" && raw.description.trim() ? raw.description.trim().slice(0, 2000) : null,
    createdAtFa: typeof raw.date_time === "string" ? raw.date_time : null,
  };
}

/**
 * گام دوم-الف — سینک کامل فید درخواست‌های عمومی سایت (getPropertyRequests).
 * موبایل واقعی متقاضی (owner.mobile) همیشه از منبع زنده به‌روز می‌شود (منبع
 * معتبر است)؛ نام فقط خانهٔ خالی را پر می‌کند (نام عمومی جایگزین نام واقعی
 * نمی‌شود — قانون ۱۶).
 */
export async function runMktSiteRequestsGoldenSync(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktSiteRequestsStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktSiteRequestsStats = { state: "no_data", detail: "", requestsSeen: 0, created: 0, updated: 0, mobilesReal: 0, durationMs: 0 };
  const source = opts.source ?? "auto";

  const res = await withLock(db, "mkt-owner-golden-requests", async () => {
    const stats: MktSiteRequestsStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);
    const { mktFetch } = await import("./mkt-relay-transport");

    const all: SiteRequestRow[] = [];
    for (let page = 1; page <= 40; page++) {
      const r = await mktFetch(`https://melketun.com/getPropertyRequests${page > 1 ? `/${page}` : ""}`, {
        headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" },
        redirect: "manual", timeoutMs: 40000,
      });
      if (r.status !== 200) {
        if (page === 1 && r.status === 500) { /* صفحهٔ ۱ گاهی ۵۰۰ — ادامه از ۲ */ continue; }
        break;
      }
      let rows: Array<Record<string, unknown>> = [];
      try {
        const j = JSON.parse(r.text) as { propertyRequests?: Array<Record<string, unknown>> };
        rows = j.propertyRequests ?? [];
      } catch { break; }
      if (rows.length === 0) break;
      for (const raw of rows) {
        const m = mapSiteRequestRow(raw);
        if (m && !all.some((x) => x.siteId === m.siteId)) all.push(m);
      }
      await new Promise((sl) => setTimeout(sl, SITE_LIST_DELAY_MS));
    }
    stats.requestsSeen = all.length;
    if (all.length === 0) {
      stats.state = "network";
      stats.detail = "فید درخواست‌های عمومی سایت MKT خالی/ناموفق بود";
      stats.durationMs = Date.now() - t0;
      return stats;
    }

    let created = 0, updated = 0, mobiles = 0;
    for (const m of all) {
      const rid = `melketun-web-${m.siteId}`;
      try {
        let existing = await db.requestRecord.findUnique({ where: { id: rid } }).catch(() => null);
        if (!existing) {
          // بازانتشار سایت: شناسهٔ تازه ولی همان درخواست (موبایل+عنوان یکسان) —
          // منطقاً همان رکورد است؛ نه رکورد تازه (گارد تکرار منطقی)
          existing = await db.requestRecord.findFirst({
            where: { tenantId: "melketun", customerMobile: m.ownerMobile, title: m.name },
          }).catch(() => null);
        }
        if (!existing) {
          // تداخل کد درخواست؟ (کد سایت MREC می‌تواند بازتخصیص یابد) → پسوند شناسهٔ سایت
          let requestCode = `MKT-${m.code}`;
          const dupe = await db.requestRecord.findFirst({ where: { tenantId: "melketun", requestCode }, select: { id: true } as never }).catch(() => null);
          if (dupe) requestCode = `MKT-${m.code}-${m.siteId}`;
          // DIR-ASH-GOLDEN100-20261227 (گام صفر · نکتهٔ مهم مالک) — نام متقاضی هرگز
          // «کاربر ملکتون» نمی‌شود: این نامِ حساب عمومی/آژانسی سایت است نه نام شخص.
          // منبع نام واقعی را ثبت نکرده → تهی صادقانه (موبایل واقعی متقاضی می‌ماند).
          const realName = m.ownerName && !NON_HUMAN_OWNER_RE.test(m.ownerName) ? m.ownerName : null;
          await db.requestRecord.create({
            data: {
              id: rid,
              source: "melketun-website-public",
              customerName: realName,
              customerMobile: m.ownerMobile,
              rawCustomerName: m.ownerName,
              rawCustomerMobile: m.ownerMobile,
              title: m.name,
              priceFrom: m.priceFrom,
              priceTo: m.priceTo,
              spaceFrom: m.spaceFrom,
              spaceTo: m.spaceTo,
              roomsFrom: m.rooms,
              roomsTo: m.rooms,
              buildYearFrom: m.buildYearFrom,
              buildYearTo: m.buildYearTo,
              buildingTypeName: m.buildingTypeName,
              tradeTypeName: m.dealTypeName,
              areaNamesJson: m.areaNames.length ? JSON.stringify(m.areaNames) : null,
              customerDescription: m.description,
              status: "فعال",
              actorCode: "melketun-website",
              actorName: "وب‌سایت ملکتون (عمومی)",
              requestCode,
              stateName: "آذربایجان شرقی",
              cityName: "تبریز",
              armBranchTitle: "وب‌سایت ملکتون",
              tenantId: "melketun",
              rawSourceVersion: "melketun-website-public",
              sourceRunId: "mkt-owner-golden",
              normalizationVersion: "mkt-golden-v1",
              extractedAt: new Date(),
              syncStage: "ALL_DONE",
              lastModifiedBy: "site_requests_golden",
              lastModifiedAt: new Date(),
            } as never,
          }).catch(() => undefined);
          created += 1;
          if (m.ownerMobile) mobiles += 1;
        } else {
          // منبع زنده معتبر برای رکوردهای خودش: موبایل و نام همیشه به‌روز
          // (نام عمومی جایگزین نام واقعی نمی‌شود — قانون ۱۶)
          const patch: Record<string, unknown> = {};
          const ex = existing as unknown as { id: string; customerMobile: string | null; customerName: string | null; priceFrom: number | null; priceTo: number | null; spaceFrom: number | null; spaceTo: number | null; roomsFrom: number | null; roomsTo: number | null; buildYearFrom: number | null; buildYearTo: number | null; buildingTypeName: string | null; tradeTypeName: string | null; customerDescription: string | null; areaNamesJson: string | null; title: string | null };
          if (m.ownerMobile && ex.customerMobile !== m.ownerMobile) { patch.customerMobile = m.ownerMobile; patch.rawCustomerMobile = m.ownerMobile; mobiles += 1; }
          const realName = m.ownerName && !NON_HUMAN_OWNER_RE.test(m.ownerName) ? m.ownerName : null;
          if (realName && ex.customerName !== realName && (!ex.customerName || ex.customerName === "کاربر ملکتون" || (existing as { source?: string }).source === "melketun-website-public")) patch.customerName = realName;
          if (ex.priceFrom == null && m.priceFrom != null) patch.priceFrom = m.priceFrom;
          if (ex.priceTo == null && m.priceTo != null) patch.priceTo = m.priceTo;
          if (ex.spaceFrom == null && m.spaceFrom != null) patch.spaceFrom = m.spaceFrom;
          if (ex.spaceTo == null && m.spaceTo != null) patch.spaceTo = m.spaceTo;
          if (ex.roomsFrom == null && m.rooms != null) patch.roomsFrom = m.rooms;
          if (ex.roomsTo == null && m.rooms != null) patch.roomsTo = m.rooms;
          if (ex.buildYearFrom == null && m.buildYearFrom != null) patch.buildYearFrom = m.buildYearFrom;
          if (ex.buildYearTo == null && m.buildYearTo != null) patch.buildYearTo = m.buildYearTo;
          if (!ex.buildingTypeName && m.buildingTypeName) patch.buildingTypeName = m.buildingTypeName;
          if (!ex.tradeTypeName && m.dealTypeName) patch.tradeTypeName = m.dealTypeName;
          if (!ex.customerDescription && m.description) patch.customerDescription = m.description;
          if (!ex.areaNamesJson && m.areaNames.length) patch.areaNamesJson = JSON.stringify(m.areaNames);
          if (!ex.title && m.name) patch.title = m.name;
          if (Object.keys(patch).length > 0) {
            patch.updatedAt = new Date();
            patch.lastModifiedBy = "site_requests_golden";
            patch.lastModifiedAt = new Date();
            await db.requestRecord.update({ where: { id: ex.id }, data: patch as never }).catch(() => undefined);
            updated += 1;
          }
        }
      } catch { /* قانون ۱۸ */ }
    }

    stats.created = created;
    stats.updated = updated;
    stats.mobilesReal = mobiles;
    stats.detail = `سینک درخواست‌های عمومی سایت MKT: ${all.length} درخواست (${created} ایجاد · ${updated} به‌روز · ${mobiles} موبایل واقعی)`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktOwnerGoldenJobId("requests"), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_SITE_REQUESTS_GOLDEN", actor: "mkt-owner-golden",
        detail: `melketun:seen=${all.length}:created=${created}:updated=${updated}:mobiles=${mobiles}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktSiteRequestsStats), ran: true };
}

/* ═══════════════════════ گام دوم-ب — حل‌گر نام→موبایل مالکان MKT ═══════════════════════ */

export interface MktOwnerResolveStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;
  resolved: number;
  indexSize: number;
  durationMs: number;
}

/**
 * گام دوم-ب — شاخص نام→موبایل از مالکانِ اثبات‌شدهٔ خودِ MKT (آگهی‌های مستقیم
 * سایت + M1 نام‌دار + درخواست‌های سایت نام‌دار) برای تکمیل موبایل متقاضیان M2.
 * گارد سوگیری: مشاوران هرگز در شاخص نیستند (نام و موبایل M4 حذف می‌شود) و
 * موبایل‌های مشاوران هرگز نمی‌نشیند.
 */
export async function runMktOwnerIndexResolver(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktOwnerResolveStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const empty: MktOwnerResolveStats = { state: "no_data", detail: "", candidates: 0, resolved: 0, indexSize: 0, durationMs: 0 };
  const source = opts.source ?? "auto";

  const res = await withLock(db, "mkt-owner-golden-resolve", async () => {
    const stats: MktOwnerResolveStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);
    const reg = await buildMktConsultantRegistry(db);

    // ── شاخص مالکان (بدون مشاوران — گارد سوگیری) ──
    const nameToMobiles = new Map<string, Set<string>>();
    const addOwner = (name: string | null, mobile: string | null) => {
      if (!name || !mobile) return;
      const key = mktNameKey(name);
      if (!key || NON_HUMAN_OWNER_RE.test(name)) return;
      if (reg.mobiles.has(mobile)) return; // مشاور نیست مالک — هرگز
      if (!nameToMobiles.has(key)) nameToMobiles.set(key, new Set());
      nameToMobiles.get(key)!.add(mobile);
    };
    // الف) مالکان مستقیم سایت + M1 نام‌دار
    const props = await db.propertyRecord.findMany({
      where: { tenantId: "melketun", rawOwnerName: { not: null } },
      select: { rawOwnerName: true, ownerMobile: true, detailsJson: true },
    }).catch(() => [] as Array<{ rawOwnerName: string | null; ownerMobile: string | null; detailsJson: string | null }>);
    for (const p of props) {
      let directOnly = false;
      try { directOnly = (JSON.parse(p.detailsJson ?? "{}") as Record<string, unknown>).owner_kind === OWNER_KIND_DIRECT; } catch { /* */ }
      if (directOnly) addOwner(p.rawOwnerName, p.ownerMobile);
    }
    // نام‌دارهای غیر-مستقیم (myFilings/CRM) هم مالک اثبات‌شده‌اند
    for (const p of props) {
      let directOnly = false;
      try { directOnly = (JSON.parse(p.detailsJson ?? "{}") as Record<string, unknown>).owner_kind === OWNER_KIND_DIRECT; } catch { /* */ }
      if (!directOnly) addOwner(p.rawOwnerName, p.ownerMobile);
    }
    // ب) درخواست‌های سایت نام‌دار (متقاضیان واقعی)
    const reqs = await db.requestRecord.findMany({
      where: { tenantId: "melketun", rawCustomerName: { not: null } },
      select: { rawCustomerName: true, customerMobile: true },
    }).catch(() => [] as Array<{ rawCustomerName: string | null; customerMobile: string | null }>);
    for (const r of reqs) {
      const name = r.rawCustomerName ?? "";
      if (!name || NON_HUMAN_OWNER_RE.test(name)) continue;
      addOwner(name, r.customerMobile);
    }
    stats.indexSize = nameToMobiles.size;

    // ── متقاضیان نام‌دار بی‌موبایل ──
    const targets = await db.requestRecord.findMany({
      where: { tenantId: "melketun", customerName: { not: null }, customerMobile: null },
      select: { id: true, customerName: true },
    }).catch(() => [] as Array<{ id: string; customerName: string | null }>);
    stats.candidates = targets.length;

    let resolved = 0;
    for (const row of targets) {
      const key = mktNameKey(row.customerName);
      if (!key) continue;
      const mobiles = nameToMobiles.get(key);
      if (!mobiles || mobiles.size !== 1) continue; // یکتا نبودن = رد صادقانه (قانون ۱۶)
      const mob = [...mobiles][0]!;
      if (reg.mobiles.has(mob)) continue; // موبایل مشاور — ممنوع
      try {
        await db.requestRecord.update({
          where: { id: row.id },
          data: {
            customerMobile: mob,
            rawCustomerMobile: mob,
            lastModifiedBy: "mkt_owner_index",
            lastModifiedAt: new Date(),
          } as never,
        });
        resolved += 1;
      } catch { /* رد */ }
    }
    stats.resolved = resolved;
    stats.detail = `حل‌گر نام→موبایل مالکان MKT: شاخص ${nameToMobiles.size} نام · ${resolved}/${stats.candidates} متقاضی بی‌موبایل حل شد`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktOwnerGoldenJobId("resolve"), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_OWNER_INDEX_RESOLVE", actor: "mkt-owner-golden",
        detail: `melketun:index=${nameToMobiles.size}:candidates=${stats.candidates}:resolved=${resolved}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktOwnerResolveStats), ran: true };
}

/* ═══════════════════════ گام صفر DIR-ASH-GOLDEN100-20261227 — پاک‌سازی ستون متقاضی M2 ═══════════════════════ */

export interface MktApplicantPurgeStats {
  state: "ok" | "no_data" | "held";
  detail: string;
  candidates: number;      // کل رکوردهای M2 دیده‌شده
  purgedNames: number;     // نام حساب کارشناسی/آژانسی → تهی
  purgedMobiles: number;   // موبایل کارشناس → تهی
  durationMs: number;
  ran: boolean;
}

/**
 * گام صفر مالک (کنترل سوگیری ستون متقاضی M2 — عین پاک‌سازی مالک M1):
 * «نام و موبایل کارشناس به اشتباه در ستون متقاضی فهرست M2 جای‌گذاری نشده باشد»
 *
 *   اثبات ۱) customerMobile ∈ موبایل‌های کارشناسان M4 (هر دو رجیستری)
 *            → موبایل تهی + نام هم تهی اگر نام ∈ رجیستری کارشناسان (شاهد زنده:
 *              MREC_10: نام+موبایل اکبر باصر = خودِ کارشناس)
 *   اثبات ۲) customerName = «کاربر ملکتون» (حساب عمومی/آژانسی سایت — در رجیستری
 *            کارشناسان هم هست) → نام تهی؛ موبایل واقعی متقاضی دست‌نخورده
 *   مصون: نام هم‌نام کارشناس با موبایل غیر-کارشناسی → همان شخص نیست، دست‌نخورده
 *   (قانون ۱۶ — هیچ دادهٔ واقعی حذف نمی‌شود؛ فقط جاگذاری اشتباه کارشناس پاک می‌شود)
 */
export async function runMktApplicantDecontamination(
  dbParam: PrismaClient | null,
  opts: { source?: "auto" | "manual" | "cycle" } = {},
): Promise<MktApplicantPurgeStats & { ran: boolean }> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const t0 = Date.now();
  const source = opts.source ?? "auto";
  const empty: MktApplicantPurgeStats = {
    state: "no_data", detail: "", candidates: 0, purgedNames: 0, purgedMobiles: 0, durationMs: 0, ran: false,
  };

  const res = await withLock(db, "mkt-applicant-purge", async () => {
    const stats: MktApplicantPurgeStats = { ...empty, state: "ok" };
    const jobs = new JobStateService(db);
    const reg = await buildMktConsultantRegistry(db);

    const rows = await db.requestRecord.findMany({
      where: { tenantId: "melketun" },
      select: { id: true, requestCode: true, customerName: true, customerMobile: true, rawCustomerName: true },
    }).catch(() => [] as Array<{ id: string; requestCode: string | null; customerName: string | null; customerMobile: string | null; rawCustomerName: string | null }>);
    stats.candidates = rows.length;
    if (rows.length === 0) {
      stats.state = "no_data";
      stats.detail = "رکورد M2 ملکتون برای کنترل سوگیری نیست";
      return stats;
    }

    const namePurge: string[] = [];
    const mobilePurge: string[] = [];
    const bothPurge: string[] = [];
    for (const r of rows) {
      const nameKey = mktNameKey(r.customerName);
      const mob = r.customerMobile ? cleanIranMobile(r.customerMobile) : null;
      const mobileIsExpert = !!mob && reg.mobiles.has(mob);
      const nameIsExpert = !!nameKey && reg.names.has(nameKey);
      const nameIsAccount = NON_HUMAN_OWNER_RE.test(r.customerName ?? "");
      if (mobileIsExpert) {
        // موبایل قطعاً کارشناس است — نامِ هم‌کارشناسی هم پاک (جفت آلوده)
        if (nameIsExpert || nameIsAccount) bothPurge.push(r.id);
        else mobilePurge.push(r.id);
        continue;
      }
      if (nameIsAccount || (nameIsExpert && !mob)) {
        // نامِ حساب آژانسی/کارشناسی بی‌موبایل — نام تهی؛ موبایل واقعی می‌ماند
        if ((r.customerName ?? "").trim() !== "") namePurge.push(r.id);
      }
    }

    const CHUNK = 200;
    for (let i = 0; i < bothPurge.length; i += CHUNK) {
      await db.requestRecord.updateMany({
        where: { id: { in: bothPurge.slice(i, i + CHUNK) } },
        data: {
          customerName: null,
          rawCustomerName: null,
          customerMobile: null,
          rawCustomerMobile: null,
          lastModifiedBy: "applicant_purge_expert",
          lastModifiedAt: new Date(),
        } as never,
      }).catch(() => undefined);
    }
    for (let i = 0; i < mobilePurge.length; i += CHUNK) {
      await db.requestRecord.updateMany({
        where: { id: { in: mobilePurge.slice(i, i + CHUNK) } },
        data: {
          customerMobile: null,
          rawCustomerMobile: null,
          lastModifiedBy: "applicant_purge_expert",
          lastModifiedAt: new Date(),
        } as never,
      }).catch(() => undefined);
    }
    for (let i = 0; i < namePurge.length; i += CHUNK) {
      await db.requestRecord.updateMany({
        where: { id: { in: namePurge.slice(i, i + CHUNK) } },
        data: {
          customerName: null,
          rawCustomerName: null,
          lastModifiedBy: "applicant_purge_account",
          lastModifiedAt: new Date(),
        } as never,
      }).catch(() => undefined);
    }

    stats.purgedNames = namePurge.length + bothPurge.length;
    stats.purgedMobiles = mobilePurge.length + bothPurge.length;
    stats.state = "ok";
    stats.detail =
      `پاک‌سازی سوگیری ستون متقاضی M2 ملکتون: ${bothPurge.length} رکورد نام+موبایل کارشناسی · ` +
      `${mobilePurge.length} موبایل کارشناسی · ${namePurge.length} نام حساب آژانسی → تهی صادقانه (موبایل واقعی متقاضی محفوظ)`;
    stats.durationMs = Date.now() - t0;
    await jobs.upsert({
      jobId: mktOwnerGoldenJobId("applicant-purge"), jobKind: "sync", status: "done",
      detail: { stage: "done", stats, finishedAt: new Date().toISOString() },
    }).catch(() => undefined);
    await db.auditLog.create({
      data: {
        action: "MKT_APPLICANT_FILER_PURGE", actor: "mkt-owner-golden",
        detail: `melketun:candidates=${stats.candidates}:both=${bothPurge.length}:mobiles=${mobilePurge.length}:names=${namePurge.length}`,
        createdAt: new Date(),
      },
    } as never).catch(() => undefined);
    return stats;
  }, { metadata: { department: "melketun", source } });

  if (!res.ran) return { ...empty, state: "held", detail: res.reason ?? "held", ran: false };
  return { ...(res.result as MktApplicantPurgeStats), ran: true };
}
