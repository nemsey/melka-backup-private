#!/usr/bin/env bun
/**
 * DIR-DEEP-DISCOVERY-001 · فاز ۴-د (v2) — دیمن غنی‌سازی جزئیات MKT از مسیر /advert/
 * ---------------------------------------------------------------------------
 * کشف این فاز: مسیر فارسی /آگهی/{id}/{slug} با ۳۰۱ به /advert/{id}/{slug}
 * می‌رود؛ صفحهٔ /advert (Inertia) این داده را دارد:
 *   data.data.address.{latitude, longitude, neighborhood.name, city.name, province.name}
 *   data.data.price.price · data.data.detail.{builtYear, property_size.full_size/floor,
 *   deal_type.label, document_type.label, property_build_type.label, building_direction.label}
 *   data.data.code (ME####) · HTML owner (کارشناس ثبت‌کننده — قانون ۱۶)
 * وصلهٔ افزایشی (قانون ۴): آدرس محله+شهر · GPS در detailsJson · قیمت/متراژ/سال ساخت
 * روی null · قانون ۱۳: ۲ث بین صفحات · قانون ۲۰: AuditLog MKT_DETAIL_ENRICH.
 * بازخوردنی: فایل توقف STOP-mkt-enrich · پیشرفت mkt-enrich-progress.json.
 */
import { PrismaClient } from "@prisma/client";
import { extractInertiaProps, MKT_TENANT_ID, MKT_PUBLIC_BASE } from "../../src/lib/integrations/melketun/mkt-connector";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractOwnerFromHtml } from "../../src/lib/integrations/melketun/mkt-public-site";

const db = new PrismaClient();
const STOP_FILE = "download/DIR-DEEP-DISCOVERY-001/STOP-mkt-enrich";
const PROGRESS_FILE = "download/DIR-DEEP-DISCOVERY-001/mkt-enrich-progress.json";
const BATCH = 120;
const PAGE_DELAY_MS = 2000; // قانون ۱۳
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function audit(detail: string) {
  await db.auditLog.create({ data: { action: "MKT_DETAIL_ENRICH", actor: "GLM", detail, createdAt: new Date() } } as never).catch(() => {});
}
async function stopRequested(): Promise<boolean> {
  return await Bun.file(STOP_FILE).exists();
}

/** تبدیل نشانی ذخیره‌شده به مسیر canonical انگلیسی */
function canonicalUrl(publicUrl: string): string {
  const m = publicUrl.match(/^\/(?:آگهی|advert)\/(\d+)(?:\/(.*))?$/);
  if (!m) return `${MKT_PUBLIC_BASE}${publicUrl}`;
  const slug = m[2] ? `/${m[2]}` : "";
  return `${MKT_PUBLIC_BASE}/advert/${m[1]}${slug}`;
}

interface AdvertDetail {
  code?: string;
  lat?: string; lng?: string; neighborhood?: string; city?: string; province?: string;
  price?: number; size?: number; floor?: number | null; builtYear?: number | null;
  dealType?: string; docType?: string; buildType?: string; direction?: string;
  title?: string | null; status?: number | null;
}

