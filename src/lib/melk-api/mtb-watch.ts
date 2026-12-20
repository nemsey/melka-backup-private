/**
 * mtb-watch.ts — DIR-MKT-EXTRACT-GO-003 · فاز ۷ — پایش ۲۴ ساعتهٔ سینک MTB
 * ---------------------------------------------------------------------------
 * تصمیم تأییدشدهٔ مالک (بخش ۰ · بند ۳): «پایش ۲۴ ساعتهٔ سینک MTB».
 *
 * · Job Worker با شناسهٔ mtb-watch-24h — هر ۶ ساعت (۴ اجرا در ۲۴ ساعت).
 * · هر اجرا: خواندن SyncJobState چهار کاشی MTB (M1..M4) + حکم صادقانه:
 *     سبز  = وضعیت سالم و تازه‌تر از ۲۴ ساعت
 *     زرد  = تازگی ≥ ۲۴ ساعت (هم‌ارز آستانهٔ warn نظام DIAG — p10-core)
 *     قرمز = وضعیت failed یا تازگی ≥ ۴۸ ساعت (هم‌ارز آستانهٔ fail)
 * · همهٔ سبز → AuditLog(MTB_WATCH_OK)؛ وگرنه AuditLog(MTB_SYNC_STALE, {tile, age_hours, detail})
 * · پس از ۴ اجرا کار خودش بازنشسته می‌شود (retired — دیگر چیزی ثبت نمی‌کند).
 * · نمایش صادقانه در کارت تنظیمات (GET /api/mtb-watch) — نه هشدار تعطیل‌کننده.
 */

import type { PrismaClient } from "@prisma/client";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const REPO_ROOT = process.env.MELKA_REPO_DIR ?? "/home/z/my-project";
const WITNESS_PATH = join(REPO_ROOT, "upload/.runtime/mtb-watch.json");

/** شناسهٔ کار Worker + ردیف SyncJobState شمارندهٔ اجراها */
export const MTB_WATCH_JOB_ID = "mtb-watch-24h";
export const MTB_WATCH_TOTAL_RUNS = 4;
export const MTB_WATCH_INTERVAL_MS = 6 * 60 * 60_000;

/** چهار کاشی MTB — عین JOB_IDS.listM1..M4 (منبع یگانه در job-state.ts) */
export const MTB_WATCH_TILES: ReadonlyArray<{ jobId: string; tile: string; fa: string }> = [
  { jobId: "list-m1-arm-listings", tile: "M1", fa: "آگهی‌ها" },
  { jobId: "list-m2-arm-requests", tile: "M2", fa: "درخواست‌ها" },
  { jobId: "list-m3-transactions", tile: "M3", fa: "معاملات" },
  { jobId: "list-m4-experts", tile: "M4", fa: "کارشناسان" },
];

/** آستانه‌های هم‌ارز نظام DIAG (p10-core): ≥۲۴س زرد · ≥۴۸س قرمز */
export const MTB_WATCH_WARN_H = 24;
export const MTB_WATCH_FAIL_H = 48;

export interface MtbTileStatus {
  tile: string;
  jobId: string;
  jobStatus: string | null;
  ageHours: number | null;
  level: "green" | "yellow" | "red";
  detailFa: string;
}

export interface MtbWatchReport {
  at: string;
  tiles: MtbTileStatus[];
  allGreen: boolean;
  verdict: "green" | "yellow" | "red";
  runsDone: number;
  totalRuns: number;
  retired: boolean;
}

function agoFa(hours: number): string {
  if (hours < 1) return "کمتر از یک ساعت پیش";
  if (hours < 24) return `${Math.round(hours)} ساعت پیش`;
  return `${Math.round(hours / 24)} روز پیش`;
}

/** محاسبهٔ زندهٔ وضعیت چهار کاشی از SyncJobState — بدون AuditLog (برای UI/API) */
export async function computeMtbWatch(db: PrismaClient): Promise<{ at: string; tiles: MtbTileStatus[]; allGreen: boolean; verdict: MtbWatchReport["verdict"] }> {
  const rows = await db.syncJobState.findMany({
    where: { jobId: { in: MTB_WATCH_TILES.map((t) => t.jobId) } },
  });
  const byJob = new Map(rows.map((r) => [r.jobId, r]));
  const now = Date.now();
  const tiles: MtbTileStatus[] = MTB_WATCH_TILES.map((t) => {
    const row = byJob.get(t.jobId);
    if (!row) {
      return { tile: t.tile, jobId: t.jobId, jobStatus: null, ageHours: null, level: "red" as const, detailFa: "هیچ سینکی ثبت نشده است" };
    }
    const ageHours = (now - row.updatedAt.getTime()) / 3_600_000;
    const failed = row.status === "failed";
    const level: MtbTileStatus["level"] = failed || ageHours >= MTB_WATCH_FAIL_H ? "red" : ageHours >= MTB_WATCH_WARN_H ? "yellow" : "green";
    const detailFa = failed
      ? `آخرین وضعیت سینک: خطا (${agoFa(ageHours)})`
      : ageHours >= MTB_WATCH_FAIL_H
        ? `سینک کهنه است — ${agoFa(ageHours)}`
        : ageHours >= MTB_WATCH_WARN_H
          ? `تأخیر تازگی — ${agoFa(ageHours)}`
          : `سینک تازه است (${agoFa(ageHours)})`;
    return { tile: t.tile, jobId: t.jobId, jobStatus: row.status, ageHours: Math.round(ageHours * 10) / 10, level, detailFa };
  });
  const allGreen = tiles.every((t) => t.level === "green");
  const verdict: MtbWatchReport["verdict"] = tiles.some((t) => t.level === "red") ? "red" : tiles.some((t) => t.level === "yellow") ? "yellow" : "green";
  return { at: new Date().toISOString(), tiles, allGreen, verdict };
}

