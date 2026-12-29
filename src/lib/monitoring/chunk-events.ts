/**
 * monitoring/chunk-events.ts — رخدادنگار «چانک ۴۰۴» (شورا · گام اول · بند ۱ — ۲۰۲۶-۱۲-۳۰)
 * ------------------------------------------------------------------------------------------------
 * رخداد شفاف گزارش‌شده در DIR-CUSTOMERS-TILE-001: «یک‌بار چانک استاتیک ۴۰۴ شد — با
 * ری‌استارت فرزند درمان شد». شورا پرسید: آیا این رخداد در لاگ مانیتورینگ ثبت شد؟
 * پاسخ صادقانه: خیر — فقط در گزارش نهایی ذکر شد و هیچ ردی در لاگ‌ها نماند.
 *
 * این ماژول همان رخدادنگار پیشنهادی شورا است تا «الگوهای مشابه کشف شوند»:
 *   · هر درخواست /_next/static/* که فایلش روی دیسک نباشد (چانک بیلد کهنه پس از سواپ،
 *     یا هر الگوی مشابه) یک رویداد JSONL دیرپا ثبت می‌کند.
 *   · دو مقصد — عین دکترین ژورنال بقای مشتریان: کنار خود DB (fsync هم‌گام) +
 *     قلعهٔ بقا upload/.data/ (بهترین-تلاش — دکترین PN-041-R برای FUSE).
 *   · الگوی کشف‌پذیر: هر خط = {ts, path, buildId} → تحلیل زمانی/الگویی مستقیم ممکن است.
 *   · ضد-سیلاب: هر مسیر یکتا حداکثر یک رویداد در پنجرهٔ ۳۰ دقیقه (یک چانک گم‌شده
 *     صدها درخواست می‌زند؛ یک خط کافی است تا الگو دیده شود).
 *   · هیچ‌وقت سرو‌دهی را نمی‌شکند: هر خطا بی‌صدا بلعیده می‌شود (best-effort).
 */

import { join } from "node:path";

/** نسخهٔ قالب رویداد */
export const CHUNK_EVENT_VERSION = 1;

/** یک رویداد چانک-۴۰۴ */
export interface ChunkEvent {
  v: number;
  /** ISO زمان رخداد */
  ts: string;
  /** مسیر درخواست‌شده — مثلاً /_next/static/chunks/xxxx.js */
  path: string;
  /** BUILD_ID در لحظهٔ رخداد (فایل .next/BUILD_ID — با کش ۶۰ثانیه) */
  buildId: string | null;
}

/** پنجرهٔ ضد-سیلاب: هر مسیر یکتا حداکثر یک رویداد در ۳۰ دقیقه */
const DEDUPE_WINDOW_MS = 30 * 60 * 1000;

/** حافظهٔ ضد-سیلاب (per-process) — مسیر → آخرین epoch ثبت‌شده */
const seenPaths = new Map<string, number>();

/** دو مقصد رخدادنگار — عین الگوی ژورنال بقای مشتریان */
export function chunkEventPaths(root: string = process.cwd()): { primary: string; fortress: string } {
  return {
    primary: join(root, "db", "chunk-404-events.jsonl"),
    fortress: join(root, "upload", ".data", "chunk-404-events.jsonl"),
  };
}

/** کش BUILD_ID — خواندن فایل حداکثر یک‌بار در دقیقه (بهترین-تلاش) */
let buildIdCache: { value: string | null; at: number } = { value: null, at: 0 };

function currentBuildId(root: string): string | null {
  const now = Date.now();
  if (now - buildIdCache.at < 60_000) return buildIdCache.value;
  let value: string | null = null;
  try {
    const fs = require("node:fs") as typeof import("node:fs");
    value = fs.readFileSync(join(root, ".next", "BUILD_ID"), "utf8").trim() || null;
  } catch {
    value = null;
  }
  buildIdCache = { value, at: now };
  return value;
}

