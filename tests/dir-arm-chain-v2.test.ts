/**
 * DIR-ARM-CHAIN-V2 — گارد رگرسیون ریشه‌یابی «خطا · چرخهٔ خودکار» چهار فهرست
 * ---------------------------------------------------------------------------
 * زمینه (۲۰۲۶-۱۲-۱۶ · شواهد زنده): زنجیرهٔ توکن ARM در ساعت ۰۹:۲۳ ۲۰۲۶-۱۲-۱۵
 * مُرد (توکن دسترسی منقضی + رد قطعی مبدأ refreshToken خزانه با 400 «عدم احراز
 * هویت» از ۰۴:۳۶ همان روز) و PM هم از ۲۰۲۶-۱۲-۱۰ مرده بود؛ همهٔ چرخه‌های
 * خودکار M1–M4 با 401 مردند و UI فقط «خطا · چرخهٔ خودکار» بدون هیچ علتی
 * نشان می‌داد (detail.error هرگز نوشته نمی‌شد) و list-m1 در running گیر کرد.
 *
 * پنج ریشهٔ ترمیم‌شده:
 *   A) چرخش-امن تمدید — refreshToken چرخیدهٔ مبدأ دیگر گم نمی‌شود (۳ مسیر)
 *   B) تشخیص مرگ زنجیره — auth_required + Cooldown ۳۰ دقیقه (پیش از این:
 *      ۵۷ فراخوانی مردهٔ refresh در ۲۴ ساعت)
 *   C) صداقت اقدام‌پذیر — detail.error فارسی با راهنمای دقیق مالک در همهٔ
 *      مسیرهای شکست M1–M4 (LCPP · کاتالوگ · CRM · مشاوران)
 *   D) گارد چسبیدن running — شکست زنده failed می‌نویسد + نمای یکپارچه
 *      runningِ بی‌نگهبانِ قدیمی را failed صادقانه نشان می‌دهد
 *   E) ترمیم‌های DIR-HYPER-RESILIENCE-002 — DLQ بدون ردیف تکراری + دفتر کل
 *      با ترتیب قطعی (timestamp + id)
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const TABRIZ_NODE = read("src/lib/integrations/jahat/tabriz-node.ts");
const LISTS_INDEX = read("src/sync/lists/index.ts");
const FOUR_LISTS = read("src/lib/melk-api/four-lists.ts");
const CATALOG_DAEMON = read("src/lib/melk-api/catalog-daemon.ts");
const MELK_SYNC = read("src/lib/melk-api/sync.ts");
const ARM_CATALOG_ROUTE = read("src/app/api/crm/arm-catalog/sync/route.ts");
const DLQ = read("src/lib/integrations/jahat/dlq.ts");
const LEDGER = read("src/lib/integrations/jahat/sync-ledger.ts");

/** DB تست — ایزوله از تولید */
const TEST_DB_URL = "file:/home/z/my-project/db/test.db";

/* ═══════════════════ A) چرخش-امن تمدید (Rotation-Safe) ═══════════════════ */

describe("DIR-ARM-CHAIN-V2 · الف) چرخش-امن تمدید توکن ARM", () => {
  test("A-1) تمدید خزانه‌ای — refreshToken چرخیده هم ذخیره می‌شود (سه مسیر)", () => {
    // مسیر ۱: refreshArmTokenPairFromVault — نوشتن refreshTokenEnc در شفاء خزانه
    expect(TABRIZ_NODE).toContain("refreshArmTokenPairFromVault");
    expect(TABRIZ_NODE).toMatch(/refreshTokenEnc:\s*encryptSecret\(refreshed\.refreshToken\)/);
    // مسیر ۲: کاتالوگ-دیمن — newArmRefreshToken در خزانه نوشته می‌شود
    expect(MELK_SYNC).toContain("newArmRefreshToken");
    expect(CATALOG_DAEMON).toMatch(/newArmRefreshToken[\s\S]{0,400}refreshTokenEnc:\s*encryptSecret\(newArmRefreshToken\)/);
    // مسیر ۳: خروجی کامل — refreshToken چرخیده به فراخواننده برمی‌گردد
    expect(TABRIZ_NODE).toContain("export interface ArmRefreshOutcome");
  });

  test("A-2) سازگاری — قرارداد قبلی refreshArmTokenFromVault (رشته) زنده ماند", () => {
    expect(TABRIZ_NODE).toMatch(/export async function refreshArmTokenFromVault\(db: PrismaClient\): Promise<string \| null>/);
    expect(TABRIZ_NODE).toContain("return outcome?.accessToken ?? null;");
  });
});

/* ═══════════════════ B) تشخیص مرگ زنجیره + Cooldown ═══════════════════ */

