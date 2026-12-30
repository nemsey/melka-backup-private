/**
 * customer-follow/store.ts — مسیر نوشتن/خواندن موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001)
 * ------------------------------------------------------------------------------------------------
 * نوشتن = «ژورنال-اول» (نکتهٔ بسیار مهم ۲ — دستور مالک):
 *   ۱. ساخت رکوردها در حافظه  ۲. درج پایدار در ژورنال (fsync — پیش از پاسخ به کاربر)
 *   ۳. نوشتن DB (تراکنش)  ۴. بازگشت {ok, durable}
 * هر شکستِ ریست، توسط بازپخش ژورنال (بوت + نخستین خواندن) خوددرمان می‌شود.
 *
 * خواندن = خلاصهٔ یک‌نگاه: پرونده‌ها + KPI زنده + سطل‌های امروز/معوق/پیش‌رو.
 *
 * حذف‌ناپذیری: هیچ تابعی در این ماژول رکوردی را حذف/بازنویسی نمی‌کند —
 * اصلاح = اقدام تازه (فقط-افزوده). صفر DELETE · صفر cascade.
 */

import { db } from "@/lib/db";
import { MelkApiError } from "@/lib/melk-api/types";
import { faAmountFull } from "@/lib/format";
import {
  bucketOf,
  deriveCaseStatus,
  latestFollowUp,
  ruleForAction,
  sortTimeline,
  daysFromNow,
} from "./engine";
import { appendJournalLines, type CustomerFollowJournalLine } from "./journal";
import {
  buildIntelligenceSnapshot,
  computeConversionProbability,
  computeOneLineSummary,
  computePriorityScore,
  computeSilenceRisk,
  type IntelligenceAction,
  type IntelligenceCustomer,
  type IntelligenceRequest,
  type IntelligenceSnapshot,
} from "@/lib/customers/intelligence";
import {
  findBestMatches,
  RELATED_LISTING_CEILING_BAND,
  RELATED_LISTING_MAX_AGE_DAYS,
  resolveCustomerMeterage,
} from "@/lib/customers/match-engine";
import type {
  CaseStatus,
  CaseView,
  FollowActionResult,
  CustomerFollowKpis,
  CustomerFollowSummary,
  FollowActionKind,
  FollowUpType,
  RelatedListingView,
  TimelineItemView,
} from "./types";
import { FOLLOW_TYPE_FA } from "./types";

// ===================== کمکی‌ها =====================

/** نرمال‌سازی موبایل — ۱۱ رقم با ۰۹ (عین الگوی ثبت آرم) */
export function normalizeMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("98") && digits.length === 12) return `0${digits.slice(2)}`;
  if (digits.startsWith("9") && digits.length === 10) return `0${digits}`;
  return digits;
}

function parseLinkedIds(json: string | null): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** ظرف خط زمانی هر پرونده در پاسخ GET (آخرین اقدام‌ها — خط زمانی کامل در DB) */
const TIMELINE_CAP = 30;

// ===================== اسنپ‌شات درخواست M2 (شورا · گام سوم · رابعاً) =====================

/**
 * برچسب بازهٔ قیمت متقاضی — عین قالب ستون «قیمت» فهرست درخواست M2
 * (گام اول بند ۲ — ۲۰۲۶-۱۲-۳۰): «از X تا Y» با ارقام فارسی و کاما — «تومان» حذف شد
 * (نمایش دوخطی در جدول؛ واژهٔ تومان فقط در tooltip). هنگام ثبت مشتری اسنپ‌شات
 * می‌شود تا جدول پرونده‌ها بدون کوئری دوم، قیمتِ درخواستِ مشتری را نشان دهد.
 */
export function priceLabelFromRequest(req: {
  priceFrom: number | null;
  priceTo: number | null;
}): string | null {
  if (req.priceFrom == null && req.priceTo == null) return null;
  const from = req.priceFrom != null ? faAmountFull(req.priceFrom, "") : null;
  const to = req.priceTo != null ? faAmountFull(req.priceTo, "") : null;
  if (from && to) return `از ${from} تا ${to}`;
  if (from) return `از ${from}`;
  return `تا ${to}`;
}