/** افزودن پایدار به انتهای فایل — open('a') + write + fsync + close (عین journal.ts) */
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

/**
 * ثبت رویداد چانک-۴۰۴ — دو مقصد، ضد-سیلاب، هرگز نمی‌اندازد.
 * خروجی: true یعنی در این فراخوانی رویداد تازه‌ای ثبت شد (پنجرهٔ ضد-سیلاب باز بود).
 */
export function logChunk404(path: string, root: string = process.cwd()): boolean {
  const now = Date.now();
  const last = seenPaths.get(path) ?? 0;
  if (now - last < DEDUPE_WINDOW_MS) return false; // ضد-سیلاب: همین مسیر همین‌اواخر ثبت شده
  seenPaths.set(path, now);

  const ev: ChunkEvent = {
    v: CHUNK_EVENT_VERSION,
    ts: new Date().toISOString(),
    path,
    buildId: currentBuildId(root),
  };
  const line = JSON.stringify(ev) + "\n";
  const paths = chunkEventPaths(root);
  const fs = require("node:fs") as typeof import("node:fs");
  try {
    fs.mkdirSync(join(root, "db"), { recursive: true }); // والد همیشه آماده — حتی ریشهٔ تازه
    appendDurably(paths.primary, line); // دیسک DB — fsync هم‌گام
  } catch {
    /* سکوت — رخدادنگار هرگز سرویس را نمی‌بندد */
  }
  try {
    fs.mkdirSync(join(root, "upload", ".data"), { recursive: true });
    fs.appendFileSync(paths.fortress, line, "utf8"); // قلعهٔ بقا — بهترین-تلاش
  } catch {
    /* best-effort (دکترین PN-041-R — fsync روی FUSE ممنوع) */
  }
  return true;
}

/** خواندن آخرین رویدادها (از مقصد اصلی؛ اگر خالی بود از قلعه) — برای /api/health و تحلیل الگو */
export function readChunkEvents(maxLines = 200, root: string = process.cwd()): ChunkEvent[] {
  const paths = chunkEventPaths(root);
  const readOne = (p: string): string[] => {
    try {
      const fs = require("node:fs") as typeof import("node:fs");
      const size = fs.statSync(p).size;
      const len = Math.min(size, 128 * 1024); // حداکثر ۱۲۸KB از دنباله — کافی برای الگو
      if (len <= 0) return [];
      const fh = fs.openSync(p, "r");
      try {
        const buf = Buffer.alloc(len);
        fs.readSync(fh, buf, 0, len, size - len);
        return buf.toString("utf8").split("\n").filter((s) => s.trim());
      } finally {
        fs.closeSync(fh);
      }
    } catch {
      return [];
    }
  };
  let raw = readOne(paths.primary);
  if (raw.length === 0) raw = readOne(paths.fortress);
  const out: ChunkEvent[] = [];
  for (const l of raw) {
    try {
      const parsed = JSON.parse(l) as ChunkEvent;
      if (parsed && parsed.v === CHUNK_EVENT_VERSION && typeof parsed.path === "string") out.push(parsed);
    } catch {
      /* خط ناقص — رد */
    }
  }
  return out.slice(-maxLines);
}

/** خلاصهٔ کشف‌پذیر برای /api/health — شمار ۷ روز گذشته + آخرین رخداد */
export function chunk404Summary(root: string = process.cwd()): {
  count7d: number;
  lastAt: string | null;
  lastPath: string | null;
} {
  const events = readChunkEvents(500, root);
  const weekAgo = Date.now() - 7 * 86400000;
  let count7d = 0;
  for (const e of events) {
    const t = Date.parse(e.ts);
    if (Number.isFinite(t) && t >= weekAgo) count7d += 1;
  }
  const last = events.length > 0 ? events[events.length - 1] : null;
  return { count7d, lastAt: last?.ts ?? null, lastPath: last?.path ?? null };
}
