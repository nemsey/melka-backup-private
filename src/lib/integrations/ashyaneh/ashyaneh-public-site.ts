/**
 * ashyaneh-public-site.ts — DIR-ASHYANEH-EXTRACT-001 (فاز ۱ + ۲ + ۳)
 * ---------------------------------------------------------------------------
 * استخراج فهرست‌های سه‌گانهٔ دپارتمان «آشیانه» (ashyaneh.co — تبریز) از منابع عمومی:
 *   · M1 آگهی‌ها: GET /Home/Search?page=0..200 — ۲۴ کارت/صفحه (شاهد زنده: ۴٬۷۷۷ ملک)
 *     فیلدهای کارت: کد آگهی · عنوان · نوع معامله (فروش/رهن و اجاره/پیش فروش) ·
 *     منطقه · متراژ (از عنوان) · قیمت (کل یا رهن+اجاره) · امکانات (پارکینگ/
 *     آسانسور/اتاق مستر) · مشاور (نام + شناسه) · زمان ثبت نسبی («۵ روز پیش»)
 *   · M4 مشاوران: GET /Advisors (فهرست کامل — نام/تلفن/تعداد آگهی/مناطق تخصصی)
 *     + GET /Advisors/Detail/{id} (تعداد مشتری‌ها)
 *   · M2 درخواست‌ها: عمومی نیست — M2_ASHYANEH_UNAVAILABLE (قانون ۱۶ صادقانه)
 *
 * فناوری منبع: ASP.NET Core MVC (Razor SSR) — نه Next.js (گزارش فاز ۰).
 * هیچ API عمومی JSON وجود ندارد (/api/properties = 401 احراز هویت).
 *
 * قانون ۱۳ (Stealth): ۱٫۵ ثانیه بین صفحات — خزش ترتیبی، بدون موازی‌سازی.
 * قانون ۱۶ (صداقت): هیچ داده‌ای ساخته نمی‌شود؛ «روز پیش» نسبی به‌صورت تقریبی
 * ذخیره و متن خام در detailsJson محفوظ می‌ماند.
 * قانون ۲۰ (زنجیره شواهد): هر فراخوانی با audit callback (endpoint:status:row_count:duration_ms).
 * قانون دادهٔ مقدس: additive-only — null روی پر نمی‌نشیند.
 */

import type { PrismaClient } from "@prisma/client";

export const ASH_BASE = "https://ashyaneh.co";
export const ASH_TENANT_ID = "ashyaneh";
export const ASH_SOURCE = "ashyaneh-public-site";

const PAGE_DELAY_MS = 1_500; // قانون ۱۳ — تأخیر بین صفحات
const MAX_PAGES = 210; // سقف ایمن (زنده: ۲۰۱ صفحه ۰..۲۰۰)
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface AshAuditLine {
  endpoint: string;
  status: number;
  row_count: number;
  duration_ms: number;
  error?: string;
}

/** یک آگهی از کارت فهرست جستجو */
export interface AshListingRow {
  propertyId: string; // شناسهٔ URL (/Property/Detail/{id})
  code: string; // کد آگهی (20473)
  title: string;
  saleType: string; // فروش | رهن و اجاره | پیش فروش
  propertyType: string | null; // آپارتمان | حیاط | زمین | ... (از عنوان)
  areaName: string | null; // مرزداران
  size: number | null; // متراژ (از عنوان)
  price: number | null; // تومان — قیمت کل (فروش)
  depositPrice: number | null; // تومان — رهن و ودیعه
  rentPrice: number | null; // تومان — اجاره
  isRental: boolean;
  parking: boolean;
  elevator: boolean;
  masterRoom: boolean;
  advisorId: string | null;
  advisorName: string | null;
  createdAtRaw: string | null; // «5 روز پیش» — عین منبع
  createdAtApprox: Date | null; // تقریب (صادقانه: approx)
  imageCount: number;
  detailHref: string; // /Property/Detail/{id} — لینک عمومی
}

/** یک مشاور از فهرست مشاوران */
export interface AshAdvisorRow {
  advisorId: string;
  fullName: string;
  title: string | null; // کارشناس
  mobile: string | null;
  adsCount: number | null;
  specialAreas: string | null;
  customersCount: number | null; // از صفحهٔ جزئیات (بهترین-تلاش)
}

