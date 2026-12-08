/**
 * GET /api/crm/export/[entity] — خروجی اکسل کل فهرست هر کاشی (PN-002 گام ۶-۲)
 * ------------------------------------------------------
 * «در فهرست هر کاشی قابلیت دانلود اطلاعات کل فهرست به صورت فایل اکسل ارایه بده»
 *
 * موجودیت‌ها: listings | requests | transactions | experts
 * همان فیلترهای فهرست پذیرفته می‌شود (عین روت‌های کاتالوگ) — خروجی: فایل .xlsx واقعی
 * (RTL + ستون‌های عددی جداکننده‌دار + sheet نام‌گذاری‌شده).
 *
 * معماری: exceljs سمت سرور — بار JS موبایل اضافه نمی‌شود (چانک‌های lazy حفظ می‌شوند).
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { tenantDbValue } from "@/lib/tenants";
import { catalogUserScope, type AccessSession } from "@/lib/access/scope";
import { normalizeFilterInput } from "@/lib/normalize-input";
import { verifyExportTicket } from "@/lib/export-ticket";
import { tehranDateKey } from "@/lib/jalali";
import {
  getPropertyRecordRepository,
  getRequestRepository,
  getExpertRepository,
  getTransactionRepository,
} from "@/core/repositories";
import { resolveExpertBranch, BRANCH_UNSET } from "@/lib/branches";
import { expertListingCounts } from "@/lib/services/master-auth";
import { readOwnerBranchMap, readPmBranchMap } from "@/lib/branch-store";

function num(v: string | null): number | undefined {
  if (v === null || v.trim() === "") return undefined;
  const n = Number(normalizeFilterInput(v));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * PN-082 (فاز ۴-۲) — بارگذاری نام محله‌های کامل فقط برای ستون «محله‌ها» اکسل.
 * پاسخ JSON کاتالوگ دیگر آرایهٔ کامل lineNames را نمی‌فرستد (۶۱٫۷MB مرده — ۴۲٪
 * پاسخ ۱۴۶MB)؛ اکسل (فراخوانی نادر و کاربرمحور) آن را با یک کوئری هدفمند
 * خودش می‌خواند — chunkهای ۵۰۰تایی روی کلید یکتای requestCode.
 */
async function loadRequestLineNames(codes: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (codes.length === 0) return map;
  const { db } = (await import("@/lib/db")) as { db: import("@prisma/client").PrismaClient };
  for (let i = 0; i < codes.length; i += 500) {
    const chunk = codes.slice(i, i + 500);
    const placeholders = chunk.map(() => "?").join(",");
    const rows = (await db.$queryRawUnsafe(
      `SELECT requestCode, lineNamesJson FROM RequestRecord WHERE requestCode IN (${placeholders})`,
      ...chunk,
    )) as Array<{ requestCode: string; lineNamesJson: string | null }>;
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.lineNamesJson ?? "[]");
        map.set(row.requestCode, Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
      } catch {
        map.set(row.requestCode, []);
      }
    }
  }
  return map;
}

/**
 * ساخت xlsx از ستون‌ها + ردیف‌ها — PN-079: جریانی (stream.xlsx.WorkbookWriter)
 * ------------------------------------------------------------------
 * ریشهٔ حادثه: نسخهٔ پیشین Workbook درون‌حافظه‌ای برای ۲۶٬۱۶۰ ردیف × ۳۳ ستون
 * بیش از ۱٫۷GB RAM خورد و کرنل پروسهٔ سرور را OOM-kill کرد (جعبهٔ ۴GB) —
 * دانلود اکسل هر فهرست بزرگ = مرگ سرور و ۵۰۲ لبه. WorkbookWriter ردیف‌ها را
 * پشت‌سرهم در فایل موقت می‌نویسد و حافظه تقریباً ثابت می‌ماند.
 */
/**
 * PN-083 (بند ۳-۲ · دستور مالک ۱۴۰۵/۰۹/۱۷) — ارسال جریانی فایل اکسل:
 * فایل موقتِ WorkbookWriter (که از پیش ردیف‌به‌ردیف روی دیسک نوشته می‌شد) حالا
 * مستقیماً با createReadStream → Web ReadableStream به مرورگر فرستاده می‌شود —
 * کل فایل دیگر به‌صورت یک Buffer بزرگ در RAM سرور نمی‌نشیند (پیشگیریٔ OOM).
 * پاک‌سازی پوشهٔ موقت با «close» جریان (مصرف کامل یا لغو کلاینت).
 */
