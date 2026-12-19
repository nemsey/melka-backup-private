/**
 * sync-ledger.ts — دفتر کل زنجیره‌شدهٔ همگام‌سازی (Hash-Chained Sync Ledger)
 * DIR-HYPER-RESILIENCE-002 (ارتقای ۲ · گام دوم — Hyper-Resilience v2.0)
 * ---------------------------------------------------------------------------
 * «هر همگام‌سازی ثبت و زنجیرهٔ هش آن تضمین می‌شود؛ هرگونه شکاف یا دستکاری
 *  در روند سینک فوراً در DIAG تشخیص داده می‌شود.»
 *
 * زنجیره per (department × entityType): هر ردیف prevHash ردیف قبلِ خود را دارد؛
 * entryHash = sha256(department|entityType|batchId|rowsUpserted|rowsSkipped|
 * watermarkFrom|watermarkTo|prevHash). باز-بازیابی زنجیره با verifySyncLedger:
 *   · recompute prevHash پیوستگی ← شکاف (گپ) = تلوتلو
 *   · recompute entryHash ← هر تغییر ردیف گذشته = دستکاری
 * قانون دادهٔ مقدس: دفتر کل فقط append است — هیچ ردیفی هرگز UPDATE/DELETE نمی‌شود.
 */

import type { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { db as defaultDb } from "@/lib/db";

export type LedgerEntityType = "M1" | "M2" | "M3" | "M4";

export interface LedgerEntryInput {
  department: string;
  entityType: LedgerEntityType;
  batchId: string;
  rowsUpserted: number;
  rowsSkipped: number;
  watermarkFrom?: string | null;
  watermarkTo?: string | null;
}

export const LEDGER_GENESIS_HASH = "GENESIS";

/** هش یک ردیف دفتر کل — مادهٔ خام الزاماً مرتب و پایدار */
export function computeEntryHash(entry: {
  department: string;
  entityType: string;
  batchId: string;
  rowsUpserted: number;
  rowsSkipped: number;
  watermarkFrom?: string | null;
  watermarkTo?: string | null;
  prevHash: string;
}): string {
  const material = [
    entry.department,
    entry.entityType,
    entry.batchId,
    String(entry.rowsUpserted),
    String(entry.rowsSkipped),
    entry.watermarkFrom ?? "",
    entry.watermarkTo ?? "",
    entry.prevHash,
  ].join("|");
  return createHash("sha256").update(material, "utf8").digest("hex");
}

/** افزودن ردیف تازه به زنجیرهٔ (department × entityType) — append-only */
export async function appendLedgerEntry(
  dbParam: PrismaClient | null,
  input: LedgerEntryInput,
): Promise<{ entryHash: string; prevHash: string; chainLength: number } | null> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  try {
    return await db.$transaction(async (tx) => {
      // DIR-ARM-CHAIN-V2 — مرتب‌سازی قطعی (timestamp + id): دو ردیف در همان
      // میلی‌ثانیه می‌توانند زنجیره را مبهم کنند؛ id (cuid) تای‌بریک می‌شود.
      const last = await tx.syncLedger.findFirst({
        where: { department: input.department, entityType: input.entityType },
        orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      });
      const prevHash = last?.entryHash ?? LEDGER_GENESIS_HASH;
      const entryHash = computeEntryHash({ ...input, prevHash });
      await tx.syncLedger.create({
        data: {
          department: input.department,
          entityType: input.entityType,
          batchId: input.batchId,
          rowsUpserted: input.rowsUpserted,
          rowsSkipped: input.rowsSkipped,
          watermarkFrom: input.watermarkFrom ?? null,
          watermarkTo: input.watermarkTo ?? null,
          prevHash,
          entryHash,
        },
      });
      const chainLength = await tx.syncLedger.count({ where: { department: input.department, entityType: input.entityType } });
      return { entryHash, prevHash, chainLength };
    });
  } catch {
    // ثبت دفتر بهترین-تلاش است — سینک داده هرگز به‌خاطر دفتر کل نمی‌شکند (قانون ۱۸)
    return null;
  }
}

/** نتیجهٔ راستی‌آزمایی یک زنجیرهٔ (department × entityType) */
export interface ChainVerification {
  department: string;
  entityType: string;
  entries: number;
  brokenAtBatchId: string | null;
  tamperedAtBatchId: string | null;
  genesisOk: boolean;
  valid: boolean;
}

/** راستی‌آزمایی زنجیرهٔ هش — تشخیص فوری گپ/دستکاری (بند DIAG حکم) */
export async function verifySyncLedger(
  dbParam: PrismaClient | null,
  filter?: { department?: string; entityType?: string },
): Promise<ChainVerification[]> {
  const db = (dbParam ?? defaultDb) as unknown as PrismaClient;
  const groups = await db.syncLedger.groupBy({
    by: ["department", "entityType"],
    where: filter?.department || filter?.entityType
      ? {
          department: filter?.department ?? undefined,
          entityType: filter?.entityType ?? undefined,
        }
      : undefined,
  });
  const out: ChainVerification[] = [];
  for (const g of groups) {
    const rows = await db.syncLedger.findMany({
      where: { department: g.department, entityType: g.entityType },
      orderBy: [{ timestamp: "asc" }, { id: "asc" }],
    });
    let expectPrev = LEDGER_GENESIS_HASH;
    let brokenAtBatchId: string | null = null;
    let tamperedAtBatchId: string | null = null;
    for (const r of rows) {
      if (r.prevHash !== expectPrev) {
        brokenAtBatchId ??= r.batchId; // گپ — ردیفی جا افتاده یا حذف شده
      }
      const recomputed = computeEntryHash(r);
      if (recomputed !== r.entryHash) {
        tamperedAtBatchId ??= r.batchId; // دستکاری — محتوای گذشته تغییر کرده
      }
      expectPrev = r.entryHash;
    }
    out.push({
      department: g.department,
      entityType: g.entityType,
      entries: rows.length,
      brokenAtBatchId,
      tamperedAtBatchId,
      genesisOk: rows.length === 0 || rows[0].prevHash === LEDGER_GENESIS_HASH,
      valid: brokenAtBatchId === null && tamperedAtBatchId === null,
    });
  }
  return out;
}

export const SYNC_LEDGER_MODULE_ID = "dir-hyper-resilience-002/sync-ledger/v1";
