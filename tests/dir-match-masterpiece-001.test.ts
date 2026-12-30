/**
 * گاردهای DIR-MATCH-MASTERPIECE-001 — «شاهکار تطبیق» کاشی مشتریان
 * ---------------------------------------------------------------------------
 * فرمان مالک (۲۰۲۶-۱۲-۳۰): «موتور تطبیق در کاشی مشتریان به حد اعلای فوق پیشرفته و
 * فوق هوشمند ارتقا یابد؛ درصد تطبیق با سیستم امتیازدهی فوق پیشرفته تعیین شود، به
 * گونه‌ای که وقتی روی درصد می‌زنیم دلایل و شرایط امتیاز فراکامل و فراجامع و فراعمیق
 * تعیین شده باشد.»
 *
 * معماری دولایهٔ موتور (src/lib/customers/match-engine.ts):
 *   لایهٔ ۱ · شرایط ورود — چهار بند گام اول (عیناً محفوظ: همهٔ دپارتمان‌ها · شش‌ماهه ·
 *            سقف ±۵٪ · کدملک) + تلاقی منطقه + هم‌خوانی نوع معامله (خرید→فروش)
 *   لایهٔ ۲ · کارت امتیاز ۹ بُعدی چندوجهی (۰-۱۰۰) + تعدیل وزن هوشمند
 *            (فوریت → تازگی ×۱٫۵ · بودجهٔ تنگ → قیمت ×۱٫۲۵) + پوشش سیگنال
 *
 * قوانین حاکم: ۰۳ (هر عدد یک دلیل قابل نمایش) · ۰۵ (وزن‌ها ثابت سیستمی) ·
 * ۰۶ (صفر ML — قواعد شفاف) + خلوص توابع (now پارامتر است، نه ساعت پنهان).
 */

import { describe, expect, test, beforeAll } from "bun:test";
import {
  BASE_MATCH_FACTOR_WEIGHTS,
  MATCH_EXCELLENT_AT,
  MATCH_FACTOR_FA,
  MATCH_LEVEL_FA,
  MATCH_NOTEWORTHY_AT,
  RELATED_LISTING_CEILING_BAND,
  RELATED_LISTING_MAX_AGE_DAYS,
  effectiveMatchWeights,
  evaluateHardChecks,
  findBestMatches,
  requestTradeToListingTrade,
  resolveCustomerMeterage,
  scoreListingMatch,
  type MatchCustomerInput,
  type MatchListingInput,
} from "../src/lib/customers/match-engine";

const NOW = new Date("2026-12-30T12:00:00.000Z");
const B = 1_000_000_000; // یک میلیارد تومان
const DAY = 86_400_000;

/** مشتری پایهٔ آزمون — بودجهٔ ۸ تا ۱۰ میلیارد، منطقهٔ ولیعصر، خرید آپارتمان */
function cust(over: Partial<MatchCustomerInput> = {}): MatchCustomerInput {
  return {
    regionNames: ["ولیعصر"],
    budgetFrom: 8 * B,
    budgetTo: 10 * B,
    tradeTypeName: "خرید",
    wantedPropertyTypeName: "آپارتمان",
    meterageFrom: 100,
    meterageTo: 130,
    roomsFrom: 2,
    roomsTo: 3,
    floorFrom: 1,
    floorTo: 4,
    buildYearFrom: 1395,
    buildYearTo: 1402,
    ...over,
  };
}

/** آگهی پایهٔ آزمون — ولیعصر، ۹٫۶ میلیارد (داخل پنجرهٔ ±۵٪ سقف ۱۰ و داخل بودجه)، فروش، آپارتمان، تازه */
function listing(over: Partial<MatchListingInput> = {}): MatchListingInput {
  return {
    id: "lst-1",
    propertyCode: "MP1001",
    areaName: "ولیعصر",
    price: 9.6 * B,
    tradeTypeName: "فروش",
    propertyTypeName: "آپارتمان",
    meterage: 115,
    rooms: 2,
    floor: 3,
    buildYear: 1400,
    createdAt: new Date(NOW.getTime() - 5 * DAY).toISOString(),
    ...over,
  };
}

function factor(sc: NonNullable<ReturnType<typeof scoreListingMatch>>, key: string) {
  const f = sc.factors.find((x) => x.key === key);
  expect(f).toBeDefined();
  return f!;
}