/** نام مناطق درخواستی — اسنپ‌شات از areaNamesJson خود ردیف M2 هنگام ثبت مشتری */
export function regionLabelFromRequest(req: { areaNamesJson: string | null }): string | null {
  if (!req.areaNamesJson) return null;
  try {
    const v = JSON.parse(req.areaNamesJson) as unknown;
    if (!Array.isArray(v)) return null;
    const names = v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
    return names.length > 0 ? names.join("، ") : null;
  } catch {
    return null;
  }
}

function toTimelineItem(a: {
  id: string;
  kind: string;
  result: string | null;
  propertyCode: string | null;
  note: string | null;
  followUpAt: Date | null;
  followUpType: string | null;
  actorCode: string;
  createdAt: Date;
}): TimelineItemView {
  return {
    id: a.id,
    kind: a.kind as FollowActionKind,
    result: (a.result as FollowActionResult | null) ?? null,
    propertyCode: a.propertyCode,
    note: a.note,
    followUpAt: a.followUpAt ? a.followUpAt.toISOString() : null,
    followUpType: (a.followUpType as FollowUpType | null) ?? null,
    createdAt: a.createdAt.toISOString(),
    actorCode: a.actorCode,
  };
}

// ===================== هوشمندی مشتق (DIR-CRM-INTELLIGENCE-001 · قانون ۰۱/۰۲) =====================

/** نمای کمینهٔ اقدام برای ماژول هوشمندی خالص */
function toIntelActions(items: TimelineItemView[]): IntelligenceAction[] {
  return items.map((t) => ({ kind: t.kind, result: t.result, createdAt: t.createdAt }));
}

/** ساخت اسنپ‌شات هوشمندی از ردیف‌های خام — journal_first (قانون ۰۲) */
function snapshotFor(
  c: { mobile: string; name: string | null; status: string; followUpAt: Date | string | null; createdAt: Date | string },
  actions: IntelligenceAction[],
  req: IntelligenceRequest | null,
  now: Date,
): IntelligenceSnapshot {
  const customer: IntelligenceCustomer = {
    mobile: c.mobile,
    name: c.name,
    status: (c.status as CaseStatus) ?? "active",
    followUpAt: c.followUpAt ? new Date(c.followUpAt as Date | string).toISOString() : null,
    createdAt: new Date(c.createdAt).toISOString(),
  };
  return buildIntelligenceSnapshot(customer, actions, req, now);
}

/** خط ژورنال اسنپ‌شات هوشمندی — kind: intelligence_snapshot (قانون ۰۲) */
function journalSnapshotLine(
  snap: IntelligenceSnapshot,
  actorCode: string,
): Omit<CustomerFollowJournalLine, "hash" | "prevHash"> {
  return {
    v: 1,
    id: `intel-${snap.mobile}-${snap.computedAt}`,
    type: "intelligence_snapshot",
    payload: snap as unknown as Record<string, unknown>,
    at: snap.computedAt,
    actorCode,
  };
}

/** پارس ایمن آرایهٔ JSON نام‌ها — الگوی مشترک areaNamesJson/lineNamesJson */
function parseNamesJson(json: string | null): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
  } catch {
    return [];
  }
}

// ===================== نوشتن — ثبت مشتری از فهرست درخواست M2 =====================

export interface RegisterResult {
  ok: boolean;
  created: boolean;
  mobile: string;
  name: string | null;
  followUpAt: string | null;
}

/**
 * «ثبت مشتری» از ستون ثبت فهرست درخواست M2 — اولین پروسهٔ اقدام (نکتهٔ بسیار مهم ۱):
 * یک‌ضربه و بدون تایپ — نام/موبایل از خود ردیف درخواست؛ با ثبت، مشتری در کاشی
 * مشتریان ایجاد می‌شود + پیگیری اولیه (تماس آشنایی، فردا) از قاعدهٔ موتور.
 * ایدمپوتنت: پروندهٔ موجود فقط درخواست تازه را لینک می‌کند.
 */