async function buildXlsxStreamed(
  sheetName: string,
  columns: Array<{ header: string; width?: number }>,
  rows: Iterable<Array<string | number | null>> // PN-083 — مولد تنبل: آرایهٔ نقشه‌شده در RAM نمی‌نشیند
): Promise<ReadableStream<Uint8Array>> {
  const ExcelJS = (await import("exceljs")).default;
  const { mkdtemp, rm } = await import("fs/promises");
  const { createReadStream } = await import("node:fs");
  const { Readable } = await import("node:stream");
  const { tmpdir } = await import("os");
  const path = await import("path");
  const dir = await mkdtemp(path.join(tmpdir(), "melka-export-"));
  const file = path.join(dir, "export.xlsx");
  try {
    const wb = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: file,
      useStyles: true,
      useSharedStrings: false, // رشتهٔ درون‌خطی — بدون جدول رشتهٔ مشترکِ حجیم
    });
    const ws = wb.addWorksheet(sheetName, {
      views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
    });
    ws.columns = columns.map((c) => ({ width: c.width ?? 18 }));
    const header = ws.addRow(columns.map((c) => c.header));
    header.font = { bold: true, size: 11 };
    header.alignment = { vertical: "middle", horizontal: "center" };
    header.commit();
    for (const r of rows) {
      const row = ws.addRow(r);
      row.eachCell((cell) => {
        if (typeof cell.value === "number" && Math.abs(cell.value) >= 1000) cell.numFmt = "#,##0";
      });
      row.commit();
    }
    await wb.commit();
  } catch (err) {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
  // ارسال جریانی + پاک‌سازی در بسته‌شدن (کامل یا لغو)
  const nodeStream = createReadStream(file);
  nodeStream.on("close", () => {
    void rm(dir, { recursive: true, force: true }).catch(() => {});
  });
  return Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>;
}

