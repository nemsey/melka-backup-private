/**
 * customer-log.ts — DIR-CUST-LOG-001 · ذخیره و پرس‌وجوهای ستون «ثبت» (سمت سرور)
 * ---------------------------------------------------------------------------
 * یک منبع حقیقت واحد، دو نما («نوشتنِ دوبل» در سطح داده — هر ثبتی هم در ستون ثبت
 * همان ردیف فهرست درخواست دیده می‌شود و هم در خط زمانی کاشی مدیریت مشتری):
 *   · ذخیره: RequestEventRecord با پیشوند شناسهٔ «custlog:» (بدون مهاجرت دیتابیس —
 *     عین ساختار رویدادهای موجود؛ جداشدگی کامل از رویدادهای ARM با همین پیشوند).
 *   · کدملک: **بدون هیچ اعتبارسنجی دیتابیسی** — هر کدملکی پذیرفته می‌شود، حتی مواردی
 *     که فعلاً در دیتابیس ملکا بروزرسانی نشده‌اند (مثل ۵۹۹۵۶ موجود در سامانه ملک
 *     تبریز). نبود رکورد هرگز مانع ثبت نیست (اصلاح اولاً دستور مالک).
 * انواع/ثابت‌های کلاینت‌امن در «customer-log-types.ts»اند — این فایل فقط سرور است.
 */

import { db } from "@/lib/db";
import type { RequestEventRecord } from "@prisma/client";
import { createRequestEvent } from "@/lib/request/store";
import { tehranParts } from "@/lib/jalali";
import {
  CUST_LOG_DEFAULT_ACTION,
  CUST_LOG_PREFIX,
  type CustLogAction,
  type CustLogEntry,
  type CustLogPropertyInfo,
  type CustLogRequestInfo,
  type CustLogRowAggregate,
  type CreateCustomerLogInput,
} from "./customer-log-types";
// DIR-CUST-LOG-002/ب — ژورنال بقا: هر ثبت در دو فایل JSONL زنده می‌ماند و پس از
// ریست سرور (حتی با rollback قدیمی‌تر DB) در بوت/خواندن دوباره درج می‌شود.
import { appendCustomerLogJournal, ensureCustomerLogJournalReplayed } from "./customer-log-journal";

export * from "./customer-log-types";

// ===================== نگاشت (سرور) =====================

function toEntry(e: RequestEventRecord): CustLogEntry {
  return {
    id: e.id,
    requestId: e.requestId,
    action: (e.eventTypeId.slice(CUST_LOG_PREFIX.length) || CUST_LOG_DEFAULT_ACTION) as CustLogAction,
    date: e.date,
    hour: e.hour,
    propertyCode: e.propertyCode,
    note: e.message,
    createdAt: e.createdAt.toISOString(),
  };
}

// ===================== پرس‌وجوهای سرور =====================

/** همهٔ ثبت‌های ستون ثبت — به‌ترتیب زمانی صعودی (خط زمانی کاشی مدیریت مشتری)
 *  DIR-CUST-LOG-002/ب — پیش از خواندن، ژورنال بقا بازپخش می‌شود (ایدمپوتنت):
 *  هر ثبت غایب از DB (ریست/rollback) همین‌جا خوددرمان می‌شود. */
export async function listCustomerLogEntries(): Promise<CustLogEntry[]> {
  await ensureCustomerLogJournalReplayed();
  const all = await db.requestEventRecord.findMany({
    where: { eventTypeId: { startsWith: CUST_LOG_PREFIX } },
    orderBy: { createdAt: "asc" },
  });
  return all.map(toEntry);
}

/** تجمع هر ردیف فهرست: شمار + آخرین ثبت (برای ستون ثبت فهرست درخواست)
 *  DIR-CUST-LOG-002/ب — همان ضمانت بازپخش پیش از خواندن (نمای دوم نوشتن دوبل) */
export async function customerLogRowAggregates(rowIds: string[]): Promise<Map<string, CustLogRowAggregate>> {
  const map = new Map<string, CustLogRowAggregate>();
  if (rowIds.length === 0) return map;
  await ensureCustomerLogJournalReplayed();
  // PN-082 (فاز ۴-۲) — ریشهٔ گلوگاه M2: این کوئری با IN روی ۲۶٬۵۱۰ شناسه می‌شد
  // (SQL با ۲۶k bind پارامتر — سنگین و نزدیک سقف متغیرهای SQLite). جدول رویدادهای
  // ثبت مشتری ریز است (فقط ثبت‌های مالک) — برای فهرست‌های بزرگ، کل رویدادهای
  // custlog خوانده و در JS فیلتر می‌شوند: همان نتیجه، میلی‌ثانیه‌ها به‌جای صدها.
  const fetchRows: Array<{ requestId: string; eventTypeId: string; date: string | null; hour: string | null; propertyCode: string | null; createdAt: Date }> =
    rowIds.length > 500
      ? await db.requestEventRecord.findMany({
          where: { eventTypeId: { startsWith: CUST_LOG_PREFIX } },
          orderBy: { createdAt: "asc" },
          select: { requestId: true, eventTypeId: true, date: true, hour: true, propertyCode: true, createdAt: true },
        })
      : await db.requestEventRecord.findMany({
          where: { eventTypeId: { startsWith: CUST_LOG_PREFIX }, requestId: { in: rowIds } },
          orderBy: { createdAt: "asc" },
          select: { requestId: true, eventTypeId: true, date: true, hour: true, propertyCode: true, createdAt: true },
        });
  const idSet = rowIds.length > 500 ? new Set(rowIds) : null;
  for (const r of fetchRows) {
    if (idSet && !idSet.has(r.requestId)) continue;
    const prev = map.get(r.requestId);
    map.set(r.requestId, {
      count: (prev?.count ?? 0) + 1,
      latest: {
        action: (r.eventTypeId.slice(CUST_LOG_PREFIX.length) || CUST_LOG_DEFAULT_ACTION) as CustLogAction,
        date: r.date,
        hour: r.hour,
        propertyCode: r.propertyCode,
        createdAt: r.createdAt.toISOString(),
      },
    });
  }
  return map;
}

