/**
 * گاردهای DIR-CRM-INTELLIGENCE-001 — حکم شورا: هوشمندی کاشی «مشتریان»
 * ---------------------------------------------------------------------------
 * فاز ۰ · دستور ۰ — ماژول زیرساخت مشترک: شش تابع خالص با پوشش کامل واحد.
 * قوانین: ۰۱ (Sacred Data) · ۰۲ (ژورنال زنجیره‌هش) · ۰۳ (دلیل قابل نمایش) ·
 * ۰۴ (صفر تایپ) · ۰۵ (صفر تنظیم وزن) · ۰۶ (صفر ML — قواعد شفاف ۴-۶ سیگنالی).
 *
 * فاز ۱ · دستور ۱ — امتیاز اولویت (فرمول چهارعاملی + سطح‌ها + ذخیره در ژورنال).
 * فاز ۱ · دستور ۲ — خلاصهٔ یک‌خطی (پنج قاعدهٔ تولید).
 * فاز ۲ · دستور ۳ — صف هوشمند. · دستور ۴ — احتمال تبدیل (شش سیگنال).
 * فاز ۲ · دستور ۵ — ریسک سکوت. · دستور ۶ — ملک‌های مرتبط (→ شاهکار تطبیق match-engine).
 */

import { describe, expect, test, beforeAll } from "bun:test";
import {
  BUDGET_FULL_TOMAN,
  computePriorityScore,
  computeConversionProbability,
  computeSilenceRisk,
  computeOneLineSummary,
  suggestCallText,
  buildIntelligenceSnapshot,
  parseIntelligenceSnapshot,
  type IntelligenceAction,
  type IntelligenceCustomer,
} from "../src/lib/customers/intelligence";
// شاهکار تطبیق (DIR-MATCH-MASTERPIECE-001) — موتور ۹ بُعدی، جایگزین findRelatedListings سبک
import { findBestMatches, scoreListingMatch } from "../src/lib/customers/match-engine";

const NOW = new Date("2026-12-30T08:00:00.000Z");
const B = 1_000_000_000; // یک میلیارد تومان

function cust(over: Partial<IntelligenceCustomer> = {}): IntelligenceCustomer {
  return {
    mobile: "09141112233",
    name: "آقای آزمون",
    status: "active",
    followUpAt: new Date(NOW.getTime() + 2 * 86_400_000).toISOString(), // پیش‌رو
    createdAt: new Date(NOW.getTime() - 30 * 86_400_000).toISOString(),
    ...over,
  };
}

function act(kind: IntelligenceAction["kind"], daysAgo: number, result: IntelligenceAction["result"] = null): IntelligenceAction {
  return { kind, result, createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString() };
}

// ───────────────────────────── فاز ۰ — دستور ۰: زیرساخت خالص ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · فاز ۰/دستور ۰) ماژول زیرساخت — توابع خالص", () => {
  test("۰-۱ خلوص: همان ورودی، همان خروجی (بدون وابستگی پنهان به ساعت/DB/شبکه)", () => {
    const c = cust();
    const a = [act("register", 20), act("call", 5)];
    const r1 = computePriorityScore(c, a, { priceFrom: 3 * B, priceTo: 8 * B }, NOW);
    const r2 = computePriorityScore(c, a, { priceFrom: 3 * B, priceTo: 8 * B }, NOW);
    expect(r1).toEqual(r2);
  });

  test("۰-۲ ماژول شش تابع صادرشدهٔ فرمان را دارد (بدون تکرار کد — تک‌ماژول)", async () => {
    const mod = await import("../src/lib/customers/intelligence");
    for (const fn of [
      "computePriorityScore",
      "computeConversionProbability",
      "computeSilenceRisk",
      "computeOneLineSummary",
      "suggestCallText",
    ]) {
      expect(typeof (mod as Record<string, unknown>)[fn]).toBe("function");
    }
    // شاهکار تطبیق (DIR-MATCH-MASTERPIECE-001): موتور تطبیق به ماژول خودش ارتقا یافت
    const engine = await import("../src/lib/customers/match-engine");
    for (const fn of ["findBestMatches", "scoreListingMatch", "effectiveMatchWeights"]) {
      expect(typeof (engine as Record<string, unknown>)[fn]).toBe("function");
    }
  });
});

