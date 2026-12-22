/**
 * DIR-MKT-CONNECTION-001 · اتصال دپارتمان MKT (ملکتون) + پنج‌گانهٔ تنظیمات — گاردهای رگرسیون (قانون ۷)
 * ---------------------------------------------------------------------------
 * دستور مالک ۲۰۲۶-۱۲-۲۰ (سه‌گانهٔ این جلسه):
 *   گام ۱: بخش «اتصال به MTB» تنظیمات به ۵ دپارتمان ارتقا یافت (گرید اتصال
 *          MTB · KSH · RLM · AZM · MKT — همان منبع نوار خانه).
 *   گام ۲: دپارتمان MKT به وضعیت اتصال صفحهٔ خانه و نوار فشردهٔ همهٔ کاشی‌ها
 *          اضافه شد (چراغ CRM ملکتون — melketun.app).
 *   گام ۳ (بازبینی دستور پیشین): ریشهٔ بحران کاذب DIAG-DATA-003 ترمیم شد —
 *          سن داده از حلقهٔ زنده (loop-latest.json) سنجیده می‌شود، نه از
 *          snapshot فریز‌شدهٔ نخستین اجرا (پیشنهاد ترمیم کاذب در هر چرخه).
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const INDICATORS = read("src/lib/indicators.ts");
const CONN_UI = read("src/components/app/ConnectionIndicators.tsx");
const MTB_SECTION = read("src/core/tiles/tiles/settings/MelkTabrizConnectionSection.tsx");
const CORE_CYCLE = read("src/lib/intelligence/core-cycle.ts");
const P10_CORE = read("src/core/intelligence/p10-core.ts");
const P11_CORE = read("src/core/intelligence/p11-core.ts");
const CONTRACTS = read("src/core/intelligence/contracts-p7-p11.ts");

describe("DIR-MKT-CONNECTION-001 · گام ۲ — چراغ MKT در نوار وضعیت اتصال", () => {
  test("۲-الف) کلید نشانگر CRM ملکتون در موتور نشانگرها", () => {
    expect(INDICATORS).toContain('| "melketunApi"');
    // DIR-MKT-EXTRACT-GO-003 · فاز ۱ — تصمیم مصوب مالک: چراغ MKT دیگر پروب مستقیم
    // melketun.app نمی‌زند (TLS reset = قرمز کاذب ابدی)؛ از «رله + آخرین سینک» تغذیه می‌شود.
    expect(INDICATORS).toContain("export function evaluateMktLight");
    expect(INDICATORS).toContain("export async function computeMktStatus");
  });

  test("۲-ب) سنجش MKT در همان دستِ موازی دپارتمان‌ها (سقف تأخیر روت رشد نمی‌کند)", () => {
    expect(INDICATORS).toContain("computeMktStatus().catch(");
    expect(INDICATORS).toContain('key: "melketunApi"');
    // DIR-ASH-CONNECTION-001 — ASH در همان دست موازی، قبل از MKT در خروجی
    expect(INDICATORS).toContain("...jahatProbes, ashyanehApi, melketunApi]");
  });

  test("۲-پ) برچسب کامل + اختصار + ترتیب در UI (خانه + نوار فشردهٔ کاشی‌ها)", () => {
    expect(CONN_UI).toContain('melketunApi: "اتصال به CRM دپارتمان MKT (ملکتون)"');
    expect(CONN_UI).toContain('melketunApi: "MKT"');
    // DIR-ASH-CONNECTION-001 — ASH قبل از MKT · DIR-IG-PURGE-001 — اینستاگرام حذف
    expect(CONN_UI).toContain('"azarmelkApi", "ashyanehApi", "melketunApi"');
    expect(CONN_UI).not.toContain("instagramAccount");
    expect(CONN_UI).toContain('ashyanehApi: "اتصال به سایت دپارتمان ASH (آشیانه)"');
    expect(CONN_UI).toContain('ashyanehApi: "ASH"');
  });
});

describe("DIR-MKT-CONNECTION-001 · گام ۱ — بخش اتصال تنظیمات = پنج دپارتمان", () => {
  test("۱-الف) گرید اتصال پنج دپارتمان با کلید نشانگر هر یک", () => {
    expect(MTB_SECTION).toContain('data-testid="departments-connection-grid"');
    for (const k of ["melkPublicApi", "kalanshahrApi", "royalmelkApi", "azarmelkApi", "melketunApi"]) {
      expect(MTB_SECTION).toContain(`key: "${k}"`);
    }
    for (const s of ["MTB", "KSH", "RLM", "AZM", "MKT"]) {
      expect(MTB_SECTION).toContain(`short: "${s}"`);
    }
  });

  test("۱-ب) همان منبع حقیقت نوار خانه (/api/indicators) — بدون منبع موازی", () => {
    expect(MTB_SECTION).toContain('"/api/indicators"');
  });

  test("۱-پ) عناوین پنج‌گانه + حفظ لنگرهای مقدس بخش (گارد p6530-settings-order)", () => {
    expect(MTB_SECTION).toContain("اتصال به دپارتمان‌ها");
    expect(MTB_SECTION).toContain("اتصال به ملک تبریز");
    expect(MTB_SECTION).toContain('id="settings-connection-hub"');
    expect(MTB_SECTION).toContain('id="settings-melk-tabriz"');
  });
});

describe("DIR-DIAG-DATA-003-LIVE · گام ۳ — ریشهٔ بحران کاذب تازگی داده", () => {
  test("۳-الف) سن داده از حلقهٔ زنده (loop-latest.json) — نه snapshot فریز‌شده", () => {
    expect(CORE_CYCLE).toContain("loadLatestLoopRanAt");
    expect(CORE_CYCLE).toContain("loop-latest.json");
    expect(CORE_CYCLE).toContain("liveLoopRanAt ?? newestOutcome");
  });

  test("۳-ب) دروازهٔ آستانه‌ها دست‌نخورده (fail ≥ ۴۸س · warn ≥ ۲۴س — قانون ۱۶)", () => {
    expect(P10_CORE).toContain('s.dataAgeHours >= 48 ? "fail" : s.dataAgeHours >= 24 ? "warn" : "pass"');
  });

  test("۳-پ) قفل شورا پابرجاست — پیشنهاد ترمیم همچنان صفر اجرای خودکار", () => {
    expect(P11_CORE).toContain("requiresCouncilApproval: true");
    expect(P11_CORE).toContain("اجرا بدون تأیید شورا مسدود شد (قفل ابدی)");
    expect(P11_CORE).toContain('id: `rep-${c.id}-');
  });

  test("۳-ت) نظام Tier داده‌محور است (۷۰ پیامد + ۳ دورهٔ متمایز) — بدون جعل عدد", () => {
    expect(CONTRACTS).toContain("if (linkedOutcomes >= 70 && distinctPeriods >= 3) return 4;");
  });
});