// ───────────────────── ۱) خلوص و قطعیت — توابع خالص ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۱) خلوص — بدون DB/شبکه/ساعت پنهان", () => {
  test("۱-۱ همان ورودی، همان خروجی (کارت امتیاز + فهرست برترها قطعی)", () => {
    const c = cust();
    const l = listing();
    expect(scoreListingMatch(c, l, { now: NOW })).toEqual(scoreListingMatch(c, l, { now: NOW }));
    expect(findBestMatches(c, [l, listing({ id: "lst-2", price: 9.6 * B }), listing({ id: "lst-3", price: 9.9 * B })], 3, { now: NOW }))
      .toEqual(findBestMatches(c, [l, listing({ id: "lst-2", price: 9.6 * B }), listing({ id: "lst-3", price: 9.9 * B })], 3, { now: NOW }));
  });

  test("۱-۲ now همیشه پارامتر است — ارزیابی در دو زمان مختلف، تازگی متفاوت", () => {
    const l = listing({ createdAt: new Date(NOW.getTime() - 100 * DAY).toISOString() });
    const a = scoreListingMatch(cust(), l, { now: NOW })!;
    const later = scoreListingMatch(cust(), l, { now: new Date(NOW.getTime() + 60 * DAY) })!;
    expect(a).not.toBeNull();
    expect(later).not.toBeNull();
    expect(factor(later, "freshness").value).toBeLessThan(factor(a, "freshness").value);
  });
});

// ───────────────────── ۲) لایهٔ ۱ — شرایط ورود (چهار بند + منطقه + معامله) ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۲) شرایط ورود — چهار بند گام اول عیناً محفوظ", () => {
  test("۲-۱ شش گواه ✓ در کارت سالم: دپارتمان‌ها · شش‌ماهه · سقف ±۵٪ · منطقه · معامله · سیگنال بودجه", () => {
    const checks = evaluateHardChecks(cust(), listing(), NOW);
    expect(checks.map((h) => h.key)).toEqual(["departments", "age", "priceBand", "region", "trade", "budgetSignal"]);
    for (const h of checks) {
      expect(h.passed).toBe(true);
      expect(h.label.length).toBeGreaterThan(2);
      expect(h.detail.length).toBeGreaterThan(5); // قانون ۰۳ — گواه قابل نمایش
    }
    // اولاً — دپارتمان همیشه می‌گذرد (هیچ فیلتری نیست)
    expect(checks.find((h) => h.key === "departments")!.passed).toBe(true);
  });

  test("۲-۲ ثالثاً — پنجرهٔ سقف ±۵٪: خارج از پنجره (بالا/پایین/بدون قیمت) = رد سخت", () => {
    const hi = 10 * B * (1 + RELATED_LISTING_CEILING_BAND);
    const lo = 10 * B * (1 - RELATED_LISTING_CEILING_BAND);
    expect(scoreListingMatch(cust(), listing({ price: hi + 1 }), { now: NOW })).toBeNull();
    expect(scoreListingMatch(cust(), listing({ price: lo - 1 }), { now: NOW })).toBeNull();
    expect(scoreListingMatch(cust(), listing({ price: null }), { now: NOW })).toBeNull();
    // لبه‌های دقیق پنجره قبول‌اند (سقف ۱۰ میلیارد → [۹٫۵ ، ۱۰٫۵])
    expect(scoreListingMatch(cust(), listing({ price: hi }), { now: NOW })).not.toBeNull();
    expect(scoreListingMatch(cust(), listing({ price: lo }), { now: NOW })).not.toBeNull();
  });

  test("۲-۳ ثانیاً — قاعدهٔ شش‌ماهه: ۱۸۳ روز قبول · ۱۸۴ روز رد", () => {
    const at183 = new Date(NOW.getTime() - RELATED_LISTING_MAX_AGE_DAYS * DAY);
    const at184 = new Date(NOW.getTime() - (RELATED_LISTING_MAX_AGE_DAYS + 1) * DAY);
    expect(scoreListingMatch(cust(), listing({ createdAt: at183.toISOString() }), { now: NOW })).not.toBeNull();
    expect(scoreListingMatch(cust(), listing({ createdAt: at184.toISOString() }), { now: NOW })).toBeNull();
    // بدون createdAt = پذیرفته (پرس‌وجوی DB پیش‌فیلتر کرده — عین گام اول)
    expect(scoreListingMatch(cust(), listing({ createdAt: null }), { now: NOW })).not.toBeNull();
  });

  test("۲-۴ تلاقی منطقه: منطقهٔ دیگر = رد؛ بدون سقف بودجه = هیچ داوطلبی", () => {
    expect(scoreListingMatch(cust(), listing({ areaName: "سعادت‌آباد" }), { now: NOW })).toBeNull();
    expect(findBestMatches(cust({ budgetFrom: null, budgetTo: null }), [listing()], 3, { now: NOW })).toEqual([]);
    expect(findBestMatches(cust({ regionNames: [] }), [listing()], 3, { now: NOW })).toEqual([]);
    expect(scoreListingMatch(cust({ budgetFrom: null, budgetTo: null }), listing(), { now: NOW })).toBeNull(); // گواه سیگنال بودجه رد
  });

  test("۲-۵ هم‌خوانی نوع معامله: خرید→فروش نگاشت؛ رهن و اجاره = رد · درخواست بدون معامله = آزاد", () => {
    expect(requestTradeToListingTrade("خرید")).toBe("فروش");
    expect(requestTradeToListingTrade("پیش خرید")).toBe("فروش");
    expect(requestTradeToListingTrade("رهن و اجاره")).toBe("رهن و اجاره");
    expect(scoreListingMatch(cust(), listing({ tradeTypeName: "رهن و اجاره" }), { now: NOW })).toBeNull();
    expect(scoreListingMatch(cust({ tradeTypeName: null }), listing(), { now: NOW })).not.toBeNull();
  });
});

