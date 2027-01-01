/**
 * customer-follow/replay.ts — بازپخش خوددرمانِ ژورنال بقای موتور پیگیری (DIR-CUSTOMERS-TILE-001)
 * ------------------------------------------------------------------------------------------------
 * «مقاوم در برابر ریست» به این معناست: پس از هر ریست سرور، هر خط ژورنالِ غایب در DB
 * با همان شناسه/زمان اصلی دوباره درج می‌شود — ایدمپوتنت (صفر تکراری، صفر بازنویسیِ رکورد موجود).
 *
 * نقاط اجرا (دوگانه — هر شکستِ یکی، دیگری را پوشش می‌دهد):
 *   ۱. بوت سرور (instrumentation.register) — پیش از نخستین خواندن
 *   ۲. نخستین فراخوانی API در هر فرایند (ensureReplayedOnce — گارد تک‌نمونه)
 *
 * الگو عین ژورنال نسل قبل (DIR-CUST-LOG-002) با دو ترمیم ریشه‌ای:
 *   · ردیف‌ها به جدول‌های مستقل بدون FK می‌روند (نه RequestEventRecordِ cascade)
 *   · پوشش UNION رستاخیز (merge_union.py) هم‌زمان جداول را از لایه‌های DB پایدار برمی‌گرداند
 */

import { db } from "@/lib/db";
import { logEvent } from "@/lib/logger";
import { parseIntelligenceSnapshot } from "@/lib/customers/intelligence";
import {
  fortressJournalPath,
  primaryJournalPath,
  readJournalLines,
  validPrefix,
  verifyJournalChain,
} from "./journal";

export interface ReplayReport {
  linesRead: number;
  casesReplayed: number;
  actionsReplayed: number;
  /** اسنپ‌شات‌های هوشمندی که بازگردانده شدند (DIR-CRM-INTELLIGENCE-001 · قانون ۰۲) */
  snapshotsReplayed: number;
  chainOk: boolean;
  files: Array<{ path: string; lines: number; ok: boolean }>;
}

/** قفل تک‌نمونهٔ هم‌زمانی — بازپخش‌های هم‌زمان یک اجرا را به اشتراک می‌گذارند */
let replayInflight: Promise<ReplayReport> | null = null;

/** اجرای بازپخش فقط یک‌بار در هر فرایند (فراخوانی‌های بعدی همان نتیجه را می‌گیرند) */
export function ensureReplayedOnce(): Promise<ReplayReport> {
  if (!replayInflight) {
    replayInflight = runReplay().catch((err) => {
      // شکست بازپخش نباید API را بکشد — لایه‌های دیگر (DB/UNION) محافظ‌اند؛ فرایند بعدی دوباره می‌کوشد
      replayInflight = null;
      logEvent({
        level: "warn",
        category: "system",
        operation: "customer-follow-replay",
        status: "fail",
        errorCode: "REPLAY_ERROR",
        detail: { error: String(err) },
      });
      return { linesRead: 0, casesReplayed: 0, actionsReplayed: 0, snapshotsReplayed: 0, chainOk: false, files: [] } satisfies ReplayReport;
    });
  }
  return replayInflight;
}