/**
 * ثبت جدید ستون ثبت — همیشه محلی، همیشه موفق (صفر وابستگی به ARM/رله).
 * اگر تاریخ/ساعت نیامده باشد، لحظهٔ فعلی تهران جایگزین می‌شود.
 */
export async function createCustomerLogEntry(input: CreateCustomerLogInput, actorCode: string): Promise<CustLogEntry> {
  let date = input.date?.trim() || null;
  let hour = input.hour?.trim() || null;
  if (!date || !hour) {
    const now = new Date();
    const p = tehranParts(now);
    const pad = (n: number) => String(n).padStart(2, "0");
    if (!date) {
      // عین قرارداد ذخیرهٔ رویدادهای موجود: تاریخ میلادی-ISO ذخیره، نمایش جلالی
      date = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
    }
    if (!hour) {
      hour = `${pad(p.hh)}:${pad(p.mm)}`;
    }
  }
  const event = await createRequestEvent(
    {
      requestId: input.requestId,
      eventTypeId: `${CUST_LOG_PREFIX}${input.action}`,
      eventTypeName: input.action,
      flags: { needTime: true, needHour: true, needProperty: true },
      date,
      hour,
      propertyCode: input.propertyCode?.trim() || null,
      message: input.note?.trim() || null,
    },
    actorCode,
  );
  const entry = toEntry(event);
  // DIR-CUST-LOG-002/ب — ژورنال بقا: پس از درج موفق DB، همان ثبت در دو فایل
  // JSONL (کنار DB + قلعهٔ upload/.data) زنده می‌ماند — بهترین-تلاش و بی‌صدا.
  appendCustomerLogJournal(entry, actorCode);
  return entry;
}

/** کارت‌های اطلاعاتی درخواست برای دسته‌ای از شناسه‌ها (بهترین-تلاش) */
export async function customerLogRequestInfos(requestIds: string[]): Promise<CustLogRequestInfo[]> {
  if (requestIds.length === 0) return [];
  const recs = await db.requestRecord.findMany({
    where: { id: { in: requestIds } },
    select: { id: true, requestCode: true, customerName: true, customerMobile: true, priceFrom: true, priceTo: true },
  });
  return recs.map((r) => ({
    requestId: r.id,
    requestCode: r.requestCode,
    customerName: r.customerName,
    customerMobile: r.customerMobile,
    priceFrom: r.priceFrom,
    priceTo: r.priceTo,
  }));
}

/** وجود ردیف درخواست — مرز مخزن (P2-03): روت‌ها مستقیم db نمی‌پرسند */
export async function customerLogRequestExists(requestId: string): Promise<boolean> {
  const rec = await db.requestRecord.findUnique({ where: { id: requestId }, select: { id: true } });
  return rec !== null;
}

/** کارت‌های اطلاعاتی کدملک (از فهرست آگهی) — بهترین-تلاش؛ نبود رکورد خطا نیست */
export async function customerLogPropertyInfos(propertyCodes: string[]): Promise<Map<string, CustLogPropertyInfo>> {
  const map = new Map<string, CustLogPropertyInfo>();
  const codes = [...new Set(propertyCodes.map((c) => c.trim()).filter(Boolean))];
  if (codes.length === 0) return map;
  const recs = await db.propertyRecord.findMany({
    where: { propertyCode: { in: codes } },
    select: { propertyCode: true, ownerName: true, ownerMobile: true, price: true },
  });
  for (const r of recs) {
    map.set(r.propertyCode, {
      propertyCode: r.propertyCode,
      ownerName: r.ownerName,
      ownerMobile: r.ownerMobile,
      price: r.price,
      found: true,
    });
  }
  // کدهای وارده که رکورد ندارند — صادقانه «موجود نیست» اما ثبتشان پذیرفته شده
  for (const c of codes) {
    if (!map.has(c)) {
      map.set(c, { propertyCode: c, ownerName: null, ownerMobile: null, price: null, found: false });
    }
  }
  return map;
}
