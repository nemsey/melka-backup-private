/**
 * mkt-public-site.ts — DIR-MKT-LIVE-EXTRACTION (فاز ۲)
 * ---------------------------------------------------------------------------
 * بازسازی کامل سایت عمومی melketun.com (بدون احراز هویت — قلمرو قانون ۲۲):
 *   · فهرست: GET /adverts/Tabriz?page=N — ۱۰ آگهی/صفحه (زندهٔ ۱۴۰۵/۰۹/۲۷:
 *     مجموع ۲٬۱۱۲ آگهی در ۲۱۲ صفحه — رشد از ۱٬۳۱۳ PN-047).
 *   · جزئیات: GET /آگهی/{id}/{slug} — هر صفحه آبجکت owner دارد =
 *     کارشناس ثبت‌کننده {name, mobile} (کشف PN-055 — ۱٬۲۱۹/۱٬۲۷۳ موفق).
 *
 * قانون ۱۳ (Stealth): ۱.۵ ثانیه بین صفحات فهرست · ۲ ثانیه بین صفحات جزئیات
 * (عین خزندهٔ تاریخی ۶۰۰ms→۱.۵s به‌روز) + sleep مستقل اسکریپت گوشی روی رله.
 *
 * قانون ۱۶ (صداقت): «owner» سایت عمومی = کارشناس ثبت‌کننده است نه مالک واقعی
 * (عین حکم: «در ستون کارشناس ثبت شود») — مالک واقعی فقط از نمای خصوصی CRM
 * (سقف ۵۰/۱۹) می‌آید؛ ستون مالک برای بقیه صادقانه خالی می‌ماند.
 *
 * قانون دادهٔ مقدس: additive-only — publicUrl/کارشناس/آدرس/GPS فقط روی null
 * پر می‌نشینند؛ مقادیر موجود هرگز بازنویسی نمی‌شوند.
 */

import { mktFetch } from "./mkt-relay-transport";
import { extractInertiaProps } from "./mkt-connector";
import type { PrismaClient } from "@prisma/client";
import { MKT_PUBLIC_BASE, MKT_TENANT_ID } from "./mkt-connector";

const LIST_DELAY_MS = 1_500; // قانون ۱۳ — فهرست سایت عمومی
const DETAIL_DELAY_MS = 2_000; // قانون ۱۳ — صفحات جزئیات
const MAX_PAGES = 220; // سقف ایمن (زنده: ۲۱۲ صفحه)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ردیف خام آگهی سایت عمومی — نگاشت دفاعی با نام‌های مستعار (ساختار props متغیر است) */
export interface MktPublicListingRow {
  code?: string;            // ME####
  id?: string | number;     // id عددی URL جزئیات (/آگهی/{id}/...)
  url?: string;             // نشانی جزئیات (rel یا absolute)
  slug?: string;
  title?: string;
  saleType?: string;
  status?: string;          // فروخته شد و…
  fileType?: string;        // نوع ملک (آپارتمان…)
  area?: string;            // محله
  city?: string;
  price?: string | number;
  deposit?: string | number; // رهن
  rent?: string | number;
  size?: string | number;   // متراژ
  rooms?: string | number;
  buildYear?: string | number;
  ownerName?: string;       // کارشناس ثبت‌کننده (filer) — نه مالک واقعی
  ownerMobile?: string;
  address?: string;
  lat?: string | number;
  lng?: string | number;
  gps?: string;
  createdAt?: string;
  [key: string]: unknown;
}

/** نتیجهٔ خزش فاز ۲ */
export interface MktPublicCrawlResult {
  pagesFetched: number;
  listingsSeen: number;
  rowsExtracted: number;
  detailsFetched: number;
  detailsOk: number;
  updated: number;
  created: number;
  errors: string[];
  sample: MktPublicListingRow[];
}

/** استخراج defensive ردیف‌ها از props — ساختار دقیق سایت مستند نیست؛ کلیدهای
 *  محتمل فهرست/داده را می‌آزماید و ساختار را صادقانه برمی‌گرداند */
