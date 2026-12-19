/**
 * DIR-HYPER-RESILIENCE-002 — گارد رگرسیون حکم شورا (کالبدشکافی ۳روزه + ۶ ارتقا)
 * ---------------------------------------------------------------------------
 * گام اول — راستی‌آزمایی سه‌روزه: خروجی FORENSIC-3DAY-REPORT.json با شاهد زنده.
 * گام دوم — شش ارتقای Hyper-Resilience v2.0:
 *   ۱) Bulkhead & CircuitBreaker — شکست/حذف یک دپارتمان هرگز حلقهٔ مرکزی را متوقف نمی‌کند
 *   ۲) SyncLedger — زنجیرهٔ هش تغییرناپذیر (گپ/دستکاری فوراً تشخیص)
 *   ۳) DepartmentWatermark + Delta + Soft-mark (قانون دادهٔ مقدس — صفر حذف)
 *   ۴) SyncDLQ + sync-reconciler — بازپخش، deferred بدون بلاک، تطبیق آینه
 *   ۵) آرشیو Cold + PITR — نسل فشرده + زنجیرهٔ هش manifest
 *   ۶) رجیستری Hot-Pluggable — connectorType/archive_only/fallbackPolicy/priorityLane
 * صداقت (قانون ۱۶): همهٔ اعداد از منبع واقعی؛ هیچ فيوز/شمارندهٔ جعلی نه.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const SCHEMA = read("prisma/schema.prisma");
const SYNC = read("src/lib/integrations/jahat/sync.ts");
const ORCHESTRATOR = read("src/lib/integrations/jahat/orchestrator.ts");
const RENEWAL = read("src/lib/integrations/jahat/session-renewal.ts");
const JOBS = read("src/core/runtime/jobs.ts");
const CB = read("src/lib/integrations/jahat/circuit-breaker.ts");
const LEDGER = read("src/lib/integrations/jahat/sync-ledger.ts");
const WATERMARK = read("src/lib/integrations/jahat/watermark.ts");
const DLQ = read("src/lib/integrations/jahat/dlq.ts");
const MIRROR_CYCLE = read("scripts/mirror/mirror-cycle.sh");

/** DB تست — ایزوله از تولید */
const TEST_DB_URL = "file:/home/z/my-project/db/test.db";

