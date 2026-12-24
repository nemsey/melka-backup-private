/**
 * DIR-MKT-PUBLIC-004 — فاز ۲+۳+۴: دیمن خزش منابع عمومی ملکتون (چهار فهرست)
 * ---------------------------------------------------------------------------
 * اجرا: nohup bun scripts/mkt-public-004/crawl-public-daemon.ts &
 *
 * خزش سریالی صفحات فهرست عمومی melketun.com/adverts/Tabriz?page=1..213 از
 * مسیر رلهٔ گوشی مالک (دسترسی مستقیم کانتینر مسدود است — شاهد فاز ۰).
 *
 * هر صفحه یکجا تغذیه می‌کند:
 *   · M1 آگهی: props.data.data (۱۰ آگهی/صفحه · کل ۲۱۲۷) → PropertyRecord
 *     (additive-only · کلید MKT-{code} · GPS/آدرس/قیمت/متراژ/کارشناس)
 *   · M2 درخواست: props.propertyRequests (۵/صفحه در ۳ صفحهٔ نخست · کل ~۱۵)
 *     با موبایل متقاضی و بودجه و محله‌ها → RequestRecord
 *   · M4 کارشناس: آبجکت owner هر آگهی (نام+موبایل+is_verified) → ExpertRecord
 *   · M3 معامله: وضعیت‌های غیرفعال (status≠1) صادقانه ثبت می‌شوند به‌عنوان
 *     نامزد «فروخته‌شده» — شاهد خام، بدون جعل (قانون ۱۶)
 *
 * قانون ۱۳ (Stealth): ۱.۵ث مکث فراخواننده بین صفحات + خواب مستقل ۲ث سمت رله.
 * قانون ۲۰: هر صفحه در AuditLog با endpoint:status:row_count:duration_ms.
 * قانون دادهٔ مقدس: additive-only — مقدار پر هرگز بازنویسی نمی‌شود.
 * ازدواج‌پذیر: پیشرفت در crawl-progress.jsonl — با اجرای مجدد از همان‌جا ادامه.
 */
import { PrismaClient } from "@prisma/client";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "fs";
import { mktFetch } from "../../src/lib/integrations/melketun/mkt-relay-transport";
import { extractInertiaProps } from "../../src/lib/integrations/melketun/mkt-connector";
import { jalaliToGregorian } from "../../src/lib/jalali";

/** DIR-COUNCIL-VERIFY-2026-12-25 (گام ۳-ب) — پارس تاریخ شمسی سایت عمومی ملکتون
 *  («۲۱ آذر ۱۴۰۵ - ساعت: ۱۲:۴۱») → Date — همان الگوی parseMktJalali خود کانکتور؛
 *  تا امروز فقط متن خام در detailsJson.site_created_at می‌نشست و ستون
 *  «تاریخ ثبت» فهرست M1 خالی می‌ماند (۶۰۱ ردیف — شاهد DB). */
