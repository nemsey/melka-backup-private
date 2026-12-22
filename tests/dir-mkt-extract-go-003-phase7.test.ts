/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۷ — پایش ۲۴ ساعتهٔ سینک MTB — گاردهای رگرسیون (قانون ۷)
 * ---------------------------------------------------------------------------
 * تصمیم تأییدشدهٔ مالک (بخش ۰ · بند ۳): Job Worker با شناسهٔ mtb-watch-24h ·
 * هر ۶ ساعت · ۴ اجرا · خودبازنشست · AuditLog (MTB_WATCH_OK / MTB_SYNC_STALE) ·
 * نمایش صادقانهٔ غیرتعطیل‌کننده در کارت تنظیمات.
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const JOBS = read("src/core/runtime/jobs.ts");
const MTB_WATCH = read("src/lib/melk-api/mtb-watch.ts");
const MTB_ROUTE = read("src/app/api/mtb-watch/route.ts");
const MTB_SECTION = read("src/core/tiles/tiles/settings/MelkTabrizConnectionSection.tsx");

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۷ — ثبت کار در Worker", () => {
  test("۷-الف) شناسهٔ کار در رجیستری منبع یگانه", () => {
    expect(JOBS).toContain('mtbWatch24h: "mtb-watch-24h"');
  });

  test("۷-ب) تعریف کار: هر ۶ ساعت · غیرفعال‌سازی با env · منطق در mtb-watch.ts", () => {
    expect(JOBS).toContain("id: WORKER_JOB_IDS.mtbWatch24h");
    expect(JOBS).toContain("intervalMs: 6 * 60 * 60_000");
    expect(JOBS).toContain('process.env.MELK_MTB_WATCH !== "disabled"');
    expect(JOBS).toContain('import("@/lib/melk-api/mtb-watch")');
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۷ — منطق پایش (چهار کاشی + آستانه‌ها + بازنشست)", () => {
  test("۷-پ) چهار کاشی MTB از JOB_IDS منبع یگانه (listM1..M4) + آستانه‌های DIAG (۲۴س/۴۸س)", () => {
    expect(MTB_WATCH).toContain('jobId: "list-m1-arm-listings"');
    expect(MTB_WATCH).toContain('jobId: "list-m2-arm-requests"');
    expect(MTB_WATCH).toContain('jobId: "list-m3-transactions"');
    expect(MTB_WATCH).toContain('jobId: "list-m4-experts"');
    expect(MTB_WATCH).toContain("MTB_WATCH_WARN_H = 24");
    expect(MTB_WATCH).toContain("MTB_WATCH_FAIL_H = 48");
  });

  test("۷-ت) شاهد AuditLog: MTB_WATCH_OK در همهٔ سبز · MTB_SYNC_STALE به‌ازای هر کاشی ناسالم", () => {
    expect(MTB_WATCH).toContain('"MTB_WATCH_OK"');
    expect(MTB_WATCH).toContain('"MTB_SYNC_STALE"');
    expect(MTB_WATCH).toContain("age_hours");
  });

  test("۷-ث) خودبازنشست پس از ۴ اجرا — صدای اضافه نمی‌دهد (قانون ۵: صفر اجرای خودکار تصمیم کلان)", () => {
    expect(MTB_WATCH).toContain("MTB_WATCH_TOTAL_RUNS = 4");
    expect(MTB_WATCH).toContain("runsDone >= MTB_WATCH_TOTAL_RUNS");
    expect(MTB_WATCH).toContain("retired: true, skipped: true");
  });

  test("۷-ج) فایل شاهد runtime + خواندن صادقانه برای UI", () => {
    expect(MTB_WATCH).toContain('mtb-watch.json');
    expect(MTB_WATCH).toContain("readMtbWatchWitness");
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۷ — نمایش صادقانه در کارت تنظیمات (غیرتعطیل‌کننده)", () => {
  test("۷-چ) روت GET /api/mtb-watch — محاسبهٔ زنده + شاهد + شمارندهٔ اجراها", () => {
    expect(MTB_ROUTE).toContain("computeMtbWatch");
    expect(MTB_ROUTE).toContain("readMtbWatchWitness");
    expect(MTB_ROUTE).toContain("runsDone");
  });

  test("۷-ح) خط پایش زیر گرید دپارتمان‌ها با وضعیت هر کاشی و شمار اجراها", () => {
    expect(MTB_SECTION).toContain('data-testid="mtb-watch-line"');
    expect(MTB_SECTION).toContain("پایش ۲۴ساعتهٔ سینک MTB");
    expect(MTB_SECTION).toContain('"/api/mtb-watch"');
    expect(MTB_SECTION).toContain("بازنشسته — پنجرهٔ ۲۴ ساعته کامل شد");
  });
});
