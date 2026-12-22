/**
 * heal-stuck-states.ts — DIR-ARM-CHAIN-V2 · شفای وضعیت‌های چسبیده + صداقت مرگ زنجیره
 * ---------------------------------------------------------------------------
 * الف) list-mX گیرکرده در running بی‌نگهبان (شاهد: list-m1 stage=enrich از
 *     ۰۴:۰۵ ۲۰۲۶-۱۲-۱۶ که با شکست 401 مُرد و هرگز وضعیت پایانی ننوشت) →
 *     failed با علت صادقانه.
 * ب) خزانهٔ ARM master: اگر مبدأ زنجیرهٔ تمدید را قطعاً رد کرده باشد (شاهد:
 *     400 «عدم احراز هویت») وضعیت auth_required ثبت می‌شود تا Cooldown تمدید
 *     فعال و پیام اقدام‌پذیر در UI ظاهر شود. ورود تازهٔ مالک آن را می‌شکند.
 *
 * اجرا: bun --smol run scripts/dir-arm-chain-v2/heal-stuck-states.ts
 * صادقانه idempotent است — اجرای دوباره بی‌اثر است.
 */
import { db } from "@/lib/db";
import type { PrismaClient } from "@prisma/client";

const STALE_RUNNING_MIN = 15;

async function healStuckRunning(db: PrismaClient): Promise<void> {
  for (const jobId of ["list-m1-arm-listings", "list-m2-arm-requests", "list-m3-transactions", "list-m4-experts"]) {
    const row = await db.syncJobState.findUnique({ where: { jobId } });
    if (row?.status !== "running") continue;
    const ageMin = (Date.now() - row.updatedAt.getTime()) / 60_000;
    if (ageMin < STALE_RUNNING_MIN) continue;
    // قفل زنده؟ اگر کسی واقعاً در حال اجراست دست نمی‌زنیم
    const lock = await db.jobLock.findFirst({ where: { jobId: `update:${jobId.includes("m1") ? "m1" : jobId.includes("m2") ? "m2" : jobId.includes("m3") ? "m3" : "m4"}` } }).catch(() => null);
    const lockFresh = lock && lock.expiresAt.getTime() > Date.now();
    if (lockFresh) {
      console.log(`${jobId}: running با قفل زنده (${lock.instanceId}) — دست نمی‌زنیم`);
      continue;
    }
    const detail = row.detailJson ? (JSON.parse(row.detailJson) as Record<string, unknown>) : {};
    await db.syncJobState.update({
      where: { jobId },
      data: {
        status: "failed",
        detailJson: JSON.stringify({
          ...detail,
          error: "اجرای قبلی این فهرست بی‌نگهبان رها شد (فرایند اجراکننده از میان رفت) — چرخهٔ بعدی خودکار ادامه می‌دهد.",
          healedAt: new Date().toISOString(),
        }),
      },
    });
    console.log(`${jobId}: running کهنه (${Math.round(ageMin)}m) → failed با علت صادقانه`);
  }
}

async function main(): Promise<void> {
  await healStuckRunning(db);
  // مرگ زنجیرهٔ تمدید — فقط اگر رد قطعی مبدأ در شواهد باشد (lastError خزانه یا
  // وضعیت موجود auth_required). این اسکریپت علامت را «تازه» نمی‌کند که Cooldown
  // بی‌دلیل عقب بیفتد؛ فقط در نبودش و با شاهدِ رد مبدأ می‌نویسد.
  const master = await db.armConnection.findUnique({ where: { ownerKey: "master" } });
  if (master && master.status !== "auth_required" && /عدم احراز هویت|InvalidData/i.test(master.lastError ?? "")) {
    await db.armConnection.update({
      where: { ownerKey: "master" },
      data: { status: "auth_required" },
    });
    console.log("arm master vault: auth_required (بر پایهٔ شاهد رد مبدأ در lastError)");
  } else {
    console.log("arm master vault status:", master?.status ?? "none", "— دست نخورد");
  }
  await db.$disconnect();
}
main().catch((e) => { console.error("FATAL", e); process.exit(1); });
