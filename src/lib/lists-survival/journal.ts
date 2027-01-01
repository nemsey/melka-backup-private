/**
 * lists-survival/journal.ts — ژورنال بقای فهرستهای چهارگانه ملکا (گام سوم · ۲۰۲۶-۱۲-۳۰)
 * ------------------------------------------------------------------------------------------------
 * تعمیم معماری چهارلایهٔ «مقاوم در برابر ریست» از فهرست مشتریان (DIR-CUSTOMERS-TILE-001)
 * به فهرستهای چهارگانهٔ ملکا (منبع یگانه — چهار کاشی ریشهٔ هوم · DIR-FF-TILE-003):
 *   M1 آگهی‌ها (PropertyRecord) · M2 درخواست‌ها (RequestRecord)
 *   M3 معاملات (TransactionRecord + TransactionEnrichment) · M4 مشاوران (ExpertRecord)
 *
 * معماری «ژورنال-اول، چهارلایه» — همان قانون، همان ریاضی، کانال ویژهٔ فهرست‌ها:
 *   لایهٔ ۱ — ژورنال فقط-افزودهٔ زنجیره‌هش (SHA256(محتوا + prevHash)) — «پیش از» هر
 *             نوشتنِ DB، هم‌گام + fsync روی دیسکِ خود DB (write-ahead). عین
 *             زنجیرهٔ مشتریان: ریاضی مشترک از customer-follow/journal.ts وارد
 *             می‌شود (تعمیم بدون موازی‌کاری — یک قانون، دو کانال).
 *   لایهٔ ۲ — رونوشت قلعهٔ بقا (upload/.data/ — لایهٔ OSS پایدار) — بهترین-تلاش.
 *   لایهٔ ۳ — خود DB (WAL + synchronous=FULL) + پوشش UNION رستاخیز (merge_union.py)
 *             که پس از ریست، ردیف‌ها را از لایه‌های پایدار برمی‌گرداند.
 *   لایهٔ ۴ — بازپخش خوددرمان (replay.ts): هر خط ژورنالِ غایب در DB با همان
 *             شناسه/زمان اصلی دوباره درج می‌شود (ایدمپوتنت) — در بوت
 *             (instrumentation) + نخستین GET هر چهار فهرست.
 *
 * قوانین حاکم (عین ژورنال مشتریان):
 *   · صفر DELETE در مسیر داده — مگر «قانون پاکسازی مالک» (DIR-CHANGES-TILE-002):
 *     هر حذفِ کد اعلامی به‌صورت سنگ‌قبر (purge_tombstone) در ژورنال ثبت می‌شود تا
 *     بازپخش، حذفِ عمدی مالک را «بازگردانی» نکند و پس از ریست هم برقرار بماند.
 *   · شکست ژورنال هرگز ثبت را متوقف نمی‌کند — DB و UNION همچنان محافظ‌اند.
 *   · زنجیر هر فایل از آخرین هش «خود همان فایل» ادامه می‌یابد؛ بازپخش اجتماعِ
 *     هر دو مقصد را می‌خواند (ایدمپوتنت بر پایهٔ model+key) پس هیچ خطی گم نمی‌شود.
 *
 * جداسازی محیط‌ها (عین الگوی ژورنال مشتریان): نام ژورنال همراهِ فایل DB است
 * (custom.db → custom.db.lists-journal.jsonl · test.db → test.db.lists-journal.jsonl)
 * تا ژورنالِ آزمون هرگز به DB تولیدی نریزد و برعکس.
 */

import {
  buildChainedLine,
  computeLineHash,
  lastChainHashFromDisk,
  validPrefix,
  verifyJournalChain,
} from "@/lib/customer-follow/journal";
import { resolveLiveDbPath } from "@/lib/db";

/** نسخهٔ قالب خط ژورنال فهرست‌ها */
export const LISTS_JOURNAL_VERSION = 1;

/** چهار فهرست + لایهٔ غنی‌سازی معاملات (دادهٔ گران‌بهای M3) */
export type ListsModel = "M1" | "M2" | "M3" | "M4" | "TXE";

/** پیکربندی هر مدل — کلیدها و مهر تازگی (برای مقایسهٔ بازپخش و مرز سنگ‌قبرها) */
export const MODEL_CONFIG: Record<
  ListsModel,
  { prisma: "propertyRecord" | "requestRecord" | "transactionRecord" | "expertRecord" | "transactionEnrichment"; pk: "id" | "txId"; natural: "propertyCode" | "requestCode" | "personnelCode" | null; ts: "updatedAt" | "syncedAt"; label: string }
> = {
  M1: { prisma: "propertyRecord", pk: "id", natural: "propertyCode", ts: "updatedAt", label: "آگهی‌ها" },
  M2: { prisma: "requestRecord", pk: "id", natural: "requestCode", ts: "updatedAt", label: "درخواست‌ها" },
  M3: { prisma: "transactionRecord", pk: "id", natural: null, ts: "syncedAt", label: "معاملات" },
  M4: { prisma: "expertRecord", pk: "id", natural: "personnelCode", ts: "syncedAt", label: "مشاوران" },
  TXE: { prisma: "transactionEnrichment", pk: "txId", natural: null, ts: "syncedAt", label: "غنی‌سازی معاملات" },
};