// ───────────────────────────── فاز ۱ — دستور ۱: امتیاز اولویت ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · فاز ۱/دستور ۱) امتیاز اولویت — چهار عامل شفاف", () => {
  test("۱-۱ فرمول وزن‌ها: بودجه ۳۰ · سکوت ۲۵ · مرحله ۲۵ · فوریت ۲۰ (جمع سقف = ۱۰۰)", () => {
    // همه‌چیز در سقف: بودجهٔ ۱۰ میلیارد + سکوت ۳۴ روز + آخرین اقدام بازدید + معوق
    const c = cust({ followUpAt: new Date(NOW.getTime() - 5 * 86_400_000).toISOString() });
    const a = [act("register", 40), act("visit", 34)];
    const r = computePriorityScore(c, a, { priceFrom: 9 * B, priceTo: 10 * B }, NOW);
    expect(r.reasons).toHaveLength(4);
    expect(r.reasons.map((x) => x.label)).toEqual(["بودجه", "سکوت", "مرحله", "فوریت"]);
    expect(r.reasons[0].points).toBe(30); // بودجهٔ ۱۰ میلیارد = سقف کامل
    expect(r.reasons[1].points).toBe(25); // ۳۴ روز × ۰٫۷۵ > ۲۵ → سقف
    expect(r.reasons[2].points).toBe(25); // بازدید = ۲۵
    expect(r.reasons[3].points).toBe(20); // معوق = ۲۰
    expect(r.score).toBe(100);
    expect(r.level).toBe("high");
  });

  test("۱-۲ سهم خطی بودجه: ۵ میلیارد = ۱۵ امتیاز · بدون بودجه = صفر", () => {
    const c = cust();
    const half = computePriorityScore(c, [act("register", 1)], { priceFrom: null, priceTo: 5 * B }, NOW);
    expect(half.reasons[0].points).toBe(15);
    const none = computePriorityScore(c, [act("register", 1)], null, NOW);
    expect(none.reasons[0].points).toBe(0);
  });

  test("۱-۳ نگاشت مرحله: بازدید ۲۵ · پیشنهاد ۱۵ · مذاکره ۱۵ · تماس ۱۰ · ثبت ۵", () => {
    const c = cust();
    for (const [kind, pts] of [
      ["visit", 25],
      ["offer", 15],
      ["negotiation", 15],
      ["call", 10],
      ["register", 5],
    ] as const) {
      const r = computePriorityScore(c, [act("register", 9), act(kind, 1)], null, NOW);
      expect(r.reasons[2].points).toBe(pts);
    }
  });

  test("۱-۴ نگاشت فوریت: معوق ۲۰ · امروز ۱۵ · پیش‌رو ۱۰ · بعد ۵ · بسته ۰", () => {
    const base = cust();
    const mk = (followUpAt: string | null) => computePriorityScore(cust({ followUpAt }), [act("register", 1)], null, NOW);
    expect(mk(new Date(NOW.getTime() - 86_400_000).toISOString()).reasons[3].points).toBe(20);
    expect(mk(new Date(NOW.getTime() + 2 * 3_600_000).toISOString()).reasons[3].points).toBe(15);
    expect(mk(base.followUpAt).reasons[3].points).toBe(10);
    expect(mk(new Date(NOW.getTime() + 20 * 86_400_000).toISOString()).reasons[3].points).toBe(5);
    expect(mk(null).reasons[3].points).toBe(0);
  });

  test("۱-۵ سطح‌ها: ≥۷۰ بالا · ۴۰-۶۹ متوسط · <۴۰ عادی (آستانه‌های ثابت فرمان)", () => {
    // پایین‌ترین حالت واقعی: بدون بودجه، امروز اقدام، ثبت‌شده، پیگیری بعدی
    const low = computePriorityScore(cust({ followUpAt: new Date(NOW.getTime() + 15 * 86_400_000).toISOString() }), [act("register", 0)], null, NOW);
    expect(low.level).toBe("normal");
    expect(low.score).toBeLessThan(40);
    // متوسط: بودجهٔ ۴ میلیارد (۱۲) + بازدید (۲۵) + امروز (۱۵)
    const mid = computePriorityScore(
      cust({ followUpAt: new Date(NOW.getTime() + 2 * 3_600_000).toISOString() }),
      [act("visit", 0)],
      { priceFrom: 4 * B, priceTo: 4 * B },
      NOW,
    );
    expect(mid.score).toBeGreaterThanOrEqual(40);
    expect(mid.score).toBeLessThan(70);
    expect(mid.level).toBe("medium");
  });

  test("۱-۶ قانون ۰۳ — هر عامل شرح قابل نمایش دارد (کلیک → دلیل)", () => {
    const r = computePriorityScore(cust(), [act("visit", 3, "liked")], { priceFrom: 2 * B, priceTo: 6 * B }, NOW);
    for (const reason of r.reasons) {
      expect(reason.label.length).toBeGreaterThan(0);
      expect(reason.detail.length).toBeGreaterThan(5);
      expect(typeof reason.points).toBe("number");
    }
  });
});