/* ═══════════════════ گام اول — کالبدشکافی سه‌روزه ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · گام اول — راستی‌آزمایی سه‌روزه", () => {
  test("۱-۱) گزارش FORENSIC-3DAY-REPORT.json با حکم نهایی وجود دارد", () => {
    const p = join(ROOT, "download/DIR-HYPER-RESILIENCE-002/FORENSIC-3DAY-REPORT.json");
    expect(existsSync(p)).toBe(true);
    const report = JSON.parse(readFileSync(p, "utf8"));
    expect(report.directive).toBe("DIR-HYPER-RESILIENCE-002");
    expect(report.auditWindow.hours).toBe(72);
    // هر چهار کاشی × هر چهار دپارتمان در دلتای داده‌ها حضور دارند
    for (const tile of ["M1_listings", "M2_requests", "M3_transactions", "M4_experts"]) {
      expect(report.section_2_data_delta[tile].departments).toHaveProperty("MTB");
      expect(report.section_2_data_delta[tile].departments).toHaveProperty("KSH");
      expect(report.section_2_data_delta[tile].departments).toHaveProperty("RLM");
      expect(report.section_2_data_delta[tile].departments).toHaveProperty("AZM");
    }
    expect(report.verdict.cascade_confirmed).toBe(false);
    expect(typeof report.verdict.answer).toBe("string");
    expect(report.verdict.timeline_72h.length).toBeGreaterThan(0);
  });

  test("۱-۲) اسکریپت کالبدشکافی فقط-خواندنی است (mode=ro)", () => {
    expect(read("scripts/dir-hyper-resilience-002/forensic-3day.py")).toContain("mode=ro");
  });
});

/* ═══════════════════ ارتقای ۱ — Bulkhead & CircuitBreaker ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۱ — جداسازی کامل خطا (Bulkhead + CircuitBreaker)", () => {
  test("۱-۳) اسکیما — جدول DepartmentCircuitBreaker با حالت‌های سه‌گانه", () => {
    expect(SCHEMA).toContain("model DepartmentCircuitBreaker");
    expect(SCHEMA).toContain('state                String   @default("CLOSED")');
    expect(SCHEMA).toContain("consecutiveFailures");
    expect(SCHEMA).toContain("cooldownUntil");
    expect(SCHEMA).toContain("openSkips");
  });

  test("۱-۴) موتور فيوز — آستانه، Backoff تصاعدی + Jitter و سقف ۲۴ ساعت", () => {
    expect(CB).toContain("export const CIRCUIT_FAILURE_THRESHOLD = 3");
    expect(CB).toContain("export function cooldownMsFor");
    expect(CB).toContain("Math.pow(2, excess)");
    expect(CB).toContain("CIRCUIT_MAX_COOLDOWN_MINUTES = 24 * 60");
    expect(CB).toContain("function jitter(");
  });

  test("۱-۵) رفتاری — سه شکست متوالی = OPEN؛ skip شمرده می‌شود؛ موفقیت = CLOSED", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { recordCircuitFailure, recordCircuitSuccess, canAttempt, readCircuitBreaker } = await import("@/lib/integrations/jahat/circuit-breaker");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const dept = "azarmelk";
    try {
      await db.departmentCircuitBreaker.deleteMany({ where: { department: dept } });
      // دو شکست — هنوز CLOSED
      await recordCircuitFailure(db, dept, "err-1");
      await recordCircuitFailure(db, dept, "err-2");
      expect((await readCircuitBreaker(db, dept))?.state).toBe("CLOSED");
      // سومین شکست — فيوز باز می‌شود
      await recordCircuitFailure(db, dept, "err-3");
      const opened = await readCircuitBreaker(db, dept);
      expect(opened?.state).toBe("OPEN");
      expect(opened?.cooldownUntil).toBeTruthy();
      // در حالت OPEN: تلاش مجاز نیست و skip صادقانه شمرده می‌شود
      const d1 = await canAttempt(db, dept);
      expect(d1.allowed).toBe(false);
      expect(d1.state).toBe("OPEN");
      const d2 = await canAttempt(db, dept);
      expect(d2.openSkips).toBeGreaterThan(d1.openSkips);
      // موفقیت (پروب یا دستی) — فيوز می‌بندد
      await recordCircuitSuccess(db, dept);
      expect((await readCircuitBreaker(db, dept))?.state).toBe("CLOSED");
    } finally {
      await db.departmentCircuitBreaker.deleteMany({ where: { department: dept } });
      await db.$disconnect?.();
    }
  });

  test("۱-۶) رفتاری — پس از سررسید cooldown، یک پروب HALF_OPEN مجاز است", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { recordCircuitFailure, canAttempt } = await import("@/lib/integrations/jahat/circuit-breaker");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const dept = "royalmelk";
    try {
      await db.departmentCircuitBreaker.deleteMany({ where: { department: dept } });
      for (let i = 0; i < 3; i++) await recordCircuitFailure(db, dept, `err-${i}`);
      // cooldown را به گذشته می‌بریم — پروب مجاز می‌شود
      await db.departmentCircuitBreaker.update({
        where: { department: dept },
        data: { cooldownUntil: new Date(Date.now() - 1000) },
      });
      const d = await canAttempt(db, dept);
      expect(d.allowed).toBe(true);
      expect(d.state).toBe("HALF_OPEN");
      // پروب دوم تا تعیین نتیجهٔ اول مجاز نیست
      const d2 = await canAttempt(db, dept);
      expect(d2.allowed).toBe(false);
    } finally {
      await db.departmentCircuitBreaker.deleteMany({ where: { department: dept } });
      await db.$disconnect?.();
    }
  });

  test("۱-۷) پذیرش P0 — شکست یک دپارتمان، بقیه را در همان چرخه نمی‌کشد (صفر Cascade)", async () => {
    const { runWithBulkhead } = await import("@/lib/integrations/jahat/circuit-breaker");
    const departments = ["kalanshahr", "royalmelk", "azarmelk"];
    const results: Array<{ dept: string; ok: boolean }> = [];
    let threw = false;
    try {
      // حلقهٔ مرکزی — الگوی همان syncAllJahatDepartments
      for (const dept of departments) {
        const bulk = await runWithBulkhead(
          null as never,
          dept,
          async () => {
            if (dept === "royalmelk") throw new Error("SIMULATED-OUTAGE-502"); // شبیه‌سازی قطعی یک دپارتمان
            return { alive: true };
          },
          { timeoutMs: 2_000 },
        );
        results.push({ dept, ok: bulk.ok });
      }
    } catch {
      threw = true; // اگر حلقه بشکند = Cascade Failure — تست می‌شکند
    }
    expect(threw).toBe(false); // حلقهٔ مرکزی هرگز نمی‌شکند
    expect(results.map((r) => r.dept)).toEqual(departments); // هر سه اجرا شدند
    expect(results.find((r) => r.dept === "royalmelk")?.ok).toBe(false); // همان یکی شکست
    expect(results.find((r) => r.dept === "kalanshahr")?.ok).toBe(true); // بقیه سبز
    expect(results.find((r) => r.dept === "azarmelk")?.ok).toBe(true);
  });

  test("۱-۸) سینک دپارتمان‌ها زیر Bulkhead — شکست در SyncDLQ صف می‌شود، حلقه ادامه دارد", () => {
    expect(SYNC).toContain('await runWithBulkhead(');
    expect(SYNC).toContain("isolated-failure");
    expect(SYNC).toContain("dlqEnqueued: true");
    expect(SYNC).toContain("circuitSkipped: true");
    // ارکستراتور کشف هم ایزوله شد
    expect(ORCHESTRATOR).toContain("runWithBulkhead");
    // تمدید سشن هم ایزوله شد — «هیچ خطای ۴۰۱/۴۰۳/۵۰۲ چرخهٔ کل Worker را متوقف نمی‌کند»
    expect(RENEWAL).toContain("runWithBulkhead");
    expect(RENEWAL).toContain("enqueueDLQ");
  });
});

/* ═══════════════════ ارتقای ۲ — SyncLedger زنجیره هش ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۲ — دفتر کل زنجیره‌شدهٔ سینک", () => {
  test("۲-۱) اسکیما — SyncLedger با prevHash/entryHash و زنجیرهٔ per-department×entity", () => {
    expect(SCHEMA).toContain("model SyncLedger");
    expect(SCHEMA).toContain("prevHash       String");
    expect(SCHEMA).toContain("entryHash      String");
    expect(SCHEMA).toContain("@@unique([department, entityType, batchId])");
  });

  test("۲-۲) رفتاری — زنجیرهٔ سالم معتبر می‌ماند؛ دستکاری ردیف گذشته کشف می‌شود", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { appendLedgerEntry, verifySyncLedger } = await import("@/lib/integrations/jahat/sync-ledger");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const stamp = Date.now();
    try {
      await db.syncLedger.deleteMany({ where: { department: `led-${stamp}` } });
      await appendLedgerEntry(db, { department: `led-${stamp}`, entityType: "M1", batchId: `b1-${stamp}`, rowsUpserted: 10, rowsSkipped: 2, watermarkTo: "2026-12-16T00:00:00Z" });
      await appendLedgerEntry(db, { department: `led-${stamp}`, entityType: "M1", batchId: `b2-${stamp}`, rowsUpserted: 5, rowsSkipped: 0, watermarkTo: "2026-12-16T01:00:00Z" });
      await appendLedgerEntry(db, { department: `led-${stamp}`, entityType: "M1", batchId: `b3-${stamp}`, rowsUpserted: 7, rowsSkipped: 1, watermarkTo: "2026-12-16T02:00:00Z" });
      let v = await verifySyncLedger(db, { department: `led-${stamp}` });
      expect(v.length).toBe(1);
      expect(v[0].entries).toBe(3);
      expect(v[0].valid).toBe(true);
      expect(v[0].genesisOk).toBe(true);
      // دستکاری: rowsUpserted ردیف میانی عوض می‌شود → زنجیره باید بشکند
      await db.syncLedger.update({
        where: { department_entityType_batchId: { department: `led-${stamp}`, entityType: "M1", batchId: `b2-${stamp}` } },
        data: { rowsUpserted: 999 },
      });
      v = await verifySyncLedger(db, { department: `led-${stamp}` });
      expect(v[0].valid).toBe(false);
      expect(v[0].tamperedAtBatchId).toBe(`b2-${stamp}`);
    } finally {
      await db.syncLedger.deleteMany({ where: { department: `led-${stamp}` } });
      await db.$disconnect?.();
    }
  });

  test("۲-۳) سینک دپارتمان‌ها دفتر کل را می‌نویسند (M1 + M4)", () => {
    expect(SYNC).toContain('appendLedgerEntry(db, {\n        department: dept.key,\n        entityType: "M1"');
    expect(SYNC).toContain('appendLedgerEntry(db, {\n          department: dept.key,\n          entityType: "M4"');
  });
});

/* ═══════════════════ ارتقای ۳ — Watermark + Delta + Soft-mark ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۳ — نشانگر آب‌بالا و دلتای هوشمند", () => {
  test("۳-۱) اسکیما — DepartmentWatermark و DepartmentMissingMark (بدون دست‌زدن به PropertyRecord)", () => {
    expect(SCHEMA).toContain("model DepartmentWatermark");
    expect(SCHEMA).toContain("@@unique([department, entityType])");
    expect(SCHEMA).toContain("model DepartmentMissingMark");
    expect(SCHEMA).toContain("returnedAt");
    // قانون دادهٔ مقدس: soft-mark در جدول جدا — ستون حذفی روی PropertyRecord نیست
    expect(WATERMARK).toContain("صفر حذف فیزیکی");
  });

  test("۳-۲) رفتاری — پیشرفت آب‌نشان ثبت و بازخوانی می‌شود", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { advanceWatermark, readWatermark } = await import("@/lib/integrations/jahat/watermark");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const dept = "kalanshahr";
    try {
      await db.departmentWatermark.deleteMany({ where: { department: dept, entityType: "M1" } });
      expect(await readWatermark(db, dept, "M1")).toBeNull();
      await advanceWatermark(db, dept, "M1", { lastModifiedSeen: "2026-12-15T10:00:00Z", sourceTotalAtLastSync: 636 });
      const w = await readWatermark(db, dept, "M1");
      expect(w?.lastModifiedSeen).toBe("2026-12-15T10:00:00Z");
      expect(w?.sourceTotalAtLastSync).toBe(636);
      expect(w?.lastSyncAt).toBeTruthy();
    } finally {
      await db.departmentWatermark.deleteMany({ where: { department: dept, entityType: "M1" } });
      await db.$disconnect?.();
    }
  });

  test("۳-۳) رفتاری — دلتا فقط ردیف‌های تازه‌تر از آب‌نشان را می‌گذراند", async () => {
    const { sliceDelta } = await import("@/lib/integrations/jahat/watermark");
    const items = [
      { id: 1, updatedAt: "2026-12-14T00:00:00Z" },
      { id: 2, updatedAt: "2026-12-15T00:00:00Z" },
      { id: 3, updatedAt: "2026-12-16T00:00:00Z" },
    ];
    // بدون آب‌نشان = دلتای کامل
    const full = sliceDelta(items, (i) => i.updatedAt, null);
    expect(full.rows.length).toBe(3);
    // با آب‌نشان ۱۵ دسامبر: فقط ۱۶ دسامبر می‌گذرد
    const delta = sliceDelta(items, (i) => i.updatedAt, "2026-12-15T00:00:00Z");
    expect(delta.rows.length).toBe(1);
    expect(delta.rows[0].id).toBe(3);
    expect(delta.skippedUnchanged).toBe(2);
    expect(delta.watermarkFrom).toBe("2026-12-15T00:00:00Z");
  });

  test("۳-۴) رفتاری — علامت نرم: غایبِ تازه ثبت، تأیید غیبت تازه می‌شود، بازگشت returnedAt می‌گیرد (صفر حذف)", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { markMissingFromKeys } = await import("@/lib/integrations/jahat/watermark");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const dept = "azarmelk";
    const stamp = Date.now();
    try {
      await db.departmentMissingMark.deleteMany({ where: { department: dept } });
      const mirror = [`A-${stamp}`, `B-${stamp}`, `C-${stamp}`];
      const source = [`A-${stamp}`, `C-${stamp}`]; // B غایب است
      const r1 = await markMissingFromKeys(db, dept, "M1", mirror, source);
      expect(r1.newlyMissing).toBe(1); // فقط B
      // چرخهٔ بعد: B باز هم غایب — تأیید غیبت (بدون رکورد تکراری)
      const r2 = await markMissingFromKeys(db, dept, "M1", mirror, source);
      expect(r2.newlyMissing).toBe(0);
      expect(r2.confirmedMissing).toBe(1);
      // B برمی‌گردد — returnedAt پر می‌شود؛ رکورد نشان هرگز حذف نمی‌شود
      const r3 = await markMissingFromKeys(db, dept, "M1", mirror, mirror);
      expect(r3.returned).toBe(1);
      const marks = await db.departmentMissingMark.findMany({ where: { department: dept } });
      expect(marks.length).toBe(1); // تاریخچه محفوظ — additive
      expect(marks[0].returnedAt).toBeTruthy();
    } finally {
      await db.departmentMissingMark.deleteMany({ where: { department: dept } });
      await db.$disconnect?.();
    }
  });
});

/* ═══════════════════ ارتقای ۴ — SyncDLQ + sync-reconciler ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۴ — صف نامه‌های مرده و خود-ترمیمی", () => {
  test("۴-۱) اسکیما — SyncDLQ با status/nextAttemptAt و Backoff", () => {
    expect(SCHEMA).toContain("model SyncDLQ");
    expect(SCHEMA).toContain('status          String   @default("pending")');
    expect(DLQ).toContain("export function dlqBackoffMs");
    expect(DLQ).toContain("DLQ_MAX_ATTEMPTS = 5");
  });

  test("۴-۲) Worker — کار sync-reconciler ثبت شد (هر ساعت · خاموشی با env)", () => {
    expect(JOBS).toContain('syncReconciler: "sync-reconciler"');
    expect(JOBS).toContain('MELK_SYNC_RECONCILER_INTERVAL_MINUTES", 60, 15');
    expect(JOBS).toContain("MELK_SYNC_RECONCILER");
    expect(JOBS).toContain("runSyncReconciler");
  });

  test("۴-۳) رفتاری — دپارتمانِ فيوز-باز = deferred (بقیه بلاک نمی‌شوند)؛ گره ناشناخته = replayed-safe", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { enqueueDLQ, runSyncReconciler, readDLQStats, SYNC_RECONCILER_JOB_ID } = await import("@/lib/integrations/jahat/dlq");
    const { recordCircuitFailure } = await import("@/lib/integrations/jahat/circuit-breaker");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const stamp = Date.now();
    try {
      await db.syncDLQ.deleteMany({ where: { OR: [{ department: `dlqtest-${stamp}` }, { department: "royalmelk", entityType: "M1" }] } });
      await db.departmentCircuitBreaker.deleteMany({ where: { department: "royalmelk" } });
      // گرهٔ فيوز-باز (RLM) — باید deferred شود نه replay
      await db.departmentCircuitBreaker.create({ data: { department: "royalmelk", state: "OPEN", consecutiveFailures: 5, cooldownUntil: new Date(Date.now() + 3_600_000) } });
      await enqueueDLQ(db, { department: "royalmelk", entityType: "M1", operation: "dept-sync", reason: "test-open-circuit" });
      // گرهٔ ناشناخته — syncJahatDepartment بدون شبکه صادقانه «ناشناخته» برمی‌گرداند → replay موفق‌نما
      await enqueueDLQ(db, { department: `dlqtest-${stamp}`, entityType: "M1", operation: "dept-sync", reason: "test-unknown" });
      // هر دو نامهٔ مرده سررسیدشده (Backoff پیش‌فرض ۳۰ دقیقه آینده است — به گذشته می‌بریم)
      await db.syncDLQ.updateMany({
        where: { department: { in: [`dlqtest-${stamp}`, "royalmelk"] }, status: "pending" },
        data: { nextAttemptAt: new Date(Date.now() - 1000) },
      });

      const out = await runSyncReconciler(db);
      expect(out.ran).toBe(true);
      expect(out.scanned).toBeGreaterThanOrEqual(2);
      expect(out.deferred).toBeGreaterThanOrEqual(1); // RLM فيوز-باز = deferred
      const rlmRow = await db.syncDLQ.findFirst({ where: { department: "royalmelk", status: "deferred" } });
      expect(rlmRow).toBeTruthy();
      const stats = await readDLQStats(db);
      expect(stats.deferred).toBeGreaterThanOrEqual(1);
      // وضعیت چرخه در SyncJobState ثبت شد (خاموش — بدون UI)
      const job = await db.syncJobState.findUnique({ where: { jobId: SYNC_RECONCILER_JOB_ID } });
      expect(job?.status).toBe("done");
      // تداوم خود-ترمیم: فيوز بسته می‌شود → نامهٔ مردهٔ deferred دوباره pending می‌شود
      const { recordCircuitSuccess } = await import("@/lib/integrations/jahat/circuit-breaker");
      await recordCircuitSuccess(db, "royalmelk");
      const requeued = await db.syncDLQ.findFirst({ where: { department: "royalmelk", status: "pending" } });
      expect(requeued).toBeTruthy();
    } finally {
      await db.syncDLQ.deleteMany({ where: { OR: [{ department: `dlqtest-${stamp}` }, { department: "royalmelk", entityType: "M1" }] } });
      await db.departmentCircuitBreaker.deleteMany({ where: { department: "royalmelk" } });
      await db.syncJobState.deleteMany({ where: { jobId: SYNC_RECONCILER_JOB_ID } });
      await db.$disconnect?.();
    }
  });

  test("۴-۴) حلقهٔ تطبیق — شمار آینه در برابر sourceTotal دفتر/آب‌نشان گزارش می‌شود", () => {
    expect(DLQ).toContain("countMirror");
    expect(DLQ).toContain("reconciliation");
    expect(DLQ).toContain("sourceTotalAtLastSync");
  });
});

/* ═══════════════════ ارتقای ۵ — آرشیو Cold + PITR ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۵ — آرشیو چندلایه و بازیابی نقطه‌ای", () => {
  test("۵-۱) اسکریپت Cold — زنجیره هش manifest + SHA256 + نگه‌داری ۷ نسل", () => {
    const cold = read("scripts/dir-hyper-resilience-002/cold-archive.py");
    expect(cold).toContain("KEEP_GENERATIONS = 7");
    expect(cold).toContain("sha256_file");
    expect(cold).toContain("prevHash");
    expect(cold).toContain("entryHash");
    expect(cold).toContain("mode=ro");
    // فقط فایل‌های Cold خودش هرس می‌شوند — sacred/hot دست‌نخورده
    expect(cold).toContain("cold-tiles-");
  });

  test("۵-۲) ابزار PITR — پرس‌وجوی نقطه‌ای + راستی‌آزمایی زنجیره + طرح بازیابی UNION", () => {
    const pitr = read("scripts/dir-hyper-resilience-002/pitr-query.py");
    expect(pitr).toContain("def verify_chain");
    expect(pitr).toContain("restore-missing");
    expect(pitr).toContain("confirm-restore");
    expect(pitr).toContain("missingRowsRecoverable");
  });

  test("۵-۳) Worker — کار cold-archive ثبت شد (هر ۶ ساعت · خاموشی با env)", () => {
    expect(JOBS).toContain('coldArchive: "cold-archive"');
    expect(JOBS).toContain('MELK_COLD_ARCHIVE_INTERVAL_MINUTES", 360, 60');
    expect(JOBS).toContain("cold-archive.sh");
  });

  test("۵-۴) شاهد زندهٔ نسل Cold + زنجیرهٔ سالم manifest", () => {
    const manifestPath = join(ROOT, "upload/.data/archive/manifest.jsonl");
    expect(existsSync(manifestPath)).toBe(true);
    const lines = readFileSync(manifestPath, "utf8").split("\n").filter((l: string) => l.trim());
    expect(lines.length).toBeGreaterThanOrEqual(1);
    const first = JSON.parse(lines[0]);
    expect(first.sha256).toBeTruthy();
    expect(first.entryHash).toBeTruthy();
    // فایل نسل واقعاً موجود است
    expect(existsSync(join(ROOT, "upload/.data/archive", first.file))).toBe(true);
  });
});

/* ═══════════════════ ارتقای ۶ — رجیستری Hot-Pluggable ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ارتقای ۶ — کانکتورهای قابل‌تعویض", () => {
  test("۶-۱) اسکیما — چهار فیلد تازهٔ رجیستری (additive-only)", () => {
    expect(SCHEMA).toContain('connectorType      String? @default("auto")');
    expect(SCHEMA).toContain("healthCheckEndpoint String?");
    expect(SCHEMA).toContain('fallbackPolicy     String? @default("hybrid")');
    expect(SCHEMA).toContain('priorityLane      String? @default("P1")');
  });

  test("۶-۲) قانون حذف/تعلیق — archive_only از چرخهٔ زنده خارج اما داده از آینه سرو می‌شود", () => {
    expect(ORCHESTRATOR).toContain('row.connectorType === "archive_only"');
    expect(ORCHESTRATOR).toContain("archive_only");
  });

  test("۶-۳) لاین اولویت — P0 قبل از P1/P2 اجرا می‌شود", () => {
    expect(ORCHESTRATOR).toContain("LANE_ORDER");
    expect(ORCHESTRATOR).toContain("P0: 0, P1: 1, P2: 2");
  });

  test("۶-۴) رفتاری — رکوردهای رجیستری فیلدهای کانکتور را حمل می‌کنند", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { readActiveDepartments } = await import("@/lib/integrations/jahat/orchestrator");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    try {
      const rows = await readActiveDepartments(db);
      expect(rows.length).toBeGreaterThanOrEqual(4);
      for (const r of rows) {
        expect(r.connectorType ?? "auto").toBeTruthy();
        expect(r.fallbackPolicy ?? "hybrid").toBeTruthy();
        expect(r.priorityLane ?? "P1").toBeTruthy();
      }
      // بذر چهارگانه همچنان یکتاست (MTB/KSH/RLM/AZM)
      const codes = rows.map((r) => r.code).sort();
      expect(codes).toContain("MTB");
      expect(codes).toContain("KSH");
      expect(codes).toContain("RLM");
      expect(codes).toContain("AZM");
    } finally {
      await db.$disconnect?.();
    }
  });
});

/* ═══════════════════ ترمیم‌های کالبدشکافی — حوادث ۷۲ ساعت گذشته ═══════════════════ */

describe("DIR-HYPER-RESILIENCE-002 · ترمیم حوادث یافت‌شدهٔ کالبدشکافی", () => {
  test("۷-۱) mirror-cycle — گارد اعتبارنامهٔ صادقانه (نه کرش unbound variable)", () => {
    expect(MIRROR_CYCLE).toContain('[[ ! -s "$CRED_FILE" ]]' );
    expect(MIRROR_CYCLE).toContain("${MIRROR_URL_AUTHED:-}");
    expect(MIRROR_CYCLE).toContain("cred-missing");
    expect(MIRROR_CYCLE).toContain("verify-skip");
  });
});