// ───────────────────── ۳) لایهٔ ۲ — عوامل ۹ بُعدی (فرمول دقیق هر عامل) ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۳) کارت امتیاز ۹ بُعدی — فرمول شفاف هر عامل", () => {
  test("۳-۱ سنخ قیمت: داخل بودجه ۱ · لبهٔ +۵٪ سقف ۰٫۵ · وسط شیب خطی", () => {
    const inside = scoreListingMatch(cust(), listing({ price: 9.6 * B }), { now: NOW })!;
    expect(factor(inside, "budget").value).toBe(1);
    expect(factor(inside, "budget").note).toContain("داخل بازهٔ بودجه");
    const edge = scoreListingMatch(cust(), listing({ price: 10.5 * B }), { now: NOW })!;
    expect(factor(edge, "budget").value).toBe(0.5);
    expect(factor(edge, "budget").note).toContain("مذاکره");
    const mid = scoreListingMatch(cust(), listing({ price: 10.25 * B }), { now: NOW })!;
    expect(factor(mid, "budget").value).toBe(0.75); // نیمهٔ شیب: ۱ − ۰٫۵×(۰٫۲۵/۰٫۵)
  });

  test("۳-۲ سنخ قیمت — زیر کف بودجه: ارزان‌تر از انتظار با افت ملایم", () => {
    // بودجهٔ تنگ [۹٫۹ ، ۱۰] → لبهٔ پایین ۹٫۵ زیر کف است: value = ۰٫۵
    const tight = cust({ budgetFrom: 9.9 * B, budgetTo: 10 * B });
    const sc = scoreListingMatch(tight, listing({ price: 9.5 * B }), { now: NOW })!;
    expect(factor(sc, "budget").value).toBe(0.5);
    expect(factor(sc, "budget").note).toContain("زیر کف بودجه");
  });

  test("۳-۳ دقت مکان: محلهٔ درخواستی ۱ · محلهٔ متفاوت ۰٫۶ · بدون محلهٔ فایل ۰٫۸ · بدون محلهٔ درخواست ۰٫۹", () => {
    const c = cust({ lineNames: ["ولیعصر", "اندیشه"] });
    expect(factor(scoreListingMatch(c, listing({ lineName: "ولیعصر" }), { now: NOW })!, "location").value).toBe(1);
    expect(factor(scoreListingMatch(c, listing({ lineName: "سعادت‌آباد" }), { now: NOW })!, "location").value).toBe(0.6);
    expect(factor(scoreListingMatch(c, listing({ lineName: null }), { now: NOW })!, "location").value).toBe(0.8);
    expect(factor(scoreListingMatch(cust(), listing({ lineName: "ولیعصر" }), { now: NOW })!, "location").value).toBe(0.9);
  });

  test("۳-۴ تناسب نوع ملک: هم‌خانواده ۱ · ناهم‌خانواده ۰ · سیگنال ناقص خنثی · عنوان پشتیبان", () => {
    expect(factor(scoreListingMatch(cust(), listing({ propertyTypeName: "آپارتمان" }), { now: NOW })!, "propertyType").value).toBe(1);
    expect(factor(scoreListingMatch(cust(), listing({ propertyTypeName: "زمین", title: "زمین کلنگی" }), { now: NOW })!, "propertyType").value).toBe(0);
    expect(factor(scoreListingMatch(cust(), listing({ propertyTypeName: null, title: null }), { now: NOW })!, "propertyType").value).toBe(0.5);
    // درخواست بدون ستون ساختاری — کلیدواژهٔ عنوان («خرید آپارتمان …») نوع مؤثر را می‌سازد
    const fromTitle = scoreListingMatch(cust({ wantedPropertyTypeName: null, title: "خرید آپارتمان ۱۰۰ تا ۱۳۰ متری" }), listing({ propertyTypeName: "آپارتمان" }), { now: NOW })!;
    expect(factor(fromTitle, "propertyType").value).toBe(1);
  });

  test("۳-۵ تناسب متراژ: داخل بازه ۱ · خارج بازه افت خطی (فاصله ÷ دو عرض) · بی‌سیگنال خنثی", () => {
    expect(factor(scoreListingMatch(cust(), listing({ meterage: 115 }), { now: NOW })!, "meterage").value).toBe(1);
    // بازهٔ [۱۰۰،۱۳۰] — عرض ۳۰: متراژ ۱۵۰ → فاصله ۲۰ → ۱ − ۲۰/۶۰ = ۰٫۶۷
    expect(factor(scoreListingMatch(cust(), listing({ meterage: 150 }), { now: NOW })!, "meterage").value).toBe(0.67);
    expect(factor(scoreListingMatch(cust(), listing({ meterage: null }), { now: NOW })!, "meterage").value).toBe(0.5);
  });

  test("۳-۶ تناسب اتاق/طبقه/سال ساخت — همان فرمول بازه‌ای", () => {
    expect(factor(scoreListingMatch(cust(), listing({ rooms: 2 }), { now: NOW })!, "rooms").value).toBe(1);
    // بازهٔ [۲،۳]: اتاق ۵ → فاصله ۲ ÷ (۲×۱) → ۰
    expect(factor(scoreListingMatch(cust(), listing({ rooms: 5 }), { now: NOW })!, "rooms").value).toBe(0);
    expect(factor(scoreListingMatch(cust(), listing({ floor: 3 }), { now: NOW })!, "floor").value).toBe(1);
    expect(factor(scoreListingMatch(cust(), listing({ floor: null }), { now: NOW })!, "floor").value).toBe(0.5);
    expect(factor(scoreListingMatch(cust(), listing({ buildYear: 1400 }), { now: NOW })!, "buildYear").value).toBe(1);
    // بازهٔ [۱۳۹۵،۱۴۰۲]: ساخت ۱۳۸۸ → فاصله ۷ ÷ (۲×۷) = ۰٫۵
    expect(factor(scoreListingMatch(cust(), listing({ buildYear: 1388 }), { now: NOW })!, "buildYear").value).toBe(0.5);
  });

  test("۳-۷ تازگی فایل: ≤۳۰ روز ۱ · ۱۰۰ روز ≈۰٫۷۷ · دقیقاً ۱۸۳ روز ۰٫۵", () => {
    expect(factor(scoreListingMatch(cust(), listing({ createdAt: new Date(NOW.getTime() - 5 * DAY).toISOString() }), { now: NOW })!, "freshness").value).toBe(1);
    expect(factor(scoreListingMatch(cust(), listing({ createdAt: new Date(NOW.getTime() - 100 * DAY).toISOString() }), { now: NOW })!, "freshness").value).toBe(0.77);
    expect(factor(scoreListingMatch(cust(), listing({ createdAt: new Date(NOW.getTime() - 183 * DAY).toISOString() }), { now: NOW })!, "freshness").value).toBe(0.5);
    expect(factor(scoreListingMatch(cust(), listing({ createdAt: null }), { now: NOW })!, "freshness").dataStatus).toBe("missing");
  });

  test("۳-۸ هم‌خوانی نوع معامله: دقیقاً مورد انتظار ۱ · درخواست بی‌سیگنال خنثی ۰٫۵", () => {
    expect(factor(scoreListingMatch(cust(), listing({ tradeTypeName: "فروش" }), { now: NOW })!, "trade").value).toBe(1);
    expect(factor(scoreListingMatch(cust({ tradeTypeName: null }), listing(), { now: NOW })!, "trade").value).toBe(0.5);
  });
});