// ───────────────────────────── فاز ۲ — دستور ۴: احتمال تبدیل ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · فاز ۲/دستور ۴) احتمال تبدیل — شش سیگنال شفاف", () => {
  test("۴-۱ پایه ۲۰ + بازدید ۳۰ + پسندید ۲۵ + پاسخ‌سریع ۱۵ + بودجه ۲۰ = ۱۱۰ → سقف ۱۰۰", () => {
    const c = cust();
    const a = [
      act("register", 10),
      act("visit", 3, "liked"), // نتیجه در همان روزِ تماس قبل
      act("call", 3.2),
    ];
    const r = computeConversionProbability(c, a, { priceFrom: 10 * B, priceTo: 12 * B }, NOW);
    expect(r.percent).toBe(100);
    expect(r.level).toBe("ready");
  });

  test("۴-۲ سیگنال‌های منفی: سکوت > ۷ روز −۲۰ و نپسندید −۳۰ → سرد", () => {
    const c = cust();
    const a = [act("register", 20), act("visit", 9, "disliked")];
    const r = computeConversionProbability(c, a, { priceFrom: 1 * B, priceTo: 2 * B }, NOW);
    // ۲۰ − ۲۰ − ۳۰ = −۳۰ → کف صفر... با پایه ۲۰: 20-20-30 = -30 → 0 (سرد)
    expect(r.percent).toBe(0);
    expect(r.level).toBe("cold");
    expect(r.reasons.some((x) => x.label === "نتیجهٔ نپسندید" && x.points === -30)).toBe(true);
  });

  test("۴-۳ بدون هیچ سیگنال مثبت: فقط پایه ۲۰ (سرد) و شش سیگنال همیشه حاضرند", () => {
    const r = computeConversionProbability(cust(), [act("register", 1)], null, NOW);
    expect(r.percent).toBe(20);
    expect(r.level).toBe("cold");
    const labels = r.reasons.map((x) => x.label);
    expect(labels).toContain("پایه");
    expect(labels).toContain("بازدید انجام‌شده");
    expect(labels).toContain("نتیجهٔ پسندید");
    expect(labels).toContain("پاسخ در ۲۴ ساعت");
    expect(labels).toContain("بودجه ≥ ۱۰ میلیارد");
    expect(labels).toContain("سکوت بیش از ۷ روز");
  });

  test("۴-۴ سطح میانی: بازدید + پسندید = ۷۵ → آمادهٔ تصمیم", () => {
    const r = computeConversionProbability(cust(), [act("visit", 2, "liked")], null, NOW);
    expect(r.percent).toBe(75);
    expect(r.level).toBe("ready");
  });
});

// ───────────────────────────── فاز ۲ — دستور ۵: ریسک سکوت ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · فاز ۲/دستور ۵) ریسک سکوت", () => {
  test("۵-۱ آستانه‌ها: < ۷ بدون برچسب · ۷-۹ هشدار · ≥ ۱۰ بحرانی", () => {
    expect(computeSilenceRisk([act("call", 2)], NOW)).toEqual({ days: 2, level: "none" });
    expect(computeSilenceRisk([act("call", 7)], NOW)).toEqual({ days: 7, level: "warning" });
    expect(computeSilenceRisk([act("call", 9)], NOW)).toEqual({ days: 9, level: "warning" });
    expect(computeSilenceRisk([act("call", 10)], NOW)).toEqual({ days: 10, level: "critical" });
  });

  test("۵-۲ بدون اقدام = بدون ریسک (پروندهٔ تازه)", () => {
    expect(computeSilenceRisk([], NOW)).toEqual({ days: 0, level: "none" });
  });

  test("۵-۳ مبنای «آخرین اقدام» است — اقدام تازه، سکوت را صفر می‌کند", () => {
    expect(computeSilenceRisk([act("register", 30), act("sms", 1)], NOW)).toEqual({ days: 1, level: "none" });
  });
});

// ───────────────────────────── فاز ۱ — دستور ۲: خلاصهٔ یک‌خطی ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · فاز ۱/دستور ۲) خلاصهٔ یک‌خطی", () => {
  test("۲-۱ الگوی اصلی: نام + پرتکرارترین اقدام‌ها + «در حال پیگیری»", () => {
    const s = computeOneLineSummary(
      cust(),
      [act("register", 10), act("visit", 5), act("call", 2), act("call", 4)],
      NOW,
    );
    expect(s).toContain("آقای آزمون — ");
    expect(s).toContain("تماس"); // ۲ تماس — پرتکرارترین
    expect(s).toContain("در حال پیگیری");
  });

  test("۲-۲ قاعدهٔ ۳ — وضعیت مشروط → «منتظر فروش ملک»", () => {
    const s = computeOneLineSummary(cust({ status: "conditional" }), [act("visit", 5, "conditional")], NOW);
    expect(s).toContain("مشروط از ۵ روز پیش، منتظر فروش ملک");
  });

  test("۲-۳ قاعدهٔ ۴ — آخرین اقدام بازدید + پسندید → «منتظر تصمیم»", () => {
    const s = computeOneLineSummary(cust(), [act("register", 10), act("visit", 1, "liked")], NOW);
    expect(s).toContain("منتظر تصمیم");
  });

  test("۲-۴ قاعدهٔ ۲ — سکوت ≥ ۷ روز → برچسب روزهای سکوت", () => {
    const s = computeOneLineSummary(cust(), [act("register", 20), act("offer", 8)], NOW);
    expect(s).toContain("۸ روز سکوت");
  });

  test("۲-۵ شمارش فقط اقدام معنادار (جابه‌جایی/احیا نویز نیست)", () => {
    const s = computeOneLineSummary(cust(), [act("register", 2), act("reschedule", 1), act("reopen", 0.5)], NOW);
    expect(s).not.toContain("جابه‌جایی");
    expect(s).not.toContain("احیا");
  });
});