/** شعبهٔ کارشناس — زنجیرهٔ تفکیک مشترک با روت‌های فهرست */
async function branchResolver() {
  const [ownerMap, experts, pmBranchMap] = await Promise.all([
    readOwnerBranchMap().catch(() => ({} as Record<string, string>)),
    getExpertRepository().findAll().catch(() => [] as Array<{ fullName: string; businessTitle: string | null }>),
    readPmBranchMap().catch(() => ({} as Record<string, string>)),
  ]);
  const businessByExpert = new Map<string, string | null>();
  for (const e of experts) businessByExpert.set(e.fullName, e.businessTitle);
  return (n: string | null) =>
    n ? resolveExpertBranch(n, ownerMap, businessByExpert.get(n) ?? null, pmBranchMap).branch : BRANCH_UNSET;
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ entity: string }> }) {
  const { entity } = await ctx.params;
  const sp = request.nextUrl.searchParams;

  // ─── DIR-EXCEL-FIX-001 — دو مسیر احراز هویت ───
  // ۱) بلیت امضاشدهٔ ۱۸۰ثانیه‌ای (دانلود بومی مرورگر/WebView موبایل — بدون Blob)
  // ۲) Bearer کلاسیک (تست/اسکریپت — همان رفتار پیشین)
  // در هر دو مسیر دامنه از نقش/نامِ «همان نشست» حل می‌شود — قانون حساب
  // کاربری PN-049 عیناً برقرار است؛ بلیت فقط فیلترهای فهرست را حمل می‌کند.
  let session: AccessSession;
  const ticketParam = sp.get("ticket");
  if (ticketParam) {
    const payload = verifyExportTicket(ticketParam, entity);
    if (!payload) {
      return errorResponse(
        new MelkApiError(
          "UNAUTHORIZED",
          "بلیت دانلود نامعتبر یا منقضی است — دوباره دکمهٔ «اکسل کل فهرست» را بزنید.",
          401,
          false
        )
      );
    }
    session = { personnelCode: "export-ticket", role: payload.r, accessScope: payload.s || null, displayName: payload.n };
    // فیلترهای بلیت به‌عنوان کوئری معتبر در نظر گرفته می‌شوند (امضاشده)
    for (const [k, v] of new URLSearchParams(payload.q)) sp.set(k, v);
  } else {
    const guard = await requireSessionAsync(request);
    if (guard instanceof MelkApiError) return errorResponse(guard);
    session = guard;
  }

  // PN-049/گام ۲-الف — قانون حساب کاربری: خروجی اکسل هم عین فهرست دامنه می‌گیرد —
  // کاربر غیر-مالک فقط رکوردهای خودش را خروجی می‌گیرد؛ مالک همه را.
  const exportScope = catalogUserScope(session);
  const exportRegistrar = exportScope.kind === "OWN" ? exportScope.nameNorm : undefined;
  // PN-059: tenant ملکتون حذف شد — همیشه 'melk-tabriz' (تک-tenant).
  const tenantId = tenantDbValue(sp.get("tenantId"));
  const tenantLabel = "ملک تبریز";
  // DIR-TZ-001 — تاریخ «امروز» به وقت تهران (سرور چین/UTC است؛ کاربر تهران)
  const todayKey = tehranDateKey(new Date());

  try {
    let buffer: ReadableStream<Uint8Array>;
    let filename: string;

    if (entity === "listings") {
      const repo = getPropertyRecordRepository();
      const code = normalizeFilterInput(sp.get("code")) || undefined;
      const realtorName = normalizeFilterInput(sp.get("realtorName")) || undefined;
      const ownerName = normalizeFilterInput(sp.get("ownerName")) || undefined;
      const address = normalizeFilterInput(sp.get("address")) || undefined;
      const { rows } = await repo.listArmCatalog(
        {
          tenantId,
          code, realtorName, ownerName, address,
          priceFrom: num(sp.get("priceFrom")), priceTo: num(sp.get("priceTo")),
          rentalType: sp.get("rentalType") === "rental" ? "rental" : sp.get("rentalType") === "sale" ? "sale" : undefined,
          registrarNameNorm: exportRegistrar,
        },
        40000
      );
      const branchOf = await branchResolver();

      buffer = await buildXlsxStreamed(
        `آگهی‌های ${tenantLabel}`,
        [
          { header: "ردیف", width: 8 }, { header: "کد آگهی", width: 12 }, { header: "عنوان", width: 30 },
          { header: "کارشناس", width: 20 }, { header: "شعبه", width: 16 }, { header: "مالک", width: 20 },
          { header: "موبایل مالک", width: 16 }, { header: "دسته‌بندی", width: 14 }, { header: "نوع ملک", width: 14 },
          { header: "قیمت (تومان)", width: 18 }, { header: "رهن (تومان)", width: 16 }, { header: "اجاره (تومان)", width: 16 },
          { header: "قیمت هر متر", width: 16 }, { header: "متراژ", width: 10 }, { header: "اتاق", width: 8 },
          { header: "طبقه", width: 8 }, { header: "سال ساخت", width: 10 }, { header: "آدرس", width: 36 },
          { header: "استان", width: 14 }, { header: "شهر", width: 12 }, { header: "منطقه", width: 16 }, { header: "محله", width: 16 },
          { header: "بازدید", width: 9 }, { header: "تصاویر", width: 9 }, { header: "دیوار", width: 8 },
          { header: "اینستا", width: 8 }, { header: "بازنشر", width: 8 }, { header: "وضعیت", width: 20 },
          { header: "تاریخ وضعیت", width: 16 }, { header: "آخرین فعالیت", width: 16 },
        ],
        // PN-083 (بند ۳-۲) — مولد تنبل: آرایهٔ ۲۹k×۳۳ نقشه‌شده دیگر یکجا در RAM نمی‌نشیند
        (function* () {
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            yield [
              i + 1, r.propertyCode, r.title ?? "", r.realtorName ?? "", branchOf(r.realtorName),
              r.ownerName ?? "", r.ownerMobile ?? "", r.tradeTypeName ?? "", r.propertyTypeName ?? "",
              r.price, r.depositPrice, r.rentPrice, r.pricePerMeter, r.meterage, r.rooms, r.floor, r.buildYear,
              r.address ?? "", r.stateName ?? "", r.cityName ?? "", r.areaName ?? "", r.lineName ?? "",
              r.viewCount, r.imageCount, r.addedToDivar === true ? "بله" : r.addedToDivar === false ? "خیر" : "",
              r.addedToInsta === true ? "بله" : r.addedToInsta === false ? "خیر" : "",
              r.isReposted === true ? "بله" : "",
              r.status ?? "", r.statusDate ? tehranDateKey(r.statusDate) : "",
              r.updatedAt ? tehranDateKey(r.updatedAt) : "",
            ];
          }
        })()
      );
      filename = `melka-listings-${todayKey}.xlsx`;
    } else if (entity === "requests") {
      const repo = getRequestRepository();
      const code = normalizeFilterInput(sp.get("code")) || undefined;
      const realtorName = normalizeFilterInput(sp.get("realtorName")) || undefined;
      const customerName = normalizeFilterInput(sp.get("customerName")) || undefined;
      const areaName = normalizeFilterInput(sp.get("areaName")) || undefined;
      const { rows } = await repo.listArmCatalog(
        { tenantId, code, realtorName, customerName, areaName, priceFrom: num(sp.get("priceFrom")), priceTo: num(sp.get("priceTo")), registrarNameNorm: exportRegistrar },
        40000
      );
      const branchOf = await branchResolver();
      // PN-082 — نام محله‌های کامل فقط برای اکسل (پاسخ JSON رژیم گرفت؛ ستون اکسل عین قبل)
      const lineNamesByCode = await loadRequestLineNames(rows.map((r) => r.requestCode).filter(Boolean));

      buffer = await buildXlsxStreamed(
        `درخواست‌های ${tenantLabel}`,
        [
          { header: "ردیف", width: 8 }, { header: "کد درخواست", width: 12 }, { header: "عنوان", width: 30 },
          { header: "کارشناس", width: 20 }, { header: "شعبه", width: 16 }, { header: "متقاضی", width: 20 },
          { header: "موبایل متقاضی", width: 16 }, { header: "دسته‌بندی", width: 14 }, { header: "نوع ملک", width: 14 },
          { header: "نوع ساختمان", width: 14 }, { header: "قیمت از (تومان)", width: 18 }, { header: "قیمت تا (تومان)", width: 18 },
          { header: "متراژ از", width: 10 }, { header: "متراژ تا", width: 10 }, { header: "اتاق از", width: 9 },
          { header: "اتاق تا", width: 9 }, { header: "طبقه از", width: 9 }, { header: "طبقه تا", width: 9 },
          { header: "سال ساخت از", width: 11 }, { header: "سال ساخت تا", width: 11 }, { header: "سند", width: 22 },
          { header: "نوع ساخت", width: 16 }, { header: "جهت", width: 20 }, { header: "مناطق", width: 26 },
          { header: "محله‌ها", width: 26 }, { header: "پرداخت", width: 14 }, { header: "جدیت", width: 12 },
          { header: "فوری", width: 8 }, { header: "لوکس", width: 8 }, { header: "فرصت", width: 8 },
          { header: "معاوضه با", width: 18 }, { header: "وضعیت", width: 20 }, { header: "تاریخ ثبت", width: 12 },
        ],
        // PN-083 (بند ۳-۲) — مولد تنبل عین listings
        (function* () {
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            yield [
              i + 1, r.requestCode, r.title ?? "", r.actorName ?? "", branchOf(r.actorName),
              r.customerName ?? "", r.customerMobile ?? "", r.tradeTypeName ?? "", r.propertyTypeName ?? "",
              r.buildingTypeName ?? "", r.priceFrom, r.priceTo, r.spaceFrom, r.spaceTo, r.roomsFrom, r.roomsTo,
              r.floorFrom, r.floorTo, r.buildYearFrom, r.buildYearTo, r.sanadNames ?? "", r.constructTypeNames ?? "",
              r.sideNames ?? "", r.areaNames.join("، "), (lineNamesByCode.get(r.requestCode) ?? []).join("، "), r.paymentMethodName ?? "",
              r.seriousnessName ?? "", r.urgent === true ? "فوری" : "", r.luxury === true ? "لوکس" : "",
              r.occasion === true ? "فرصت" : "", r.changeWithNames ?? "", r.status ?? "",
              r.createdAt ? tehranDateKey(r.createdAt) : "",
            ];
          }
        })()
      );
      filename = `melka-requests-${todayKey}.xlsx`;
    } else if (entity === "transactions") {
      const repo = getTransactionRepository();
      const rows = (await repo.listWithSummary({ filter: { tenantId }, limit: 40000 })) as unknown as {
        rows: Array<Record<string, unknown>>;
      };
      const txRows = (rows?.rows ?? []) as Array<Record<string, unknown>>;
      // PN-060 (دستورات الف و ب مالک) — کارشناس ثبت‌کننده زیر کدملک/کددرخواست عین فهرست:
      // آگهی → PropertyRecord.ownerName (relatedRealtor) · درخواست → RequestRecord.actorName
      const [propertyRegistrars, requestRegistrars] = await Promise.all([
        getPropertyRecordRepository().findRegistrarNamesByCodes(
          [...new Set(txRows.map((r) => String(r.propertyCode ?? "")).filter(Boolean))]
        ),
        getRequestRepository().findArmRegistrarNamesByCodes(
          [...new Set(txRows.map((r) => String(r.requestCode ?? "")).filter(Boolean))]
        ),
      ]);
      const propRegistrarByCode = new Map(propertyRegistrars.map((p) => [p.propertyCode, p.registrarName?.trim() || ""]));
      const reqRegistrarByCode = new Map(requestRegistrars.map((r) => [r.requestCode, r.registrarName?.trim() || ""]));
      buffer = await buildXlsxStreamed(
        `معاملات ${tenantLabel}`,
        [
          { header: "ردیف", width: 8 }, { header: "کد ملک", width: 12 }, { header: "کارشناس ثبت‌کننده آگهی", width: 22 },
          { header: "مالک/فروشنده", width: 20 },
          { header: "کد درخواست", width: 12 }, { header: "کارشناس ثبت‌کننده درخواست", width: 22 }, { header: "درخواست‌دهنده/خریدار", width: 20 },
          { header: "تاریخ معامله", width: 14 }, { header: "شماره هولوگرام", width: 16 },
          { header: "آگهی پیشنهادی", width: 12 }, { header: "رویداد", width: 10 },
        ],
        txRows.map((r, i) => [
          i + 1, String(r.propertyCode ?? ""), propRegistrarByCode.get(String(r.propertyCode ?? "")) ?? "", String(r.propertyCustomer ?? ""),
          String(r.requestCode ?? ""), reqRegistrarByCode.get(String(r.requestCode ?? "")) ?? "", String(r.requestCustomer ?? ""),
          String(r.rawDate ?? r.contractDate ?? ""), String(r.contractHolo ?? ""),
          typeof r.suggestedPropertyCount === "number" ? r.suggestedPropertyCount : null,
          typeof r.eventsCount === "number" ? r.eventsCount : null,
        ])
      );
      filename = `melka-transactions-${todayKey}.xlsx`;
    } else if (entity === "experts") {
      const repo = getExpertRepository();
      // PN-044/فاز ۴ — findAll بدون فیلتر tenant می‌بود؛ اکنون tenant همین خروجی
      const { rows } = await repo.listWithInteractions({ filter: { tenantId }, limit: 5000 });
      // شمارش متقاطع آگهی (شاهکار M4) — PN-012 BLOCK 1: از سرویس
      const listingCount = await expertListingCounts();

      buffer = await buildXlsxStreamed(
        `کارشناسان ${tenantLabel}`,
        [
          { header: "ردیف", width: 8 }, { header: "کد پرسنلی", width: 14 }, { header: "نام و نام خانوادگی", width: 24 },
          { header: "موبایل", width: 16 }, { header: "نقش", width: 20 }, { header: "کسب‌وکار/شعبه", width: 18 },
          { header: "تعداد آگهی", width: 12 }, { header: "وضعیت", width: 10 }, { header: "تاریخ ثبت", width: 12 },
        ],
        rows.map((r, i) => [
          i + 1,
          r.personnelCode && !r.personnelCode.startsWith("بدون-کد-") ? r.personnelCode : "-",
          r.fullName ?? "", r.mobile ?? "", r.role ?? "", r.businessTitle ?? "",
          listingCount.get(r.fullName ?? "") ?? 0, r.active === false ? "غیرفعال" : "فعال",
          r.createdAt ? tehranDateKey(new Date(r.createdAt)) : "",
        ])
      );
      filename = `melka-experts-${todayKey}.xlsx`;
    } else {
      return errorResponse(new MelkApiError("NOT_FOUND", "موجودیت پشتیبانی‌نشده.", 404, false));
    }

    // PN-083 بند ۳-۲ — جریان فایل به مرورگر (transfer-encoding: chunked · حافظهٔ سرور ~ثابت)
    return new Response(buffer, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "no-store",
        "x-export-streamed": "pn083-3-2",
      },
    });
  } catch (err) {
    if (err instanceof MelkApiError) return errorResponse(err);
    return errorResponse(new MelkApiError("UNKNOWN", "خطا در تولید فایل اکسل.", 500, false));
  }
}
