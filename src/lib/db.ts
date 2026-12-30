import { PrismaClient } from '@prisma/client'
import { requestNormColumns, propertyNormColumns } from './search-norm'
// گام سوم (۲۰۲۶-۱۲-۳۰) — ژورنال بقای فهرستهای چهارگانه (lists-survival):
// همان $extends موجود، نقش تازه‌ای هم می‌گیرد: «پیش از» هر نوشتنِ DB روی پنج مدل
// فهرست‌ها (M1/M2/M3/M4/TXE)، خطِ ژورنال بقای فهرست‌ها را می‌نویسد (write-ahead).
import { journalListsWrite } from './lists-survival/hooks'

// ===================== PN-050 · دستور ۵ — دوام دیسک (WAL + checkpoint) =====================
/**
 * PN-050 (DIR-PN050-001 · دستور ۵) — دفاع در عمق داده:
 *   journal_mode=WAL (دیسک محلی) / DELETE (FUSE/ossfs — دکترین PN-041-R) ·
 *   synchronous=FULL · wal_autocheckpoint=100 · PRAGMA wal_checkpoint(TRUNCATE)
 *   پس از هر batch-commit (از مسیر journal.writeCommitted).
 *
 * مرزها (صادقانه):
 *   · journal_mode خاصیتِ «فایل DB» است و ماندگار است — یک بار تنظیم کافی است.
 *   · synchronous/wal_autocheckpoint per-connection اند — روی اتصال‌های
 *     Prisma با $executeRawUnsafe تنظیم می‌شوند (ایدمپوتنت؛ فراخوانی مکرر بی‌ضرر).
 *   · مسیر FUSE (upload/) هرگز WAL نمی‌گیرد — درس ۰۹:۰۱/۱۱:۴۳ شورا-ن۰۶۸
 *     (mmap آلوده + fsync بی‌نهایت) → همان‌جا DELETE می‌ماند.
 */

/** آیا مسیر DB روی لایهٔ پایدار FUSE است؟ (→ journal_mode=DELETE) */
export function isFusePath(p: string): boolean {
  return p.includes('/upload/')
}

/** مسیر فایل DB زنده از DATABASE_URL (پارامترهای اتصال کنده می‌شوند) */
export function resolveLiveDbPath(dbUrl: string | undefined, fallback = 'db/custom.db'): string | null {
  const url = dbUrl ?? process.env.DATABASE_URL ?? ''
  if (url.startsWith('file:')) {
    const bare = url.slice(5).split('?')[0]
    if (bare && !bare.includes('test')) return bare
    if (bare && bare.includes('test')) return null // تست — پراگما لازم ندارد
  }
  return url ? null : fallback || null
}

/**
 * تنظیم پراگماهای دوام — ایدمپوتنت، بی‌صدا در شکست (بوت هرگز برای pragma نمی‌ایستد).
 * همه از خود Prisma ($executeRawUnsafe/$queryRawUnsafe) — بدون وابستگی باندل
 * (bun:sqlite فقط در اسکریپت‌های runtime، نه در باندل Next).
 * journal_mode ماندگار است (خاصیت فایل DB)؛ بقیه per-connection (فراخوانی مکرر بی‌ضرر).
 */
export async function ensureDurabilityPragmas(client: PrismaClient, dbPath?: string | null): Promise<{ journalMode: string; synchronous?: number | string; walAutocheckpoint?: number | string }> {
  // ۱) مسیر زنده: محلی → WAL · FUSE → DELETE (دکترین PN-041-R — درس ۰۹:۰۱/۱۱:۴۳)
  const path = dbPath ?? resolveLiveDbPath(undefined)
  const wanted = path ? (isFusePath(path) ? 'DELETE' : 'WAL') : null

  let journalMode = 'unknown'
  if (wanted) {
    try {
      // ENGINE: sqlite-only — پراگمای ژورنال، خاص SQLite (دکترین WAL محلی/FUSE=DELETE · PN-041-R)
      const rows = (await client.$queryRawUnsafe(`PRAGMA journal_mode=${wanted};`)) as Array<{ journal_mode?: string }>
      journalMode = String(rows?.[0]?.journal_mode ?? wanted).toLowerCase()
    } catch {
      // best-effort — بوت ادامه می‌یابد (Prisma خودش ژورنال معتبر برمی‌دارد)
    }
  }

  // ۲) synchronous=FULL · wal_autocheckpoint=100 — روی اتصال(های) Prisma.
  // نکتهٔ SQLite (درس تست PN-050): هر PRAGMA مقدار-دار «ردیف» برمی‌گرداند →
  // باید از queryRawUnsafe رفت (executeRawUnsafe: «returned results not allowed»)؛
  // و چون درایور گاهی ردیفِ خودِ SET را خالی برمی‌گرداند، مقدار با «خواندنِ بازگشتی»
  // جداگانه شاهد می‌شود (honest witness — هر عدد = شاهد + مخرج).
  try {
    // ENGINE: sqlite-only — پراگماهای دوام، خاص SQLite (synchronous/wal_autocheckpoint)
    await client.$queryRawUnsafe('PRAGMA synchronous=FULL;') // ENGINE: sqlite-only
    await client.$queryRawUnsafe('PRAGMA wal_autocheckpoint=100;') // ENGINE: sqlite-only
    const syncRows = (await client.$queryRawUnsafe('PRAGMA synchronous;')) as Array<{ synchronous?: number | string }> // ENGINE: sqlite-only
    const walRows = (await client.$queryRawUnsafe('PRAGMA wal_autocheckpoint;')) as Array<{ wal_autocheckpoint?: number | string }> // ENGINE: sqlite-only
    return {
      journalMode,
      synchronous: syncRows?.[0]?.synchronous,
      walAutocheckpoint: walRows?.[0]?.wal_autocheckpoint,
    }
  } catch {
    // مسیر تست/FUSE — بی‌صدا
    return { journalMode }
  }
}