export async function registerCustomerFromRequest(
  requestId: string,
  actorCode: string,
): Promise<RegisterResult> {
  const req = await db.requestRecord.findUnique({ where: { id: requestId } });
  if (!req) throw new MelkApiError("NOT_FOUND", "درخواست یافت نشد.", 404, false);
  const mobile = req.customerMobile ? normalizeMobile(req.customerMobile) : "";
  if (mobile.length < 10) {
    throw new MelkApiError(
      "UNKNOWN",
      "این ردیف موبایل متقاضی ندارد — ابتدا «اطلاعات متقاضی» درخواست را تکمیل کنید تا ثبت مشتری ممکن شود.",
      400,
      false,
    );
  }

  const existing = await db.customerCaseRecord.findUnique({ where: { mobile } });
  const linked = new Set(parseLinkedIds(existing?.linkedRequestIds ?? null));
  const linkedChanged = !linked.has(requestId);
  linked.add(requestId);

  if (!existing) {
    // ── پروندهٔ تازه + اقدام «ثبت مشتری» + پیگیری اولیه (تماس آشنایی — فردا) ──
    // اسنپ‌شات قیمت/منطقه از خود ردیف درخواست (شورا · گام سوم · رابعاً):
    // اطلاعات جدول پرونده‌ها از فهرست درخواست تکمیل می‌شود و در ژورنال بقا
    // همین مقادیر ثبت می‌شوند تا پس از ریست نیز عیناً بازگردند.
    const priceLabel = priceLabelFromRequest(req);
    const regionLabel = regionLabelFromRequest(req);
    const now = new Date();
    const caseId = makeId();
    const actionId = makeId();
    const rule = ruleForAction("register", null)!; // {call, 1d}
    const followUpAt = daysFromNow(rule.days, now);
    const caseRow = {
      id: caseId,
      mobile,
      name: req.customerName ?? null,
      status: "active" as CaseStatus,
      sourceRequestId: requestId,
      linkedRequestIds: JSON.stringify([...linked]),
      priceLabel,
      regionLabel,
      creatorCode: actorCode,
      createdAt: now.toISOString(),
    };
    const actionRow = {
      id: actionId,
      caseMobile: mobile,
      kind: "register",
      result: null,
      propertyCode: null,
      note: null,
      followUpAt: followUpAt.toISOString(),
      followUpType: rule.type,
      requestId,
      actorCode,
      createdAt: now.toISOString(),
    };
    // هوشمندی مشتق — همان لحظهٔ ثبت، با ژورنال-اول (قانون ۰۲ · دستور ۰ بند ۳)
    const snapshot = snapshotFor(
      { mobile, name: caseRow.name, status: "active", followUpAt, createdAt: now },
      [{ kind: "register", result: null, createdAt: now.toISOString() }],
      {
        priceFrom: req.priceFrom ?? null,
        priceTo: req.priceTo ?? null,
        areaNames: regionLabel ? regionLabel.split("، ") : [],
        tradeTypeName: req.tradeTypeName ?? null,
      },
      now,
    );
    // ژورنال-اول (fsync) → سپس DB — اسنپ‌شات هوشمندی هم در زنجیره ثبت می‌شود
    appendJournalLines([
      journalBase("case", caseRow, caseRow.creatorCode),
      journalBase("action", actionRow, actorCode),
      journalSnapshotLine(snapshot, actorCode),
    ]);
    await db.$transaction([
      db.customerCaseRecord.create({
        data: { ...caseRow, derivedIntelligence: JSON.stringify(snapshot), createdAt: now, updatedAt: now },
      }),
      db.customerActionRecord.create({
        data: {
          id: actionId,
          caseMobile: mobile,
          kind: "register",
          followUpAt,
          followUpType: rule.type,
          requestId,
          actorCode,
          createdAt: now,
        },
      }),
    ]);
    return { ok: true, created: true, mobile, name: caseRow.name, followUpAt: followUpAt.toISOString() };
  }

  // ── پروندهٔ موجود — فقط پیوند درخواست تازه (ایدمپوتنت · تاریخچه دست‌نخورده) ──
  // اسنپ‌شات قیمت/منطقه فقط در صورت خالی‌بودن پُر می‌شود (backfill — مقدار نخستین
  // درخواست‌ها پایدار می‌ماند؛ هرگز بازنویسی نمی‌شود)
  const priceLabel = existing.priceLabel ?? priceLabelFromRequest(req);
  const regionLabel = existing.regionLabel ?? regionLabelFromRequest(req);
  if (linkedChanged || priceLabel !== existing.priceLabel || regionLabel !== existing.regionLabel) {
    const at = new Date();
    const payload = {
      id: existing.id,
      mobile,
      name: existing.name,
      status: existing.status,
      sourceRequestId: existing.sourceRequestId,
      linkedRequestIds: JSON.stringify([...linked]),
      priceLabel,
      regionLabel,
      creatorCode: existing.creatorCode,
      createdAt: existing.createdAt.toISOString(),
    };
    appendJournalLines([journalBase("case", payload, existing.creatorCode)]);
    await db.customerCaseRecord.update({
      where: { mobile },
      data: { linkedRequestIds: payload.linkedRequestIds, priceLabel, regionLabel, updatedAt: at },
    });
  }
  return { ok: true, created: false, mobile, name: existing.name, followUpAt: null };
}