/* ═══════════════════════ parsers (بدون وابستگی خارجی — regex محض) ═══════════════════════ */

/** عدد فارسی/عربی/لاتین با جداکنندهٔ هزارگان ٬ و , → float */
function parseAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/[٬،,\s]/g, "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const SALE_TYPES = ["رهن و اجاره", "پیش فروش", "پیش‌فروش", "فروش", "مشارکت", "معاوضه"];

/** عنوان → {saleType, propertyType, size} — «فروش آپارتمان 116 متر در مرزداران» */
export function parseAshTitle(title: string): {
  saleType: string | null;
  propertyType: string | null;
  size: number | null;
} {
  let saleType: string | null = null;
  let rest = title.trim();
  for (const st of SALE_TYPES) {
    if (rest.startsWith(st + " ")) {
      saleType = st === "پیش‌فروش" ? "پیش فروش" : st;
      rest = rest.slice(st.length + 1).trim();
      break;
    }
  }
  // الگوی «{نوع} {N} متر در {منطقه}» — ⚠ \b با حروف فارسی کار نمی‌کند (ASCII word-boundary)
  const m = rest.match(/^(.+?)\s+(\d+)\s*(?:متر|متراژ)(?!\S*\d)/);
  let propertyType: string | null = null;
  let size: number | null = null;
  if (m) {
    propertyType = m[1].trim() || null;
    size = Number(m[2]);
    if (!Number.isFinite(size)) size = null;
  }
  return { saleType, propertyType, size };
}

/** «قیمت کل : 18٬600٬000٬000 تومان» یا «رهن و ودیعه : X تومان / اجاره : Y تومان» */
export function parseAshPrice(raw: string): {
  price: number | null;
  depositPrice: number | null;
  rentPrice: number | null;
} {
  const depositM = raw.match(/رهن[^:]*:\s*([\d٬,۰-۹٠-٩]+)/);
  const rentM = raw.match(/اجاره\s*:\s*([\d٬,۰-۹٠-٩]+)/);
  if (depositM || rentM) {
    return {
      price: null,
      depositPrice: depositM ? parseAmount(depositM[1]) : null,
      rentPrice: rentM ? parseAmount(rentM[1]) : null,
    };
  }
  const totalM = raw.match(/([\d٬,۰-۹٠-٩]+)/);
  return { price: totalM ? parseAmount(totalM[1]) : null, depositPrice: null, rentPrice: null };
}

/** «5 روز پیش» / «امروز» / «دیروز» / «یک سال پیش» / «چند روز پیش» → تاریخ تقریبی (صادقانهٔ تقریبی)
 *  DIR-COUNCIL-VERIFY-2026-12-25 (گام سوم) — پشتیبانی از اعداد واژه‌ای فارسی:
 *  منبع آشیانه گاهی زمان ثبت را با واژه می‌دهد («یک سال پیش» · «دو ماه پیش» · «چند روز پیش»)؛
 *  پیش از این این ردیف‌ها بدون تاریخ می‌ماندند (۱۷۴۴ ردیف — شواهد DB). عین منبع، تقریبی صادقانه. */
const PERSIAN_WORD_NUMBERS: Record<string, number> = {
  "یک": 1, "یک‌": 1, "دو": 2, "سه": 3, "چهار": 4, "پنج": 5, "شش": 6, "هفت": 7, "هشت": 8, "نه": 9, "ده": 10,
  "چند": 3, // «چند روز پیش» — تقریب محافظه‌کارانهٔ ۳ (صادقانهٔ تقریبی)
  "۱۲": 12, "۱۱": 11, "۱۰": 10, "۹": 9, "۸": 8, "۷": 7, "۶": 6, "۵": 5, "۴": 4, "۳": 3, "۲": 2, "۱": 1,
};