/**
 * پس از هر commit سنگین (batch سینک): TRUNCATE کردن WAL تا فایل .db-wal
 * بلافاصله خالی شود (معیار پذیرش دستور ۵). فقط وقتی WAL فعال است معنا دارد.
 * (PRAGMA wal_checkpoint ردیف برمی‌گرداند → queryRawUnsafe — درس تست PN-050)
 */
export async function checkpointWal(client: PrismaClient): Promise<{ busy: number; log: number; checkpointed: number } | null> {
  try {
    // ENGINE: sqlite-only — checkpoint قفل WAL، خاص SQLite
    const rows = (await client.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);')) as Array<{
      busy?: number
      log?: number
      checkpointed?: number
    }>
    return rows?.[0]
      ? { busy: Number(rows[0].busy ?? 0), log: Number(rows[0].log ?? 0), checkpointed: Number(rows[0].checkpointed ?? 0) }
      : null
  } catch {
    // DELETE-mode/FUSE — چیزی برای truncate نیست
    return null
  }
}

/**
 * پیکربندی لاگ Prisma — HOTFIX-06 (D1)
 * ------------------------------------------------------
 * `log: ['query']` دائمی در production ممنوع است: هر کوئری روی stdout
 * ثبت می‌شد (نویز، افشای داده در لاگ، بار I/O).
 *   توسعه:  ['warn', 'error'] — هشدارها دیده می‌شوند، کوئری‌ها نه
 *   تولید:  ['error']        — فقط خطاها
 */
export function resolvePrismaLogConfig(): Array<'query' | 'info' | 'warn' | 'error'> {
  return process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error']
}

/**
 * PN-027 · ۵-پ-۱/۲ (جلسهٔ ۰۳۴) — پسوند ستون‌های سایهٔ نرمال
 * ---------------------------------------------------------------------------
 * فیلترهای متنی M1/M2 اکنون در سطح SQL روی ستون‌های نرمال اعمال می‌شوند؛
 * بنابراین «هر» نوشتن در RequestRecord/PropertyRecord باید ستون‌های نرمال را
 * تازه کند. این پسوند در لایهٔ کلاینت مرکزی اعمال می‌شود تا هیچ مسیر نوشتن
 * (ثبت دستی · درج انبوه CRM · همگام‌سازی کاتالوگ · بذر تست‌ها) جا نیفتد —
 * درس تست PN-002 §۳-۵ که بذر مستقیم بدون نرمال نوشت و فیلتر خالی برگرداند.
 *
 * قواعد:
 *   · create/createMany/upsert.create → محاسبهٔ کامل از دادهٔ حاضر
 *   · update/upsert.update → اگر فیلد منبعی نوشته می‌شود: یک findFirst برای
 *     ادغام با مقادیر موجود (نوشتن جزئی کم‌بسامد است — هزینهٔ یک خواندن ایندکس‌دار)
 *   · updateMany با دادهٔ جزئی نام‌محور → هشدار قابل مشاهده + پرش (تازگی در نوشتن بعدی)
 *   · $executeRaw* از پسوند رد می‌شود — بک‌فیل/اسکریپت‌های خام خودشان مسؤول‌اند
 */

type AnyRecord = Record<string, unknown>