export function extractPublicListings(props: Record<string, unknown>): {
  rows: MktPublicListingRow[];
  foundKey: string | null;
} {
  const candidateKeys = ["listings", "filings", "adverts", "advertisements", "properties", "data", "filingplus", "files"];
  for (const key of candidateKeys) {
    const bucket = props[key];
    // حالت ۱: آرایهٔ مستقیم
    if (Array.isArray(bucket) && bucket.length > 0 && typeof bucket[0] === "object") {
      return { rows: bucket as MktPublicListingRow[], foundKey: key };
    }
    // حالت ۲: { data: [...] } (صفحه‌بندی لاراول)
    if (bucket && typeof bucket === "object") {
      const inner = (bucket as Record<string, unknown>).data;
      if (Array.isArray(inner) && inner.length > 0 && typeof inner[0] === "object") {
        return { rows: inner as MktPublicListingRow[], foundKey: `${key}.data` };
      }
      // حالت ۳: { data: { data: [...] } }
      if (inner && typeof inner === "object") {
        const inner2 = (inner as Record<string, unknown>).data;
        if (Array.isArray(inner2) && inner2.length > 0) {
          return { rows: inner2 as MktPublicListingRow[], foundKey: `${key}.data.data` };
        }
      }
    }
  }
  return { rows: [], foundKey: null };
}

/** نرمال‌سازی ردیف با نام‌های مستعار پرکاربرد (id/code/name/…) */
export function normalizePublicRow(raw: MktPublicListingRow): MktPublicListingRow {
  const out: MktPublicListingRow = { ...raw };
  const aliases: Array<[keyof MktPublicListingRow, string[]]> = [
    ["code", ["code", "filing_code", "melketunfilingplusno", "property_code", "ME"]],
    ["ownerName", ["ownerName", "filerName", "owner_name", "owner_name", "user_name", "assigned_user", "assignedUser"]],
    ["ownerMobile", ["ownerMobile", "filerMobile", "owner_mobile", "owner_phone", "mobile", "phone"]],
    ["address", ["address", "full_address", "address_line"]],
    ["size", ["size", "meterage", "area_size"]],
    ["area", ["area", "neighborhood", "region", "محله"]],
  ];
  for (const [field, keys] of aliases) {
    if (out[field] == null || out[field] === "") {
      for (const k of keys) {
        const v = (raw as Record<string, unknown>)[k];
        if (typeof v === "string" && v.trim()) { (out as Record<string, unknown>)[field] = v.trim(); break; }
        if (typeof v === "number" && Number.isFinite(v)) { (out as Record<string, unknown>)[field] = v; break; }
      }
    }
  }
  // آبجکت owner تودرتو؟ {owner: {name, mobile}}
  const owner = (raw as Record<string, unknown>).owner;
  if (owner && typeof owner === "object") {
    const o = owner as Record<string, unknown>;
    if (!out.ownerName && typeof o.name === "string") out.ownerName = o.name.trim();
    if (!out.ownerMobile && (typeof o.mobile === "string" || typeof o.mobile === "number")) {
      out.ownerMobile = String(o.mobile).replace(/\D/g, "");
    }
  }
  return out;
}

/** ساخت URL جزئیات از ردیف — id یا url مستقیم یا کد */
export function detailUrlFor(row: MktPublicListingRow): string | null {
  if (typeof row.url === "string" && row.url.trim()) {
    const u = row.url.trim();
    return u.startsWith("http") ? u : `${MKT_PUBLIC_BASE}${u.startsWith("/") ? "" : "/"}${u}`;
  }
  const id = row.id ?? row.advertId ?? row.advert_id;
  if (id != null && String(id).trim()) {
    const slug = typeof row.slug === "string" && row.slug.trim() ? `/${row.slug.trim()}` : "/x";
    return `${MKT_PUBLIC_BASE}/آگهی/${String(id).trim()}${slug}`;
  }
  return null;
}

/** regex استخراج owner از HTML خام صفحهٔ جزئیات — عین خزندهٔ PN-055 (اثبات‌شده) */
export function extractOwnerFromHtml(html: string): { name?: string; mobile?: string } | null {
  const m = html.match(/&quot;owner&quot;:\{[^}]+\}/) ?? html.match(/"owner":\{[^}]+\}/);
  if (!m) return null;
  const raw = m[0].replace(/&quot;/g, '"');
  try {
    return JSON.parse(raw.slice(raw.indexOf("{"))) as { name?: string; mobile?: string };
  } catch {
    return null;
  }
}