// ───────────────────── ۴) وزن‌ها + تعدیل هوشمند (فوق هوشمند) ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۴) وزن‌ها + تعدیل هوشمند (قانون ۰۵ — ثابت سیستمی)", () => {
  test("۴-۱ وزن‌های پایهٔ ۹ عامل: برچسب فارسی کامل + جمع دقیق ۱۰۰", () => {
    const keys = Object.keys(BASE_MATCH_FACTOR_WEIGHTS);
    expect(keys).toHaveLength(9);
    for (const k of keys) expect(MATCH_FACTOR_FA[k]).toBeTruthy();
    expect(Object.values(BASE_MATCH_FACTOR_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  test("۴-۲ بدون تعدیل: وزن‌ها عین پایه و هیچ تعدیلی ثبت نشده", () => {
    const { weights, modulations } = effectiveMatchWeights(cust());
    expect(modulations).toHaveLength(0);
    expect(weights.budget).toBe(24);
    expect(weights.freshness).toBe(9);
    expect(Object.values(weights).reduce((a, b) => a + b, 0)).toBe(100);
  });

  test("۴-۳ فوریت درخواست → وزن تازگی ×۱٫۵ + ثبت شفاف تعدیل + جمع دقیق ۱۰۰", () => {
    const { weights, modulations } = effectiveMatchWeights(cust({ urgent: true }));
    expect(modulations.map((m) => m.label)).toContain("فوریت درخواست");
    expect(weights.freshness).toBeGreaterThan(9);
    expect(weights.budget).toBeLessThan(24); // بازنرمال‌سازی سهم بقیه را کم کرد
    expect(Object.values(weights).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  test("۴-۴ بازهٔ بودجهٔ تنگ (<۱۰٪ سقف) → وزن قیمت ×۱٫۲۵ + جمع دقیق ۱۰۰", () => {
    const { weights, modulations } = effectiveMatchWeights(cust({ budgetFrom: 9.5 * B, budgetTo: 10 * B }));
    expect(modulations.map((m) => m.label)).toContain("بازهٔ بودجهٔ تنگ");
    expect(weights.budget).toBeGreaterThan(24);
    expect(Object.values(weights).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  test("۴-۵ دو تعدیل همزمان — جمع همیشه دقیقاً ۱۰۰ می‌ماند (اصلاح ریزخطای گرد)", () => {
    const { weights, modulations } = effectiveMatchWeights(cust({ urgent: true, budgetFrom: 9.5 * B, budgetTo: 10 * B }));
    expect(modulations).toHaveLength(2);
    expect(Object.values(weights).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    // تعدیل‌ها در کارت امتیاز هم می‌نشیند (نکتهٔ بسیار مهم — دلایل فراکامل)
    const sc = scoreListingMatch(cust({ urgent: true, budgetFrom: 9.5 * B, budgetTo: 10 * B }), listing({ price: 9.7 * B }), { now: NOW })!;
    expect(sc.modulations.map((m) => m.label)).toEqual(["فوریت درخواست", "بازهٔ بودجهٔ تنگ"]);
  });
});

// ───────────────────── ۵) درصد تطبیق — سطح‌ها + صداقت ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۵) درصد تطبیق — سطح‌ها، جمع دقیق، پوشش سیگنال", () => {
  test("۵-۱ پروفایل کاملِ منطبق = ۱۰۰٪ عالی (همهٔ عوامل exact با ارزش کامل)", () => {
    const sc = scoreListingMatch(cust({ lineNames: ["ولیعصر"] }), listing({ lineName: "ولیعصر" }), { now: NOW })!;
    expect(sc.factors).toHaveLength(9);
    expect(sc.percent).toBe(100);
    expect(sc.level).toBe("excellent");
    expect(sc.signalCoverage).toBe(1);
    expect(sc.summary).toContain("داخل بودجه");
    expect(sc.summary).toContain("تازه‌ثبت");
  });

  test("۵-۲ درصد = جمع دقیق امتیاز عوامل (قانون ۰۳ — جمع دستی کاربر تایید می‌شود)", () => {
    const sc = scoreListingMatch(cust(), listing({ price: 10.4 * B, meterage: 150, lineName: "اندیشه" }), { now: NOW })!;
    const sum = sc.factors.reduce((s, f) => s + f.points, 0);
    expect(Math.abs(sc.percent - sum)).toBeLessThanOrEqual(0.15);
    for (const f of sc.factors) {
      expect(f.label.length).toBeGreaterThan(2);
      expect(f.note.length).toBeGreaterThan(5); // هر عدد یک دلیل
    }
  });

  test("۵-۳ سه سطح: عالی ≥۷۰ · قابل توجه ۴۰-۶۹ · ضعیف <۴۰ — نمونهٔ ضعیفِ واقعی", () => {
    expect(MATCH_EXCELLENT_AT).toBe(70);
    expect(MATCH_NOTEWORTHY_AT).toBe(40);
    // ضعیف: بالای سقف + نوع ناهم‌خانواده + همهٔ بازه‌ها خارج + کهنه + محلهٔ متفاوت
    const weak = scoreListingMatch(
      cust({ lineNames: ["ولیعصر"] }),
      listing({
        price: 10.4 * B, // ۰٫۶ سنخ قیمت
        propertyTypeName: "زمین", // ناهم‌خانواده
        lineName: "اندیشه", // محلهٔ متفاوت
        meterage: 200, // خارج از بازه → ۰
        rooms: 5, // ۰
        floor: 10, // ۰
        buildYear: 1380, // ۰
        createdAt: new Date(NOW.getTime() - 170 * DAY).toISOString(), // ۰٫۶۲
      }),
      { now: NOW },
    )!;
    expect(weak.level).toBe("weak");
    expect(weak.percent).toBeLessThan(40);
    expect(MATCH_LEVEL_FA[weak.level]).toBe("ضعیف");
    // قابل توجه: وسطِ راه — قیمت بالای سقف + سیگنال نوع ناقص
    const mid = scoreListingMatch(cust(), listing({ price: 10.3 * B, propertyTypeName: null, title: null, meterage: null, rooms: null, floor: null, buildYear: null }), { now: NOW })!;
    expect(mid.percent).toBeGreaterThanOrEqual(40);
    expect(mid.percent).toBeLessThanOrEqual(75);
  });

  test("۵-۴ پوشش سیگنال: عوامل بی‌داده خنثی‌اند نه صفر — پوشش صادقانه اعلام می‌شود", () => {
    const full = scoreListingMatch(cust({ lineNames: ["ولیعصر"] }), listing({ lineName: "ولیعصر" }), { now: NOW })!;
    expect(full.signalCoverage).toBe(1);
    const sparse = scoreListingMatch(cust(), listing({ propertyTypeName: null, title: null, meterage: null, rooms: null, floor: null, buildYear: null, createdAt: null }), { now: NOW })!;
    expect(sparse.signalCoverage).toBeLessThan(1);
    for (const f of sparse.factors) {
      if (f.dataStatus === "missing") expect(f.value).toBe(0.5); // خنثی
    }
  });
});

// ───────────────────── ۶) دروازهٔ اصلی — مرتب‌سازی و قطعیت ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۶) findBestMatches — مرتب‌سازی چندمعیاره", () => {
  test("۶-۱ درصد نزولی مقدم بر نزدیکی قیمت (تساوی درصد → قیمت نزدیک‌تر به سقف)", () => {
    const r = findBestMatches(
      cust(),
      [
        listing({ id: "a", price: 10 * B }), // داخل بودجه — ۱
        listing({ id: "b", price: 9.6 * B }), // داخل بودجه — ۱ ولی دورتر از سقف
        listing({ id: "c", price: 10.4 * B }), // بالای سقف — ۰٫۶
      ],
      3,
      { now: NOW },
    );
    expect(r.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(r[0].match.percent).toBeGreaterThanOrEqual(r[1].match.percent);
    expect(r[1].match.percent).toBeGreaterThan(r[2].match.percent);
  });

  test("۶-۲ قطعیت کامل: تساوی درصد و قیمت → ترتیب شناسه (lexicographic)", () => {
    const r = findBestMatches(cust(), [listing({ id: "z" }), listing({ id: "a" }), listing({ id: "m" })], 3, { now: NOW });
    expect(r.map((x) => x.id)).toEqual(["a", "m", "z"]);
  });

  test("۶-۳ سقف ۳ + کدملک یکتا (رابعاً) + کارت ضمیمهٔ هر فایل", () => {
    const many = Array.from({ length: 6 }, (_, i) => listing({ id: `m${i}`, propertyCode: `PC${i}` }));
    const r = findBestMatches(cust(), many, 3, { now: NOW });
    expect(r).toHaveLength(3);
    for (const x of r) {
      expect(x.propertyCode).toMatch(/^PC/);
      expect(x.match.v).toBe(1);
      expect(x.match.factors).toHaveLength(9);
      expect(x.match.hardChecks).toHaveLength(6);
    }
  });
});

// ───────────────────── ۷) حل متراژ — پل به موتور مرکزی (تک‌منبع) ─────────────────────

describe("DIR-MATCH-MASTERPIECE-001 · ۷) resolveCustomerMeterage — اولویت دادهٔ ساختاری", () => {
  test("۷-۱ ستون‌های ساختاری مقدم بر inputsJson و حدس عنوان", () => {
    const s = resolveCustomerMeterage({ spaceFrom: 100, spaceTo: 130, inputsJson: null, title: "خرید آپارتمان ۸۰ متری" });
    expect(s).toEqual({ meterageFrom: 100, meterageTo: 130, source: "structural" });
    const t = resolveCustomerMeterage({ spaceFrom: null, spaceTo: null, inputsJson: null, title: "خرید آپارتمان ۸۰ متری" });
    expect(t.meterageFrom).toBe(80);
    expect(t.source).toBe("title");
    const n = resolveCustomerMeterage({ spaceFrom: null, spaceTo: null, inputsJson: null, title: null });
    expect(n.source).toBe("none");
  });
});

// ───────────────────── ۸) گاردهای سیم‌کشی — store + UI (نکتهٔ بسیار مهم فرمان) ─────────────────────

import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("DIR-MATCH-MASTERPIECE-001 · ۸) گاردهای سیم‌کشی (منبع — عین الگوی پروژه)", () => {
  test("۸-۱ store: موتور شاهکار سیم‌کشی شده + پروفایل کامل مشتری (فوریت/محله/ابعاد ساختاری)", () => {
    const store = read("src/lib/customer-follow/store.ts");
    expect(store).toContain("findBestMatches(");
    // پروفایل کامل — همهٔ ابعاد ساختاری فرم ARM تغذیه می‌شوند
    for (const needle of [
      "lineNames: parseNamesJson(src.lineNamesJson",
      "urgent: src.urgent",
      "wantedPropertyTypeName: src.propertyTypeName",
      "meterageFrom: meterage.meterageFrom",
      "roomsFrom: src.roomsFrom",
      "floorFrom: src.floorFrom",
      "buildYearFrom: src.buildYearFrom",
      "resolveCustomerMeterage(",
    ]) {
      expect(store).toContain(needle);
    }
    // فیلدهای ساختاری آگهی هم واکشی می‌شوند (متراژ/اتاق/طبقه/ساخت/محله/عنوان)
    for (const needle of ["meterage: true", "rooms: true", "floor: true", "buildYear: true", "lineName: true", "title: true"]) {
      expect(store).toContain(needle);
    }
  });

  test("۸-۲ UI: نشان درصد کلیک‌شو + کارت امتیاز فراکامل (دلایل + شرایط + پوشش)", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain('data-testid="match-percent-badge"');
    expect(page).toContain('data-testid="match-scorecard"');
    expect(page).toContain("m.hardChecks.map");
    expect(page).toContain("m.factors.map");
    expect(page).toContain('data-testid="match-hard-check"');
    expect(page).toContain('data-testid="match-factor"');
    expect(page).toContain('data-testid="match-coverage"');
    expect(page).toContain("پوشش سیگنال");
    // رنگ سطح ثابت: عالی زمردی · قابل توجه کهربایی · ضعیف رز
    expect(page).toContain('excellent: "bg-emerald-100');
    expect(page).toContain('noteworthy: "bg-amber-100');
    expect(page).toContain('weak: "bg-rose-100');
    // برچسب سطح در UI آینهٔ تک‌منبع موتور است
    expect(page).toContain('excellent: "عالی"');
    expect(page).toContain('noteworthy: "قابل توجه"');
    expect(page).toContain('weak: "ضعیف"');
    // راست‌چینی پایدار خط زمانی دست‌نخورده (گام دوم گام‌های پیشین)
    expect(page).toContain("w-[min(94vw,44rem)] sticky start-0");
  });

  test("۸-۳ هم‌گامی برچسب سطح UI با تک‌منبع موتور (MATCH_LEVEL_FA)", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    for (const [k, fa] of Object.entries(MATCH_LEVEL_FA)) {
      expect(page).toContain(`${k}: "${fa}"`);
    }
  });

  test("۸-۴ انواع: RelatedListingView کاشی = خروجی موتور با کارت امتیاز", () => {
    const types = read("src/lib/customer-follow/types.ts");
    expect(types).toContain("export type RelatedListingView = MatchedListingView");
    expect(types).toContain("export type { MatchScorecard }");
    // موتور قدیمی سبک حذف شد — تک‌ماژول بدون تکرار کد
    const intel = read("src/lib/customers/intelligence.ts");
    expect(intel).not.toContain("export function findRelatedListings");
  });
});

// ───────────────────── ۹) E2E روی DB آزمون — کارت امتیاز زنده از buildSummary ─────────────────────

import { db } from "../src/lib/db";
import { buildSummary, registerCustomerFromRequest } from "../src/lib/customer-follow/store";
import { rmSync, writeFileSync } from "node:fs";
import { primaryJournalPath, fortressJournalPath } from "../src/lib/customer-follow/journal";

const MOBILE_E = "09125557799";
const REQ_E = "dir-match-masterpiece-001-req";

describe("DIR-MATCH-MASTERPIECE-001 · ۹) E2E — کارت امتیاز زنده در buildSummary", () => {
  beforeAll(async () => {
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_E } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_E } });
    // زنجیرهٔ ژورنال تازه (الگوی ایزولهٔ ۰۰۲ — عین E2E هوشمندی)
    try {
      rmSync(primaryJournalPath());
    } catch {
      /* نبود = خوب */
    }
    try {
      writeFileSync(fortressJournalPath(), "");
    } catch {
      /* best-effort */
    }
    // درخواست مبدأ — پروفایل ساختاری کامل: فوری + محله + ابعاد ARM
    // (منطقهٔ «اندیشه» عمداً ایزوله است — نه با ولیعصر/فرشتهٔ E2E هوشمندی تداخل می‌کند نه با ولنجکِ کاشی‌ها)
    await db.requestRecord.upsert({
      where: { id: REQ_E },
      create: {
        id: REQ_E,
        source: "manual",
        customerName: "مشتری شاهکار",
        customerMobile: MOBILE_E,
        actorCode: "410031320",
        status: "ready",
        priceFrom: 60_000_000_000,
        priceTo: 90_000_000_000,
        areaNamesJson: JSON.stringify(["اندیشه"]),
        lineNamesJson: JSON.stringify(["اندیشه"]),
        tradeTypeName: "خرید",
        propertyTypeName: "آپارتمان",
        title: "خرید آپارتمان ۱۰۰ تا ۱۳۰ متری",
        spaceFrom: 100,
        spaceTo: 130,
        roomsFrom: 2,
        roomsTo: 3,
        floorFrom: 1,
        floorTo: 4,
        buildYearFrom: 1395,
        buildYearTo: 1402,
        urgent: true,
      },
      update: {
        priceFrom: 60_000_000_000,
        priceTo: 90_000_000_000,
        areaNamesJson: JSON.stringify(["اندیشه"]),
        lineNamesJson: JSON.stringify(["اندیشه"]),
        tradeTypeName: "خرید",
        propertyTypeName: "آپارتمان",
        title: "خرید آپارتمان ۱۰۰ تا ۱۳۰ متری",
        spaceFrom: 100,
        spaceTo: 130,
        roomsFrom: 2,
        roomsTo: 3,
        floorFrom: 1,
        floorTo: 4,
        buildYearFrom: 1395,
        buildYearTo: 1402,
        urgent: true,
      },
    });
  });

  test("۹-۱ سه سطح زنده: عالی > قابل توجه > ضعیف — مرتب بر اساس درصد، نه نزدیکی قیمت", async () => {
    // سقف = ۹۰ میلیارد → پنجرهٔ [۸۵٫۵ ، ۹۴٫۵] — منطقهٔ ایزولهٔ «اندیشه»
    const seed = [
      // عالی — همهٔ ۹ بُعد کامل: محلهٔ درخواستی + داخل بودجه + ابعاد منطبق + تازه
      { id: "dir-mp-l-perfect", code: "MP-PERF", areaName: "اندیشه", lineName: "اندیشه", price: 88_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", meterage: 115, rooms: 2, floor: 3, buildYear: 1400, daysAgo: 2 },
      // قابل توجه — بالای سقف + محلهٔ متفاوت + سیگنال نوع ناقص + ابعاد خارج + ۱۲۰ روزه
      { id: "dir-mp-l-mid", code: "MP-MID", areaName: "اندیشه", lineName: "باغکویه", price: 94_300_000_000, tradeTypeName: "فروش", propertyTypeName: null, meterage: 145, rooms: 1, floor: 6, buildYear: 1392, daysAgo: 120 },
      // ضعیف — نوع ناهم‌خانواده + همهٔ بازه‌ها خارج + ۱۷۰ روزه
      { id: "dir-mp-l-weak", code: "MP-WEAK", areaName: "اندیشه", lineName: "باغکویه", price: 94_000_000_000, tradeTypeName: "فروش", propertyTypeName: "ویلایی", meterage: 200, rooms: 5, floor: 10, buildYear: 1380, daysAgo: 170 },
      // رد چهاربندی — خارج از پنجره / نوع معامله / کهنه
      { id: "dir-mp-l-out", code: "MP-OUT", areaName: "اندیشه", price: 200_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", daysAgo: 1 },
      { id: "dir-mp-l-trade", code: "MP-TRADE", areaName: "اندیشه", price: 90_000_000_000, tradeTypeName: "رهن و اجاره", propertyTypeName: "آپارتمان", daysAgo: 1 },
      { id: "dir-mp-l-old", code: "MP-OLD", areaName: "اندیشه", price: 90_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", daysAgo: 300 },
    ];
    for (const l of seed) {
      await db.propertyRecord.upsert({
        where: { id: l.id },
        create: { id: l.id, propertyCode: l.code, areaName: l.areaName, lineName: l.lineName ?? null, price: l.price, tradeTypeName: l.tradeTypeName, propertyTypeName: l.propertyTypeName ?? null, meterage: l.meterage ?? null, rooms: l.rooms ?? null, floor: l.floor ?? null, buildYear: l.buildYear ?? null, tenantId: "melk-tabriz", createdAt: new Date(Date.now() - l.daysAgo * DAY) },
        update: { areaName: l.areaName, lineName: l.lineName ?? null, price: l.price, tradeTypeName: l.tradeTypeName, propertyTypeName: l.propertyTypeName ?? null, meterage: l.meterage ?? null, rooms: l.rooms ?? null, floor: l.floor ?? null, buildYear: l.buildYear ?? null, createdAt: new Date(Date.now() - l.daysAgo * DAY) },
      });
    }
    const reg = await registerCustomerFromRequest(REQ_E, "410031320");
    expect(reg.created).toBe(true);

    const s = await buildSummary({ isOwner: true, personnelCode: "410031320" });
    const mine = s.cases.find((c) => c.mobile === MOBILE_E);
    expect(mine).toBeDefined();
    const rel = mine!.relatedListings;
    // فقط سه داوطلب سالم — سه ردِ چهاربندی حذف شدند
    expect(rel.map((l) => l.id)).toEqual(["dir-mp-l-perfect", "dir-mp-l-mid", "dir-mp-l-weak"]);
    // سه سطح سه‌گانه زنده — مرتب‌سازی بر اساس درصد (نه نزدیکی قیمت: weak دورتر ولی درصدش از mid کم است — ترتیب درست)
    expect(rel[0].match.level).toBe("excellent");
    expect(rel[1].match.level).toBe("noteworthy");
    expect(rel[2].match.level).toBe("weak");
    expect(rel[0].match.percent).toBeGreaterThan(rel[1].match.percent);
    expect(rel[1].match.percent).toBeGreaterThan(rel[2].match.percent);
    // کارت فراکامل: ۹ عامل + ۶ گواه + جمع دقیق + خلاصهٔ یک‌خطی
    for (const l of rel) {
      expect(l.match.factors).toHaveLength(9);
      expect(l.match.hardChecks).toHaveLength(6);
      expect(Math.abs(l.match.percent - l.match.factors.reduce((a, f) => a + f.points, 0))).toBeLessThanOrEqual(0.15);
      expect(l.match.summary.length).toBeGreaterThan(5);
    }
    // فوریت درخواست (urgent=true) → تعدیل وزن تازگی در کارت ثبت شده
    expect(rel[0].match.modulations.map((m) => m.label)).toContain("فوریت درخواست");
    // عالی: همهٔ عوامل با دادهٔ واقعی → پوشش کامل
    expect(rel[0].match.signalCoverage).toBe(1);
    // ضعیف: نوع ویلایی ≠ آپارتمان دروزی — عامل نوع صفر است (قانون ۰۳ در کارت)
    const typeFactor = rel[2].match.factors.find((f) => f.key === "propertyType")!;
    expect(typeFactor.value).toBe(0);
    expect(typeFactor.note).toContain("≠");
  });
});