const MKT_JALALI_MONTHS: Record<string, number> = {
  "فروردین": 1, "اردیبهشت": 2, "خرداد": 3, "تیر": 4, "مرداد": 5, "شهریور": 6,
  "مهر": 7, "آبان": 8, "آذر": 9, "دی": 10, "بهمن": 11, "اسفند": 12,
};
function parseMktSiteDate(raw: unknown): Date | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const m = raw.match(/(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MKT_JALALI_MONTHS[m[2]];
  const year = Number(m[3]);
  if (!month || !day || !year) return null;
  const tm = raw.match(/(\d{1,2}):(\d{2})/);
  const [gYear, gMonth, gDay] = jalaliToGregorian(year, month, day);
  const d = new Date(Date.UTC(gYear, gMonth - 1, gDay, tm ? Number(tm[1]) : 0, tm ? Number(tm[2]) : 0));
  return Number.isFinite(d.getTime()) ? d : null;
}

const db = new PrismaClient();
const OUT = "/home/z/my-project/download/mkt-public-004"; // مطلق — نسبت به CWD هرگز ENOENT نگیرد (درس کرش ۰۹:۱۲)
const PROGRESS = `${OUT}/crawl-progress.jsonl`;
const RAW_LISTINGS = `${OUT}/listings-raw.jsonl`;
const M3CAND = `${OUT}/m3-candidates.jsonl`;
const STATUS = `${OUT}/crawl-status.json`;
const LIST_DELAY_MS = Number(process.env.LIST_DELAY_MS ?? 1_500); // قانون ۱۳ — سایت عمومی (با محیط قابل نرم‌تر شدن)
const FETCH_TIMEOUT_MS = 90_000; // → relayMktCall تا ۲۷۰ث انتظار می‌ماند
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SOURCE_RUN = "mkt-public-004";
const TENANT = "melketun";
const MAX_PAGES = Number(process.env.MAX_PAGES ?? 230); // سقف ایمن — توقف واقعی: آخرین صفحهٔ کشفی

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** نوشتن بهترین-تلاش — خطای گذرای fs هرگز دیمن را نمی‌کشد (درس کرش ۰۹:۱۲: ENOENT گذرای حین دیپلوی) */
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function safeAppend(path: string, line: string): void {
  for (let i = 0; i < 3; i++) {
    try { appendFileSync(path, line); return; } catch { sleepSync(400); }
  }
  console.error(`نوشتن ناموفق: ${path}`);
}
function safeWrite(path: string, data: string): void {
  for (let i = 0; i < 3; i++) {
    try { writeFileSync(path, data); return; } catch { sleepSync(400); }
  }
  console.error(`نوشتن ناموفق: ${path}`);
}

/* ── شمارنده‌ها ── */
const st = {
  startedAt: new Date().toISOString(),
  lastPage: 0, pagesOk: 0, pagesFail: 0,
  m1Created: 0, m1Updated: 0,
  m2Created: 0, m2Updated: 0,
  m4Created: 0, m4Seen: 0,
  m3Candidates: 0,
  statuses: {} as Record<string, number>,
  finished: false, fatal: "",
};

async function audit(action: string, detail: Record<string, unknown>) {
  try {
    await (db as unknown as { auditLog: { create: (x: unknown) => Promise<unknown> } }).auditLog.create({
      data: { action, actor: "glm:dir-mkt-public-004", detail: JSON.stringify(detail).slice(0, 3000), tenantId: TENANT },
    });
  } catch { /* بهترین-تلاش */ }
}

/* ── M1: نگاشت ردیف خام سایت عمومی → ستون‌های PropertyRecord ── */
interface PubRow {
  id: number; name: string; slug: string; status: number | string;
  detail?: Record<string, unknown>; address?: Record<string, unknown> | null;
  price?: { price?: number | string } | null; owner?: Record<string, unknown> | null;
  code?: string; created_at?: string; date_time?: string; [k: string]: unknown;
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

async function upsertM1(row: PubRow): Promise<"created" | "updated" | "skip"> {
  const code = String(row.code ?? "").trim();
  if (!code) return "skip";
  const propertyCode = `MKT-${code}`;
  const d = (row.detail ?? {}) as Record<string, unknown>;
  const addr = (row.address ?? {}) as Record<string, unknown>;
  const nb = (addr.neighborhood ?? {}) as Record<string, unknown>;
  const city = (addr.city ?? {}) as Record<string, unknown>;
  const prov = (addr.province ?? {}) as Record<string, unknown>;
  const deal = (d.deal_type ?? {}) as Record<string, unknown>;
  const ptype = (d.property_build_type ?? {}) as Record<string, unknown>;
  const docType = (d.document_type ?? {}) as Record<string, unknown>;
  const psize = (d.property_size ?? {}) as Record<string, unknown>;
  const dir = (d.building_direction ?? {}) as Record<string, unknown>;
  const price = num((row.price as Record<string, unknown> | null)?.price ?? (row.price as unknown as Record<string, unknown>)?.price);
  const meters = num(psize.full_size);
  const owner = (row.owner ?? {}) as Record<string, unknown>;
  const filerName = typeof owner.name === "string" ? owner.name.trim() : null;
  const filerMobile = typeof owner.mobile === "string" ? owner.mobile.replace(/\D/g, "") : null;
  const lat = typeof addr.latitude === "string" ? addr.latitude.trim() : addr.latitude != null ? String(addr.latitude) : null;
  const lng = typeof addr.longitude === "string" ? addr.longitude.trim() : addr.longitude != null ? String(addr.longitude) : null;
  const dealLabel = typeof deal.label === "string" ? deal.label : null; // فروش/اجاره/رهن‌واجاره
  const buildLabel = typeof ptype.label === "string" ? ptype.label.replace(/\(.*\)/, "").trim() : null; // آپارتمان
  const nbName = typeof nb.name === "string" ? nb.name : null;
  const cityName = typeof city.name === "string" ? city.name : "تبریز";
  const provName = typeof prov.name === "string" ? prov.name : null;
  const builtYear = num(d.builtYear);
  const rooms = num(psize.room_count);
  const floorNo = num(psize.floor_number);
  const publicUrl = `/آگهی/${row.id}/${row.slug}`;
  const title = dealLabel && buildLabel && nbName ? `${dealLabel} ${buildLabel} در ${nbName}` : row.name;
  const description = typeof d.description === "string" ? d.description.trim() : null;
  const statusLabel = row.status === 1 ? "فعال" : `وضعیت سایت: ${String(row.status)}`;

  const existing = await db.propertyRecord.findFirst({ where: { tenantId: TENANT, propertyCode } });
  const gps = lat != null || lng != null ? { lat: lat ?? null, lng: lng ?? null } : null;

  if (!existing) {
    await db.propertyRecord.create({
      data: {
        id: `mkt-pub004-${code}`,
        propertyCode, tenantId: TENANT,
        title: title || null,
        status: statusLabel,
        ownerName: filerName, // کارشناس ثبت‌کننده (ستون «کارشناس» — قانون ۱۶)
        ownerMobile: filerMobile,
        address: typeof addr.description === "string" && addr.description.trim() ? addr.description.trim() : null,
        areaName: nbName,
        propertyTypeName: buildLabel,
        tradeTypeName: dealLabel,
        price: price,
        pricePerMeter: price != null && meters ? Math.round(price / meters) : null,
        meterage: meters,
        rooms, floor: floorNo, buildYear: builtYear,
        description,
        stateName: provName, cityName,
        publicUrl,
        rawPrice: price != null ? String(price) : null,
        rawSourceVersion: "melketun-public-site-004",
        sourceRunId: SOURCE_RUN,
        extractedAt: new Date(),
        // گام ۳-ب — تاریخ ثبت واقعی شمسی سایت عمومی (پارس زنده — دیگر فقط متن خام نیست)
        ...(parseMktSiteDate(row.created_at) ? { createdAt: parseMktSiteDate(row.created_at)! } : {}),
        detailsJson: JSON.stringify({
          source: "melketun-public-site-004",
          owner_kind: "کارشناس ثبت‌کننده (نه مالک واقعی)",
          document_type: docType.label ?? null,
          direction: dir.label ?? null,
          lat: lat ?? null, lng: lng ?? null,
          site_created_at: row.created_at ?? null,
          site_status: row.status,
          deal: dealLabel, build_type: ptype.label ?? null,
          filer_verified: owner.is_verified ?? null,
        }),
        syncedAt: new Date(),
      },
    } as never);
    return "created";
  }

  // افزایشی — فقط پر کردن خالی (قانون دادهٔ مقدس)
  const patch: Record<string, unknown> = {};
  if (!existing.title && title) patch.title = title;
  if (!existing.ownerMobile && filerMobile) patch.ownerMobile = filerMobile;
  if (!existing.ownerName && filerName) patch.ownerName = filerName;
  if (!existing.address && typeof addr.description === "string" && addr.description.trim()) patch.address = addr.description.trim();
  if (!existing.areaName && nbName) patch.areaName = nbName;
  if (!existing.propertyTypeName && buildLabel) patch.propertyTypeName = buildLabel;
  if (!existing.tradeTypeName && dealLabel) patch.tradeTypeName = dealLabel;
  if (existing.price == null && price != null) {
    patch.price = price;
    if (meters) patch.pricePerMeter = Math.round(price / meters);
  }
  if (existing.meterage == null && meters != null) patch.meterage = meters;
  if (existing.rooms == null && rooms != null) patch.rooms = rooms;
  if (existing.floor == null && floorNo != null) patch.floor = floorNo;
  if (existing.buildYear == null && builtYear != null) patch.buildYear = builtYear;
  if (!existing.description && description) patch.description = description;
  if (!existing.publicUrl && publicUrl) patch.publicUrl = publicUrl;
  if (!existing.stateName && provName) patch.stateName = provName;
  if (existing.cityName == null && cityName) patch.cityName = cityName;
  // گام ۳-ب — تاریخ ثبت خالی؟ از تاریخ شمسی سایت عمومی پر می‌شود (افزایشی)
  if (existing.createdAt == null) {
    const siteDate = parseMktSiteDate(row.created_at);
    if (siteDate) patch.createdAt = siteDate;
  }

  // GPS در detailsJson (ادغام محترمانه با فرمت قدیمی — آرایه یا آبجکت)
  if (gps && !(existing.detailsJson ?? "").includes('"lat"')) {
    let dj: unknown;
    try { dj = JSON.parse(existing.detailsJson ?? "null"); } catch { dj = null; }
    if (Array.isArray(dj)) {
      const arr = dj as Array<Record<string, unknown>>;
      arr.push({ label: "GPS (سایت عمومی ۰۰۴)", value: `${lat ?? ""},${lng ?? ""}` });
      patch.detailsJson = JSON.stringify(arr);
    } else if (dj && typeof dj === "object") {
      const o = dj as Record<string, unknown>;
      if (lat != null) o.lat = lat;
      if (lng != null) o.lng = lng;
      o.publicSiteEnrichedAt = new Date().toISOString();
      patch.detailsJson = JSON.stringify(o);
    } else if (!existing.detailsJson) {
      patch.detailsJson = JSON.stringify({ source: "melketun-public-site-004", lat: lat ?? null, lng: lng ?? null });
    }
  }
  if (Object.keys(patch).length > 0) {
    patch.updatedAt = new Date();
    patch.lastSyncedAt = new Date();
    await db.propertyRecord.update({ where: { id: existing.id }, data: patch as never });
    return "updated";
  }
  return "skip"; // بدون تغییر — ستون‌ها از قبل پُر بودند
}

/* ── M2: درخواست عمومی → RequestRecord (الگوی pn055 ملک‌وب + غنی‌تر) ── */
async function upsertM2(pr: Record<string, unknown>): Promise<"created" | "updated" | "skip"> {
  const prId = num(pr.id);
  if (prId == null) return "skip";
  const code = typeof pr.code === "string" ? pr.code : `MREC_${prId}`;
  const name = typeof pr.name === "string" ? pr.name.trim() : null;
  const owner = (pr.owner ?? {}) as Record<string, unknown>;
  const custName = typeof owner.name === "string" && owner.name.trim() ? owner.name.trim() : null;
  const custMobile = typeof owner.mobile === "string" ? owner.mobile.replace(/\D/g, "") : null;
  const deal = (pr.deal_type ?? {}) as Record<string, unknown>;
  const dealLabel = typeof deal.label === "string" ? deal.label : null;
  const btypes = Array.isArray(pr.building_types) ? (pr.building_types as Array<Record<string, unknown>>).map((b) => String(b.label ?? "")).filter(Boolean) : [];
  const addrs = Array.isArray(pr.addresses) ? (pr.addresses as Array<Record<string, unknown>>).map((a) => String(((a.neighborhood ?? {}) as Record<string, unknown>).name ?? "")) : [];
  const minB = num(pr.min_budget), maxB = num(pr.max_budget);
  const minM = num(pr.min_meters), maxM = num(pr.max_meters);
  const rooms = num(pr.room_count);
  const by1 = num(pr.building_year_start), by2 = num(pr.building_year_end);
  const desc = typeof pr.description === "string" && pr.description.trim() ? pr.description.trim() : null;
  const stLabel = pr.status === 1 ? "فعال" : `وضعیت سایت: ${String(pr.status)}`;
  const rid = `melketun-web-${prId}`;

  const existing = await db.requestRecord.findUnique({ where: { id: rid } });
  const areaNamesJson = JSON.stringify(addrs);
  const inputsJson = JSON.stringify({
    min_budget: minB, max_budget: maxB, min_meters: minM, max_meters: maxM,
    building_types: btypes, building_year_start: by1, building_year_end: by2,
    site_code: code, source: "melketun-public-site-004",
  });

  if (!existing) {
    await db.requestRecord.create({
      data: {
        id: rid,
        source: "melketun-website-public",
        customerName: custName, customerMobile: custMobile,
        rawCustomerName: custName,
        priceFrom: minB, priceTo: maxB,
        spaceFrom: minM, spaceTo: maxM,
        roomsFrom: rooms, roomsTo: rooms,
        buildYearFrom: by1, buildYearTo: by2,
        buildingTypeName: btypes.join("، ") || null,
        tradeTypeName: dealLabel,
        title: name,
        status: stLabel,
        actorCode: "melketun-website",
        actorName: "وب‌سایت ملکتون (عمومی)",
        requestCode: `MKT-${code}`,
        areaNamesJson,
        inputsJson,
        customerNameNorm: custName && custMobile ? `${custName}\u001f${custMobile}` : null,
        actorNameNorm: "وب سایت ملکتون (عمومی)",
        stateName: "آذربایجان شرقی", cityName: "تبریز",
        armBranchTitle: "وب‌سایت ملکتون",
        tenantId: TENANT,
        rawSourceVersion: "melketun-public-site-004",
        sourceRunId: SOURCE_RUN,
        normalizationVersion: "mkt-public-004-v1",
        extractedAt: new Date(),
        syncStage: "ALL_DONE",
      },
    } as never);
    return "created";
  }
  const patch: Record<string, unknown> = {};
  if (!existing.customerMobile && custMobile) { patch.customerMobile = custMobile; patch.customerNameNorm = custName ? `${custName}\u001f${custMobile}` : null; }
  if (!existing.customerName && custName) patch.customerName = custName;
  if (existing.priceFrom == null && minB != null) patch.priceFrom = minB;
  if (existing.priceTo == null && maxB != null) patch.priceTo = maxB;
  if (existing.spaceFrom == null && minM != null) patch.spaceFrom = minM;
  if (existing.spaceTo == null && maxM != null) patch.spaceTo = maxM;
  if (existing.roomsFrom == null && rooms != null) patch.roomsFrom = rooms;
  if (existing.roomsTo == null && rooms != null) patch.roomsTo = rooms;
  if (existing.buildYearFrom == null && by1 != null) patch.buildYearFrom = by1;
  if (existing.buildYearTo == null && by2 != null) patch.buildYearTo = by2;
  if (!existing.buildingTypeName && btypes.length) patch.buildingTypeName = btypes.join("، ");
  if (!existing.tradeTypeName && dealLabel) patch.tradeTypeName = dealLabel;
  if (!existing.areaNamesJson && addrs.length) patch.areaNamesJson = areaNamesJson;
  if (!existing.inputsJson) patch.inputsJson = inputsJson;
  if (!existing.sourceRunId) patch.sourceRunId = SOURCE_RUN;
  if (Object.keys(patch).length > 0) {
    patch.updatedAt = new Date();
    await db.requestRecord.update({ where: { id: rid }, data: patch as never });
    return "updated";
  }
  return "updated";
}

/* ── M4: کارشناس ثبت‌کننده → ExpertRecord ── */
async function upsertM4(owner: Record<string, unknown>): Promise<"created" | "updated" | "skip"> {
  const oid = num(owner.id);
  const name = typeof owner.name === "string" ? owner.name.trim() : null;
  const mobile = typeof owner.mobile === "string" ? owner.mobile.replace(/\D/g, "") : null;
  if (oid == null || !name) return "skip";
  const id = `mkt-exp-${oid}`;
  const existing = await db.expertRecord.findUnique({ where: { id } });
  st.m4Seen++;
  if (!existing) {
    await db.expertRecord.create({
      data: {
        id,
        personnelCode: `MKT-OWN-${oid}`,
        fullName: name,
        mobile,
        role: "کارشناس ثبت‌کننده",
        businessTitle: "ثبت آگهی در سایت عمومی ملکتون",
        active: true,
        rawFullName: name,
        rawMobile: mobile,
        tenantId: TENANT,
        sourceRunId: SOURCE_RUN,
        createdAt: new Date(),
        syncedAt: new Date(),
      },
    } as never);
    return "created";
  }
  const patch: Record<string, unknown> = {};
  if (!existing.mobile && mobile) patch.mobile = mobile;
  if (Object.keys(patch).length > 0) {
    patch.syncedAt = new Date();
    await db.expertRecord.update({ where: { id }, data: patch as never });
    return "updated";
  }
  return "updated";
}

/* ── پیشرفت ازدواج‌پذیر ── */
function donePages(): Set<number> {
  const s = new Set<number>();
  if (existsSync(PROGRESS)) {
    for (const line of readFileSync(PROGRESS, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try { const j = JSON.parse(line); if (j.ok) s.add(j.page); } catch { /* ناقص */ }
    }
  }
  return s;
}

async function main() {
  const done = donePages();
  console.log(`═══ DIR-MKT-PUBLIC-004 دیمن خزش منابع عمومی ملکتون ═══`);
  console.log(`صفحات انجام‌شدهٔ قبلی: ${done.size} · شروع از صفحهٔ نخست ناتمام`);

  await audit("DIR_MKT_PUBLIC_004_CRAWL_START", { resumedPages: done.size, sourceRun: SOURCE_RUN });
  let consecutiveFails = 0; // شمارندهٔ درون‌اجرایی — خطوط قدیمی پرونده شمرده نمی‌شوند (درس توقف زودهنگام ۱۲:۳۷)

  for (let page = 1; page <= MAX_PAGES; page++) {
    if (done.has(page)) continue;
    const url = `https://melketun.com/adverts/Tabriz?page=${page}`;
    const t0 = Date.now();
    let res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA }, timeoutMs: FETCH_TIMEOUT_MS });
    let attempt = 1;
    if (res.status !== 200 && attempt === 1) {
      // یک تلاش دوم مهربان — شبکهٔ موبایل گاهی سرفه می‌کند
      await sleep(5_000);
      res = await mktFetch(url, { headers: { Accept: "text/html", "User-Agent": UA }, timeoutMs: FETCH_TIMEOUT_MS });
      attempt = 2;
    }
    const durationMs = Date.now() - t0;
    const props = res.status === 200 ? extractInertiaProps(res.text) : null;
    const pageData = props ? ((props as Record<string, unknown>).data as Record<string, unknown> | undefined) : undefined;
    const rows = Array.isArray(pageData?.data) ? (pageData!.data as PubRow[]) : [];
    const lastPage = num(((pageData?.meta ?? {}) as Record<string, unknown>).last_page);
    const prBucket = props ? ((props as Record<string, unknown>).propertyRequests as Record<string, unknown> | undefined) : undefined;
    const prRows = Array.isArray(prBucket?.data) ? (prBucket!.data as Array<Record<string, unknown>>) : [];

    if (res.status === 200 && rows.length > 0) {
      let m1c = 0, m1u = 0, m4c = 0;
      for (const row of rows) {
        try {
          const r = await upsertM1(row);
          if (r === "created") m1c++; else if (r === "updated") m1u++;
          const sc = String(row.status ?? "");
          st.statuses[sc] = (st.statuses[sc] ?? 0) + 1;
          // M3 صادقانه — وضعیت غیرفعال = نامزد «فروخته‌شده» (شاهد خام)
          if (row.status !== 1) {
            st.m3Candidates++;
            safeAppend(M3CAND, JSON.stringify({
              code: row.code, siteId: row.id, status: row.status,
              title: row.name, filer: (row.owner as Record<string, unknown> | undefined)?.name ?? null,
              seenAt: new Date().toISOString(), page,
            }) + "\n");
          }
          // M4 — کارشناس ثبت‌کننده
          if (row.owner && typeof row.owner === "object") {
            const r4 = await upsertM4(row.owner as Record<string, unknown>);
            if (r4 === "created") m4c++;
          }
          // شاهد خام فشرده (قانون دادهٔ مقدس — بازتولید بدون خزش ممکن باشد)
          safeAppend(RAW_LISTINGS, JSON.stringify({ page, row }) + "\n");
        } catch (e) {
          console.error(`M1 upsert خطا (صفحه ${page} · ${row.code}): ${e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120)}`);
        }
      }
      st.m1Created += m1c; st.m1Updated += m1u; st.m4Created += m4c;

      // M2 — درخواست‌های عمومی (در ۳ صفحهٔ نخست حمل می‌شوند)
      let m2c = 0, m2u = 0;
      for (const pr of prRows) {
        try {
          const r = await upsertM2(pr);
          if (r === "created") m2c++; else m2u++;
        } catch (e) {
          console.error(`M2 upsert خطا (صفحه ${page}): ${e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120)}`);
        }
      }
      st.m2Created += m2c; st.m2Updated += m2u;

      st.pagesOk++; st.lastPage = page;
      safeAppend(PROGRESS, JSON.stringify({
        page, ok: true, status: 200, rows: rows.length, prs: prRows.length,
        m1c, m1u, m2c, m2u, m4c, duration_ms: durationMs, attempt,
      }) + "\n");
      console.log(`صفحه ${page}${lastPage ? `/${lastPage}` : ""} ✓ ${rows.length} آگهی (+${m1c} تازه · ${m1u} غنی) · ${prRows.length} درخواست (+${m2c}) · +${m4c} کارشناس · ${Math.round(durationMs / 1000)}ث`);
      await audit("DIR_MKT_PUBLIC_004_PAGE", { endpoint: `GET /adverts/Tabriz?page=${page}`, status: 200, row_count: rows.length, pr_count: prRows.length, duration_ms: durationMs, via: res.via });

      // پایان فهرست؟
      if (lastPage && page >= lastPage) { console.log(`آخرین صفحه (${lastPage}) — خزش کامل شد`); break; }
    } else {
      st.pagesFail++;
      consecutiveFails++;
      safeAppend(PROGRESS, JSON.stringify({ page, ok: false, status: res.status, error: (res.networkError ?? "").slice(0, 120), duration_ms: durationMs }) + "\n");
      console.error(`صفحه ${page} ✗ HTTP ${res.status} (${res.networkError ?? "?"}) پس از ${Math.round(durationMs / 1000)}ث`);
      await audit("DIR_MKT_PUBLIC_004_PAGE_FAIL", { endpoint: `GET /adverts/Tabriz?page=${page}`, status: res.status, row_count: 0, duration_ms: durationMs, error: (res.networkError ?? "").slice(0, 160) });
      // سه شکست پیاپی در همین اجرا = توقف صادقانه (نه خطوط قدیمی پرونده)
      if (consecutiveFails >= 3) { console.error("سه شکست پیاپی در این اجرا — توقف دیمن (ازدواج‌پذیر)"); break; }
      // سکوت بلند پس از شکست — سایت بعدازظهرها برای رله خفگی موقت می‌گیرد (شاهد ۱۱:۵۰ و ۱۵:۰۵)؛
      // ۵ دقیقه صبر به‌جای چکش‌کاری، به سرور فرصت نفس می‌دهد
      console.error("سکوت ۵ دقیقه‌ای پیش از صفحهٔ بعد (خفگی موقت سایت)…");
      await sleep(300_000);
    }
    // موفقیت = صفر شدن شمارندهٔ شکست
    if (rows.length > 0) consecutiveFails = 0;
    st.finished = page >= MAX_PAGES;
    safeWrite(STATUS, JSON.stringify({ ...st, lastWrite: new Date().toISOString() }, null, 1));
    await sleep(LIST_DELAY_MS); // قانون ۱۳
  }
  st.finished = true;
  safeWrite(STATUS, JSON.stringify({ ...st, lastWrite: new Date().toISOString() }, null, 1));
  await audit("DIR_MKT_PUBLIC_004_CRAWL_END", { ...st });
  console.log("═══ پایان دیمن ═══");
  console.log(JSON.stringify(st, null, 1));
  await db.$disconnect();
}

main().catch(async (e) => {
  st.fatal = String(e).slice(0, 300);
  try { safeWrite(STATUS, JSON.stringify({ ...st, lastWrite: new Date().toISOString() }, null, 1)); } catch { /* */ }
  console.error("خطای کشندهٔ دیمن:", st.fatal);
  await audit("DIR_MKT_PUBLIC_004_CRAWL_FATAL", { error: st.fatal });
  await db.$disconnect();
  process.exit(1);
});
