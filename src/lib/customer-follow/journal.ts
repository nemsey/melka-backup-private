/**
 * customer-follow/journal.ts — ژورنال بقای موتور پیگیری مشتریان (DIR-CUSTOMERS-TILE-001 · نکتهٔ بسیار مهم ۲)
 * ------------------------------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۹): «هر اقدام جزیی در ثبت (کاشی درخواست) و پیگیری (کاشی مشتریان)
 * به دلیل ریست مکرر سرور، امکان حذف هر رکورد و هر اقدام جزیی محال و مقاوم در برابر ریست باشد.»
 *
 * معماری «ژورنال-اول، سه‌لایه» (درمان ریشه‌ای اتلاف داده در ریست‌ها):
 *   ۱. ژورنال فقط-افزوده با زنجیرهٔ هش (هر خط: SHA256(محتوا + prevHash) — دستکاری‌ناپذیر)
 *      «پیش از» هر نوشتنِ DB، هم‌گام + fsync روی دیسکِ خود DB نوشته می‌شود —
 *      یعنی پیش از آنکه به کاربر «ثبت شد» بگوییم، داده روی دیسک پایدار است (write-ahead).
 *   ۲. رونوشت قلعهٔ بقا (upload/.data/ — همان لایهٔ OSS که بقاِ خود DB و رازهای بوت
 *      را سال‌ها زنده نگه داشته) — بهترین-تلاشِ هم‌گام (دکترین PN-041-R: fsync روی FUSE ممنوع).
 *   ۳. خود DB (WAL) + پوشش UNION رستاخیز (CustomerCaseRecord/CustomerActionRecord در
 *      merge_union.py) — پس از هر ریست، رستاخیز ردیف‌ها را از لایه‌های پایدار بازمی‌گرداند.
 *   + بازپخش خوددرمان (replay.ts): هر خط ژورنالِ غایب در DB با همان شناسه/زمان اصلی
 *     دوباره درج می‌شود — ایدمپوتنت؛ شکست هر لایه، لایهٔ دیگر را کامل نمی‌کند بلکه
 *     همدیگر را کامل می‌کنند.
 *
 * درس نسل قبل (DIR-TILES-PURGE-CUST-001): داده در RequestEventRecord با onDelete: Cascade
 * می‌نشست و رونوشت ژورنالش پس از DB و بی‌fsync بود — این‌جا: بدون FK، ژورنال-اول، fsync.
 */

import { createHash } from "node:crypto";
import { resolveLiveDbPath } from "@/lib/db";

/** نسخهٔ قالب خط ژورنال */
export const JOURNAL_VERSION = 1;
/** prevHash خط آغازین زنجیره */
export const GENESIS_PREV_HASH = "";

