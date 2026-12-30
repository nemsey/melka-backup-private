/**
 * lists-survival/replay.ts — بازپخش خوددرمانِ ژورنال بقای فهرستهای چهارگانه (گام سوم)
 * ------------------------------------------------------------------------------------------------
 * «مقاوم در برابر ریست» به این معناست: پس از هر ریست سرور (یا بازگردانی محیط از
 * اسنپ‌شات کهنهٔ پلتفرم)، هر خط ژورنالِ غایب در DB با همان شناسه/زمان اصلی
 * دوباره درج می‌شود — ایدمپوتنت (صفر تکراری، صفر بازنویسیِ رکورد تازه‌تر).
 *
 * نقاط اجرا (دوگانه — هر شکستِ یکی، دیگری را پوشش می‌دهد؛ عین موتور مشتریان):
 *   ۱. بوت سرور (instrumentation.register — پس از بازپخش مشتریان)
 *   ۲. نخستین GET هر چهار فهرست (ensureListsReplayedOnce — گارد تک‌نمونه)
 *
 * منطق بازپخش (چرخهٔ کامل):
 *   ۱. خواندن هر دو مقصد ژورنال (اصلی + قلعهٔ بقا) → دنبالهٔ سالمِ زنجیره (validPrefix)
 *   ۲. تاختنِ خطوط به ترتیب زمان به «وضعیت نهایی هر ردیف» (create + updateها =
 *      last-write-wins داخل تاخته؛ آخرین خط برنده)
 *   ۳. سنگ‌قبرهای پاکسازی مالک (DIR-CHANGES-TILE-002): ردیفِ سنگ‌قبرشده بازنمی‌گردد
 *      و در DB هم برقرار می‌شود (حذفِ فقطِ ردیف‌های کهنه‌تر از سنگ‌قبر — ردیفِ
 *      بازسینک‌شده پس از پاکسازی، تازه‌تر از سنگ‌قبر است و می‌ماند)
 *   ۴. درج ردیف‌های غایب + به‌روزرسانی ردیف‌های موجودِ کهنه‌تر از ژورنال
 *      (merge non-null — فیلد تهی هرگز مقدار موجود را بازنویسی نمی‌کند)
 *
 * مرزهای صادقانه (عین سند معماری):
 *   · به‌روزرسانیِ بازپخشِ فقط فیلدهای «نافراشته» را می‌نویسد؛ تهی‌سازیِ عمدیِ
 *     فیلد (پاک‌سازی فایلر مالک — دادهٔ مشتق) در بازپخشِ ردیفِ موجود بازتولید
 *     نمی‌شود — چرخهٔ طلایی بعدی خودش بازمی‌سازد.
 *   · سنگ‌قبرِ دامنهٔ all (deleteAll آزمایشی) فقط مانعِ بازگردانیِ ردیف‌های
 *     کهنه‌تر می‌شود؛ جاروی حذف اجرا نمی‌کند (خطای گروهی ممکن نیست).
 *   · شکست هر ردیف، ردیف بعدی را نمی‌شکند (قانون ۱۸)؛ شکست بازپخش هرگز
 *     API را نمی‌کشد — لایه‌های دیگر (DB/UNION/سینک دوباره) محافظ‌اند.
 */

import { db } from "@/lib/db";
import { logEvent } from "@/lib/logger";
import { setListsReplayMode } from "./hooks";
import {
  MODEL_CONFIG,
  listsFortressJournalPath,
  listsPrimaryJournalPath,
  readListsJournalLines,
  validListsPrefix,
  verifyListsJournalChain,
  type ListsJournalLine,
  type ListsModel,
} from "./journal";

export interface ListsReplayReport {
  linesRead: number;
  chainOk: boolean;
  files: Array<{ path: string; lines: number; ok: boolean }>;
  rowsByModel: Record<ListsModel, { inserted: number; updated: number; skipped: number; purged: number }>;
}