/** پارس دفاعی ساختار Inertia صفحهٔ /advert — قانون ۱۶: الگوی نشناخته = null */
function parseAdvert(html: string): AdvertDetail | null {
  const props = extractInertiaProps(html);
  if (!props) return null;
  const d = ((props as Record<string, unknown>).data as Record<string, unknown> | undefined)?.data as Record<string, unknown> | undefined;
  if (!d || typeof d !== "object") return null;
  const addr = (d.address ?? null) as Record<string, unknown> | null;
  const det = (d.detail ?? null) as Record<string, unknown> | null;
  const price = (d.price ?? null) as Record<string, unknown> | null;
  const size = (det?.property_size ?? null) as Record<string, unknown> | null;
  const num = (v: unknown): number | null => {
    if (v == null) return null;
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  const label = (v: unknown): string | undefined => {
    if (v == null || typeof v !== "object") return undefined;
    const o = v as Record<string, unknown>;
    const l = o.label ?? o.name; // برچسب (enumها) یا نام (neighborhood/city/province)
    return typeof l === "string" && l.trim() !== "" ? l.trim() : undefined;
  };
  return {
    code: typeof d.code === "string" ? d.code : undefined,
    lat: addr ? (typeof addr.latitude === "string" && addr.latitude !== "" ? addr.latitude : undefined) : undefined,
    lng: addr ? (typeof addr.longitude === "string" && addr.longitude !== "" ? addr.longitude : undefined) : undefined,
    neighborhood: addr ? label(addr.neighborhood) : undefined,
    city: addr ? label(addr.city) : undefined,
    province: addr ? label(addr.province) : undefined,
    price: price ? num(price.price) : undefined,
    size: size ? num(size.full_size) : undefined,
    floor: size ? num(size.floor) : null,
    builtYear: det ? num(det.builtYear) : null,
    dealType: det ? label(det.deal_type) : undefined,
    docType: det ? label(det.document_type) : undefined,
    buildType: det ? label(det.property_build_type) : undefined,
    direction: det ? label(det.building_direction) : undefined,
    title: typeof d.name === "string" ? d.name : null,
    status: num(d.status),
  };
}

async function main() {
  let round = 0;
  for (;;) {
    if (await stopRequested()) { console.log("فایل توقف — خروج"); break; }
    round++;
    const rows = await db.propertyRecord.findMany({
      where: {
        tenantId: MKT_TENANT_ID,
        publicUrl: { not: null },
        OR: [
          { address: null },
          { AND: [{ detailsJson: { not: { contains: '"lat"' } } }, { detailsJson: { not: { contains: 'GPS' } } }] },
        ],
      },
      select: { id: true, propertyCode: true, publicUrl: true, address: true, ownerName: true, ownerMobile: true, price: true, meterage: true, buildYear: true, detailsJson: true },
      take: BATCH,
    } as never) as Array<{ id: string; propertyCode: string; publicUrl: string; address: string | null; ownerName: string | null; ownerMobile: string | null; price: number | null; meterage: number | null; buildYear: number | null; detailsJson: string | null }>;
    if (rows.length === 0) { console.log("همهٔ ردیف‌های دارای URL غنی شدند — خروج"); break; }

    let patched = 0, failed = 0, gpsGot = 0, addrGot = 0;
    for (const row of rows) {
      if (await stopRequested()) break;
      const url = canonicalUrl(row.publicUrl);
      const t0 = performance.now();
      const res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA } });
      const ms = Math.round(performance.now() - t0);
      if (res.status !== 200) {
        failed++;
        await audit(`GET ${row.publicUrl}→/advert:${res.status}:0:${ms}ms · via=${res.via} · ${row.propertyCode}`);
        await sleep(PAGE_DELAY_MS);
        continue;
      }
      const adv = parseAdvert(res.text);
      const owner = extractOwnerFromHtml(res.text);
      const patch: Record<string, unknown> = {};
      /* قالب دوگانه: CRM filings = آرایهٔ label/value · ردیف‌های سایت عمومی = شیء */
      let details: Record<string, unknown> = {};
      let detailsArr: Array<{ label: string; value: string }> | null = null;
      try {
        const parsed = JSON.parse(row.detailsJson ?? "null");
        if (Array.isArray(parsed)) detailsArr = parsed as typeof detailsArr;
        else if (parsed && typeof parsed === "object") details = parsed as Record<string, unknown>;
      } catch { /* خالی */ }
      const arrLabels = () => new Set((detailsArr ?? []).map((x) => x.label));
      const arrAdd = (label: string, value: unknown) => {
        if (value === undefined || value === null || value === "") return;
        if (!detailsArr) detailsArr = [];
        if (arrLabels().has(label)) return; // افزایشی
        detailsArr.push({ label, value: String(value) });
      };
      const arrHas = (re: RegExp) => (detailsArr ?? []).some((x) => re.test(x.label));
      let dirtyArr = false, dirtyObj = false;
      if (adv) {
        if (!row.address && adv.neighborhood) {
          patch.address = adv.city ? `${adv.neighborhood}، ${adv.city}` : adv.neighborhood;
          addrGot++;
        }
        if (detailsArr) {
          /* قالب آرایه‌ای (CRM filings) — افزودنی به‌صورت label/value */
          if (!arrHas(/GPS|مختصات/) && adv.lat) { arrAdd("GPS (جزئیات)", `${adv.lat},${adv.lng}`); gpsGot++; dirtyArr = true; }
          if (!arrHas(/محله/) && adv.neighborhood) { arrAdd("محله", adv.neighborhood); dirtyArr = true; }
          if (!arrHas(/^شهر$/) && adv.city) { arrAdd("شهر", adv.city); dirtyArr = true; }
          if (!arrHas(/کد آگهی|کد عمومی/) && adv.code) { arrAdd("کد آگهی", adv.code); dirtyArr = true; }
          if (!arrHas(/سال ساخت/) && adv.builtYear != null) { arrAdd("سال ساخت", adv.builtYear); dirtyArr = true; }
          if (!arrHas(/^طبقه$/) && adv.floor != null) { arrAdd("طبقه", adv.floor); dirtyArr = true; }
          if (!arrHas(/نوع معامله/) && adv.dealType) { arrAdd("نوع معامله", adv.dealType); dirtyArr = true; }
          if (!arrHas(/نوع سند/) && adv.docType) { arrAdd("نوع سند", adv.docType); dirtyArr = true; }
          if (dirtyArr) patch.detailsJson = JSON.stringify(detailsArr);
        } else {
          /* قالب شیء (ردیف‌های سایت عمومی) */
          if (details.lat == null && adv.lat) { details.lat = adv.lat; details.lng = adv.lng; gpsGot++; dirtyObj = true; }
          if (details.neighborhood == null && adv.neighborhood) { details.neighborhood = adv.neighborhood; dirtyObj = true; }
          if (adv.city && details.city == null) { details.city = adv.city; dirtyObj = true; }
          if (adv.province && details.province == null) { details.province = adv.province; dirtyObj = true; }
          if (adv.dealType) details.dealType = adv.dealType;
          if (adv.docType) details.docType = adv.docType;
          if (adv.buildType) details.buildType = adv.buildType;
          if (adv.direction) details.direction = adv.direction;
          if (adv.floor != null) details.floor = adv.floor;
          if (adv.code) details.meCode = adv.code;
          if (Object.keys(details).length > 0) { patch.detailsJson = JSON.stringify(details); dirtyObj = true; }
        }
        if (row.price == null && adv.price != null) patch.price = adv.price;
        if (row.meterage == null && adv.size != null) patch.meterage = adv.size;
        if (row.buildYear == null && adv.builtYear != null) patch.buildYear = adv.builtYear;
      }
      if (!row.ownerName && owner?.name) { patch.ownerName = owner.name; if (detailsArr) { arrAdd("نقش نام کارشناس", "کارشناس ثبت‌کننده (نه مالک واقعی)"); dirtyArr = true; if (dirtyArr) patch.detailsJson = JSON.stringify(detailsArr); } else details.owner_kind = "کارشناس ثبت‌کننده (نه مالک واقعی)"; }
      if (!row.ownerMobile && owner?.mobile) patch.ownerMobile = String(owner.mobile).replace(/\D/g, "");
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = new Date();
        await db.propertyRecord.update({ where: { id: row.id }, data: patch as never }).catch(() => { failed++; });
        patched++;
      }
      await audit(`GET /advert/${row.publicUrl.split("/")[2] ?? "?"}:200:1:${ms}ms · via=${res.via} · patch=${Object.keys(patch).filter((k) => k !== "updatedAt").join("+") || "—"} · ${row.propertyCode}`);
      await sleep(PAGE_DELAY_MS);
    }

    const total = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID } } as never);
    const withAddr = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, address: { not: null } } } as never);
    const withLat = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, OR: [{ detailsJson: { contains: '"lat"' } }, { detailsJson: { contains: 'GPS' } }] } } as never);
    const withUrl = await db.propertyRecord.count({ where: { tenantId: MKT_TENANT_ID, publicUrl: { not: null } } } as never);
    const progress = { at: new Date().toISOString(), round, batch: rows.length, patched, failed, gpsGot, addrGot, total, withUrl, withAddr, withLat, remainingNoAddr: total - withAddr };
    await Bun.write(PROGRESS_FILE, JSON.stringify(progress, null, 2));
    console.log(`[round ${round}] ${rows.length} ردیف · patched=${patched} · failed=${failed} · gps+${gpsGot} · addr+${addrGot} · آدرس=${withAddr}/${total} · lat=${withLat}/${total}`);
    if (failed >= rows.length) { console.log("همهٔ دسته شکست خورد — توقف (صداقت)"); break; }
    await sleep(4000);
  }
  await db.$disconnect();
}

main().catch((e) => { console.error("خطا:", e); process.exit(1); });