/** یک خط ژورنال — هر آنچه برای بازسازی کامل رکورد لازم است */
export interface CustomerFollowJournalLine {
  v: number;
  /** شناسهٔ رکورد (ایدمپوتنتِ بازپخش) */
  id: string;
  /** case — پرونده (آخرین وضعیت) | action — اقدام (فقط-افزوده) | intelligence_snapshot — اسنپ‌شات هوشمندی مشتق (DIR-CRM-INTELLIGENCE-001 · قانون ۰۲) */
  type: "case" | "action" | "intelligence_snapshot";
  /** کل رکورد به‌صورت نگاشت فیلد→مقدار (JSON) */
  payload: Record<string, unknown>;
  /** ISO زمان اصلی ثبت — در بازپخش عیناً حفظ می‌شود */
  at: string;
  /** کد پرسنلی ثبت‌کننده */
  actorCode: string;
  /** هش خط پیشین (زنجیره) */
  prevHash: string;
  /** SHA256(محتوای خط بی‌هش + prevHash) */
  hash: string;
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

/**
 * نام پایهٔ ژورنال — «همراهِ فایل DB» (custom.db → custom.db.customer-follow-journal.jsonl).
 * چرا نام DB در نام ژورنال؟ ایزوله‌سازی محیط‌ها: ژورنالِ DB آزمون (test.db) هرگز
 * با ژورنال DB زنده (custom.db) یکی نمی‌شود — بازپخش آزمون هرگز به DB تولیدی
 * نمی‌ریزد و برعکس (درس جداسازی محیط — همان الگوی DATABASE_URL پروژه).
 */
function journalBaseName(): string {
  const dbPath = resolveLiveDbPath(undefined);
  if (dbPath) {
    const base = dbPath.slice(dbPath.lastIndexOf("/") + 1); // custom.db | test.db
    return `${base}.customer-follow-journal.jsonl`;
  }
  return "customer-follow-journal.jsonl";
}

/** مسیر ژورنال اصلی — کنار خود DB */
export function primaryJournalPath(): string {
  return `${journalDir()}/${journalBaseName()}`;
}

/** ریشهٔ مخزن از مسیر DB زنده (پیمایش به بالای دایرکتوری db) */
function repoRootFromDb(): string {
  const dir = journalDir();
  const slash = dir.lastIndexOf("/");
  if (slash > 0) return dir.slice(0, slash);
  return ".";
}

/** قلعهٔ بقا (ossfs پایدار — همان لایهٔ بقاِ خود DB و رازهای بوت) */
export function fortressJournalPath(): string {
  return `${repoRootFromDb()}/upload/.data/${journalBaseName()}`;
}

// ===================== زنجیره هش (دستکاری‌ناپذیری) =====================

/** محتوای تجمعیِ یک خط برای هش‌گذاری — کلیدها به‌ترتیب پایدار؛ hash/prevHash مستثنی */
function chainPayload(line: Omit<CustomerFollowJournalLine, "hash" | "prevHash">): string {
  const sortedPayload: Record<string, unknown> = {};
  for (const k of Object.keys(line.payload).sort()) sortedPayload[k] = line.payload[k];
  return JSON.stringify({
    v: line.v,
    id: line.id,
    type: line.type,
    payload: sortedPayload,
    at: line.at,
    actorCode: line.actorCode,
  });
}

/** هش خط ژورنال = SHA256(محتوای لاگ + prevHash) */
export function computeLineHash(
  line: Omit<CustomerFollowJournalLine, "hash" | "prevHash">,
  prevHash: string,
): string {
  return createHash("sha256").update(chainPayload(line) + prevHash, "utf8").digest("hex");
}

/** سازندهٔ خط کامل زنجیره‌دار از رکورد + هش خط پیشین */
export function buildChainedLine(
  base: Omit<CustomerFollowJournalLine, "hash" | "prevHash">,
  prevHash: string,
): CustomerFollowJournalLine {
  return { ...base, prevHash, hash: computeLineHash(base, prevHash) };
}

// ===================== نوشتن (هم‌گام + fsync — ریشهٔ دوام) =====================

/**
 * افزودن پایدارِ یک متن به انتهای فایل — open('a') + write + fsync + close.
 * fsync همان چیزی است که نسل قبل نداشت: پس از بازگشت این تابع، حتی خاموشی
 * برق/کشتن فرایند، خط را از دیسک نمی‌برد.
 */
function appendDurably(path: string, text: string): void {
  const fs = require("node:fs") as typeof import("node:fs");
  const fd = fs.openSync(path, "a");
  try {
    fs.writeSync(fd, text, null, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/** آخرین هش زنجیره از روی دیسک (بافت دنبالهٔ فایل — هرگز کل فایل نمی‌آید) */
export function lastChainHashFromDisk(path: string): string {
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    const size = fs.statSync(path).size;
    if (size === 0) return GENESIS_PREV_HASH;
    const fh = fs.openSync(path, "r");
    try {
      const len = Math.min(8192, size);
      const buf = Buffer.alloc(len);
      fs.readSync(fh, buf, 0, len, Math.max(0, size - len));
      const rows = buf.toString("utf8").split("\n").filter((s) => s.trim());
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        try {
          const parsed = JSON.parse(rows[i]) as CustomerFollowJournalLine;
          if (parsed && typeof parsed.hash === "string" && parsed.hash.length === 64) return parsed.hash;
        } catch {
          /* خط ناقص دنبالهٔ فایل — سطر بعدی */
        }
      }
      return GENESIS_PREV_HASH;
    } finally {
      fs.closeSync(fh);
    }
  } catch {
    return GENESIS_PREV_HASH;
  }
}

export interface JournalWriteReport {
  primary: "ok" | "fail";
  fortress: "ok" | "fail";
}

/**
 * افزودن چند خط تازه به ژورنال‌ها — پیش از نوشتن DB صدا زده می‌شود (write-ahead).
 * زنجیره «درون-دسته‌ای» است: خط اول به آخرین هش فایل زنجیر می‌شود و هر خط بعدی
 * به هش خط پیشین (زنجیره پیوسته — عین قانون ۲۰). زنجیر هر فایل از آخرین هش
 * «خود همان فایل» ادامه می‌یابد: اگر مقصدی در یک دوزینه خط بیند، زنجیر خودش
 * معتبر می‌ماند و آن دوزینه فقط در فایل دیگر ثبت شده است — بازپخش اجتماعِ هر
 * دو فایل را می‌خواند (ایدمپوتنت بر پایهٔ id) پس هیچ خطی گم نمی‌شود.
 * شکست قلعه هرگز ثبت اصلی را نمی‌شکند (بهترین-تلاش — دکترین PN-041-R برای FUSE).
 */
export function appendJournalLines(
  bases: Array<Omit<CustomerFollowJournalLine, "hash" | "prevHash">>,
): JournalWriteReport {
  const buildText = (path: string): string => {
    let prev = lastChainHashFromDisk(path);
    const parts: string[] = [];
    for (const b of bases) {
      const line = buildChainedLine(b, prev);
      parts.push(JSON.stringify(line));
      prev = line.hash;
    }
    return parts.join("\n") + "\n";
  };
  let primary: "ok" | "fail" = "fail";
  let fortress: "ok" | "fail" = "fail";
  try {
    appendDurably(primaryJournalPath(), buildText(primaryJournalPath()));
    primary = "ok";
  } catch {
    // شکست ژورنال اصلی نباید ثبت را متوقف کند — DB و UNION همچنان محافظ‌اند
    primary = "fail";
  }
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    fs.appendFileSync(fortressJournalPath(), buildText(fortressJournalPath()), "utf8"); // بهترین-تلاش (ossfs — بدون fsync)
    fortress = "ok";
  } catch {
    fortress = "fail";
  }
  return { primary, fortress };
}

// ===================== خواندن و وارسی زنجیره =====================

/** خواندن خطوط ژورنال از یک مسیر — خطوط خراب/ناتمام بی‌صدا رد می‌شوند */
export function readJournalLines(path: string): CustomerFollowJournalLine[] {
  const out: CustomerFollowJournalLine[] = [];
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
      const parsed = JSON.parse(s) as CustomerFollowJournalLine;
      if (
        parsed &&
        parsed.v === JOURNAL_VERSION &&
        typeof parsed.id === "string" &&
        (parsed.type === "case" || parsed.type === "action" || parsed.type === "intelligence_snapshot") &&
        parsed.payload &&
        typeof parsed.at === "string"
      ) {
        out.push(parsed);
      }
    } catch {
      // خط ناقص/خراب (نوشتن نیمه‌کارهٔ ریست سخت) — نادیده
    }
  }
  return out;
}