// ===================== نوشتن — ثبت اقدام/نتیجه (دیالوگ بدون-تایپ) =====================

export interface FollowActionInput {
  caseMobile: string;
  kind: FollowActionKind;
  result?: FollowActionResult | null;
  propertyCode?: string | null;
  note?: string | null;
  /** پیگیری صریح (ISO) — بر قاعدهٔ خودکار اولویت دارد */
  followUpAt?: string | null;
  /** انتخاب سریع پیگیری: امروز/فردا/۳روز/۷روز — بر قاعدهٔ خودکار اولویت دارد */
  followUpDays?: number | null;
  followUpType?: FollowUpType | null;
  requestId?: string | null;
}

export interface FollowActionResult2 {
  ok: boolean;
  mobile: string;
  status: CaseStatus;
  followUpAt: string | null;
  nextLabel: string | null;
}

/** ثبت اقدام + نتیجه + پیگیری بعدی — قلب موتور پیگیری (هر نتیجه یک اقدام بعدی تولید می‌کند) */
export async function logFollowAction(input: FollowActionInput, actorCode: string): Promise<FollowActionResult2> {
  const mobile = normalizeMobile(input.caseMobile);
  const caseRow = await db.customerCaseRecord.findUnique({ where: { mobile } });
  if (!caseRow) {
    throw new MelkApiError(
      "NOT_FOUND",
      "پروندهٔ این مشتری یافت نشد — ابتدا از ستون «ثبت» در فهرست درخواست، مشتری را ثبت کنید.",
      404,
      false,
    );
  }

  const now = new Date();
  const actionId = makeId();
  // پیگیری بعدی: صریح > انتخاب سریع > قاعدهٔ خودکار > بسته
  let followUpAt: Date | null = null;
  let followUpType: FollowUpType | null = null;
  let nextLabel: string | null = null;
  if (input.followUpAt) {
    followUpAt = new Date(input.followUpAt);
    followUpType = input.followUpType ?? "call";
    nextLabel = FOLLOW_TYPE_FA[followUpType];
  } else if (typeof input.followUpDays === "number") {
    followUpAt = daysFromNow(input.followUpDays, now);
    followUpType = input.followUpType ?? "call";
    nextLabel = FOLLOW_TYPE_FA[followUpType];
  } else {
    const rule = ruleForAction(input.kind, input.result ?? null);
    if (rule) {
      followUpAt = daysFromNow(rule.days, now);
      followUpType = rule.type;
      nextLabel = rule.nextLabel;
    }
  }

  const actionPayload = {
    id: actionId,
    caseMobile: mobile,
    kind: input.kind,
    result: input.result ?? null,
    propertyCode: input.propertyCode?.trim() || null,
    note: input.note?.trim() || null,
    followUpAt: followUpAt ? followUpAt.toISOString() : null,
    followUpType,
    requestId: input.requestId ?? null,
    actorCode,
    createdAt: now.toISOString(),
  };

  // وضعیت پرونده — مشتق از نتیجه (اقدام بدون نتیجه وضعیت را عوض نمی‌کند)
  const derived = deriveCaseStatus(input.kind, input.result ?? null);
  const newStatus = (derived ?? caseRow.status) as CaseStatus;

  // هوشمندی مشتق — با تاریخچهٔ کامل + همین اقدامِ تازه (قانون ۰۲ · journal_first)
  const existingActions = await db.customerActionRecord.findMany({
    where: { caseMobile: mobile },
    orderBy: { createdAt: "asc" },
  });
  const intelActions: IntelligenceAction[] = existingActions.map((a) => ({
    kind: a.kind as FollowActionKind,
    result: (a.result as FollowActionResult | null) ?? null,
    createdAt: a.createdAt.toISOString(),
  }));
  intelActions.push({ kind: input.kind, result: input.result ?? null, createdAt: now.toISOString() });
  const srcReq = caseRow.sourceRequestId
    ? await db.requestRecord.findUnique({ where: { id: caseRow.sourceRequestId } })
    : null;
  const snapshot = snapshotFor(
    { mobile, name: caseRow.name, status: newStatus, followUpAt: followUpAt ?? caseRow.updatedAt, createdAt: caseRow.createdAt },
    intelActions,
    srcReq
      ? {
          priceFrom: srcReq.priceFrom ?? null,
          priceTo: srcReq.priceTo ?? null,
          areaNames: regionLabelFromRequest({ areaNamesJson: srcReq.areaNamesJson })?.split("، ") ?? [],
          tradeTypeName: srcReq.tradeTypeName ?? null,
        }
      : null,
    now,
  );

  // ژورنال-اول: اقدام + آخرین وضعیت پرونده + اسنپ‌شات هوشمندی (به‌همراه اسنپ‌شات قیمت/منطقه — رابعاً)
  const casePayload = {
    id: caseRow.id,
    mobile,
    name: caseRow.name,
    status: newStatus,
    sourceRequestId: caseRow.sourceRequestId,
    linkedRequestIds: caseRow.linkedRequestIds,
    priceLabel: caseRow.priceLabel,
    regionLabel: caseRow.regionLabel,
    creatorCode: caseRow.creatorCode,
    createdAt: caseRow.createdAt.toISOString(),
  };
  appendJournalLines([
    journalBase("action", actionPayload, actorCode),
    journalBase("case", casePayload, caseRow.creatorCode),
    journalSnapshotLine(snapshot, actorCode),
  ]);

  await db.$transaction([
    db.customerActionRecord.create({
      data: {
        id: actionId,
        caseMobile: mobile,
        kind: input.kind,
        result: input.result ?? null,
        propertyCode: actionPayload.propertyCode,
        note: actionPayload.note,
        followUpAt,
        followUpType,
        requestId: input.requestId ?? null,
        actorCode,
        createdAt: now,
      },
    }),
    db.customerCaseRecord.update({
      where: { mobile },
      data: { status: newStatus, derivedIntelligence: JSON.stringify(snapshot), updatedAt: now },
    }),
  ]);

  return { ok: true, mobile, status: newStatus, followUpAt: followUpAt ? followUpAt.toISOString() : null, nextLabel };
}