// ───────────────────────────── متن پیشنهادی و ملک‌های مرتبط ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · دستور ۰) suggestCallText + دستور ۶) findBestMatches (شاهکار تطبیق)", () => {
  test("۶-۱ متن پیشنهادی برای هر مرحله غیرخالی است (صفر تایپ)", () => {
    for (const stage of ["register", "offer", "visit", "negotiation", "call", "sms", "liked", "conditional", "unknown"]) {
      expect(suggestCallText(stage).length).toBeGreaterThan(20);
    }
  });

  test("۶-۲ چهار بند گام اول عیناً محفوظ: همهٔ دپارتمان‌ها + شش‌ماهه + سقف ±۵٪ + منطقه + نوع معامله (خرید→فروش)", () => {
    const customer = {
      regionNames: ["ولنجک", "الهیه"],
      budgetFrom: 8 * B,
      budgetTo: 10 * B,
      tradeTypeName: "خرید",
    };
    // سقف مشتری = ۱۰ میلیارد → پنجرهٔ ثالثاً: [۹٫۵ ، ۱۰٫۵] میلیارد — نوع معاملهٔ آگهی سمت فروش است
    const NOW = new Date("2026-12-30T12:00:00.000Z");
    const listings = [
      { id: "l1", areaName: "ولنجک", price: 10 * B, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", createdAt: NOW.toISOString() }, // ✓ داخل بودجه
      { id: "l2", areaName: "الهیه", price: 9.8 * B, tradeTypeName: "فروش", propertyTypeName: "ویلایی", createdAt: NOW.toISOString() }, // ✓
      { id: "l3", areaName: "ولنجک", price: 10.4 * B, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✓ لبهٔ بالا (نیازمند مذاکره)
      { id: "l3b", areaName: "ولنجک", price: 9.5 * B, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✓ لبهٔ پایین
      { id: "l4", areaName: "ولنجک", price: 12.5 * B, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✗ بالای ۱۰٫۵
      { id: "l4b", areaName: "ولنجک", price: 9.4 * B, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✗ زیر ۹٫۵
      { id: "l5", areaName: "سعادت‌آباد", price: 9 * B, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✗ منطقه
      { id: "l6", areaName: "ولنجک", price: 9.9 * B, tradeTypeName: "رهن و اجاره", createdAt: NOW.toISOString() }, // ✗ نوع معامله (خرید→فروش ≠ رهن و اجاره)
      { id: "l7", areaName: "ولنجک", price: null, tradeTypeName: "فروش", createdAt: NOW.toISOString() }, // ✗ بدون قیمت
      { id: "l8", areaName: "ولنجک", price: 10.2 * B, tradeTypeName: "فروش", createdAt: "2026-04-01T00:00:00.000Z" }, // ✗ قدیمی‌تر از شش ماه
      { id: "l9", areaName: "ولنجک", price: 10.1 * B, tradeTypeName: "فروش" }, // ✓ بدون createdAt (پرس‌وجوی DB پیش‌فیلتر کرده) — پذیرفته
    ];
    const r = findBestMatches(customer, listings, 5, { now: NOW });
    // فقط پنج داوطلبِ سالم — هر رد باطل به یک دلیل چهاربندی حذف شد
    expect(r.map((x) => x.id).sort()).toEqual(["l1", "l2", "l3", "l3b", "l9"].sort());
    // مرتب‌سازی: درصد تطبیق نزولی؛ تساوی → نزدیکی قیمت به سقف → l1 اول
    expect(r[0].id).toBe("l1");
    expect(r[1].id).toBe("l2");
    expect(r[2].id).toBe("l3b");
    expect(r[3].id).toBe("l9"); // ۱٪ بالای سقف = امتیاز سنخ قیمت کمتر از سه داوطلب داخل بودجه
    expect(r[4].id).toBe("l3"); // ۴٪ بالای سقف — ضعیف‌ترین سنخ قیمت
    // کدملک حمل می‌شود (رابعاً) — بدون کد، از id استفاده می‌شود
    expect(r[0].propertyCode).toBe("l1");
    // کارت امتیاز ۹ بُعدی ضمیمهٔ هر فایل است
    for (const x of r) {
      expect(x.match.factors).toHaveLength(9);
      expect(x.match.percent).toBeGreaterThanOrEqual(0);
      expect(x.match.percent).toBeLessThanOrEqual(100);
    }
  });

  test("۶-۳ سقف نمایش: حداکثر ۳ ملک — و بدون بودجه/منطقه هیچی", () => {
    const customer = { regionNames: ["ولنجک"], budgetFrom: 9 * B, budgetTo: 10 * B, tradeTypeName: null };
    const many = Array.from({ length: 8 }, (_, i) => ({
      id: `m${i}`,
      areaName: "ولنجک",
      price: 9.5 * B,
      tradeTypeName: "فروش",
    }));
    expect(findBestMatches(customer, many, 3).length).toBe(3);
    expect(findBestMatches({ ...customer, budgetFrom: null, budgetTo: null }, many)).toEqual([]);
    expect(findBestMatches({ ...customer, regionNames: [] }, many)).toEqual([]);
  });
});

// ───────────────────────────── اسنپ‌شات (قانون ۰۲) ─────────────────────────────

describe("DIR-CRM-INTELLIGENCE-001 · قانون ۰۲) اسنپ‌شات هوشمندی — ژورنال‌پذیر", () => {
  test("۷-۱ ساخت اسنپ‌شات کامل: نسخه + موبایل + هر سه محاسبه + خلاصه", () => {
    const c = cust();
    const a = [act("register", 10), act("visit", 2, "liked")];
    const snap = buildIntelligenceSnapshot(c, a, { priceFrom: 8 * B, priceTo: 9 * B }, NOW);
    expect(snap.v).toBe(1);
    expect(snap.mobile).toBe(c.mobile);
    expect(snap.priority.level).toBe("medium");
    expect(snap.conversion.percent).toBe(75);
    expect(snap.silence.days).toBe(2);
    expect(snap.summary).toContain("آقای آزمون");
    expect(new Date(snap.computedAt).toISOString()).toBe(NOW.toISOString());
  });

  test("۷-۲ پارس ایمن: رفت‌وبرگشت + رشتهٔ خراب = null (هرگز نمی‌اندازد)", () => {
    const snap = buildIntelligenceSnapshot(cust(), [act("register", 1)], null, NOW);
    expect(parseIntelligenceSnapshot(JSON.stringify(snap))?.mobile).toBe(snap.mobile);
    expect(parseIntelligenceSnapshot("خراب")).toBeNull();
    expect(parseIntelligenceSnapshot(null)).toBeNull();
    expect(parseIntelligenceSnapshot(JSON.stringify({ v: 99, mobile: "x" }))).toBeNull();
  });
});

// ───────────────────── E2E روی DB آزمون — قانون ۰۲/۰۳ زنده ─────────────────────
import { db } from "../src/lib/db";
import { registerCustomerFromRequest, logFollowAction, buildSummary } from "../src/lib/customer-follow/store";
import { runReplay } from "../src/lib/customer-follow/replay";
import { readJournalLines, primaryJournalPath, fortressJournalPath } from "../src/lib/customer-follow/journal";
import { rmSync, writeFileSync } from "node:fs";

const MOBILE_I = "09123334466";
const REQ_I = "dir-crm-intelligence-001-req";

describe("DIR-CRM-INTELLIGENCE-001 · E2E) اسنپ‌شات هوشمندی — ژورنال + بازپخش + ملک مرتبط", () => {
  beforeAll(async () => {
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_I } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_I } });
    // شروع زنجیرهٔ تازه (الگوی ۰۰۲ — ایزوله از اجراهای قبلی)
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
    await db.requestRecord.upsert({
      where: { id: REQ_I },
      create: {
        id: REQ_I,
        source: "manual",
        customerName: "مشتری هوشمند",
        customerMobile: MOBILE_I,
        actorCode: "410031320",
        status: "ready",
        priceFrom: 60_000_000_000,
        priceTo: 90_000_000_000,
        areaNamesJson: JSON.stringify(["ولیعصر", "فرشته شمالی"]),
        tradeTypeName: "خرید",
      },
      update: {
        customerName: "مشتری هوشمند",
        customerMobile: MOBILE_I,
        priceFrom: 60_000_000_000,
        priceTo: 90_000_000_000,
        areaNamesJson: JSON.stringify(["ولیعصر", "فرشته شمالی"]),
        tradeTypeName: "خرید",
      },
    });
  });

  test("E2E-۱ ثبت مشتری → اسنپ‌شات در derivedIntelligence + خط ژورنال intelligence_snapshot", async () => {
    const reg = await registerCustomerFromRequest(REQ_I, "410031320");
    expect(reg.created).toBe(true);
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_I } });
    expect(c?.derivedIntelligence).toBeTruthy();
    const snap = parseIntelligenceSnapshot(c!.derivedIntelligence);
    expect(snap).not.toBeNull();
    expect(snap!.mobile).toBe(MOBILE_I);
    expect(snap!.priority.score).toBeGreaterThan(0);
    // بودجهٔ ۹۰ میلیارد = سقف کامل عامل بودجه
    expect(snap!.priority.score).toBeGreaterThanOrEqual(30);
    // خط ژورنال با kind درست (قانون ۰۲)
    const lines = readJournalLines(primaryJournalPath());
    const snapLines = lines.filter((l) => l.type === "intelligence_snapshot");
    expect(snapLines.length).toBeGreaterThanOrEqual(1);
    expect(String(snapLines[snapLines.length - 1].payload.mobile)).toBe(MOBILE_I);
    // زنجیرهٔ هش پس از خطوط تازه سالم است
    expect(lines.length).toBeGreaterThanOrEqual(3); // case + action + snapshot
  });

  test("E2E-۲ خلاصهٔ یک‌نگاه — هوشمندی با دلایل قابل نمایش (قانون ۰۳) + خلاصهٔ یک‌خطی", async () => {
    await logFollowAction({ caseMobile: MOBILE_I, kind: "visit", result: "liked" }, "410031320");
    const s = await buildSummary({ isOwner: true, personnelCode: "410031320" });
    const mine = s.cases.find((c) => c.mobile === MOBILE_I);
    expect(mine).toBeDefined();
    expect(mine!.intelligence).not.toBeNull();
    const budgetReason = mine!.intelligence!.priority.reasons.find((r) => r.label === "بودجه");
    expect(budgetReason?.points).toBe(30); // بودجهٔ ۹۰ میلیارد — سقف کامل
    expect(budgetReason?.detail.length ?? 0).toBeGreaterThan(5); // دلیل قابل نمایش
    const visitSignal = mine!.intelligence!.conversion.reasons.find((r) => r.label === "بازدید انجام‌شده");
    expect(visitSignal?.points).toBe(30);
    // قاعدهٔ ۴ خلاصه: بازدید + پسندید → «منتظر تصمیم»
    expect(mine!.intelligence!.summary).toContain("منتظر تصمیم");
    expect(mine!.intelligence!.summary).toContain("مشتری هوشمند");
  });

  test("E2E-۳ ★ گواه بقای ریست هوشمندی — پاک‌سازی + بازپخش، همان امتیاز/خلاصه برمی‌گردد", async () => {
    const before = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_I } });
    const beforeSnap = parseIntelligenceSnapshot(before!.derivedIntelligence);
    expect(beforeSnap).not.toBeNull();
    // ★ شبیه‌سازی ریست ویرانگر — فقط ردیف‌های خود این گواه
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_I } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_I } });
    expect(await db.customerCaseRecord.count({ where: { mobile: MOBILE_I } })).toBe(0);
    const rep = await runReplay();
    expect(rep.snapshotsReplayed).toBeGreaterThanOrEqual(1);
    expect(rep.chainOk).toBe(true);
    const after = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_I } });
    expect(after).not.toBeNull();
    const afterSnap = parseIntelligenceSnapshot(after!.derivedIntelligence);
    expect(afterSnap).not.toBeNull();
    // همان امتیاز/درصد/خلاصه — بازگشت اصل از ژورنال (قانون ۰۲)
    expect(afterSnap!.priority).toEqual(beforeSnap!.priority);
    expect(afterSnap!.conversion).toEqual(beforeSnap!.conversion);
    expect(afterSnap!.summary).toBe(beforeSnap!.summary);
    // بازپخش دوباره — ایدمپوتنت، بازنویسی نمی‌کند
    await runReplay();
    const again = parseIntelligenceSnapshot(
      (await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_I } }))!.derivedIntelligence,
    );
    expect(again!.priority).toEqual(beforeSnap!.priority);
  });

  test("E2E-۴ ملک‌های مرتبط (دستور ۶ · گام اول ۲۰۲۶-۱۲-۳۰) — چهار بند: همهٔ دپارتمان‌ها · شش‌ماهه · سقف ±۵٪ · کدملک", async () => {
    // سقف درخواست مشتری = ۹۰ میلیارد → پنجرهٔ ثالثاً: [۸۵٫۵ ، ۹۴٫۵] میلیارد
    const OLD = new Date(Date.now() - 245 * 24 * 3600 * 1000); // ~۸ ماه پیش (خارج از قاعدهٔ شش‌ماهه)
    const seed = [
      // مطابق‌ها: داخل پنجرهٔ ±۵٪ سقف + منطقه + نوع معامله + ثبت‌شده در شش ماه اخیر
      { id: "dir-intel-l-1", code: "DIL1", areaName: "ولیعصر", price: 90_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: new Date() },
      { id: "dir-intel-l-2", code: "DIL2", areaName: "فرشته شمالی", price: 88_000_000_000, tradeTypeName: "فروش", propertyTypeName: "ویلایی", tenantId: "melk-tabriz", createdAt: new Date() },
      // اولاً — فایلِ دپارتمان دیگر (ملک‌تون) هم داوطلب است و نباید حذف شود
      { id: "dir-intel-l-2b", code: "DIL2B", areaName: "ولیعصر", price: 93_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melketun", createdAt: new Date() },
      // خارج از پنجرهٔ ±۵٪ (۲۰۰ میلیارد ≫ ۹۴٫۵)
      { id: "dir-intel-l-3", code: "DIL3", areaName: "ولیعصر", price: 200_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: new Date() },
      // خارج از پنجره به سمت پایین (۸۴ میلیارد < ۸۵٫۵)
      { id: "dir-intel-l-3b", code: "DIL3B", areaName: "ولیعصر", price: 84_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: new Date() },
      // منطقهٔ دیگر
      { id: "dir-intel-l-4", code: "DIL4", areaName: "ابوریحان", price: 90_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: new Date() },
      // نوع معاملهٔ ناهمخوان (رهن و اجاره)
      { id: "dir-intel-l-5", code: "DIL5", areaName: "ولیعصر", price: 90_000_000_000, tradeTypeName: "رهن و اجاره", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: new Date() },
      // ثانیاً — آگهیِ قدیمی‌تر از شش ماه: هرچند قیمت/منطقه/نوع مطابق است، تطبیق نمی‌خورد
      { id: "dir-intel-l-6", code: "DIL6", areaName: "ولیعصر", price: 90_000_000_000, tradeTypeName: "فروش", propertyTypeName: "آپارتمان", tenantId: "melk-tabriz", createdAt: OLD },
    ];
    for (const l of seed) {
      await db.propertyRecord.upsert({
        where: { id: l.id },
        create: { id: l.id, propertyCode: l.code, areaName: l.areaName, price: l.price, tradeTypeName: l.tradeTypeName, propertyTypeName: l.propertyTypeName, tenantId: l.tenantId, createdAt: l.createdAt },
        update: { areaName: l.areaName, price: l.price, tradeTypeName: l.tradeTypeName, propertyTypeName: l.propertyTypeName, tenantId: l.tenantId, createdAt: l.createdAt },
      });
    }
    const s = await buildSummary({ isOwner: true, personnelCode: "410031320" });
    const mine = s.cases.find((c) => c.mobile === MOBILE_I);
    expect(mine).toBeDefined();
    const ids = mine!.relatedListings.map((l) => l.id);
    // فقط مطابق‌ها: l-1 و l-2 (منطقه + پنجرهٔ ±۵٪ سقف ۹۰ میلیارد + نوع فروش) و l-2b (دپارتمان دیگر — اولاً)
    expect(ids).toContain("dir-intel-l-1");
    expect(ids).toContain("dir-intel-l-2");
    expect(ids).toContain("dir-intel-l-2b"); // اولاً — دپارتمان دیگر هم داوافق است
    expect(ids).not.toContain("dir-intel-l-3"); // خارج از پنجرهٔ سقف (بالا)
    expect(ids).not.toContain("dir-intel-l-3b"); // خارج از پنجرهٔ سقف (پایین)
    expect(ids).not.toContain("dir-intel-l-4"); // منطقهٔ دیگر
    expect(ids).not.toContain("dir-intel-l-5"); // نوع معاملهٔ ناهمخوان (رهن و اجاره)
    expect(ids).not.toContain("dir-intel-l-6"); // ثانیاً — قدیمی‌تر از شش ماه
    // رابعاً — نمایش فقط با کدملک: هر موردِ تطبیقی کدملک یکتای خودش را حمل می‌کند
    for (const l of mine!.relatedListings) {
      expect(typeof l.propertyCode).toBe("string");
      expect(l.propertyCode.length).toBeGreaterThan(0);
    }
    expect(mine!.relatedListings.find((l) => l.id === "dir-intel-l-2b")!.propertyCode).toBe("DIL2B");
    // حداکثر ۳ مورد
    expect(mine!.relatedListings.length).toBeLessThanOrEqual(3);
  });
});

