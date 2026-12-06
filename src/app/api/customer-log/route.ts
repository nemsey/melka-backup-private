/**
 * /api/customer-log — DIR-CUST-LOG-001 · ستون «ثبت» فهرست درخواست + کاشی مدیریت مشتری
 * --------------------------------------------------------------------------------
 * GET  — همهٔ ثبت‌های ستون ثبت + دو کارت اطلاعاتی (درخواست از فهرست درخواست،
 *        کدملک از فهرست آگهی — بهترین-تلاش) برای کاشی هوشمند مدیریت مشتری.
 * POST — ثبت جدید (سه گزینهٔ پیش‌فرض + تاریخ/ساعت شمسی + توضیحات + کدملک آزاد).
 *        ⚠ اصلاح اولاً (دستور مالک): کدملک «بدون هیچ اعتبارسنجی دیتابیسی» پذیرفته
 *        می‌شود — هر کدی، حتی کدهای موجود در سامانه ملک تبریز که هنوز در دیتابیس
 *        ملکا بروزرسانی نشده‌اند (مثل ۵۹۹۵۶). نبود رکورد هرگز رد نمی‌شود.
 *        ثبت همیشه محلی و آنی است — صفر وابستگی به ARM/رله (پاسخ سریع).
 */

import { NextRequest } from "next/server";
import { MelkApiError } from "@/lib/melk-api/types";
import { errorResponse, requireSessionAsync } from "@/lib/auth/guard";
import { requireTileAccessFor } from "@/lib/access/personnel-access";
import { audit } from "@/lib/auth/session";
import {
  CUST_LOG_ACTIONS,
  CUST_LOG_PREFIX,
  createCustomerLogEntry,
  customerLogPropertyInfos,
  customerLogRequestInfos,
  customerLogRequestExists,
  isCustLogAction,
  listCustomerLogEntries,
  type CustLogPropertyInfo,
} from "@/lib/request/customer-log";