/** اجرای فاز ۲ — خزش فهرست + جزئیات + درج افزایشی در PropertyRecord */
export async function crawlMktPublicSite(
  db: PrismaClient,
  opts: { withDetails?: boolean; maxPages?: number; audit?: (detail: Record<string, unknown>) => void; patchExperts?: boolean } = {},
): Promise<MktPublicCrawlResult> {
  const withDetails = opts.withDetails ?? true;
  const maxPages = Math.min(opts.maxPages ?? MAX_PAGES, MAX_PAGES);
  const result: MktPublicCrawlResult = {
    pagesFetched: 0, listingsSeen: 0, rowsExtracted: 0, detailsFetched: 0, detailsOk: 0,
    updated: 0, created: 0, errors: [], sample: [],
  };
  const byCode = new Map<string, MktPublicListingRow>();

  // ── مرحلهٔ A: صفحات فهرست ──
  for (let page = 1; page <= maxPages; page++) {
    const url = `${MKT_PUBLIC_BASE}/adverts/Tabriz?page=${page}`;
    const t0 = Date.now();
    const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" } });
    result.pagesFetched++;
    const durationMs = Date.now() - t0;
    if (!res.ok && res.status !== 200) {
      opts.audit?.({ endpoint: `GET /adverts/Tabriz?page=${page}`, status: res.status, row_count: 0, duration_ms: durationMs, via: res.via, error: res.networkError ?? undefined });
      if (res.status === 404 || res.status === 410) break;
      if (res.status >= 500 || res.status === 0) { result.errors.push(`page ${page}: HTTP ${res.status} (${res.networkError ?? ""})`); break; }
    }
    const props = extractInertiaProps(res.text);
    let rows: MktPublicListingRow[] = [];
    let foundKey: string | null = null;
    if (props) {
      const extracted = extractPublicListings(props);
      rows = extracted.rows;
      foundKey = extracted.foundKey;
    } else {
      // props نیافتیم؟ شاید صفحهٔ HTML خام با کارت‌ها — استخراج متن کارت‌ها در فاز بعدی
      result.errors.push(`page ${page}: Inertia props not found (foundKey=null)`);
    }
    opts.audit?.({ endpoint: `GET /adverts/Tabriz?page=${page}`, status: res.status, row_count: rows.length, duration_ms: durationMs, via: res.via, foundKey });
    result.listingsSeen += rows.length;
    for (const raw of rows) {
      const row = normalizePublicRow(raw);
      const code = String(row.code ?? "").trim().replace(/^MKT-/, "");
      if (code) byCode.set(code, row);
      if (result.sample.length < 5) result.sample.push(row);
    }
    if (rows.length === 0) break; // صفحهٔ خالی = پایان فهرست
    await sleep(LIST_DELAY_MS);
  }
  result.rowsExtracted = byCode.size;

  // ── مرحلهٔ B: صفحات جزئیات (کارشناس ثبت‌کننده + آدرس/GPS اگر در props باشد) ──
  if (withDetails && byCode.size > 0) {
    for (const [code, row] of byCode) {
      const url = detailUrlFor(row);
      if (!url) continue;
      const t0 = Date.now();
      const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" } });
      result.detailsFetched++;
      const durationMs = Date.now() - t0;
      if (res.status === 200) {
        const owner = extractOwnerFromHtml(res.text);
        const props = extractInertiaProps(res.text);
        const detailRow = props ? normalizePublicRow((props as Record<string, unknown>) as unknown as MktPublicListingRow) : null;
        if (owner?.name) row.ownerName = owner.name;
        if (owner?.mobile) row.ownerMobile = String(owner.mobile).replace(/\D/g, "");
        if (detailRow) {
          if (!row.address && detailRow.address) row.address = detailRow.address;
          if (row.lat == null && detailRow.lat != null) row.lat = detailRow.lat;
          if (row.lng == null && detailRow.lng != null) row.lng = detailRow.lng;
          if (!row.ownerName && detailRow.ownerName) row.ownerName = detailRow.ownerName;
          if (!row.ownerMobile && detailRow.ownerMobile) row.ownerMobile = detailRow.ownerMobile;
        }
        result.detailsOk++;
        opts.audit?.({ endpoint: `GET ${url.replace(MKT_PUBLIC_BASE, "")}`, status: 200, row_count: 1, duration_ms: durationMs, via: res.via });
      } else {
        opts.audit?.({ endpoint: `GET ${url.replace(MKT_PUBLIC_BASE, "")}`, status: res.status, row_count: 0, duration_ms: durationMs, via: res.via, error: res.networkError ?? undefined });
      }
      await sleep(DETAIL_DELAY_MS);
    }
  }

  // ── مرحلهٔ C: درج افزایشی (additive-only) — تطبیق با MKT-ME#### ──
  for (const [code, row] of byCode) {
    const propertyCode = `MKT-${code}`;
    try {
      const existing = await db.propertyRecord.findFirst({ where: { tenantId: MKT_TENANT_ID, propertyCode } });
      const ownerName = row.ownerName?.trim() || null;
      const ownerMobile = String(row.ownerMobile ?? "").replace(/\D/g, "") || null;
      const publicUrl = detailUrlFor(row);
      const address = row.address?.trim() || null;
      if (!existing) {
        // رکورد تازه — سایت عمومی (بدون مالک واقعی — قانون ۱۶)
        if (!code) continue;
        await db.propertyRecord.create({
          data: {
            id: `mkt-pub-${code}`,
            propertyCode,
            tenantId: MKT_TENANT_ID,
            title: row.title?.trim() || null,
            status: row.status?.trim() || null,
            ownerName, // ستون «کارشناس» (نمای repository)
            ownerMobile,
            address,
            areaName: row.area?.trim() || null,
            propertyTypeName: row.fileType?.trim() || null,
            tradeTypeName: row.saleType?.trim() || null,
            price: typeof row.price === "number" ? row.price : null,
            meterage: row.size != null && Number.isFinite(Number(row.size)) ? Number(row.size) : null,
            cityName: "تبریز",
            publicUrl,
            sourceRunId: "mkt-public-site",
            rawSourceVersion: "melketun-public-site",
            extractedAt: new Date(),
            detailsJson: JSON.stringify({ source: "melketun-public-site", owner_kind: "کارشناس ثبت‌کننده (نه مالک واقعی)", ...(row.lat != null ? { lat: row.lat } : {}), ...(row.lng != null ? { lng: row.lng } : {}) }),
          },
        });
        result.created++;
      } else {
        // افزایشی — فقط پر کردن خالی (قانون دادهٔ مقدس: null روی پر نمی‌نشیند)
        const patch: Record<string, unknown> = {};
        if (!existing.ownerName && ownerName) patch.ownerName = ownerName;
        if (!existing.ownerMobile && ownerMobile) patch.ownerMobile = ownerMobile;
        if (!existing.address && address) patch.address = address;
        if (!existing.publicUrl && publicUrl) patch.publicUrl = publicUrl;
        if (!existing.areaName && row.area?.trim()) patch.areaName = row.area.trim();
        if (row.lat != null || row.lng != null) {
          const details = (() => { try { return JSON.parse(existing.detailsJson ?? "{}") as Record<string, unknown>; } catch { return {} as Record<string, unknown>; } })();
          if (row.lat != null && details.lat == null) details.lat = row.lat;
          if (row.lng != null && details.lng == null) details.lng = row.lng;
          details.publicSiteEnrichedAt = new Date().toISOString();
          patch.detailsJson = JSON.stringify(details);
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = new Date();
          patch.lastSyncedAt = new Date();
          patch.rawSourceVersion = "melketun-public-site-enriched";
          await db.propertyRecord.update({ where: { id: existing.id }, data: patch as never });
          result.updated++;
        }
      }
    } catch (e) {
      result.errors.push(`upsert ${propertyCode}: ${e instanceof Error ? e.message.slice(0, 90) : String(e).slice(0, 90)}`);
    }
  }

  // ── مرحلهٔ D (DIR-M4-EXPERT-COMPLETE-001 · گام ششم مالک): موبایل کارشناسان MKT —
  // «owner» صفحهٔ جزئیات سایت عمومی = کارشناس ثبت‌کننده {name, mobile} (کشف PN-055)؛
  // هر جفت نام+موبایل تازه، موبایل خالی همان کارشناس را در رجیستری M4 (ExpertProfile)
  // پر می‌کند — افزایشی، فقط خانهٔ خالی (قانون دادهٔ مقدس). ردیف‌های غیر-انسانی
  // (نام آژانس/شعبه/سیستمی) هرگز کارشناس نیستند → نادیده.
  if (opts.patchExperts !== false) {
    let patchedExperts = 0;
    try {
      for (const row of byCode.values()) {
        const name = row.ownerName?.trim();
        const mobile = String(row.ownerMobile ?? "").replace(/\D/g, "");
        if (!name || !/^09\d{9}$/.test(mobile)) continue;
        // نام آژانس/شعبه/سیستمی کارشناس نیست (عین درس DIR-MKT-EXPERT-BRANCH-PURGE-001)
        if (/شعبه|آژانس|سیستم|ملکتون|آسمان/.test(name)) continue;
        const candidates = await db.expertProfile.findMany({
          where: { tenantId: MKT_TENANT_ID, fullName: name },
          take: 3,
        });
        for (const c of candidates) {
          if (!c.mobile) {
            await db.expertProfile.update({ where: { id: c.id }, data: { mobile, syncedAt: new Date() } as never }).catch(() => undefined);
            patchedExperts++;
          }
        }
      }
    } catch {
      /* گارد M4 هرگز خزش M1 را نمی‌شکند (قانون ۱۸) */
    }
    (result as { expertsMobilePatched?: number }).expertsMobilePatched = patchedExperts;
  }
  return result;
}