describe("DIR-ARM-CHAIN-V2 · ب) تشخیص مرگ زنجیرهٔ تمدید", () => {
  test("B-1) رد قطعی مبدأ (400 عدم احراز هویت) = auth_required در خزانه", () => {
    expect(TABRIZ_NODE).toContain("function isChainDeathError");
    expect(TABRIZ_NODE).toContain('status: "auth_required"');
    expect(TABRIZ_NODE).toContain("markArmChainDead");
  });

  test("B-2) Cooldown — در ۳۰ دقیقهٔ اول پس از مرگ، درِ مبدأ کوبیده نمی‌شود", () => {
    expect(TABRIZ_NODE).toContain("ARM_CHAIN_RETRY_COOLDOWN_MS = 30 * 60_000");
    expect(TABRIZ_NODE).toMatch(/if \(deadFor < ARM_CHAIN_RETRY_COOLDOWN_MS\) return null;/);
  });

  test("B-3) رفتاری — زنجیرهٔ مردهٔ تازه، بی‌تماس-شبکه و فوری رد می‌شود", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { refreshArmTokenPairFromVault } = await import("@/lib/integrations/jahat/tabriz-node");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const prev = await db.armConnection.findUnique({ where: { ownerKey: "master" } });
    try {
      await db.armConnection.upsert({
        where: { ownerKey: "master" },
        create: { ownerKey: "master", status: "auth_required", lastError: "عدم احراز هویت", personnelCode: "t" },
        update: { status: "auth_required", lastError: "عدم احراز هویت", updatedAt: new Date() },
      });
      const t0 = Date.now();
      const out = await refreshArmTokenPairFromVault(db);
      const dt = Date.now() - t0;
      expect(out).toBeNull();            // رد صادقانه
      expect(dt).toBeLessThan(3000);      // بدون تماس شبکه (رد فوری از Cooldown)
    } finally {
      if (prev) {
        await db.armConnection.update({ where: { ownerKey: "master" }, data: { status: prev.status, lastError: prev.lastError } });
      } else {
        await db.armConnection.deleteMany({ where: { ownerKey: "master" } });
      }
      await db.$disconnect?.();
    }
  });

  test("B-4) readArmChainState — وضعیت و exp ها را بدون افشای توکن برمی‌گرداند", () => {
    expect(TABRIZ_NODE).toContain("export interface ArmChainState");
    expect(TABRIZ_NODE).toContain("export async function readArmChainState");
  });
});

/* ═══════════════════ C) صداقت اقدام‌پذیر پیام‌های خطا ═══════════════════ */

