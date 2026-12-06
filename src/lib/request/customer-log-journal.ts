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

/** ریشهٔ مخزن از مسیر DB زنده (پیمایش به بالای دایرکتوری db) — قطعی در standalone (cwd=درخت زنده) */
function repoRootFromDb(): string {
  const dir = journalDir(); // /home/z/my-project/db (یا "db")
  const slash = dir.lastIndexOf("/");
  if (slash > 0) return dir.slice(0, slash); // /home/z/my-project
  return ".";
}

/** قلعهٔ بقا (ossfs پایدار) — دو مسیر: مطلقِ ریشهٔ مخزن + نسبیِ cwd (هر دو بهترین-تلاش) */
const FORTRESS_JOURNALS = (): string[] => {
  const root = repoRootFromDb();
  const abs = root === "." ? "upload/.data/custlog-journal.jsonl" : `${root}/upload/.data/custlog-journal.jsonl`;
  const cwdRel = "upload/.data/custlog-journal.jsonl";
  return abs === cwdRel ? [abs] : [abs, cwdRel];
};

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
  // قلعهٔ بقا (FUSE/ossfs — کند می‌تواند باشد):
  // نوشتن asyncِ آتش‌بی‌کار با thread-pool — هرگز مسیر درخواست را نمی‌بلعد
  // (درس دکترین PN-041-R: FUSE در مسیر داغِ هم‌گام ممنوع).
  const fsAsync = require("node:fs/promises") as typeof import("node:fs/promises");
  for (const target of FORTRESS_JOURNALS()) {
    void fsAsync
      .mkdir(target.slice(0, target.lastIndexOf("/")), { recursive: true })
      .then(() => fsAsync.appendFile(target, text, "utf8"))
      .catch(() => {
        /* قلعهٔ بقا بهترین-تلاش است (ossfs می‌تواند غایب/کند باشد) */
      });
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

/** قفل تک‌نمونهٔ هم‌زمانی: فقط فراخوان‌های هم‌زمان یک اجرا را به اشتراک می‌گذارند.
 *  پس از پایان، قفل آزاد می‌شود تا «rollback حین کارِ سرور» (بازگردانی DB زیر
 *  فرایند زنده — سناریوی recovery-guard) در خواندن بعدی نیز خوددرمان شود. */
let replayInflight: Promise<{ restored: number; journalLines: number }> | null = null;

/** نشانگر آخرین اجرا — برای پرهیز از اجرای بی‌فایدهٔ پشت‌سرهم وقتی ژورنال و DB پایدارند */
let lastReplayAt = 0;
const REPLAY_MIN_INTERVAL_MS = 1_000;

/** آیا اجرای دوبارهٔ فوری لازم است؟ (کندترین مسیر: هر خواندن — بیمهٔ rollback درون‌فرایندی) */
function shouldReplayNow(): boolean {
  return replayInflight === null && Date.now() - lastReplayAt >= REPLAY_MIN_INTERVAL_MS;
}

/**
 * بازپخش ژورنال در DB — ایدمپوتنت:
 * فقط رکوردهایی که idشان در DB نیست (ماشِ ریست/rollback) دوباره درج می‌شوند؛
 * زمان اصلی (createdAt) و همهٔ فیلدها عیناً بازمی‌گردند.
 */
export function replayCustomerLogJournal(): Promise<{ restored: number; journalLines: number }> {
  if (replayInflight) return replayInflight;
  if (!shouldReplayNow()) return Promise.resolve({ restored: 0, journalLines: -1 });
  replayInflight = (async () => {
    const lines = new Map<string, CustLogJournalLine>();
    for (const p of [PRIMARY_JOURNAL(), ...FORTRESS_JOURNALS()]) {
      for (const l of readJournalLines(p)) {
        if (!lines.has(l.id)) lines.set(l.id, l);
      }
    }
    if (lines.size === 0) return { restored: 0, journalLines: 0 };

    const ids = [...lines.keys()];
    // یک پرس‌وجوی یگانه برای همهٔ idهای موجودِ prefix (به‌جای برش‌های ۲۰۰تایی —
    // مسیر داغِ روت کاتالوگ در هر GET نباید N پرس‌وجو بخرد)
    const presentRows =
      (await db.requestEventRecord.findMany({
        where: { eventTypeId: { startsWith: CUST_LOG_PREFIX } },
        select: { id: true },
      })) ?? [];
    const present = new Set<string>(presentRows.map((r) => r.id));
    // idهای ژورنالِ خارج از prefix (ناممکن اما محافظت‌شده) هم پوشش داده شوند
    if (ids.length > present.size) {
      const extra = ids.filter((id) => !present.has(id)).slice(0, 200);
      if (extra.length > 0) {
        const rows = await db.requestEventRecord.findMany({ where: { id: { in: extra } }, select: { id: true } });
        for (const r of rows) present.add(r.id);
      }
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
  // قفل هم‌زمانی — پس از پایان (هر نتیجه) آزاد می‌شود؛ مُهر زمانی نیز تازه می‌شود
  const p = replayInflight;
  void p.then(() => {
    replayInflight = null;
    lastReplayAt = Date.now();
  });
  return p;
}

/** پیش از هر خواندن — بازپخشِ خوددرمان (هر خواندن؛ هم‌زمانی با قفل تک‌نمونه) */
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
