/**
 * customer-log-journal.ts — DIR-CUST-LOG-002/ب · ژورنال بقأ ستون «ثبت» (سمت سرور)
 * ---------------------------------------------------------------------------
 * دستور مالک (۱۴۰۵/۰۹/۱۵ · ب): «هر ثبت انجام‌شده در ستون ثبت فهرست درخواست و
 * کاشی مدیریت مشتری برای مالک اهمیت بالایی دارد؛ تدبیری اندیشیده شود که در
 * زمان ریست سرور اطلاعات ثبت‌شده در این ستون حفظ شود.»
 *
 * معماری «ژورنال تنها-افزوده + بازپخش خوددرمان»:
 *   · نوشتن: هر ثبتی پس از insert موفق در DB، یک خط JSONL به ژورنالِ همان
 *     دایرکتوری دیتابیس (db/custlog-journal.jsonl — همان دیسکِ پایدارِ خود DB)
 *     و بهترین-تلاش به قلعهٔ بقا (upload/.data/) افزوده می‌شود. شکست ژورنال
 *     هرگز ثبتِ اصلی را نمی‌شکند (بهترین-تلاش، بی‌صدا).
 *   · بازپخش: در بوت (instrumentation) و پیش از نخستین خواندن، هر خط ژورنالِ
 *     غایبِ در DB (مثلاً پس از rollback/بازگردانی بکاپ قدیمی‌تر یا فقدان WAL)
 *     با همان شناسه/زمان اصلی دوباره درج می‌شود — ایدمپوتنت (بر اساس id)؛
 *     صفر خط تکراری، صفر بازنویسی رکورد موجود.
 *   · چراغ سبز/قرمز خلاصهٔ بازپخش در لاگ رسمی (logEvent) ثبت می‌شود.
 *
 * چرا JSONL و نه جدول دوم؟ ژورنال فایلِ append-only است — به schema/migration
 * نیازی ندارد و از هر جابه‌جایی/بازگردانی DB مستقل می‌ماند؛ همان درسی که
 * معماری بقا (upload/.survival) خود پروژه برای کل DB می‌گیرد، اینجا برای
 * تنها داده‌ای که مالک «مقدس» خوانده شده یک‌به‌یک تکرار می‌شود.
 */

import { db } from "@/lib/db";
import { logEvent } from "@/lib/logger";
import { resolveLiveDbPath } from "@/lib/db";
import {
  CUST_LOG_PREFIX,
  type CustLogAction,
  type CustLogEntry,
  type CreateCustomerLogInput,
} from "./customer-log-types";

/** نسخهٔ قالب خط ژورنال */
const JOURNAL_VERSION = 1;

/** یک خط ژورنال — هر آنچه برای بازسازی کامل رکورد لازم است */
export interface CustLogJournalLine {
  v: number;
  /** شناسهٔ رکورد RequestEventRecord (ایدمپوتنتِ بازپخش) */
  id: string;
  requestId: string;
  action: CustLogAction;
  date: string | null;
  hour: string | null;
  propertyCode: string | null;
  note: string | null;
  /** ISO زمان اصلی ثبت — در بازپخش عیناً حفظ می‌شود */
  createdAt: string;
  /** کد کاربر ثبت‌کننده */
  actorCode: string;
}

// ===================== مسیرها (رام‌شده به دیتابیس زنده) =====================

/** دایرکتوری ژورنال اصلی = همان دایرکتوری DB زنده (همان دیسک پایدار) */
function journalDir(): string {
  const dbPath = resolveLiveDbPath(undefined);
  if (dbPath) {
    const slash = dbPath.lastIndexOf("/");
    if (slash > 0) return dbPath.slice(0, slash);
  }
  return "db";
}

const PRIMARY_JOURNAL = () => `${journalDir()}/custlog-journal.jsonl`;
/** قلعهٔ بقا (ossfs پایدار) — بهترین-تلاش؛ هرگز مسیر اصلی را نمی‌شکند */
const FORTRESS_JOURNAL = "upload/.data/custlog-journal.jsonl";

// ===================== نوشتن (append-only) =====================

/**
 * افزودن یک ثبت تازه به ژورنال‌ها — بهترین-تلاش، بی‌صدا در شکست.
 * هم‌زمان مقصد اصلی (همان دیسک DB) و پس از آن بهترین-تلاش قلعهٔ بقا.
 */
export function appendCustomerLogJournal(entry: CustLogEntry, actorCode: string): void {
  const line: CustLogJournalLine = {
    v: JOURNAL_VERSION,
    id: entry.id,
    requestId: entry.requestId,
    action: entry.action,
    date: entry.date,
    hour: entry.hour,
    propertyCode: entry.propertyCode,
    note: entry.note,
    createdAt: entry.createdAt,
    actorCode,
  };
  const text = JSON.stringify(line) + "\n";
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    fs.appendFileSync(PRIMARY_JOURNAL(), text, "utf8");
  } catch {
    // ژورنال هرگز ثبتِ اصلی را نمی‌شکند — بی‌صدا
  }
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    fs.mkdirSync("upload/.data", { recursive: true });
    fs.appendFileSync(FORTRESS_JOURNAL, text, "utf8");
  } catch {
    // قلعهٔ بقا بهترین-تلاش است (ossfs می‌تواند غایب/کند باشد)
  }
}