/** انواع خط ژورنال فهرست‌ها */
export type ListsJournalLineType = "row" | "purge_tombstone";

/** یک خط ژورنال — هر آنچه برای بازسازی کامل رکورد لازم است */
export interface ListsJournalLine {
  v: number;
  /** شناسهٔ رکورد در سطح زنجیره (model:pk — یکتا در بازپخش) */
  id: string;
  /** row — وضعیت ردیف (آخرین برنده) | purge_tombstone — سنگ‌قبر پاکسازی مالک */
  type: ListsJournalLineType;
  payload: {
    model: ListsModel;
    /** کلید فیزیکی ردیف (id/txId — پر شدن در بازپخشِ درج) */
    key: string;
    /** کلید طبیعی (propertyCode/requestCode/personnelCode) — برای سنگ‌قبر و جست‌وجو */
    naturalKey?: string | null;
    /** آخرین وضعیت ردیف (merge non-null در تناوب) */
    data?: Record<string, unknown> | null;
    /** فقط purge_tombstone — دامنهٔ حذف عمدی مالک */
    tombstone?: { scope: "natural" | "ids" | "all"; keys: string[] } | null;
  };
  /** ISO زمان اصلی ثبت — در بازپخش عیناً حفظ می‌شود */
  at: string;
  /** مبدأ نوشتن — دادهٔ فهرست‌ها از سینک دپارتمان‌ها می‌آید (system) */
  actorCode: string;
  prevHash: string;
  hash: string;
}

/** خط بی‌هش برای ساخت زنجیره‌دار */
export type ListsJournalBase = Omit<ListsJournalLine, "hash" | "prevHash">;

// ===================== مسیرها (رام‌شده به دیتابیس زنده — عین ژورنال مشتریان) =====================

function journalDir(): string {
  const dbPath = resolveLiveDbPath(undefined);
  if (dbPath) {
    const slash = dbPath.lastIndexOf("/");
    if (slash > 0) return dbPath.slice(0, slash);
  }
  return "db";
}

/**
 * نام پایهٔ ژورنال فهرست‌ها — «همراهِ فایل DB» (جداسازی محیط‌ها):
 *   تولید (custom.db) → custom.db.lists-journal.jsonl
 *   آزمون (resolveLiveDbPath=null — الگوی عین ژورنال مشتریان) → lists-journal.jsonl
 * یعنی ژورنالِ آزمون هرگز با ژورنال تولید هم‌نام نمی‌شود و برعکس.
 */
function listsJournalBaseName(): string {
  const dbPath = resolveLiveDbPath(undefined);
  if (!dbPath) return "lists-journal.jsonl"; // محیط آزمون — بدون پیشوند نام DB
  const base = dbPath.slice(dbPath.lastIndexOf("/") + 1);
  return `${base}.lists-journal.jsonl`;
}

function repoRootFromDb(): string {
  const dir = journalDir();
  const slash = dir.lastIndexOf("/");
  return slash > 0 ? dir.slice(0, slash) : ".";
}

/** مسیر ژورنال اصلی — کنار خود DB (همان دیسک پایدار) */
export function listsPrimaryJournalPath(): string {
  return `${journalDir()}/${listsJournalBaseName()}`;
}

/** قلعهٔ بقا (ossfs پایدار — همان لایهٔ بقاِ خود DB و رازهای بوت) */
export function listsFortressJournalPath(): string {
  return `${repoRootFromDb()}/upload/.data/${listsJournalBaseName()}`;
}

// ===================== زنجیرهٔ هش (ریاضی مشترک با ژورنال مشتریان) =====================

type CustomerChainBase = Parameters<typeof computeLineHash>[0];
type CustomerChainLine = Parameters<typeof verifyJournalChain>[0][number];

/** هش خط ژورنال فهرست‌ها = SHA256(محتوای لاگ + prevHash) — همان تابع مشترک */
export function listsLineHash(base: ListsJournalBase, prevHash: string): string {
  return computeLineHash(base as unknown as CustomerChainBase, prevHash);
}

/** سازندهٔ خط کامل زنجیره‌دار */
export function buildListsChainedLine(base: ListsJournalBase, prevHash: string): ListsJournalLine {
  // buildChainedLine فقط هش را از محتوا می‌سازد — ساختارِ payload عیناً حفظ می‌شود
  return buildChainedLine(base as unknown as CustomerChainBase, prevHash) as unknown as ListsJournalLine;
}

// ===================== نوشتن (هم‌گام + fsync — ریشهٔ دوام) =====================

/** افزودن پایدارِ یک متن به انتهای فایل — open('a') + write + fsync + close */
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

export interface ListsJournalWriteReport {
  primary: "ok" | "fail";
  fortress: "ok" | "fail";
}