const REQ_SOURCE_FIELDS = ['customerName', 'rawCustomerName', 'customerMobile', 'sanadNames', 'actorName'] as const
const PROP_SOURCE_FIELDS = ['ownerName', 'rawOwnerName', 'ownerMobile', 'address', 'areaName', 'lineName'] as const

function hasFields(data: AnyRecord | undefined, fields: readonly string[]): boolean {
  return !!data && fields.some((f) => f in data)
}
function hasAllFields(data: AnyRecord | undefined, fields: readonly string[]): boolean {
  return !!data && fields.every((f) => f in data)
}
function pickPresent(data: AnyRecord, fields: readonly string[]): AnyRecord {
  const out: AnyRecord = {}
  for (const f of fields) if (f in data) out[f] = data[f]
  return out
}

async function mergeRequestSources(base: PrismaClient, where: AnyRecord, upd: AnyRecord): Promise<AnyRecord> {
  try {
    const existing = (await base.requestRecord.findFirst({
      where: where as never,
      select: { customerName: true, rawCustomerName: true, customerMobile: true, sanadNames: true, actorName: true },
    })) as AnyRecord | null
    return { ...(existing ?? {}), ...pickPresent(upd, REQ_SOURCE_FIELDS) }
  } catch {
    return pickPresent(upd, REQ_SOURCE_FIELDS)
  }
}

async function mergePropertySources(base: PrismaClient, where: AnyRecord, upd: AnyRecord): Promise<AnyRecord> {
  try {
    const existing = (await base.propertyRecord.findFirst({
      where: where as never,
      select: { ownerName: true, rawOwnerName: true, ownerMobile: true, address: true, areaName: true, lineName: true },
    })) as AnyRecord | null
    return { ...(existing ?? {}), ...pickPresent(upd, PROP_SOURCE_FIELDS) }
  } catch {
    return pickPresent(upd, PROP_SOURCE_FIELDS)
  }
}

/** هشدار ساخت‌یافته (قانون لاگ — فقط src/lib/logger مجاز است console بزند) */
async function warnNormStale(table: string): Promise<void> {
  try {
    const { logEvent } = await import('./logger')
    logEvent({
      level: 'warn',
      category: 'system',
      operation: 'search-norm-partial-update',
      status: 'ok',
      detail: { table, note: 'updateMany جزئی نام‌محور — ستون نرمال در نوشتن کامل بعدی تازه می‌شود' },
    })
  } catch {
    /* بهترین-تلاش */
  }
}

/**
 * گام سوم (۲۰۲۶-۱۲-۳۰) — کارخانهٔ قلاب‌های ژورنال بقای فهرست‌ها برای مدل‌هایی که
 * قلاب نرمال‌سازی جست‌وجو ندارند (M3 معاملات · M4 مشاوران · TXE غنی‌سازی):
 * هر عملیات نوشتن، پیش از اجرا در ژورنال بقای فهرست‌ها ثبت می‌شود (write-ahead).
 */
function makeListsJournalHooks(model: 'M3' | 'M4' | 'TXE') {
  // هر عملیات، قلاب خودش را می‌گیرد (args/query امضای یکسانی دارند)
  const wrap = (op: 'create' | 'createMany' | 'upsert' | 'update' | 'updateMany' | 'delete' | 'deleteMany') =>
    async ({ args, query }: { args: AnyRecord; query: (a: unknown) => Promise<unknown> }) => {
      journalListsWrite(model, op, args)
      return query(args)
    }
  return {
    create: wrap('create'),
    createMany: wrap('createMany'),
    upsert: wrap('upsert'),
    update: wrap('update'),
    updateMany: wrap('updateMany'),
    delete: wrap('delete'),
    deleteMany: wrap('deleteMany'),
  }
}