/** مهر تازگی هر ردیف — updatedAt > syncedAt > createdAt (به‌ترتیب وجود) */
function freshnessOf(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  for (const f of ["updatedAt", "syncedAt", "lastSyncedAt", "createdAt"]) {
    const v = row[f];
    if (v instanceof Date) return v.getTime();
    if (typeof v === "string") {
      const t = new Date(v).getTime();
      if (!Number.isNaN(t)) return t;
    }
  }
  return 0;
}

/** حاشیهٔ اطمینان مقایسهٔ تازگی — اختلاف مهرهای هم‌نفسِ سینک نباید بازپخش بی‌فایده شود */
const FRESHNESS_GRACE_MS = 1000;

/** قفل تک‌نمونهٔ هم‌زمانی — بازپخش‌های هم‌زمان یک اجرا را به اشتراک می‌گذارند */
let replayInflight: Promise<ListsReplayReport> | null = null;

/** اجرای بازپخش فقط یک‌بار در هر فرایند (فراخوانی‌های بعدی همان نتیجه را می‌گیرند) */
export function ensureListsReplayedOnce(): Promise<ListsReplayReport> {
  if (!replayInflight) {
    replayInflight = runListsReplay().catch((err) => {
      replayInflight = null; // فرایند بعدی دوباره می‌کوشد — لایه‌های دیگر محافظ‌اند
      logEvent({
        level: "warn",
        category: "system",
        operation: "lists-survival-replay",
        status: "fail",
        errorCode: "LISTS_REPLAY_ERROR",
        detail: { error: String(err) },
      });
      return emptyReport();
    });
  }
  return replayInflight;
}

function emptyReport(): ListsReplayReport {
  const rowsByModel = {} as ListsReplayReport["rowsByModel"];
  for (const m of Object.keys(MODEL_CONFIG) as ListsModel[]) rowsByModel[m] = { inserted: 0, updated: 0, skipped: 0, purged: 0 };
  return { linesRead: 0, chainOk: false, files: [], rowsByModel };
}

/** وضعیت تاختهٔ یک ردیف در طول بازپخش */
interface FoldedRow {
  model: ListsModel;
  key: string;
  naturalKey: string | null;
  data: Record<string, unknown>;
  at: number;
  /** آیا دادهٔ ژورنال PK واقعی دارد (id/txId)؟ — فقط این‌گونه ردیف‌ها «درج» می‌شوند */
  hasPk: boolean;
}

/** سنگ‌قبر تاخته — آخرین حذف عمدی برای هر کلید/کد */
interface FoldedTombstone {
  scope: "natural" | "ids" | "all";
  keys: string[];
  at: number;
}

export async function runListsReplay(): Promise<ListsReplayReport> {
  // در حال بازپخش، قلاب‌های ژورنال خاموش‌اند (حلقهٔ ژورنال↔بازپخش ممنوع)
  setListsReplayMode(true);
  try {
    return await runListsReplayInner();
  } finally {
    setListsReplayMode(false);
  }
}