/**
 * افزودن چند خط تازه به ژورنال‌های فهرست‌ها — «پیش از» نوشتن DB صدا زده می‌شود
 * (write-ahead). زنجیر درون-دسته‌ای عین ژورنال مشتریان: خط اول به آخرین هش فایل
 * زنجیر می‌شود و هر خط بعدی به هش خط پیشین. شکست هر مقصد، مقصد دیگر و DB و UNION
 * را نمی‌شکند (بهترین-تلاش — دکترین PN-041-R برای fsync روی FUSE).
 */
export function appendListsJournalLines(bases: ListsJournalBase[]): ListsJournalWriteReport {
  if (bases.length === 0) return { primary: "ok", fortress: "ok" };
  const buildText = (path: string): string => {
    let prev = lastChainHashFromDisk(path);
    const parts: string[] = [];
    for (const b of bases) {
      const line = buildListsChainedLine(b, prev);
      parts.push(JSON.stringify(line));
      prev = line.hash;
    }
    return parts.join("\n") + "\n";
  };
  let primary: "ok" | "fail" = "fail";
  let fortress: "ok" | "fail" = "fail";
  try {
    appendDurably(listsPrimaryJournalPath(), buildText(listsPrimaryJournalPath()));
    primary = "ok";
  } catch {
    primary = "fail"; // شکست ژورنال هرگز ثبت را متوقف نمی‌کند
  }
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    fs.appendFileSync(listsFortressJournalPath(), buildText(listsFortressJournalPath()), "utf8"); // بهترین-تلاش (ossfs — بدون fsync)
    fortress = "ok";
  } catch {
    fortress = "fail";
  }
  return { primary, fortress };
}

// ===================== خواندن و وارسی زنجیره =====================

const VALID_MODELS = new Set<ListsModel>(["M1", "M2", "M3", "M4", "TXE"]);
const VALID_TYPES = new Set<ListsJournalLineType>(["row", "purge_tombstone"]);

/** خواندن خطوط ژورنال فهرست‌ها از یک مسیر — خطوط خراب/ناتمام بی‌صدا رد می‌شوند */
export function readListsJournalLines(path: string): ListsJournalLine[] {
  const out: ListsJournalLine[] = [];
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
      const parsed = JSON.parse(s) as ListsJournalLine;
      if (
        parsed &&
        parsed.v === LISTS_JOURNAL_VERSION &&
        typeof parsed.id === "string" &&
        VALID_TYPES.has(parsed.type) &&
        parsed.payload &&
        VALID_MODELS.has(parsed.payload.model) &&
        typeof parsed.payload.key === "string" &&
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

/** وارسی زنجیره — هر خط باید hash = SHA256(محتوا + prevHash پیشین) بدهد */
export function verifyListsJournalChain(lines: ListsJournalLine[]): {
  ok: boolean;
  chained: number;
  brokenAtIndex: number | null;
} {
  return verifyJournalChain(lines as unknown as CustomerChainLine[]);
}

/** خطوط معتبر تا نقطهٔ شکست — پس از نخستین شکستِ هش اعتبار نیست (دستکاری‌ناپذیری) */
export function validListsPrefix(lines: ListsJournalLine[]): ListsJournalLine[] {
  return validPrefix(lines as unknown as CustomerChainLine[]) as unknown as ListsJournalLine[];
}

// ===================== سازنده‌های خط (قلاب‌های db.ts) =====================

/** شناسهٔ رکورد فهرست‌ها — cuid-گونه (زمان‌مرتب · بدون وابستگی بیرونی) */
export function makeListsRowId(): string {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `l${t}${r}`;
}

/** خط وضعیت ردیف — key = PK · naturalKey = کلید طبیعی · data = آخرین وضعیت */
export function rowLine(
  model: ListsModel,
  key: string,
  naturalKey: string | null | undefined,
  data: Record<string, unknown> | null,
): ListsJournalBase {
  return {
    v: LISTS_JOURNAL_VERSION,
    id: `${model}:${key}`,
    type: "row",
    payload: { model, key, naturalKey: naturalKey ?? null, data: data ?? null },
    at: new Date().toISOString(),
    actorCode: "system",
  };
}

/** خط سنگ‌قبر پاکسازی — حذفِ عمدی مالک (DIR-CHANGES-TILE-002) در ژورنال بقا:
 *  بازپخش ردیف‌های سنگ‌قبرشده را بازنمی‌گرداند و در DB هم برقرارشان می‌کند. */
export function tombstoneLine(
  model: ListsModel,
  scope: "natural" | "ids" | "all",
  keys: string[],
): ListsJournalBase {
  const stamp = makeListsRowId();
  return {
    v: LISTS_JOURNAL_VERSION,
    id: `${model}:tomb:${stamp}`,
    type: "purge_tombstone",
    payload: { model, key: stamp, naturalKey: null, data: null, tombstone: { scope, keys } },
    at: new Date().toISOString(),
    actorCode: "system",
  };
}