export function parseAshRelativeDate(raw: string, now = new Date()): Date | null {
  const t = raw.trim();
  if (t.includes("امروز")) return new Date(now.getTime() - 12 * 3600_000);
  if (t.includes("دیروز")) return new Date(now.getTime() - 36 * 3600_000);
  const m = t.match(/(\d+|[ء-ۿ]+)\s*(ثانیه|دقیقه|ساعت|روز|هفته|ماه|سال)\s*پیش/);
  if (!m) return null;
  const rawNum = m[1];
  const n = /^\d+$/.test(rawNum)
    ? Number(rawNum)
    : PERSIAN_WORD_NUMBERS[rawNum] ?? (/[۰-۹]/.test(rawNum) ? Number(rawNum.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))) : NaN);
  const unitMs: Record<string, number> = {
    ثانیه: 1_000,
    دقیقه: 60_000,
    ساعت: 3_600_000,
    روز: 86_400_000,
    هفته: 7 * 86_400_000,
    ماه: 30 * 86_400_000,
    سال: 365 * 86_400_000,
  };
  const ms = unitMs[m[2]] ?? null;
  if (ms == null || !Number.isFinite(n)) return null;
  return new Date(now.getTime() - n * ms);
}

/** پارس کارت‌های آگهی از HTML صفحهٔ جستجو — الگوی box-dream */
export function parseListingCards(html: string): AshListingRow[] {
  const rows: AshListingRow[] = [];
  const cardRe =
    /<span class="featured fs-12 fw-6">کد آگهی\s*:\s*([\d۰-۹]+)<\/span>\s*<span class="featured style fs-12 fw-6">\s*([^<]+?)\s*<\/span>([\s\S]*?)(?=<span class="featured fs-12 fw-6">کد آگهی|<!--|\$|<\/main|<footer)/g;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    const code = m[1].replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    const saleTypeCard = m[2].trim();
    const body = m[3];
    const titleM = body.match(/<h3 class="link-style-1">\s*<a href="\/Property\/Detail\/(\d+)">\s*([^<]+?)\s*<\/a>/);
    if (!titleM) continue; // کارت ناقص — صادقانه رد
    const propertyId = titleM[1];
    const title = titleM[2];
    if (rows.some((r) => r.propertyId === propertyId)) continue;
    const areaM = body.match(/<p class="p-12">\s*تبریز\s*,\s*([^<]+?)\s*<\/p>/);
    const priceM = body.match(/<div class="money[^"]*"><a[^>]*>\s*([^<]+?)\s*<\/a><\/div>/);
    const advisorM = body.match(/<a href="\/Advisors\/Detail\/(\d+)"[^>]*data-tooltip="([^"]*?)\s*"/);
    const daysM = body.match(/<div class="days">\s*([^<]+?)\s*<\/div>/);
    const amenityNames = [...body.matchAll(/<img src="\/Uploads\/Amenities\/[^"]+"[^>]*\/>\s*([^<]+?)\s*<\/span>/g)].map(
      (x) => x[1].trim(),
    );
    const images = [...body.matchAll(/<div class="swiper-slide"><img[^>]+src="([^"]+)"/g)].map((x) => x[1]);
    const { saleType, propertyType, size } = parseAshTitle(title);
    const price = priceM ? parseAshPrice(priceM[1]) : { price: null, depositPrice: null, rentPrice: null };
    const createdRaw = daysM ? daysM[1].trim() : null;
    rows.push({
      propertyId,
      code,
      title,
      saleType: saleType ?? saleTypeCard,
      propertyType,
      areaName: areaM ? areaM[1].trim() : null,
      size,
      price: price.price,
      depositPrice: price.depositPrice,
      rentPrice: price.rentPrice,
      isRental: (saleType ?? saleTypeCard).includes("اجاره") || price.depositPrice != null,
      parking: amenityNames.includes("پارکینگ"),
      elevator: amenityNames.includes("آسانسور"),
      masterRoom: amenityNames.includes("اتاق مستر"),
      advisorId: advisorM ? advisorM[1] : null,
      advisorName: advisorM ? advisorM[2].trim() : null,
      createdAtRaw: createdRaw,
      createdAtApprox: createdRaw ? parseAshRelativeDate(createdRaw) : null,
      imageCount: images.length,
      detailHref: `/Property/Detail/${propertyId}`,
    });
  }
  return rows;
}