// ===================== خواندن — خلاصهٔ یک‌نگاه =====================

export interface FollowScope {
  isOwner: boolean;
  personnelCode: string;
}

/** خلاصهٔ کامل کاشی مشتریان — پرونده‌ها + KPI + سطل‌های امروز (نمای یک‌نگاه) */
export async function buildSummary(scope: FollowScope): Promise<CustomerFollowSummary> {
  const cases = await db.customerCaseRecord.findMany({
    where: scope.isOwner ? undefined : { creatorCode: scope.personnelCode },
    orderBy: { updatedAt: "desc" },
  });
  const mobiles = cases.map((c) => c.mobile);
  const actions =
    mobiles.length === 0
      ? []
      : await db.customerActionRecord.findMany({
          where: { caseMobile: { in: mobiles } },
          orderBy: { createdAt: "asc" },
        });

  const byMobile = new Map<string, TimelineItemView[]>();
  const countByMobile = new Map<string, number>();
  for (const a of actions) {
    const list = byMobile.get(a.caseMobile) ?? [];
    list.push(toTimelineItem(a));
    byMobile.set(a.caseMobile, list);
    countByMobile.set(a.caseMobile, (countByMobile.get(a.caseMobile) ?? 0) + 1);
  }

  // ── هوشمندی مشتق (DIR-CRM-INTELLIGENCE-001): درخواست‌های مبدأ — بودجه/منطقه/نوع معامله ──
  const sourceIds = [
    ...new Set(cases.map((c) => c.sourceRequestId).filter((x): x is string => typeof x === "string" && x.length > 0)),
  ];
  const reqRows =
    sourceIds.length === 0 ? [] : await db.requestRecord.findMany({ where: { id: { in: sourceIds } } });
  const reqById = new Map(reqRows.map((r) => [r.id, r]));

  const now = new Date();
  const views: CaseView[] = [];
  for (const c of cases) {
    const timeline = sortTimeline(byMobile.get(c.mobile) ?? []);
    // آخرین اقدامِ معنادار (جابه‌جایی/احیا در «آخرین خدمت» نمی‌آید — نویز است)
    const substantive = [...timeline].reverse().find(
      (t) => t.kind === "offer" || t.kind === "visit" || t.kind === "call" || t.kind === "sms" || t.kind === "register" || t.kind === "negotiation",
    );
    const last = substantive ?? timeline[timeline.length - 1] ?? null;
    const follow = latestFollowUp(timeline);
    // برچسب اقدام بعدی از قاعدهٔ مالکِ همین پیگیری
    let nextLabel: string | null = null;
    if (follow) {
      const owner = [...timeline].reverse().find((t) => t.followUpAt === follow.at);
      if (owner) {
        if (owner.kind === "reschedule" && owner.followUpType) nextLabel = FOLLOW_TYPE_FA[owner.followUpType];
        else nextLabel = ruleForAction(owner.kind, owner.result)?.nextLabel ?? FOLLOW_TYPE_FA[follow.type ?? "call"];
      } else {
        nextLabel = FOLLOW_TYPE_FA[follow.type ?? "call"];
      }
    }

    // هوشمندی مشتق — محاسبهٔ شفاف با دلایل قابل نمایش (قوانین ۰۳/۰۶)
    const src = c.sourceRequestId ? reqById.get(c.sourceRequestId) ?? null : null;
    const intelReq: IntelligenceRequest | null = src
      ? {
          priceFrom: src.priceFrom ?? null,
          priceTo: src.priceTo ?? null,
          areaNames: regionLabelFromRequest({ areaNamesJson: src.areaNamesJson })?.split("، ") ?? [],
          tradeTypeName: src.tradeTypeName ?? null,
        }
      : null;
    const intelCustomer: IntelligenceCustomer = {
      mobile: c.mobile,
      name: c.name,
      status: c.status as CaseStatus,
      followUpAt: follow?.at ?? null,
      createdAt: c.createdAt.toISOString(),
    };
    const intelActions = toIntelActions(timeline);
    const p = computePriorityScore(intelCustomer, intelActions, intelReq, now);
    const conv = computeConversionProbability(intelCustomer, intelActions, intelReq, now);
    const silence = computeSilenceRisk(intelActions, now);
    const summary = computeOneLineSummary(intelCustomer, intelActions, now);
    const intelligence: CaseView["intelligence"] = {
      priority: { score: p.score, level: p.level, reasons: p.reasons },
      conversion: { percent: conv.percent, level: conv.level, reasons: conv.reasons },
      silence: { days: silence.days, level: silence.level },
      summary,
    };

    // ملک‌های مرتبط — موتور «شاهکار تطبیق» (DIR-MATCH-MASTERPIECE-001 · ۲۰۲۶-۱۲-۳۰):
    //   لایهٔ ۱ · شرایط ورود چهاربند گام اول (عیناً محفوظ): همهٔ دپارتمان‌ها · شش‌ماهه ·
    //   سقف بودجه ±۵٪ + تلاقی منطقه + هم‌خوانی نوع معامله — پیش‌فیلتر SQL همان پنجره است.
    //   لایهٔ ۲ · کارت امتیاز ۹ بُعدی چندوجهی (۰ تا ۱۰۰) + تعدیل وزن هوشمند
    //   (فوریت درخواست → تازگی ×۱٫۵ · بودجهٔ تنگ → قیمت ×۱٫۲۵) + پوشش سیگنال —
    //   کلیک روی «درصد تطبیق» در UI کاشی، کارت کامل را با دلایل و شرایط نشان می‌دهد.
    let relatedListings: RelatedListingView[] = [];
    const regionNames = (c.regionLabel ?? "").split("، ").map((s) => s.trim()).filter(Boolean);
    const ceiling = intelReq?.priceTo ?? intelReq?.priceFrom ?? null;
    if (src && regionNames.length > 0 && ceiling != null && ceiling > 0) {
      const sixMonthsAgo = new Date(now.getTime() - RELATED_LISTING_MAX_AGE_DAYS * 24 * 3600 * 1000);
      const rows = await db.propertyRecord.findMany({
        where: {
          areaName: { in: regionNames },
          price: { gte: ceiling * (1 - RELATED_LISTING_CEILING_BAND), lte: ceiling * (1 + RELATED_LISTING_CEILING_BAND) },
          createdAt: { gte: sixMonthsAgo },
        },
        select: {
          id: true,
          propertyCode: true,
          areaName: true,
          price: true,
          tradeTypeName: true,
          propertyTypeName: true,
          tenantId: true,
          createdAt: true,
          meterage: true,
          rooms: true,
          floor: true,
          buildYear: true,
          lineName: true,
          title: true,
        },
        take: 120,
      });
      // متراژ درخواست — اولویت دادهٔ ساختاری (spaceFrom/To ← inputsJson ← عنوان)
      const meterage = resolveCustomerMeterage({
        spaceFrom: src.spaceFrom ?? null,
        spaceTo: src.spaceTo ?? null,
        inputsJson: src.inputsJson ?? null,
        title: src.title ?? null,
      });
      relatedListings = findBestMatches(
        {
          regionNames,
          lineNames: parseNamesJson(src.lineNamesJson ?? null),
          budgetFrom: src.priceFrom ?? null,
          budgetTo: src.priceTo ?? null,
          tradeTypeName: src.tradeTypeName ?? null,
          wantedPropertyTypeName: src.propertyTypeName ?? null,
          title: src.title ?? null,
          meterageFrom: meterage.meterageFrom,
          meterageTo: meterage.meterageTo,
          roomsFrom: src.roomsFrom ?? null,
          roomsTo: src.roomsTo ?? null,
          floorFrom: src.floorFrom ?? null,
          floorTo: src.floorTo ?? null,
          buildYearFrom: src.buildYearFrom ?? null,
          buildYearTo: src.buildYearTo ?? null,
          urgent: src.urgent ?? null,
        },
        rows.map((r) => ({
          id: r.id,
          propertyCode: r.propertyCode,
          areaName: r.areaName,
          lineName: r.lineName ?? null,
          price: r.price,
          tradeTypeName: r.tradeTypeName,
          propertyTypeName: r.propertyTypeName ?? null,
          title: r.title ?? null,
          meterage: r.meterage ?? null,
          rooms: r.rooms ?? null,
          floor: r.floor ?? null,
          buildYear: r.buildYear ?? null,
          tenantId: r.tenantId,
          createdAt: r.createdAt ? r.createdAt.toISOString() : null,
        })),
        3,
        { now },
      );
    }

    views.push({
      mobile: c.mobile,
      name: c.name,
      status: c.status as CaseStatus,
      priceLabel: c.priceLabel,
      regionLabel: c.regionLabel,
      lastKind: last?.kind ?? null,
      lastResult: last?.result ?? null,
      lastActionAt: last?.createdAt ?? null,
      followUpAt: follow?.at ?? null,
      followUpType: follow?.type ?? null,
      nextLabel,
      actionCount: countByMobile.get(c.mobile) ?? 0,
      requestCount: parseLinkedIds(c.linkedRequestIds).length,
      createdAt: c.createdAt.toISOString(),
      timeline: timeline.slice(-TIMELINE_CAP),
      intelligence,
      relatedListings,
    });
  }

  const kpis: CustomerFollowKpis = {
    total: views.length,
    overdue: views.filter((v) => bucketOf(v.followUpAt, now) === "overdue").length,
    today: views.filter((v) => bucketOf(v.followUpAt, now) === "today").length,
    upcoming: views.filter((v) => bucketOf(v.followUpAt, now) === "upcoming").length,
    conditional: views.filter((v) => v.status === "conditional").length,
    active: views.filter((v) => v.status === "active" || v.status === "waiting").length,
    lost: views.filter((v) => v.status === "lost").length,
    converted: views.filter((v) => v.status === "converted").length,
  };
  const buckets = {
    overdue: views.filter((v) => bucketOf(v.followUpAt, now) === "overdue"),
    today: views.filter((v) => bucketOf(v.followUpAt, now) === "today"),
    upcoming: views.filter((v) => bucketOf(v.followUpAt, now) === "upcoming"),
  };

  return { ok: true, cases: views, kpis, buckets, registeredMobiles: mobiles };
}

// ===================== ابزار داخلی =====================

function journalBase(
  type: "case" | "action",
  payload: Record<string, unknown>,
  actorCode: string,
): Omit<CustomerFollowJournalLine, "hash" | "prevHash"> {
  return {
    v: 1,
    id: String(payload.id),
    type,
    payload,
    at: String(payload.createdAt ?? payload.updatedAt ?? new Date().toISOString()),
    actorCode,
  };
}

/** شناسهٔ رکورد — cuid-گونه (زمان‌مرتب · بدون وابستگی بیرونی) */
function makeId(): string {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `c${t}${r}`;
}