async function runListsReplayInner(): Promise<ListsReplayReport> {
  const report = emptyReport();
  report.chainOk = true; // خواندن هر مقصد با && وارسی می‌شود — نقطهٔ آغاز باید true باشد
  const paths = [listsPrimaryJournalPath(), listsFortressJournalPath()];

  // ── ۱) خواندن خطوط معتبرِ هر دو مقصد — دنبالهٔ سالم زنجیره ──
  const lines: ListsJournalLine[] = [];
  for (const path of paths) {
    const all = readListsJournalLines(path);
    const prefix = validListsPrefix(all);
    const v = verifyListsJournalChain(all);
    report.chainOk = report.chainOk && v.ok;
    report.files.push({ path, lines: prefix.length, ok: v.ok });
    report.linesRead += prefix.length;
    lines.push(...prefix);
  }
  if (lines.length === 0) return report;

  // ── ۲) تاختن به ترتیب زمان (آخرین برنده) ──
  lines.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
  const rows = new Map<string, FoldedRow>(); // model:key
  const tombstonesByNatural = new Map<string, FoldedTombstone>(); // model:code
  const tombstonesById = new Map<string, FoldedTombstone>(); // model:pk
  const tombstonesAll = new Map<ListsModel, FoldedTombstone>(); // scope: all
  for (const l of lines) {
    const at = new Date(l.at).getTime();
    if (l.type === "purge_tombstone" && l.payload.tombstone) {
      const t: FoldedTombstone = { scope: l.payload.tombstone.scope, keys: l.payload.tombstone.keys, at };
      if (t.scope === "natural") tombstonesByNatural.set(`${l.payload.model}:${t.keys[0] ?? ""}`, t);
      else if (t.scope === "ids") tombstonesById.set(`${l.payload.model}:${t.keys[0] ?? ""}`, t);
      else if (t.scope === "all" && (!tombstonesAll.get(l.payload.model) || at > tombstonesAll.get(l.payload.model)!.at)) {
        tombstonesAll.set(l.payload.model, t);
      }
      continue;
    }
    // row — وضعیت ردیف: آخرین خط برنده (last-write-wins در تاختن)
    const mapKey = `${l.payload.model}:${l.payload.key}`;
    const prev = rows.get(mapKey);
    if (prev) {
      prev.data = { ...prev.data, ...l.payload.data }; // فیلدهای تازه برنده
      prev.at = at;
      if (l.payload.naturalKey) prev.naturalKey = l.payload.naturalKey;
    } else {
      const pkField = MODEL_CONFIG[l.payload.model].pk;
      const hasPk = l.payload.data != null && typeof l.payload.data[pkField] === "string" && (l.payload.data[pkField] as string).length > 0;
      rows.set(mapKey, {
        model: l.payload.model,
        key: l.payload.key,
        naturalKey: l.payload.naturalKey ?? null,
        data: { ...(l.payload.data ?? {}) },
        at,
        hasPk,
      });
    }
  }

  // ── ۳) اجرای بازپخش به تفکیک مدل — درج غایب‌ها + به‌روزرسانی کهنه‌ها + برقراری سنگ‌قبرها ──
  for (const model of Object.keys(MODEL_CONFIG) as ListsModel[]) {
    const cfg = MODEL_CONFIG[model];
    const delegate = (db as unknown as Record<string, {
      findMany(args: unknown): Promise<Record<string, unknown>[]>;
      findUnique(args: unknown): Promise<Record<string, unknown> | null>;
      findFirst(args: unknown): Promise<Record<string, unknown> | null>;
      create(args: unknown): Promise<unknown>;
      update(args: unknown): Promise<unknown>;
      deleteMany(args: unknown): Promise<{ count: number }>;
    }>)[cfg.prisma];
    if (!delegate) continue;

    const modelRows = [...rows.values()].filter((r) => r.model === model);

    // ۳-الف) برقراری سنگ‌قبرهای کلید طبیعی (قانون پاکسازی مالک): حذف ردیف‌های
    // کهنه‌تر از سنگ‌قبر — ردیفِ تازه‌ترِ بازسینک‌شده (فایلِ دوباره فهرست‌شده) می‌ماند
    const naturalTombs = [...tombstonesByNatural.values()].filter((t) => t.scope === "natural" && t.keys.length > 0);
    if (cfg.natural && naturalTombs.length > 0) {
      for (const t of naturalTombs) {
        try {
          const cut = new Date(t.at);
          const purged = await delegate.deleteMany({ where: { [cfg.natural]: { in: t.keys }, [cfg.ts]: { lt: cut } } });
          report.rowsByModel[model].purged += purged.count;
        } catch {
          // قانون ۱۸ — این سنگ‌قبر در این اجرا برقرار نشد؛ اجرای بعدی/UNION محافظ‌اند
        }
      }
    }
    // سنگ‌قبرهای id — برقراری حذف عمدی (فقط ردیف‌های موجود مطابق همان id)
    const idTombs = [...tombstonesById.entries()].filter(([k]) => k.startsWith(`${model}:`));
    if (idTombs.length > 0) {
      const ids = idTombs.map(([k]) => k.slice(model.length + 1));
      try {
        const purged = await delegate.deleteMany({ where: { [cfg.pk]: { in: ids } } });
        report.rowsByModel[model].purged += purged.count;
      } catch {
        /* قانون ۱۸ */
      }
    }

    // ۳-ب) درج غایب‌ها + به‌روزرسانی کهنه‌ها — به تکه‌های ۵۰۰تایی (عین موتور مشتریان)
    for (let i = 0; i < modelRows.length; i += 500) {
      const chunk = modelRows.slice(i, i + 500);
      const ids = chunk.map((r) => r.key);
      const found = new Map<string, Record<string, unknown>>();
      try {
        const existingRows = await delegate.findMany({ where: { [cfg.pk]: { in: ids } } });
        for (const row of existingRows) found.set(String(row[cfg.pk]), row);
        // ردیف‌هایی که کلیدشان طبیعی است (بدون id) — با کلید طبیعی جست‌وجو
        for (const r of chunk) {
          if (found.has(r.key) || !r.naturalKey || !cfg.natural) continue;
          const nat = await delegate.findFirst({ where: { [cfg.natural]: r.naturalKey } });
          if (nat) found.set(r.key, nat);
        }
      } catch {
        /* قانون ۱۸ — این تکه رد می‌شود */
        continue;
      }
      for (const r of chunk) {
        const stats = report.rowsByModel[model];
        try {
          const existing = found.get(r.key);
          // سنگ‌قبر؟ ردیفِ کهنه‌تر از سنگ‌قبر بازنمی‌گردد (پاکسازی مالک برقرار)
          const tombNatural = r.naturalKey ? tombstonesByNatural.get(`${model}:${r.naturalKey}`) : null;
          const tombId = tombstonesById.get(`${model}:${r.key}`);
          const tombAll = tombstonesAll.get(model);
          const tombAt = Math.max(tombNatural?.at ?? 0, tombId?.at ?? 0, tombAll?.at ?? 0);
          if (tombAt > 0 && r.at <= tombAt) {
            stats.skipped += 1;
            continue;
          }
          if (!existing) {
            // درج با همان کلید/زمان اصلی — فقط ردیف‌هایی که PK واقعی دارند
            // (ردیفِ صرفاً-کلیدطبیعی، به‌روزرسانیِ ردیف موجود است نه درج تازه)
            if (!r.hasPk) {
              stats.skipped += 1;
              continue;
            }
            const data = { ...r.data, [cfg.pk]: r.key };
            await delegate.create({ data });
            stats.inserted += 1;
          } else if (r.at > freshnessOf(existing) + FRESHNESS_GRACE_MS) {
            // ژورنال تازه‌تر از DB است (ریست به اسنپ‌شات کهنه برگشته) — merge non-null
            const payload: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(r.data)) {
              if (v != null && k !== cfg.pk) payload[k] = v;
            }
            if (Object.keys(payload).length > 0) {
              await delegate.update({ where: { [cfg.pk]: r.key }, data: payload });
              stats.updated += 1;
            } else {
              stats.skipped += 1;
            }
          } else {
            stats.skipped += 1;
          }
        } catch {
          stats.skipped += 1; // id تکراری (رقابت هم‌زمان) یا ردیف ناقص — قانون ۱۸
        }
      }
    }
  }

  const totalInserted = Object.values(report.rowsByModel).reduce((s, m) => s + m.inserted, 0);
  const totalUpdated = Object.values(report.rowsByModel).reduce((s, m) => s + m.updated, 0);
  if (totalInserted > 0 || totalUpdated > 0) {
    logEvent({
      category: "system",
      operation: "lists-survival-replay",
      status: "ok",
      detail: {
        note: "بازپخش ژورنال بقای فهرستهای چهارگانه — ردیف‌های غایب در DB بازگردانده شدند",
        totalInserted,
        totalUpdated,
        linesRead: report.linesRead,
        chainOk: report.chainOk,
        rowsByModel: report.rowsByModel,
      },
    });
  }
  return report;
}