/** بازپخش کامل — خواندن هر دو مقصد ژورنال + درج ردیف‌های غایب در DB */
export async function runReplay(): Promise<ReplayReport> {
  const paths = [primaryJournalPath(), fortressJournalPath()];
  const files: ReplayReport["files"] = [];
  // آماده‌سازی: خطوط معتبرِ هر مقصد — دنبالهٔ سالمِ زنجیره (خطوط پس از شکست رد)
  const caseByMobile = new Map<
    string,
    { id: string; payload: Record<string, unknown>; at: string; actorCode: string }
  >();
  const actions = new Map<string, { payload: Record<string, unknown> }>();
  // اسنپ‌شات‌های هوشمندی — آخرین اسنپ‌شات هر موبایل برنده است (زنجیرهٔ زمانی computedAt)
  const snapshots = new Map<string, { payload: Record<string, unknown>; computedAt: string }>();
  let chainOk = true;
  let linesRead = 0;

  for (const path of paths) {
    const lines = readJournalLines(path);
    const prefix = validPrefix(lines);
    const v = verifyJournalChain(lines);
    chainOk = chainOk && v.ok;
    files.push({ path, lines: prefix.length, ok: v.ok });
    linesRead += prefix.length;
    for (const l of prefix) {
      if (l.type === "case") {
        const mobile = String(l.payload.mobile ?? "");
        if (!mobile) continue;
        const prev = caseByMobile.get(mobile);
        // آخرین وضعیت پرونده برنده است (زنجیرهٔ زمانی 'at')
        if (!prev || new Date(l.at).getTime() >= new Date(prev.at).getTime()) {
          caseByMobile.set(mobile, { id: l.id, payload: l.payload, at: l.at, actorCode: l.actorCode });
        }
      } else if (l.type === "action") {
        actions.set(l.id, { payload: l.payload });
      } else {
        // intelligence_snapshot — آخرین اسنپ‌شات هر موبایل برنده است (DIR-CRM-INTELLIGENCE-001)
        const mobile = String(l.payload.mobile ?? "");
        const computedAt = String(l.payload.computedAt ?? l.at ?? "");
        if (mobile) {
          const prev = snapshots.get(mobile);
          if (!prev || new Date(computedAt).getTime() >= new Date(prev.computedAt).getTime()) {
            snapshots.set(mobile, { payload: l.payload, computedAt });
          }
        }
      }
    }
  }

  // ── درج پرونده‌های غایب/کهنه‌تر — ایدمپوتنت بر پایهٔ mobile ──
  let casesReplayed = 0;
  for (const [mobile, c] of caseByMobile) {
    try {
      const existing = await db.customerCaseRecord.findUnique({ where: { mobile } });
      const incomingAt = new Date(c.at);
      if (!existing) {
        await db.customerCaseRecord.create({
          data: {
            id: c.id,
            mobile,
            name: (c.payload.name as string | null) ?? null,
            status: (c.payload.status as string) ?? "active",
            sourceRequestId: (c.payload.sourceRequestId as string | null) ?? null,
            linkedRequestIds: (c.payload.linkedRequestIds as string | null) ?? null,
            priceLabel: (c.payload.priceLabel as string | null) ?? null,
            regionLabel: (c.payload.regionLabel as string | null) ?? null,
            creatorCode: c.payload.creatorCode ? String(c.payload.creatorCode) : c.actorCode,
            createdAt: incomingAt,
            updatedAt: incomingAt,
          },
        });
        casesReplayed += 1;
      } else if (incomingAt.getTime() > existing.updatedAt.getTime()) {
        // ژورنال تازه‌تر از DB است (ریست به پشتیبان کهنه برگشته) — بازگردانی وضعیت
        // + اسنپ‌شات قیمت/منطقه (رابعاً شورا — ژورنال تنها مرجع پس از ریست)
        await db.customerCaseRecord.update({
          where: { mobile },
          data: {
            name: (c.payload.name as string | null) ?? existing.name,
            status: (c.payload.status as string) ?? existing.status,
            linkedRequestIds: (c.payload.linkedRequestIds as string | null) ?? existing.linkedRequestIds,
            priceLabel: (c.payload.priceLabel as string | null) ?? existing.priceLabel,
            regionLabel: (c.payload.regionLabel as string | null) ?? existing.regionLabel,
            updatedAt: incomingAt,
          },
        });
        casesReplayed += 1;
      }
    } catch {
      // ردیف بعدی — یک رکورد خراب کل بازپخش را نمی‌شکند (قانون ۱۸)
    }
  }

  // ── درج اقدام‌های غایب — ایدمپوتنت بر پایهٔ id ──
  let actionsReplayed = 0;
  const missing: Array<Record<string, unknown>> = [];
  if (actions.size > 0) {
    const ids = [...actions.keys()];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const found = await db.customerActionRecord.findMany({ where: { id: { in: chunk } }, select: { id: true } });
      const foundSet = new Set(found.map((f) => f.id));
      for (const id of chunk) {
        if (!foundSet.has(id)) missing.push(actions.get(id)!.payload);
      }
    }
  }
  for (const p of missing) {
    try {
      await db.customerActionRecord.create({
        data: {
          id: String(p.id),
          caseMobile: String(p.caseMobile),
          kind: String(p.kind),
          result: (p.result as string | null) ?? null,
          propertyCode: (p.propertyCode as string | null) ?? null,
          note: (p.note as string | null) ?? null,
          followUpAt: p.followUpAt ? new Date(String(p.followUpAt)) : null,
          followUpType: (p.followUpType as string | null) ?? null,
          requestId: (p.requestId as string | null) ?? null,
          actorCode: String(p.actorCode),
          createdAt: new Date(String(p.createdAt)),
        },
      });
      actionsReplayed += 1;
    } catch {
      // id تکراری (رقابت هم‌زمان) یا ردیف ناقص — رد
    }
  }

  // ── بازگردانی اسنپ‌شات‌های هوشمندی — آخرینِ هر پرونده در derivedIntelligence می‌نشیند ──
  // (قانون ۰۲: پس از ریست، همان امتیاز/درصد/خلاصه بازمی‌گردد — فیلد افزایشی، بدون
  // تغییر ردیف‌های اصلی؛ ایدمپوتنت: اسنپ‌شات کهنه‌تر از مقدار موجود هرگز بازنویسی نمی‌کند)
  let snapshotsReplayed = 0;
  for (const [mobile, snap] of snapshots) {
    try {
      const existing = await db.customerCaseRecord.findUnique({ where: { mobile } });
      if (!existing) continue; // پروندهٔ خودش (خط case) هنوز نیامده/حذف‌شده — نادیده
      const stored = parseIntelligenceSnapshot(existing.derivedIntelligence);
      if (stored && new Date(stored.computedAt).getTime() >= new Date(snap.computedAt).getTime()) {
        continue; // مقدار موجود تازه‌تر است — بازنویسی ممنوع (حذف‌ناپذیری)
      }
      await db.customerCaseRecord.update({
        where: { mobile },
        data: { derivedIntelligence: JSON.stringify(snap.payload) },
      });
      snapshotsReplayed += 1;
    } catch {
      // ردیف بعدی — قانون ۱۸: یک رکورد خراب کل بازپخش را نمی‌شکند
    }
  }

  const report: ReplayReport = { linesRead, casesReplayed, actionsReplayed, snapshotsReplayed, chainOk, files };
  if (casesReplayed > 0 || actionsReplayed > 0) {
    logEvent({
      category: "system",
      operation: "customer-follow-replay",
      status: "ok",
      detail: {
        note: "بازپخش ژورنال بقای پیگیری مشتریان — ردیف‌های غایب در DB بازگردانده شدند",
        casesReplayed,
        actionsReplayed,
        snapshotsReplayed,
        linesRead,
        chainOk,
      },
    });
  }
  return report;
}