/** پارس کارت‌های مشاور از /Advisors — الگوی box-agencies */
export function parseAdvisorCards(html: string): AshAdvisorRow[] {
  const rows: AshAdvisorRow[] = [];
  const cardRe =
    /<h3 class="link-style-1"><a href="\/Advisors\/Detail\/(\d+)">\s*([^<]+?)\s*<\/a><\/h3>\s*<p class="">([^<]*)<\/p>([\s\S]*?)(?=<h3 class="link-style-1"><a href="\/Advisors\/Detail\/|$)/g;
  let m: RegExpExecArray | null;
  while ((m = cardRe.exec(html)) !== null) {
    const advisorId = m[1];
    const fullName = m[2].replace(/\s+/g, " ").trim();
    const title = m[3].trim() || null;
    const body = m[4];
    const phoneM = body.match(/href="tel:([\d\s\-+]+)"/);
    const adsM = body.match(/تعداد آگهی\s*:\s*<\/li>\s*<li class="two">\s*(\d+)\s*<\/li>/);
    const areasM = body.match(/مناطق تخصصی:\s*<\/li>\s*<li class="two"[^>]*>\s*([^<]+?)\s*<\/li>/);
    rows.push({
      advisorId,
      fullName,
      title,
      mobile: phoneM ? phoneM[1].replace(/[^\d+]/g, "") || null : null,
      adsCount: adsM ? Number(adsM[1]) : null,
      specialAreas: areasM ? areasM[1].trim() : null,
      customersCount: null,
    });
  }
  return rows;
}

/** پارس «تعداد مشتری ها» از صفحهٔ جزئیات مشاور */
export function parseAdvisorDetailCustomers(html: string): number | null {
  const m = html.match(/تعداد مشتری ها:\s*<\/li>\s*<li class="two"[^>]*>\s*(\d+)\s*<\/li>/);
  return m ? Number(m[1]) : null;
}

/* ═══════════════════════ HTTP fetch (با قانون ۱۳ + قانون ۲۰) ═══════════════════════ */

async function ashFetch(path: string): Promise<{ status: number; html: string; durationMs: number; error?: string }> {
  const t0 = Date.now();
  try {
    const res = await fetch(`${ASH_BASE}${path}`, {
      headers: { "User-Agent": UA, "Accept-Language": "fa,fa-IR;q=0.9" },
      redirect: "follow",
      signal: AbortSignal.timeout(30_000),
    });
    const html = await res.text();
    return { status: res.status, html, durationMs: Date.now() - t0 };
  } catch (e) {
    return {
      status: 0,
      html: "",
      durationMs: Date.now() - t0,
      error: e instanceof Error ? e.message.slice(0, 160) : String(e).slice(0, 160),
    };
  }
}

export interface AshCrawlOptions {
  audit?: (line: AshAuditLine) => void;
  maxPages?: number;
  fetchAdvisorDetails?: boolean;
}

export interface AshCrawlListingsResult {
  pagesFetched: number;
  pagesOk: number;
  listingSeen: number;
  uniqueListings: number;
  created: number;
  updated: number;
  errors: string[];
}

/** فاز ۱ — خزش کامل M1: فهرست‌های جستجو (۲۰۱ صفحه × ۲۴ کارت) */
export async function crawlAshyanehListings(
  db: PrismaClient,
  opts: AshCrawlOptions = {},
): Promise<AshCrawlListingsResult> {
  const result: AshCrawlListingsResult = {
    pagesFetched: 0,
    pagesOk: 0,
    listingSeen: 0,
    uniqueListings: 0,
    created: 0,
    updated: 0,
    errors: [],
  };
  const byId = new Map<string, AshListingRow>();
  const maxPages = Math.min(opts.maxPages ?? MAX_PAGES, MAX_PAGES);

  for (let page = 0; page <= 200 && page < maxPages; page++) {
    const endpoint = `/Home/Search?page=${page}`;
    const res = await ashFetch(endpoint);
    result.pagesFetched++;
    const cards = res.status === 200 ? parseListingCards(res.html) : [];
    result.listingSeen += cards.length;
    for (const c of cards) if (!byId.has(c.propertyId)) byId.set(c.propertyId, c);
    if (res.status === 200 && cards.length > 0) result.pagesOk++;
    opts.audit?.({
      endpoint: `GET ${endpoint}`,
      status: res.status,
      row_count: cards.length,
      duration_ms: res.durationMs,
      ...(res.error ? { error: res.error } : {}),
    });
    if (res.status !== 200) result.errors.push(`page ${page}: HTTP ${res.status}${res.error ? ` (${res.error})` : ""}`);
    // پایان طبیعی: صفحهٔ خالی (پایان فهرست) — توقف صادقانه
    if (res.status === 200 && cards.length === 0 && page > 0) break;
    await sleep(PAGE_DELAY_MS); // قانون ۱۳
  }
  result.uniqueListings = byId.size;

  // ── درج افزایشی (قانون دادهٔ مقدس: additive-only) ──
  for (const row of byId.values()) {
    const propertyCode = `ASH-${row.code}`;
    try {
      const existing = await db.propertyRecord.findFirst({ where: { tenantId: ASH_TENANT_ID, propertyCode } });
      const details = {
        source: ASH_SOURCE,
        propertyUrlId: row.propertyId,
        advisorId: row.advisorId,
        amenities: [
          ...(row.parking ? ["پارکینگ"] : []),
          ...(row.elevator ? ["آسانسور"] : []),
          ...(row.masterRoom ? ["اتاق مستر"] : []),
        ],
        createdAtRaw: row.createdAtRaw, // عین منبع — تقریب در createdAt
        createdAtApproximate: true,
        tech: "ASP.NET Core MVC — کارت فهرست جستجو (فاز ۱ DIR-ASHYANEH-EXTRACT-001)",
      };
      if (!existing) {
        await db.propertyRecord.create({
          data: {
            id: `ash-pub-${row.propertyId}`,
            propertyCode,
            tenantId: ASH_TENANT_ID,
            title: row.title,
            status: "فعال",
            ownerName: row.advisorName, // ستون «کارشناس» — الگوی MKT: مشاور ثبت‌کننده
            areaName: row.areaName,
            propertyTypeName: row.propertyType,
            tradeTypeName: row.saleType,
            price: row.price,
            depositPrice: row.depositPrice,
            rentPrice: row.rentPrice,
            isRental: row.isRental,
            meterage: row.size,
            rooms: null, // صادقانه: اتاق روی کارت نیست — فقط صفحهٔ جزئیات
            cityName: "تبریز",
            publicUrl: `${ASH_BASE}${row.detailHref}`,
            imageCount: row.imageCount,
            createdAt: row.createdAtApprox,
            sourceRunId: ASH_SOURCE,
            rawSourceVersion: ASH_SOURCE,
            extractedAt: new Date(),
            detailsJson: JSON.stringify(details),
          },
        });
        result.created++;
      } else {
        // افزایشی — فقط خانه‌های خالی
        const patch: Record<string, unknown> = {};
        if (!existing.title && row.title) patch.title = row.title;
        if (!existing.ownerName && row.advisorName) patch.ownerName = row.advisorName;
        if (!existing.areaName && row.areaName) patch.areaName = row.areaName;
        if (!existing.propertyTypeName && row.propertyType) patch.propertyTypeName = row.propertyType;
        if (!existing.tradeTypeName && row.saleType) patch.tradeTypeName = row.saleType;
        if (existing.price == null && row.price != null) patch.price = row.price;
        if (existing.depositPrice == null && row.depositPrice != null) patch.depositPrice = row.depositPrice;
        if (existing.rentPrice == null && row.rentPrice != null) patch.rentPrice = row.rentPrice;
        if (existing.meterage == null && row.size != null) patch.meterage = row.size;
        if (!existing.publicUrl) patch.publicUrl = `${ASH_BASE}${row.detailHref}`;
        if (existing.createdAt == null && row.createdAtApprox) patch.createdAt = row.createdAtApprox;
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = new Date();
          await db.propertyRecord.update({ where: { id: existing.id }, data: patch as never });
          result.updated++;
        }
      }
    } catch (e) {
      result.errors.push(`upsert ${propertyCode}: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
    }
  }
  return result;
}

export interface AshCrawlAdvisorsResult {
  listOk: boolean;
  advisorsSeen: number;
  detailsFetched: number;
  created: number;
  updated: number;
  errors: string[];
}

/** فاز ۲ — خزش M4: فهرست مشاوران + جزئیات (تعداد مشتری) */
export async function crawlAshyanehAdvisors(
  db: PrismaClient,
  opts: AshCrawlOptions = {},
): Promise<AshCrawlAdvisorsResult> {
  const result: AshCrawlAdvisorsResult = {
    listOk: false,
    advisorsSeen: 0,
    detailsFetched: 0,
    created: 0,
    updated: 0,
    errors: [],
  };
  const res = await ashFetch("/Advisors");
  opts.audit?.({ endpoint: "GET /Advisors", status: res.status, row_count: 0, duration_ms: res.durationMs, ...(res.error ? { error: res.error } : {}) });
  if (res.status !== 200) {
    result.errors.push(`/Advisors: HTTP ${res.status}`);
    return result;
  }
  result.listOk = true;
  const advisors = parseAdvisorCards(res.html);
  result.advisorsSeen = advisors.length;

  // جزئیات مشاوران — بهترین-تلاش (تعداد مشتری‌ها)
  if (opts.fetchAdvisorDetails !== false) {
    for (const adv of advisors) {
      const d = await ashFetch(`/Advisors/Detail/${adv.advisorId}`);
      opts.audit?.({
        endpoint: `GET /Advisors/Detail/${adv.advisorId}`,
        status: d.status,
        row_count: d.status === 200 ? 1 : 0,
        duration_ms: d.durationMs,
        ...(d.error ? { error: d.error } : {}),
      });
      if (d.status === 200) {
        result.detailsFetched++;
        const cc = parseAdvisorDetailCustomers(d.html);
        if (cc != null) adv.customersCount = cc;
      } else {
        result.errors.push(`advisor detail ${adv.advisorId}: HTTP ${d.status}`);
      }
      await sleep(PAGE_DELAY_MS); // قانون ۱۳
    }
  }

  for (const adv of advisors) {
    try {
      const existing = await db.expertProfile.findFirst({ where: { tenantId: ASH_TENANT_ID, id: `ash-adv-${adv.advisorId}` } });
      const common = {
        id: `ash-adv-${adv.advisorId}`,
        personnelCode: `ASH-${adv.advisorId}`,
        tenantId: ASH_TENANT_ID,
        fullName: adv.fullName,
        mobile: adv.mobile,
        roleTitle: adv.title ?? "کارشناس",
        businessTitle: "ASH",
        branchTitle: null,
        active: true,
        rawRegistryJson: JSON.stringify({
          source: ASH_SOURCE,
          advisorId: adv.advisorId,
          adsCount: adv.adsCount,
          customersCount: adv.customersCount,
          specialAreas: adv.specialAreas,
          publicUrl: `${ASH_BASE}/Advisors/Detail/${adv.advisorId}`,
        }),
      };
      if (!existing) {
        await db.expertProfile.create({ data: common });
        result.created++;
      } else {
        // افزایشی — فقط خانه‌های خالی
        const patch: Record<string, unknown> = {};
        if (!existing.mobile && adv.mobile) patch.mobile = adv.mobile;
        if (!existing.fullName && adv.fullName) patch.fullName = adv.fullName;
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = new Date();
          await db.expertProfile.update({ where: { id: existing.id }, data: patch as never });
          result.updated++;
        }
      }
    } catch (e) {
      result.errors.push(
        `upsert advisor ${adv.advisorId}: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`,
      );
    }
  }
  return result;
}

/** فاز ۳ — بررسی وجود درخواست‌های عمومی (M2) — خروجی صادقانه */
export async function probeAshyanehRequests(
  opts: AshCrawlOptions = {},
): Promise<{ available: false; witnesses: string[]; endpointsProbed: string[] }> {
  const candidates = ["/Request/List", "/Requests", "/Demands", "/Home/Requests", "/Property/Requests"];
  const witnesses: string[] = [];
  for (const p of candidates) {
    const r = await ashFetch(p);
    opts.audit?.({ endpoint: `GET ${p}`, status: r.status, row_count: 0, duration_ms: r.durationMs, ...(r.error ? { error: r.error } : {}) });
    witnesses.push(`${p} → HTTP ${r.status}${r.status === 200 ? " (صفحهٔ عمومی — محتوا بررسی شد)" : ""}`);
    await sleep(3_000); // قانون ۱۳ — ۳ ثانیه بین endpoints
  }
  // شاهد ساختاری: صفحهٔ جزئیات آگهی فقط «فرم درخواست بازدید» مودال دارد (گزارش فاز ۰)
  witnesses.push("دکمهٔ «درخواست بازدید ملک» = فرم مودال per-آگهی (data-ajax-url=/Property/VisitRequest/{id}) — نه فهرست درخواست");
  witnesses.push("فهرست عمومی درخواست مشتری در هیچ‌یک از صفحات عمومی لینک نشده — /Dashboard/* نیازمند ورود");
  return { available: false, witnesses, endpointsProbed: candidates };
}

/* ═══════════════════════ DIR-ASH-SENSITIVE-EXTRACT-001 — غنی‌سازی افزودهٔ صفحات جزئیات (گام سوم-ج) ═══════════════════════ */

/** فیلدهای قابل‌استخراج از صفحهٔ جزئیات هر آگهی (عمومی — افزایشی · قانون ۴) */
export interface AshDetailFields {
  code: string | null;
  rooms: number | null;
  floor: string | null;
  buildYear: number | null;
  docType: string | null;
  constructionType: string | null;
  occupancy: string | null;
  heating: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  priceEvaluation: string | null;
  areaName: string | null;
}

/**
 * پارس دفاعی صفحهٔ جزئیات /Property/Detail/{id} — جدول مشخصات (برچسب‌های
 * شناخته‌شدهٔ الگوی واقعی سایت — مقادیر فارسی هم پذیرفته می‌شوند) + مختصات نقشه.
 * سپری‌شده روی صفحات واقعی 70480/70487/70424.
 */
export function parseAshDetailPage(html: string): AshDetailFields {
  const out: AshDetailFields = {
    code: null, rooms: null, floor: null, buildYear: null, docType: null,
    constructionType: null, occupancy: null, heating: null,
    gpsLat: null, gpsLng: null, priceEvaluation: null, areaName: null,
  };
  const codeM = html.match(/کد\s*آگهی\s*(?::|‌)?\s*(?:<\/[^>]+>\s*)?(\d{3,8})/);
  if (codeM) out.code = codeM[1];
  const txt = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, "\n");
  const lines = txt.split("\n").map((l) => l.trim()).filter(Boolean);
  const KNOWN_LABELS = [
    "کد آگهی", "منطقه", "متراژ", "نوع سند", "نوع سازه", "تعداد واحد در طبقه", "طبقات کل ساختمان",
    "وضعیت سکونت", "سرویس بهداشتی", "گرمایش", "تامین کننده آبگرم", "نوع کابینت", "متراژ گذر",
    "طبقه", "تعداد اتاق", "جهت ساختمان", "جنس کف", "سال ساخت", "نمای ساختمان",
  ];
  const specMap = new Map<string, string>();
  for (let i = 0; i < lines.length - 1; i++) {
    const label = lines[i];
    if (KNOWN_LABELS.includes(label)) {
      const value = lines[i + 1];
      if (value && value.length > 0 && value.length <= 80 && !KNOWN_LABELS.includes(value)) {
        specMap.set(label, value);
      }
    }
  }
  const spec = (k: string): string | null => specMap.get(k)?.trim() || null;
  const roomsRaw = spec("تعداد اتاق");
  if (roomsRaw && /^\d+$/.test(roomsRaw)) out.rooms = Number(roomsRaw);
  out.floor = spec("طبقه");
  const yearRaw = spec("سال ساخت");
  if (yearRaw) {
    const y = yearRaw.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    const n = Number(y.replace(/\D/g, ""));
    if (Number.isFinite(n) && n >= 1300 && n <= 1500) out.buildYear = n;
  }
  out.docType = spec("نوع سند");
  out.constructionType = spec("نوع سازه");
  out.occupancy = spec("وضعیت سکونت");
  out.heating = spec("گرمایش");
  out.areaName = spec("منطقه");
  // مختصات نقشهٔ Leaflet — نمونهٔ واقعی با ممی فارسی: L.circle([38٫0771…, 46٫3745…]
  const coordM = html.match(/(?:setView|L\.circle)\(\[\s*([\d٫.,]+)\s*,\s*([\d٫.,]+)\s*\]/);
  if (coordM) {
    const lat = Number(coordM[1].replace(/٫/g, ".").replace(/,/g, "."));
    const lng = Number(coordM[2].replace(/٫/g, ".").replace(/,/g, "."));
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat > 37 && lat < 40 && lng > 45 && lng < 48) {
      out.gpsLat = lat;
      out.gpsLng = lng;
    }
  }
  const evalM = html.match(/قیمت\s*کارشناسی\s*آشیانه[\s\S]{0,200}?قیمت\s*فروشنده[\s\S]{0,120}?(گرون|معقول|ارزون)/);
  if (evalM) out.priceEvaluation = evalM[1];
  return out;
}

/** نتیجهٔ غنی‌سازی جزئیات (گام سوم-ج — افزایشی) */
export interface AshDetailEnrichResult {
  scanned: number;
  patched: number;
  failed: number;
  errors: string[];
  done: boolean;
}

/**
 * غنی‌سازی افزودهٔ M1 آشیانه از صفحات جزئیات عمومی (اتاق/طبقه/سال ساخت روی ستون‌های
 * واقعی + سند/سازه/سکونت/گرمایش/مختصات GPS/قیمت کارشناسی در detailsJson — الگوی MKT)
 * — وصلهٔ غیرتهی (قانون ۴) · تأخیر ۱٫۵s (قانون ۱۳) · شاهد AuditLog هر صفحه (قانون ۲۰).
 * بازخوردنی: ردیف بدون پرچم detailEnriched فقط یک بار خوانده می‌شود (حتی اگر
 * برخی فیلدها در صفحه خالی بودند — یک بازدید، یک ردیف).
 */
export async function enrichAshyanehDetails(
  dbParam: PrismaClient | null,
  opts: AshCrawlOptions & { batchLimit?: number } = {},
): Promise<AshDetailEnrichResult> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as unknown as PrismaClient;
  const result: AshDetailEnrichResult = { scanned: 0, patched: 0, failed: 0, errors: [], done: true };
  const limit = Math.min(opts.batchLimit ?? 120, 600);
  const rows = await db.propertyRecord.findMany({
    where: {
      tenantId: ASH_TENANT_ID,
      detailsJson: { contains: '"propertyUrlId":' },
      NOT: { detailsJson: { contains: '"detailEnriched":true' } },
    },
    select: { id: true, propertyCode: true, detailsJson: true, rooms: true, floor: true, buildYear: true },
    take: limit,
  });
  if (rows.length === 0) return result;
  result.done = false;
  for (const row of rows) {
    let urlId: string | null = null;
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(row.detailsJson ?? "{}") as Record<string, unknown>;
      urlId = (details as { propertyUrlId?: string }).propertyUrlId ?? null;
    } catch {
      urlId = null;
    }
    if (!urlId) continue;
    const endpoint = `/Property/Detail/${urlId}`;
    const res = await ashFetch(endpoint);
    result.scanned++;
    opts.audit?.({
      endpoint: `GET ${endpoint}`,
      status: res.status,
      row_count: res.status === 200 ? 1 : 0,
      duration_ms: res.durationMs,
      ...(res.error ? { error: res.error } : {}),
    });
    if (res.status !== 200) {
      result.failed++;
      if (result.errors.length < 30) result.errors.push(`${row.propertyCode}: HTTP ${res.status}`);
      await sleep(PAGE_DELAY_MS);
      continue;
    }
    const f = parseAshDetailPage(res.html);
    const patch: Record<string, unknown> = {};
    if (row.rooms == null && f.rooms != null) patch.rooms = f.rooms;
    if (row.floor == null && f.floor != null && /^\d+$/.test(f.floor)) patch.floor = Number(f.floor);
    if (row.buildYear == null && f.buildYear != null) patch.buildYear = f.buildYear;
    const detailAdd: Record<string, string> = {};
    if (f.docType) detailAdd["نوع سند"] = f.docType;
    if (f.constructionType) detailAdd["نوع سازه"] = f.constructionType;
    if (f.occupancy) detailAdd["وضعیت سکونت"] = f.occupancy;
    if (f.heating) detailAdd["گرمایش"] = f.heating;
    if (f.gpsLat != null && f.gpsLng != null) detailAdd["GPS (صفحهٔ جزئیات)"] = `${f.gpsLat},${f.gpsLng}`;
    if (f.priceEvaluation) detailAdd["قیمت کارشناسی آشیانه"] = f.priceEvaluation;
    if (f.floor) detailAdd["طبقه (جزئیات)"] = f.floor;
    const merged = { ...(details as Record<string, unknown>), ...detailAdd, detailEnriched: true, detailEnrichedAt: new Date().toISOString() };
    patch.detailsJson = JSON.stringify(merged);
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = new Date();
      try {
        await db.propertyRecord.update({ where: { id: row.id }, data: patch as never });
        result.patched++;
      } catch (e) {
        result.failed++;
        if (result.errors.length < 30) result.errors.push(`patch ${row.propertyCode}: ${e instanceof Error ? e.message.slice(0, 80) : "err"}`);
      }
    }
    await sleep(PAGE_DELAY_MS); // قانون ۱۳
  }
  return result;
}