/** شمارندهٔ اجراها از SyncJobState خود کار */
async function readRunsDone(db: PrismaClient): Promise<number> {
  const row = await db.syncJobState.findUnique({ where: { jobId: MTB_WATCH_JOB_ID } }).catch(() => null);
  if (!row?.detailJson) return 0;
  try {
    const d = JSON.parse(row.detailJson) as { runsDone?: number };
    return typeof d.runsDone === "number" ? d.runsDone : 0;
  } catch {
    return 0;
  }
}

/** اجرای کامل کار پایش (Worker · شاهد AuditLog + فایل) — پس از ۴ اجرا بازنشسته */
export async function runMtbWatchJob(db: PrismaClient): Promise<MtbWatchReport & { skipped?: boolean }> {
  const runsDone = await readRunsDone(db);
  if (runsDone >= MTB_WATCH_TOTAL_RUNS) {
    // بازنشسته — صدای اضافه نمی‌دهد؛ فقط گزارش حاضر را برمی‌گرداند
    const live = await computeMtbWatch(db);
    return { ...live, runsDone, totalRuns: MTB_WATCH_TOTAL_RUNS, retired: true, skipped: true };
  }

  const live = await computeMtbWatch(db);
  const newRunsDone = runsDone + 1;
  const retired = newRunsDone >= MTB_WATCH_TOTAL_RUNS;

  // شاهد AuditLog (قانون ۲۰) — یک ردیف در هر اجرا
  if (live.allGreen) {
    await db.auditLog
      .create({
        data: {
          action: "MTB_WATCH_OK",
          actor: `worker:${MTB_WATCH_JOB_ID}`,
          detail: JSON.stringify({ run: newRunsDone, of: MTB_WATCH_TOTAL_RUNS, tiles: live.tiles.map((t) => `${t.tile}:${t.level}`) }),
        },
      })
      .catch(() => undefined);
  } else {
    for (const t of live.tiles.filter((x) => x.level !== "green")) {
      await db.auditLog
        .create({
          data: {
            action: "MTB_SYNC_STALE",
            actor: `worker:${MTB_WATCH_JOB_ID}`,
            detail: JSON.stringify({ run: newRunsDone, of: MTB_WATCH_TOTAL_RUNS, tile: t.tile, age_hours: t.ageHours, detail: t.detailFa, jobStatus: t.jobStatus }),
          },
        })
        .catch(() => undefined);
    }
  }

  // شمارنده + وضعیت کار خودش
  await db.syncJobState
    .upsert({
      where: { jobId: MTB_WATCH_JOB_ID },
      create: {
        jobId: MTB_WATCH_JOB_ID,
        jobKind: "sync",
        status: retired ? "done" : "running",
        detailJson: JSON.stringify({ runsDone: newRunsDone, totalRuns: MTB_WATCH_TOTAL_RUNS, retired, startedBy: "DIR-MKT-EXTRACT-GO-003/phase7", lastRunAt: live.at }),
      },
      update: {
        status: retired ? "done" : "running",
        detailJson: JSON.stringify({ runsDone: newRunsDone, totalRuns: MTB_WATCH_TOTAL_RUNS, retired, startedBy: "DIR-MKT-EXTRACT-GO-003/phase7", lastRunAt: live.at }),
      },
    })
    .catch(() => undefined);

  // فایل شاهد برای UI (بهترین-تلاش)
  const report: MtbWatchReport = { ...live, runsDone: newRunsDone, totalRuns: MTB_WATCH_TOTAL_RUNS, retired };
  try {
    mkdirSync(join(REPO_ROOT, "upload/.runtime"), { recursive: true });
    writeFileSync(WITNESS_PATH, JSON.stringify(report, null, 2));
  } catch { /* شاهد بهترین-تلاش */ }
  return report;
}

/** خواندن شاهد آخرین اجرا (UI) — نبود = null صادقانه */
export function readMtbWatchWitness(): (MtbWatchReport & { at: string }) | null {
  try {
    return JSON.parse(readFileSync(WITNESS_PATH, "utf8")) as MtbWatchReport & { at: string };
  } catch {
    return null;
  }
}

/**
 * نمای کامل برای روت API (PN-012 بند ۱.۳ — مرز Repository: صفر db.* در روت‌ها؛
 * کل دسترسی DB اینجا در لایهٔ سرویس انجام می‌شود).
 */
export async function mtbWatchStatus(): Promise<{
  live: { at: string; tiles: MtbTileStatus[]; allGreen: boolean; verdict: MtbWatchReport["verdict"] };
  witness: (MtbWatchReport & { at: string }) | null;
  runsDone: number;
  totalRuns: number;
  retired: boolean;
  jobStatus: string | null;
}> {
  const { db } = await import("@/lib/db");
  const live = await computeMtbWatch(db);
  const witness = readMtbWatchWitness();
  const stateRow = await db.syncJobState.findUnique({ where: { jobId: MTB_WATCH_JOB_ID } }).catch(() => null);
  let runsDone = 0;
  let retired = false;
  if (stateRow?.detailJson) {
    try {
      const d = JSON.parse(stateRow.detailJson) as { runsDone?: number; retired?: boolean };
      runsDone = typeof d.runsDone === "number" ? d.runsDone : 0;
      retired = Boolean(d.retired);
    } catch { /* صادقانه صفر */ }
  }
  return { live, witness, runsDone, totalRuns: MTB_WATCH_TOTAL_RUNS, retired, jobStatus: stateRow?.status ?? null };
}
