/**
 * تست آفلاین پارسرهای آشیانه روی HTMLهای واقعی ذخیره‌شده در فاز ۰ — بدون شبکه
 * (بخشی از فاز ۵: تست‌های گارد — اجرای پیش از خزش زنده)
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseListingCards,
  parseAdvisorCards,
  parseAdvisorDetailCustomers,
  parseAshTitle,
  parseAshPrice,
  parseAshRelativeDate,
} from "../src/lib/integrations/ashyaneh/ashyaneh-public-site";

const DIR = "/home/z/my-project/scripts/dir-ashyaneh-extract-001";
const read = (f: string) => readFileSync(join(DIR, f), "utf8");

describe("DIR-ASHYANEH-EXTRACT-001 · پارسرها (آفلاین روی HTML واقعی)", () => {
  test("۱) پارس عنوان: فروش آپارتمان 116 متر در مرزداران", () => {
    const p = parseAshTitle("فروش آپارتمان 116 متر در مرزداران");
    expect(p.saleType).toBe("فروش");
    expect(p.propertyType).toBe("آپارتمان");
    expect(p.size).toBe(116);
  });

  test("۲) پارس عنوان اجاره‌ای و پیش‌فروش", () => {
    const p1 = parseAshTitle("رهن و اجاره دفتر کار 200 متر در نصف راه");
    expect(p1.saleType).toBe("رهن و اجاره");
    expect(p1.propertyType).toBe("دفتر کار");
    expect(p1.size).toBe(200);
    const p2 = parseAshTitle("پیش فروش زمین 235 متر در رشدیه");
    expect(p2.saleType).toBe("پیش فروش");
    expect(p2.size).toBe(235);
  });

  test("۳) پارس قیمت کل و رهن/اجاره", () => {
    const a = parseAshPrice("قیمت کل : 18٬600٬000٬000 تومان");
    expect(a.price).toBe(18600000000);
    expect(a.depositPrice).toBeNull();
    const b = parseAshPrice("رهن و ودیعه : 800٬000٬000  تومان /  اجاره : 45٬000٬000 تومان");
    expect(b.price).toBeNull();
    expect(b.depositPrice).toBe(800000000);
    expect(b.rentPrice).toBe(45000000);
  });

  test("۴) تاریخ نسبی: 5 روز پیش / امروز / دیروز", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    const d = parseAshRelativeDate("5 روز پیش", now);
    expect(d?.toISOString()).toBe("2026-12-17T12:00:00.000Z");
    expect(parseAshRelativeDate("امروز", now)).toBeTruthy();
    expect(parseAshRelativeDate("دیروز", now)).toBeTruthy();
    expect(parseAshRelativeDate("بدون الگو", now)).toBeNull();
  });

  test("۵) پارس کارت‌های آگهی از صفحهٔ جستجوی واقعی (۲۴ کارت)", () => {
    const rows = parseListingCards(read("search1.html"));
    expect(rows.length).toBe(24);
    const first = rows.find((r) => r.code === "20473")!;
    expect(first).toBeDefined();
    expect(first.propertyId).toBe("70490");
    expect(first.title).toContain("فروش آپارتمان 116 متر در مرزداران");
    expect(first.saleType).toBe("فروش");
    expect(first.propertyType).toBe("آپارتمان");
    expect(first.size).toBe(116);
    expect(first.areaName).toBe("مرزداران");
    expect(first.price).toBe(18600000000);
    expect(first.parking).toBe(true);
    expect(first.elevator).toBe(true);
    expect(first.advisorId).toBe("31911");
    expect(first.advisorName).toBe("فرزانه حنیفه");
    expect(first.createdAtRaw).toBe("5 روز پیش");
    expect(first.createdAtApprox).toBeTruthy();
    expect(first.detailHref).toBe("/Property/Detail/70490");
  });

  test("۶) کارت اجاره‌ای از صفحهٔ ۲ — رهن و اجاره + ودیعه/اجاره", () => {
    const rows = parseListingCards(read("search2.html"));
    expect(rows.length).toBe(24);
    const rental = rows.find((r) => r.saleType === "رهن و اجاره");
    expect(rental).toBeDefined();
    expect(rental!.isRental).toBe(true);
    expect(rental!.depositPrice).toBeGreaterThan(0);
    expect(rental!.rentPrice).toBeGreaterThan(0);
    expect(rental!.price).toBeNull();
  });

  test("۷) پارس کارت‌های مشاوران از فهرست واقعی /Advisors (۶۲ نفر)", () => {
    const advisors = parseAdvisorCards(read("advisors.html"));
    expect(advisors.length).toBe(62);
    const sample = advisors.find((a) => a.fullName.includes("سعید"))!;
    expect(sample).toBeDefined();
    expect(sample.mobile).toMatch(/^09\d{9}$/);
    expect(sample.adsCount).toBeGreaterThan(0);
    expect(sample.title).toBe("کارشناس");
    // شاهد حکم: میلاد علیزاده / فرزین صادقی (نام‌های مثال حکم)
    const byName = advisors.map((a) => a.fullName).join("؛");
    expect(byName).toContain("فرزین صادقی");
  });

  test("۸) پارس «تعداد مشتری ها» از صفحهٔ جزئیات مشاور واقعی", () => {
    const cc = parseAdvisorDetailCustomers(read("adv31911.html"));
    expect(cc).toBe(118); // شاهد زندهٔ فاز ۰ (فرزانه حنیفه)
  });

  test("۹) قانون ۱۶ — صفحات بی‌کارت/خراب کارت صادقانه صفر برمی‌گردانند", () => {
    expect(parseListingCards("<html><body>خالی</body></html>")).toEqual([]);
    expect(parseAdvisorCards("<html><body>خالی</body></html>")).toEqual([]);
  });
});