/**
 * وارسی زنجیره هش خطوط یک فایل — هر خط باید hash = SHA256(محتوا + prevHash خط پیشین) بدهد.
 * خروجی: {ok, chained, brokenAtIndex} — null یعنی زنجیره سالم.
 */
export function verifyJournalChain(lines: CustomerFollowJournalLine[]): {
  ok: boolean;
  chained: number;
  brokenAtIndex: number | null;
} {
  let prev = GENESIS_PREV_HASH;
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (typeof l.hash !== "string" || l.prevHash !== prev || l.hash !== computeLineHash(l, prev)) {
      return { ok: false, chained: i, brokenAtIndex: i };
    }
    prev = l.hash;
  }
  return { ok: true, chained: lines.length, brokenAtIndex: null };
}

/**
 * خطوط معتبر تا نقطهٔ شکست زنجیره — خطوط پس از نخستین شکستِ هش اعتبار ندارند
 * (دستکاری‌ناپذیری: خط جعلی زنجیره را می‌شکند و فقط پیشوند سالم بازپخش می‌شود).
 */
export function validPrefix(lines: CustomerFollowJournalLine[]): CustomerFollowJournalLine[] {
  const v = verifyJournalChain(lines);
  return v.ok ? lines : lines.slice(0, v.chained);
}