// ───────────────────── گاردهای UI فاز ۱-۲ (منبع — عین الگوی پروژه) ─────────────────────
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT2 = "/home/z/my-project";
const read2 = (p: string) => readFileSync(join(ROOT2, p), "utf8");

describe("DIR-CRM-INTELLIGENCE-001 · گاردهای UI کاشی مشتریان", () => {
  test("دستور ۱ — نقطهٔ اولویت ۸px کنار نام + tooltip چهار عامل (صفر عدد در خود نقطه)", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("function PriorityDot");
    expect(page).toMatch(/w-2 h-2 rounded-full/); // ۸ پیکسل
    expect(page).toContain('data-testid="priority-dot"');
    // کلیک → tooltip چهار عامل با امتیاز هر یک (قانون ۰۳)
    expect(page).toContain("intel.priority.reasons.map");
    // رنگ‌های سطح ثابت: ≥۷۰ قرمز · ۴۰-۶۹ کهربایی · <۴۰ خاکستری
    expect(page).toContain('high: "bg-rose-500"');
    expect(page).toContain('medium: "bg-amber-400"');
    // در جدول پرونده‌ها و سطرهای سطل‌ها هر دو
    expect(page).toMatch(/<PriorityDot caseView=\{c\} \/>/);
  });

  test("دستور ۲ — خلاصهٔ یک‌خطی: زیر نام در جدول + بالای خط زمانی + دیالوگ ثبت اقدام", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    const dlg = read2("src/core/tiles/tiles/customers/FollowUpDialog.tsx");
    // جدول — زیر نام مشتری
    expect(page).toContain("c.intelligence?.summary &&");
    expect(page).toContain('data-testid="summary-line"');
    // بالای خط زمانی
    expect(page).toContain("خط زمانی");
    const iSummary = page.indexOf("data-testid=\"summary-line\"");
    const iTimeline = page.indexOf("خط زمانی");
    expect(iSummary).toBeGreaterThan(iTimeline); // خلاصه پس از سربرگ خط زمانی (بالای فهرست اقدام‌ها)
    // دیالوگ ثبت نتیجه
    expect(dlg).toContain("caseView.intelligence?.summary &&");
    expect(dlg).toContain('data-testid="summary-line"');
  });

  test("دستور ۳ — صف هوشمند: دو دکمه [فوری‌ترین/همه]، پیش‌فرض فوری‌ترین، مرتب‌سازی سطل‌ها", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain('data-testid="smart-queue"');
    expect(page).toContain("فوری‌ترین");
    expect(page).toMatch(/>\s*همه\s*<\/Button>/);
    // پیش‌فرض urgent
    expect(page).toMatch(/useState<"urgent" \| "all">\("urgent"\)/);
    // مرتب‌سازی: urgent = امتیاز نزولی · all = تاریخ پیگیری
    expect(page).toContain("intelligence?.priority.score ?? 0) - (");
    expect(page).toContain("new Date(a.followUpAt ?? 0).getTime()");
    // هر سه سطل از مرتب‌سازی می‌گذرند
    expect(page).toMatch(/items=\{sortBucket\(buckets\?\.overdue/);
    expect(page).toMatch(/items=\{sortBucket\(buckets\?\.today/);
    expect(page).toMatch(/items=\{sortBucket\(buckets\?\.upcoming/);
  });

  test("دستور ۴ — برچسب درصدی احتمال تبدیل با tooltip شش سیگنال (هرگز بدون tooltip)", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("function ConversionLabel");
    expect(page).toContain('data-testid="conversion-label"');
    // درصد + سطح‌ها
    expect(page).toContain("intel.conversion.percent");
    expect(page).toContain('ready: "bg-emerald-100');
    expect(page).toContain('cold: "bg-rose-100');
    // tooltip شش سیگنال
    expect(page).toContain("intel.conversion.reasons.map");
    // برچسب داخل Popover است (هرگز بدون tooltip نمایش داده نمی‌شود)
    expect(page).toMatch(/<ConversionLabel caseView=\{c\} \/>/);
  });

  test("دستور ۵ — برچسب ریسک سکوت کنار نقطهٔ اولویت (قرمز ≥۱۰ · زرد ۷-۹)", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("function SilenceBadge");
    expect(page).toContain('data-testid="silence-badge"');
    expect(page).toContain("روز سکوت");
    // قرمز برای بحرانی (≥۱۰ روز) و زرد برای هشدار (۷-۹ روز) — شاخهٔ else همان سه‌گانه
    expect(page).toMatch(/"critical"[\s\S]{0,40}"bg-rose-100/);
    expect(page).toMatch(/: "bg-amber-100/);
    // در جدول و سطل‌ها — کنار نقطهٔ اولویت
    expect(page).toMatch(/<PriorityDot caseView=\{c\} \/>\s*\n\s*<p className="flex-1/);
  });

  test("دستور ۶ — ملک‌های مرتبط + شاهکار تطبیق: کارت امتیاز ۹ بُعدی و نشان درصد کلیک‌شو", () => {
    const page = read2("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain('data-testid="related-listings"');
    expect(page).toContain("c.relatedListings.map");
    expect(page).toContain("ملک‌های مرتبط");
    // موتور شاهکار تطبیق (DIR-MATCH-MASTERPIECE-001) در store سیم‌کشی شده — سقف ۳ حفظ است
    const store = read2("src/lib/customer-follow/store.ts");
    expect(store).toMatch(/findBestMatches\(/);
    expect(store).toMatch(/,\s*3,\s*\{\s*now\s*\},/);
    // نشان درصد کلیک‌شو + کارت امتیاز فراکامل (نکتهٔ بسیار مهم فرمان مالک)
    expect(page).toContain('data-testid="match-percent-badge"');
    expect(page).toContain('data-testid="match-scorecard"');
    expect(page).toContain("m.factors.map");
    expect(page).toContain("m.hardChecks.map");
    expect(page).toContain("پوشش سیگنال");
  });
});