/** سقف‌های ورودی — ساده و ایمن (ثبت ستون ثبت هرگز طولانی نیست) */
const NOTE_MAX = 1000;
const PROPERTY_CODE_MAX = 32;
const HOUR_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  // کاشی «مدیریت مشتری» — همان دروازهٔ دسترسی کاشی
  const tileErr = await requireTileAccessFor(guard, "customer-mgmt");
  if (tileErr instanceof MelkApiError) return errorResponse(tileErr);

  try {
    const entries = await listCustomerLogEntries();
    const requestInfos = await customerLogRequestInfos([...new Set(entries.map((e) => e.requestId))]);
    const propertyInfos = await customerLogPropertyInfos(
      entries.map((e) => e.propertyCode ?? "").filter(Boolean),
    );

    // آمار کوچک و ساده — همان چیزی که کاشی نشان می‌دهد، نه بیشتر
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const stats = {
      totalEntries: entries.length,
      uniqueRequests: new Set(entries.map((e) => e.requestId)).size,
      uniquePropertyCodes: new Set(entries.map((e) => e.propertyCode ?? "").filter(Boolean)).size,
      thisWeek: entries.filter((e) => new Date(e.createdAt).getTime() >= weekAgo).length,
    };

    return Response.json({
      ok: true,
      entries,
      requests: requestInfos,
      properties: Array.from(propertyInfos.values()) as CustLogPropertyInfo[],
      stats,
    });
  } catch (err) {
    return errorResponse(
      new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطا در خواندن ثبت‌های مشتری", 500, false),
    );
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireSessionAsync(request);
  if (guard instanceof MelkApiError) return errorResponse(guard);
  // DIR-CUST-LIST-002 — ثبت از دو نما: ستون ثبت فهرست درخواست «و» فهرست کاشی مدیریت
  // مشتری — دسترسی کافی است کاربر به «هر یک» از این دو کاشی دسترسی داشته باشد.
  const tileA = await requireTileAccessFor(guard, "arm-requests");
  const tileB = await requireTileAccessFor(guard, "customer-mgmt");
  if (tileA instanceof MelkApiError && tileB instanceof MelkApiError) return errorResponse(tileA);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return errorResponse(new MelkApiError("UNKNOWN", "بدنه درخواست نامعتبر است.", 400, false));
  }

  const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
  if (!requestId) {
    return errorResponse(new MelkApiError("UNKNOWN", "شناسه ردیف درخواست الزامی است.", 400, false));
  }
  const action = body.action;
  if (!isCustLogAction(action)) {
    return errorResponse(
      new MelkApiError("UNKNOWN", `نوع ثبت باید یکی از سه گزینهٔ پیش‌فرض باشد (${CUST_LOG_ACTIONS.join(" / ")}).`, 400, false),
    );
  }

  // ⚠ اصلاح اولاً: کدملک آزاد — هیچ جست‌وجو/اعتبارسنجی دیتابیسی در مسیر ثبت نیست؛
  // حتی کدهای هنوز-بروزرسانی-نشده (۵۹۹۵۶) بی‌قید و شرط ثبت می‌شوند.
  const propertyCodeRaw = typeof body.propertyCode === "string" ? body.propertyCode.trim() : "";
  const propertyCode = propertyCodeRaw.slice(0, PROPERTY_CODE_MAX) || null;
  if (!propertyCode) {
    return errorResponse(new MelkApiError("UNKNOWN", "کدملک الزامی است — هر کدملکی پذیرفته می‌شود (بدون اعتبارسنجی).", 400, false));
  }

  const date = typeof body.date === "string" ? body.date.trim() : "";
  if (date && !ISO_DATE_RE.test(date)) {
    return errorResponse(new MelkApiError("UNKNOWN", "قالب تاریخ نامعتبر است (YYYY-MM-DD).", 400, false));
  }
  const hour = typeof body.hour === "string" ? body.hour.trim() : "";
  if (hour && !HOUR_RE.test(hour)) {
    return errorResponse(new MelkApiError("UNKNOWN", "قالب ساعت نامعتبر است (HH:mm).", 400, false));
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, NOTE_MAX) : "";

  try {
    // رکورد درخواست باید وجود داشته باشد (ستون ثبت به ردیف فهرست درخواست چسبیده است)
    // — مرز مخزن (P2-03): وجود از لایهٔ ذخیره پرسیده می‌شود، نه db مستقیم در روت
    const exists = await customerLogRequestExists(requestId);
    if (!exists) {
      return errorResponse(new MelkApiError("NOT_FOUND", "این ردیف درخواست یافت نشد.", 404, false));
    }

    const entry = await createCustomerLogEntry(
      {
        requestId,
        action,
        date: date || null,
        hour: hour || null,
        propertyCode,
        note: note || null,
      },
      guard.personnelCode,
    );

    await audit("CUSTOMER_LOG_CREATE", guard.personnelCode, `${CUST_LOG_PREFIX}${action} request=${requestId} property=${propertyCode}`);

    // PN-083 (بخش ۴) — رانش رویداد زنده: مشترک‌های SSE کاشی مدیریت مشتری
    // (و هر نمای دیگر ستون ثبت) بدون Refresh/Poll خودکار تازه می‌شوند.
    try {
      const { publishSse } = await import("@/lib/sse/bus");
      publishSse("customer-log-changed", { requestId, action, propertyCode, actor: guard.personnelCode });
    } catch {
      /* رویداد زنده بهترین-تلاش است — ثبت داده هرگز به آن وابسته نیست */
    }

    // «نوشتن دوبل» در سطح داده: همان ثبت، هم در ستون ثبت ردیف فهرست درخواست
    // ظاهر می‌شود (تجمع ردیف) و هم در خط زمانی کاشی مدیریت مشتری — یک ذخیره، دو نما.
    return Response.json({
      ok: true,
      entry,
      message: `ثبت «${action}» با کدملک ${propertyCode} انجام شد.`,
    });
  } catch (err) {
    return errorResponse(
      new MelkApiError("UNKNOWN", (err as Error)?.message ?? "خطا در ثبت", 500, false),
    );
  }
}