function createDbWithNormExtension(): PrismaClient {
  const base = new PrismaClient({ log: resolvePrismaLogConfig() })
  try {
    const extended = base.$extends({
      query: {
        requestRecord: {
          async create({ args, query }) {
            args.data = { ...(args.data as AnyRecord), ...requestNormColumns(args.data as AnyRecord) } as never
            journalListsWrite("M2", "create", args as unknown as AnyRecord)
            return query(args)
          },
          async createMany({ args, query }) {
            if (Array.isArray(args.data)) {
              args.data = args.data.map((d) => ({ ...(d as AnyRecord), ...requestNormColumns(d as AnyRecord) })) as never
            } else {
              args.data = { ...(args.data as AnyRecord), ...requestNormColumns(args.data as AnyRecord) } as never
            }
            journalListsWrite("M2", "createMany", args as unknown as AnyRecord)
            return query(args)
          },
          async upsert({ args, query }) {
            args.create = { ...(args.create as AnyRecord), ...requestNormColumns(args.create as AnyRecord) } as never
            const upd = args.update as AnyRecord
            if (hasFields(upd, REQ_SOURCE_FIELDS)) {
              args.update = { ...upd, ...requestNormColumns(await mergeRequestSources(base, args.where as AnyRecord, upd)) } as never
            }
            journalListsWrite("M2", "upsert", args as unknown as AnyRecord)
            return query(args)
          },
          async update({ args, query }) {
            const upd = args.data as AnyRecord
            if (hasFields(upd, REQ_SOURCE_FIELDS)) {
              args.data = { ...upd, ...requestNormColumns(await mergeRequestSources(base, args.where as AnyRecord, upd)) } as never
            }
            journalListsWrite("M2", "update", args as unknown as AnyRecord)
            return query(args)
          },
          async updateMany({ args, query }) {
            const upd = args.data as AnyRecord
            if (hasAllFields(upd, REQ_SOURCE_FIELDS)) {
              args.data = { ...upd, ...requestNormColumns(upd) } as never
            } else if (hasFields(upd, REQ_SOURCE_FIELDS)) {
              void warnNormStale("RequestRecord")
            }
            journalListsWrite("M2", "updateMany", args as unknown as AnyRecord)
            return query(args)
          },
          async delete({ args, query }) {
            journalListsWrite("M2", "delete", args as unknown as AnyRecord)
            return query(args)
          },
          async deleteMany({ args, query }) {
            journalListsWrite("M2", "deleteMany", args as unknown as AnyRecord)
            return query(args)
          },
        },
        propertyRecord: {
          async create({ args, query }) {
            args.data = { ...(args.data as AnyRecord), ...propertyNormColumns(args.data as AnyRecord) } as never
            journalListsWrite("M1", "create", args as unknown as AnyRecord)
            return query(args)
          },
          async createMany({ args, query }) {
            if (Array.isArray(args.data)) {
              args.data = args.data.map((d) => ({ ...(d as AnyRecord), ...propertyNormColumns(d as AnyRecord) })) as never
            } else {
              args.data = { ...(args.data as AnyRecord), ...propertyNormColumns(args.data as AnyRecord) } as never
            }
            journalListsWrite("M1", "createMany", args as unknown as AnyRecord)
            return query(args)
          },
          async upsert({ args, query }) {
            args.create = { ...(args.create as AnyRecord), ...propertyNormColumns(args.create as AnyRecord) } as never
            const upd = args.update as AnyRecord
            if (hasFields(upd, PROP_SOURCE_FIELDS)) {
              args.update = { ...upd, ...propertyNormColumns(await mergePropertySources(base, args.where as AnyRecord, upd)) } as never
            }
            journalListsWrite("M1", "upsert", args as unknown as AnyRecord)
            return query(args)
          },
          async update({ args, query }) {
            const upd = args.data as AnyRecord
            if (hasFields(upd, PROP_SOURCE_FIELDS)) {
              args.data = { ...upd, ...propertyNormColumns(await mergePropertySources(base, args.where as AnyRecord, upd)) } as never
            }
            journalListsWrite("M1", "update", args as unknown as AnyRecord)
            return query(args)
          },
          async updateMany({ args, query }) {
            const upd = args.data as AnyRecord
            if (hasAllFields(upd, PROP_SOURCE_FIELDS)) {
              args.data = { ...upd, ...propertyNormColumns(upd) } as never
            } else if (hasFields(upd, PROP_SOURCE_FIELDS)) {
              void warnNormStale("PropertyRecord")
            }
            journalListsWrite("M1", "updateMany", args as unknown as AnyRecord)
            return query(args)
          },
          async delete({ args, query }) {
            journalListsWrite("M1", "delete", args as unknown as AnyRecord)
            return query(args)
          },
          async deleteMany({ args, query }) {
            journalListsWrite("M1", "deleteMany", args as unknown as AnyRecord)
            return query(args)
          },
        },
        // ── گام سوم: بقیهٔ فهرستهای چهارگانه — M3 معاملات · M4 مشاوران · TXE غنی‌سازی ──
        transactionRecord: makeListsJournalHooks("M3"),
        expertRecord: makeListsJournalHooks("M4"),
        transactionEnrichment: makeListsJournalHooks("TXE"),
      },
    })
    return extended as unknown as PrismaClient
  } catch (e) {
    void (async () => {
      try {
        const { logEvent } = await import('./logger')
        logEvent({ level: 'warn', category: 'system', operation: 'search-norm-init', status: 'fail', detail: { error: String(e) } })
      } catch {
        /* بهترین-تلاش */
      }
    })()
    return base
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db = globalForPrisma.prisma ?? createDbWithNormExtension()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