// ===================== بازپخش (خوددرمانِ ریست سرور) =====================

/** خواندن خطوط ژورنال از یک مسیر — خطوط خراب بی‌صدا رد می‌شوند */
function readJournalLines(path: string): CustLogJournalLine[] {
  const out: CustLogJournalLine[] = [];
  let raw: string;
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    raw = fs.readFileSync(path, "utf8");
  } catch {
    return out;
  }
  for (const l of raw.split("\n")) {
    const s = l.trim();
    if (!s) continue;
    try {
      const parsed = JSON.parse(s) as CustLogJournalLine;
      if (parsed && typeof parsed.id === "string" && typeof parsed.requestId === "string" && typeof parsed.action === "string") {
        out.push(parsed);
      }
    } catch {
      // خط ناقص/خراب (نوشتن نیمه‌کارهٔ ریست سخت) — نادیده
    }
  }
  return out;
}

/** قفل تک‌نمونهٔ بازپخش — هم‌زمانی دوباره‌کاری صفر */
let replayPromise: Promise<{ restored: number; journalLines: number }> | null = null;

/**
 * بازپخش ژورنال در DB — ایدمپوتنت:
 * فقط رکوردهایی که idشان در DB نیست (ماشِ ریست/rollback) دوباره درج می‌شوند؛
 * زمان اصلی (createdAt) و همهٔ فیلدها عیناً بازمی‌گردند.
 */
export function replayCustomerLogJournal(): Promise<{ restored: number; journalLines: number }> {
  if (replayPromise) return replayPromise;
  replayPromise = (async () => {
    const lines = new Map<string, CustLogJournalLine>();
    for (const p of [PRIMARY_JOURNAL(), FORTRESS_JOURNAL]) {
      for (const l of readJournalLines(p)) {
        if (!lines.has(l.id)) lines.set(l.id, l);
      }
    }
    if (lines.size === 0) return { restored: 0, journalLines: 0 };

    const ids = [...lines.keys()];
    const present = new Set<string>();
    for (let i = 0; i < ids.length; i += 200) {
      const slice = ids.slice(i, i + 200);
      const rows = await db.requestEventRecord.findMany({
        where: { id: { in: slice } },
        select: { id: true },
      });
      for (const r of rows) present.add(r.id);
    }

    let restored = 0;
    let failures = 0;
    for (const l of lines.values()) {
      if (present.has(l.id)) continue;
      // رکورد والد باید موجود باشد؛ نبودش یعنی خود درخواست نیز حذف/غایب است —
      // بازپخش صادقانه رد می‌شود (constraint FK) و در لاگ گزارش می‌شود.
      const parent = await db.requestRecord.findUnique({ where: { id: l.requestId }, select: { id: true } }).catch(() => null);
      if (!parent) {
        failures += 1;
        continue;
      }
      try {
        await db.requestEventRecord.create({
          data: {
            id: l.id,
            requestId: l.requestId,
            eventTypeId: `${CUST_LOG_PREFIX}${l.action}`,
            eventTypeName: l.action,
            eventTypeFlagsJson: JSON.stringify({ needTime: true, needHour: true, needProperty: true }),
            date: l.date ?? null,
            hour: l.hour ?? null,
            propertyCode: l.propertyCode ?? null,
            armPropertyId: null,
            message: l.note ?? null,
            actorCode: l.actorCode,
            createdAt: new Date(l.createdAt),
          },
        });
        restored += 1;
      } catch {
        // رکوردهای هم‌زمان-نوشته (برترین-تلاش) — id یکتاست؛ شکست یعنی موجودیت تازه
        failures += 1;
      }
    }

    if (restored > 0 || failures > 0) {
      logEvent({
        level: restored > 0 ? "warn" : "info",
        category: "system",
        operation: "custlog-journal-replay",
        status: "ok",
        errorCode: restored === 0 && failures > 0 ? "CUSTLOG_JOURNAL_REPLAY_PARTIAL" : null,
        detail: {
          journalLines: lines.size,
          restored,
          skippedExisting: lines.size - restored - failures,
          failures,
          note: "DIR-CUST-LOG-002/ب — بازپخش ژورنال ثبت مشتری پس از ریست سرور",
        },
      });
    }
    return { restored, journalLines: lines.size };
  })().catch(() => ({ restored: 0, journalLines: 0 }));
  return replayPromise;
}

/** اطمینان از اجرای یک‌بارِ بازپخش در طول عمر فرایند — پیش از هر خواندن */
export function ensureCustomerLogJournalReplayed(): Promise<void> {
  return replayCustomerLogJournal().then(() => undefined);
}

/** ورودی ساخت رکورد از خط ژورنال — برای تست‌های بازپخش */
export function journalLineToCreateInput(l: CustLogJournalLine): CreateCustomerLogInput {
  return {
    requestId: l.requestId,
    action: l.action,
    date: l.date ?? null,
    hour: l.hour ?? null,
    propertyCode: l.propertyCode ?? null,
    note: l.note ?? null,
  };
}
