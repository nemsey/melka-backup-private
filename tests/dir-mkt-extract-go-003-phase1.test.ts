/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۱ — چراغ MKT = «رلهٔ Termux + آخرین سینک موفق» — گاردهای رگرسیون (قانون ۷)
 * ---------------------------------------------------------------------------
 * تصمیم تأییدشدهٔ مالک (بخش ۰ · بند ۱): منطق چراغ MKT از پروب مستقیم melketun.app
 * (که همیشه به‌خاطر TLS reset میزبان ایرانی قرمزِ کاذب می‌شد) به سه سیگنال واقعی
 * تغییر کرد: relayActive + lastMktSyncAt + lastSyncRows.
 *
 * قواعد چراغ (قانون ۱۶ — صداقت):
 *   سبز  = رله فعال + سینک موفق < ۱۲ ساعت + رکورد > ۰
 *   زرد  = رله فعال + (سینک ≥ ۱۲ ساعت یا رکورد صفر یا بدون سینک موفق)
 *   قرمز = رله آفلاین
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { evaluateMktLight, MKT_SYNC_FRESH_MS, MKT_RELAY_WINDOW_MS, type MktStatusSignals } from "@/lib/indicators";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const INDICATORS = read("src/lib/indicators.ts");
const CONN_UI = read("src/components/app/ConnectionIndicators.tsx");
const MTB_SECTION = read("src/core/tiles/tiles/settings/MelkTabrizConnectionSection.tsx");

const NOW = new Date("2026-12-20T12:00:00.000Z");
const beat = (msAgo: number) => new Date(NOW.getTime() - msAgo);
const HOUR = 60 * 60_000;

