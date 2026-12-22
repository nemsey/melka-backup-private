/**
 * DIR-MKT-EXTRACT-GO-003 · فاز ۵ — استخراج نام از عنوان — گاردهای رگرسیون (قانون ۷ + قانون ۱۶)
 * ---------------------------------------------------------------------------
 * واقعیت داده (سنجش زندهٔ ۲۰۲۶-۱۲-۲۰): از ۲۹۸۱ عنوانِ بدون‌نامِ M2 ملکتون فقط
 * ۵ عنوان لقب دارند و فقط ۲ مورد با اطمینان قابل استخراج است — بقیهٔ عنوان‌ها عمومی‌اند
 * («خواهان خرید واحد مسکونی»). این گاردها تضمین می‌کنند که موتور هرگز روی عنوان‌های
 * عمومی نام نمی‌سازد (صفر جعل — قانون ۱۶).
 */

import { describe, test, expect } from "bun:test";
import {
  extractCustomerNameFromTitle,
  titleExtractChange,
  TITLE_EXTRACT_SOURCE,
  TITLE_EXTRACT_CONFIDENCE,
} from "@/lib/integrations/melketun/title-name-extract";

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۵ — الگوهای مثبت (نام واقعی در عنوان)", () => {
  test("۵-الف) لقب + نام خانوادگی → استخراج با لقب", () => {
    expect(extractCustomerNameFromTitle("مشتری دیوار آقا عزیززاده/خواهان خرید آپارتمان-12.5 تا 13 تومان")).toEqual({
      name: "آقا عزیززاده",
      pattern: "honorific",
    });
  });

  test("۵-ب) آقای + نام دوواژه‌ای", () => {
    expect(extractCustomerNameFromTitle("مشتری فایل دیوار آقای آذرهوا/ مجتمع وصال")).toEqual({
      name: "آقای آذرهوا",
      pattern: "honorific",
    });
    // «تماس با خانم رضایی» — الگوی لقب بر عبارت تماس مقدم است (خانم + رضایی)
    expect(extractCustomerNameFromTitle("تماس با خانم رضایی برای واحد ۵ متری")).toEqual({ name: "خانم رضایی", pattern: "honorific" });
  });

  test("۵-پ) عبارت تماس — نام بدون لقب", () => {
    expect(extractCustomerNameFromTitle("خریدار زمین — تماس با محمدی")).toEqual({ name: "محمدی", pattern: "contact" });
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۵ — الگوهای منفی (قانون ۱۶: صفر جعل)", () => {
  test("۵-ت) عنوان‌های عمومی واقعی M2 → null (نمونه‌های زندهٔ دیتابیس)", () => {
    for (const t of [
      "خواهان خرید واحد مسکونی",
      "خریدار واحد دست به نقد فوری",
      "خریدار آپارتمان",
      "خواهان حیاط تا 16 تومن",
      "خواهان رهن و اجاره تا ماهی 120 تا 150 تومن",
      "خریدار مغازه تا 20 م",
      "خواهان 13/14ت ابرسان تا منصور",
      "بالای 100 متر تازه ساخت",
      "تست",
    ]) {
      expect(extractCustomerNameFromTitle(t)).toBeNull();
    }
  });

  test("۵-ث) لقب جمع/شغلی مبهم → null (آقایان نجاری و مجتبی سیفی — آقایان جمع است)", () => {
    expect(extractCustomerNameFromTitle("خواهان خرید فایل آقایان نجاری و مجتبی سیفی/آپارتمان-6تا7تومان-بلوک 14و17")).toBeNull();
  });

  test("۵-ج) نام کوچک مبهم پس از آقا → null صادقانه (آقاسی تیموری — آقاسی نام کوچک است، نه لقب)", () => {
    expect(extractCustomerNameFromTitle("مشتری دیوار آقاسی تیموری خواهان اجاره واحد در ویلا شهر")).toBeNull();
  });

  test("۵-چ) واژهٔ ملکی پس از لقب → null (آقای واحد/آقای مغازه هرگز نام نیست)", () => {
    expect(extractCustomerNameFromTitle("آقای واحد مسکونی")).toBeNull();
    expect(extractCustomerNameFromTitle("خانم مغازه در بازار")).toBeNull();
    expect(extractCustomerNameFromTitle("تماس با منطقه پاستور")).toBeNull();
  });

  test("۵-ح) ورودی تهی/بی‌معنا → null", () => {
    expect(extractCustomerNameFromTitle(null)).toBeNull();
    expect(extractCustomerNameFromTitle("")).toBeNull();
    expect(extractCustomerNameFromTitle("   ")).toBeNull();
  });
});

describe("DIR-MKT-EXTRACT-GO-003 · فاز ۵ — برچسب provenance (مصوبهٔ دستور)", () => {
  test("۵-خ) confidence=0.5 · source=title_extract · verified=false", () => {
    expect(TITLE_EXTRACT_CONFIDENCE).toBe(0.5);
    expect(TITLE_EXTRACT_SOURCE).toBe("title_extract");
    const c = titleExtractChange("آقای آزمایی", "run-1", "2026-12-20T00:00:00Z");
    expect(c).toEqual({
      field: "customerName",
      from: null,
      to: "آقای آزمایی",
      kind: "derive",
      source: "title_extract",
      confidence: 0.5,
      at: "2026-12-20T00:00:00Z",
      runId: "run-1",
    });
  });
});