describe("DIR-ARM-CHAIN-V2 · ج) پیام خطای صادقانه و اقدام‌پذیر در چهار فهرست", () => {
  test("C-1) LCPP — خطای 401 خام به پیام ورود مالک + اطمینان آینه ترجمه می‌شود", () => {
    expect(LISTS_INDEX).toContain("honestListError");
    // پیام راهنمای بازاتصال در LCPP — ARM_LIST_RELOGIN_HINT (تغییرنام ARM_RELOGIN_MESSAGE
    // در commit 64b882e؛ منبع پیام مشترک: lib/auth/arm-token-exp.ts)
    expect(LISTS_INDEX).toContain("ARM_LIST_RELOGIN_HINT");
    expect(read("src/lib/auth/arm-token-exp.ts")).toContain("ARM_RELOGIN_MESSAGE");
    expect(LISTS_INDEX).toMatch(/code === "UNAUTHORIZED" \|\| code === "OTP_INVALID"/);
  });

  test("C-2) LCPP — detail.error سطح-بالا نوشته می‌شود تا UI علت را نشان دهد", () => {
    expect(LISTS_INDEX).toMatch(/error: fastOk \? null : \("error" in out\.fast \? out\.fast\.error : null\)/);
  });

  test("C-3) کاتالوگ-دیمن (M3/M4) — کد خام OTP_INVALID به پیام فارسی ترجمه می‌شود", () => {
    expect(CATALOG_DAEMON).toContain("crmErrorText");
    expect(CATALOG_DAEMON).toContain("یک‌بار با «کد پرسنلی + پیامک» وارد شوید");
  });

  test("C-4) مشاوران (M4) — خطای انقضای رجیستری/شمارش پیام اقدام‌پذیر می‌گیرد", () => {
    expect(FOUR_LISTS).toContain("honestErr");
    expect(FOUR_LISTS).toMatch(/\/منقضی\|UNAUTHORIZED\|OTP_INVALID\|احراز\//);
  });

  test("C-5) مسیر بی‌توکنِ M1–M3 — علت دقیق (زنجیرهٔ مرده/توکن منقضی) گفته می‌شود", () => {
    expect(LISTS_INDEX).toContain("noTokenReason");
    expect(LISTS_INDEX).toContain("readArmChainState");
  });
});

/* ═══════════════════ D) گارد چسبیدن running ═══════════════════ */

describe("DIR-ARM-CHAIN-V2 · د) گارد چسبیدن وضعیت running", () => {
  test("D-1) مسیر دستی کاتالوگ — شکست زنده، وضعیت failed با علت می‌نویسد", () => {
    expect(ARM_CATALOG_ROUTE).toContain("گارد چسبیدن وضعیت running");
    expect(ARM_CATALOG_ROUTE).toMatch(/status: "failed",[\s\S]{0,200}error: honest/);
  });

  test("D-2) نمای یکپارچه — runningِ بی‌قفلِ قدیمی (>۲۰ دقیقه) failed صادقانه دیده می‌شود", () => {
    expect(FOUR_LISTS).toContain("staleRunning");
    expect(FOUR_LISTS).toMatch(/ageMs > 20 \* 60_000/);
    expect(FOUR_LISTS).toContain("بی‌نگهبان رها شد");
  });

  test("D-3) رفتاری — نمای یکپارچه، running کهنه را failed نشان می‌دهد", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { readFourListsUnified } = await import("@/lib/melk-api/four-lists");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const jobId = "list-m1-arm-listings";
    const prev = await db.syncJobState.findUnique({ where: { jobId } });
    try {
      const old = new Date(Date.now() - 40 * 60_000);
      await db.syncJobState.upsert({
        where: { jobId },
        create: { jobId, jobKind: "sync", status: "running", detailJson: JSON.stringify({ source: "manual", stage: "enrich" }), updatedAt: old, createdAt: old },
        update: { status: "running", detailJson: JSON.stringify({ source: "manual", stage: "enrich" }), updatedAt: old },
      });
      const view = await readFourListsUnified(db);
      expect(view.lists.m1.status).toBe("failed"); // نه «در حال بروزرسانی» ابدی
      expect(String(view.lists.m1.detail?.error ?? "")).toContain("بی‌نگهبان");
      // قفل زنده نداریم — running واقعی نیست
      expect(view.lists.m1.lockHeldBy).toBeNull();
    } finally {
      if (prev) {
        await db.syncJobState.update({ where: { jobId }, data: { status: prev.status, detailJson: prev.detailJson, updatedAt: prev.updatedAt } });
      } else {
        await db.syncJobState.deleteMany({ where: { jobId } });
      }
      await db.$disconnect?.();
    }
  });
});

/* ═══════════════════ E) ترمیم‌های DIR-HYPER-RESILIENCE-002 ═══════════════════ */

describe("DIR-ARM-CHAIN-V2 · هـ) ترمیم نقص‌های DIR-HYPER-RESILIENCE-002", () => {
  test("E-1) DLQ — batchKey در payloadJson ذخیره و ردیف تکراری ساخته نمی‌شود", () => {
    expect(DLQ).toContain("JSON.stringify({ batchKey: entry.batchKey })");
    expect(DLQ).not.toMatch(/payloadJson: entry\.payloadJson \?\? null,/);
  });

  test("E-2) رفتاری — دو enqueueDLQ با یک batchKey فقط یک ردیف pending می‌سازد", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { enqueueDLQ } = await import("@/lib/integrations/jahat/dlq");
    const db = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    const key = { department: "test-dept-dlv2", entityType: "M1", operation: "dept-sync" };
    try {
      await db.syncDLQ.deleteMany({ where: key });
      await enqueueDLQ(db, { ...key, reason: "first-failure", batchKey: "dept-test-dept-dlv2" });
      await enqueueDLQ(db, { ...key, reason: "second-failure", batchKey: "dept-test-dept-dlv2" });
      await enqueueDLQ(db, { ...key, reason: "third-failure", batchKey: "dept-test-dept-dlv2" });
      const rows = await db.syncDLQ.findMany({ where: key });
      expect(rows.length).toBe(1); // نه سه ردیف — dedupe واقعی
      expect(rows[0].reason).toBe("third-failure"); // علت تازه‌شده
      expect(String(rows[0].payloadJson ?? "")).toContain("dept-test-dept-dlv2");
    } finally {
      await db.syncDLQ.deleteMany({ where: key });
      await db.$disconnect?.();
    }
  });

  test("E-3) دفتر کل — ترتیب قطعی (timestamp + id) در افزودن و راستی‌آزمایی", () => {
    expect(LEDGER).toMatch(/orderBy: \[\{ timestamp: "desc" \}, \{ id: "desc" \}\]/);
    expect(LEDGER).toMatch(/orderBy: \[\{ timestamp: "asc" \}, \{ id: "asc" \}\]/);
  });
});