function signals(partial: Partial<MktStatusSignals>): MktStatusSignals {
  return { relayActive: true, relayLastBeatAt: beat(30_000), lastMktSyncAt: null, lastSyncRows: 0, ...partial };
}

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۱ — منطق سه‌گانهٔ چراغ (evaluateMktLight)", () => {
  test("۱-الف) سبز: رله فعال + سینک تازه (< ۱۲س) + رکورد > ۰ → پیام «متصل از طریق رلهٔ Termux»", () => {
    const r = evaluateMktLight(signals({ lastMktSyncAt: beat(3 * HOUR), lastSyncRows: 69 }), NOW);
    expect(r.level).toBe("green");
    expect(r.connected).toBe(true);
    expect(r.detail).toContain("متصل از طریق رلهٔ Termux");
    expect(r.detail).toContain("سینک 3 ساعت پیش");
    expect(r.detail).toContain("۶۹");
  });

  test("۱-ب) زرد نوع ۱: رله فعال اما سینک کهنه (≥ ۱۲ ساعت) → پیام «(تأخیر)»", () => {
    const r = evaluateMktLight(signals({ lastMktSyncAt: beat(13 * HOUR), lastSyncRows: 40 }), NOW);
    expect(r.level).toBe("yellow");
    expect(r.connected).toBe(true);
    expect(r.detail).toContain("رله فعال");
    expect(r.detail).toContain("تأخیر");
  });

  test("۱-پ) زرد نوع ۲: رله فعال اما سینک موفق صفر رکورد → زرد صادقانه، نه سبز کاذب", () => {
    const r = evaluateMktLight(signals({ lastMktSyncAt: beat(2 * HOUR), lastSyncRows: 0 }), NOW);
    expect(r.level).toBe("yellow");
    expect(r.detail).toContain("بدون رکورد جدید");
  });

  test("۱-ت) قرمز: رله آفلاین — حتی اگر سینک موفقِ تازه در گذشته باشد (بدون رله مسیری نیست)", () => {
    const r = evaluateMktLight(signals({ relayActive: false, lastMktSyncAt: beat(1 * HOUR), lastSyncRows: 50, relayLastBeatAt: beat(9 * HOUR) }), NOW);
    expect(r.level).toBe("red");
    expect(r.connected).toBe(false);
    expect(r.detail).toContain("رلهٔ Termux آفلاین");
    expect(r.detail).toContain("9 ساعت پیش");
  });

  test("۱-ث) پایدار در نبود رله‌ها: هیچ دستگاه/نبضی نبوده → قرمز با پیام «هنوز هیچ دستگاهی متصل نشده است»", () => {
    const r = evaluateMktLight(signals({ relayActive: false, relayLastBeatAt: null }), NOW);
    expect(r.level).toBe("red");
    expect(r.connected).toBe(false);
    expect(r.detail).toContain("هنوز هیچ دستگاهی متصل نشده است");
  });

  test("۱-ج) پایدار در حالت گذرا: سینک دقیقاً روی مرز ۱۲ ساعت → زرد (نه سبزِ مرزی کاذب)", () => {
    const r = evaluateMktLight(signals({ lastMktSyncAt: beat(MKT_SYNC_FRESH_MS + 1_000), lastSyncRows: 10 }), NOW);
    expect(r.level).toBe("yellow");
    const rInside = evaluateMktLight(signals({ lastMktSyncAt: beat(MKT_SYNC_FRESH_MS - 60_000), lastSyncRows: 10 }), NOW);
    expect(rInside.level).toBe("green");
  });

  test("۱-چ) بدون سینک موفق ثبت‌شده (رله فعال) → زرد با پیام صادقانه «هنوز سینک موفقی ثبت نشده»", () => {
    const r = evaluateMktLight(signals({ lastMktSyncAt: null, lastSyncRows: 0 }), NOW);
    expect(r.level).toBe("yellow");
    expect(r.detail).toContain("هنوز سینک موفقی ثبت نشده");
  });

  test("۱-ح) ثابت‌های آستانه مطابق مصوبهٔ مالک: پنجرهٔ رله ۲ دقیقه · تازگی سینک ۱۲ ساعت", () => {
    expect(MKT_RELAY_WINDOW_MS).toBe(2 * 60_000);
    expect(MKT_SYNC_FRESH_MS).toBe(12 * 60 * 60_000);
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۱ — منبع تغذیهٔ چراغ (DB · صفر پروب شبکه‌ای)", () => {
  test("۲-الف) چراغ MKT از computeMktStatus تغذیه می‌شود — نه پروب مستقیم melketun.app", () => {
    expect(INDICATORS).toContain("export async function computeMktStatus");
    expect(INDICATORS).toContain("computeMktStatus().catch(");
    // پروب مستقیم حذف شد — منبع سیگنال، رله و SyncJobState است
    expect(INDICATORS).not.toContain("async function probeMelketunCrm");
    expect(INDICATORS).not.toContain("MKT_CRM_BASE");
  });

  test("۲-ب) سه سیگنال مصوب: relayActive (RelayDevice/RelayQueue) + lastMktSyncAt/lastSyncRows (SyncJobState)", () => {
    expect(INDICATORS).toContain("db.relayDevice.findFirst");
    expect(INDICATORS).toContain("db.relayQueue.findFirst");
    expect(INDICATORS).toContain('jobId: "dept-melketun"');
    expect(INDICATORS).toContain("stats?.state === \"ok\"");
  });

  test("۲-پ) سطح سه‌گانه در IndicatorState جریان دارد و چراغ MKT آن را پر می‌کند", () => {
    expect(INDICATORS).toContain('level?: "green" | "yellow" | "red"');
    expect(INDICATORS).toContain("level: mktStatus.level");
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۱ — رندر سه‌گانه در UI (خانه + نوار فشرده + گرید تنظیمات)", () => {
  test("۳-الف) نوار خانه (کامل + فشرده): حالت زرد کهربایی با برچسب «متصل با تأخیر»", () => {
    expect(CONN_UI).toContain('ind.level === "yellow"');
    expect(CONN_UI).toContain("border-amber-300/70");
    expect(CONN_UI).toContain("متصل با تأخیر");
  });

  test("۳-ب) گرید پنج‌گانهٔ تنظیمات: کاشی زرد + برچسب «متصل (تأخیر)»", () => {
    expect(MTB_SECTION).toContain('ind?.level === "yellow"');
    expect(MTB_SECTION).toContain("متصل (تأخیر)");
    expect(MTB_SECTION).toContain("bg-amber-50/70");
  });
});
