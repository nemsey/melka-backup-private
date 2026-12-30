/**
 * گاردهای DIR-CUSTOMERS-TILE-003 — گام اول دستور مالک ۲۰۲۶-۱۲-۳۰ (ده اصلاح UI)
 * ---------------------------------------------------------------------------
 * ۱) وسط‌چین بودن رکوردهای فهرست مشتریان
 * ۲) ستون قیمت دوخطی «از X» / «تا Y» — بدون «تومان» (عین ستون قیمت M2)
 * ۳) بیش از دو منطقه → «فایل مناطق» (عین ستون مناطق M2)
 * ۴) حذف توضیح پایین سربرگ دیالوگ ثبت نتیجه
 * ۵) نام بخش «اقدام:» + گزینه‌های پیام/پیشنهاد/بازدید/مذاکره
 * ۶) نام بخش «نتیجه اقدام:»
 * ۷) نام بخش «توضیحات:» + حذف گزینهٔ «معامله شد»
 * ۸) نام بخش «پیگیری بعدی:»
 * ۹) پیش‌رو ۷ روز: مشتری + تماس + ثبت نتیجه + وضعیت در یک سطر و هم‌اندازه
 * ۱۰) هارمونی رنگی ثابت — رنگ هر نتیجه در کل کاشی یکسان + رنگ متمایز هر بخش
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// ── موتور خالص ──
import { ruleForAction } from "../src/lib/customer-follow/engine";
import { KIND_FA, RESULT_CLASS } from "../src/lib/customer-follow/types";
import type { FollowActionResult } from "../src/lib/customer-follow/types";

const PAGE = "src/core/tiles/tiles/customers/CustomersPage.tsx";
const DLG = "src/core/tiles/tiles/customers/FollowUpDialog.tsx";

describe("DIR-CUSTOMERS-TILE-003 · گام اول · بندهای ۱-۴) وسط‌چین، قیمت، فایل مناطق، دیالوگ خلوت", () => {
  test("بند ۱ — رکوردهای جدول پرونده‌ها وسط‌چین‌اند (P6525 §۵ + کلاس‌های مرکزگرا)", () => {
    const page = read(PAGE);
    expect(page).toContain("flex flex-col items-center"); // نام + موبایل
    expect(page).toContain("inline-flex flex-col items-center"); // قیمت/خدمت/اقدام بعدی
    expect(page).toContain("flex items-center justify-center gap-1"); // کلیدهای اقدام
    // پریمیتیو خودش text-center دارد — هیچ override راست‌چین در سلول‌ها نیست
    expect(page).not.toMatch(/TableCell className="[^"]*text-right/);
  });

  test("بند ۲ — قیمت دوخطی «از X» / «تا Y» بدون تومان؛ تومان فقط در tooltip", () => {
    const page = read(PAGE);
    expect(page).toContain("function priceLines");
    expect(page).toMatch(/priceLines\(c\.priceLabel\)\.map/);
    // عین فونت ستون قیمت M2: text-[11px] + tabular-nums + font-bold
    expect(page).toMatch(/inline-flex flex-col items-center leading-tight font-bold tabular-nums text-\[11px\]/);
    // tooltip واحد تومان را روشن می‌کند (صداقت واحد پول بدون اشغال سلول)
    expect(page).toMatch(/\$\{c\.priceLabel\} — تومان/);
    // میراث قدیمی (اسنپ‌شات با تومان) هم بدون نمایش تومان پارس می‌شود
    expect(page).toContain('label.replace(/ تومان$/, "")');
  });

  test("بند ۳ — بیش از دو منطقه → فایل مناطق عین ستون M2 (آستانه ۲)", () => {
    const page = read(PAGE);
    expect(page).toContain("AreasFileCell");
    expect(page).toContain("threshold={2}");
    const cell = read("src/core/tiles/tiles/arm-request/AreasFileCell.tsx");
    // پریمیتیو عمومی شد: آستانه و عنوان سند قابل تنظیم
    expect(cell).toContain("threshold = AREAS_FILE_THRESHOLD");
    expect(cell).toContain("docTitle");
    expect(cell).toContain("docDescription");
    // رفتار فایل‌گونه برای موارد زیاد باقی است (گارد P6526/ب)
    expect(cell).toContain("فایل مناطق");
    expect(cell).toContain("data-testid=\"areas-file-button\"");
  });

  test("بند ۴ — توضیح پایین سربرگ دیالوگ حذف شد (خلوت‌سازی)", () => {
    const dlg = read(DLG);
    expect(dlg).not.toContain("انتخاب‌ها با لمس انجام می‌شود");
    expect(dlg).not.toContain("کدملک و توضیحات اختیاری‌اند");
    expect(dlg).not.toContain("DialogDescription");
  });
});

describe("DIR-CUSTOMERS-TILE-003 · گام اول · بندهای ۵-۸) نام بخش‌های دیالوگ ثبت نتیجه", () => {
  test("بند ۵ — بخش «اقدام:» با گزینه‌های دقیقاً پیام/پیشنهاد/بازدید/مذاکره", () => {
    const dlg = read(DLG);
    expect(dlg).toContain("اقدام:");
    // گزینه‌ها به همین ترتیب
    expect(dlg).toContain('{ value: "sms", label: "پیام",');
    expect(dlg).toContain('{ value: "offer", label: "پیشنهاد",');
    expect(dlg).toContain('{ value: "visit", label: "بازدید",');
    expect(dlg).toContain('{ value: "negotiation", label: "مذاکره",');
    // «تماس» دیگر گزینهٔ دیالوگ نیست (میراث موتور می‌ماند — timeline/rules)
    expect(dlg).not.toContain('{ value: "call"');
    // موتور: مذاکره هم قاعدهٔ پیگیری خودکار دارد (شتاب مذاکره)
    const rule = ruleForAction("negotiation", null);
    expect(rule).not.toBeNull();
    expect(rule!.days).toBeGreaterThanOrEqual(1);
    expect(KIND_FA.negotiation).toBe("مذاکره");
  });

  test("بند ۶ و ۸ — بخش‌های «نتیجه اقدام:» و «پیگیری بعدی:»", () => {
    const dlg = read(DLG);
    expect(dlg).toContain("نتیجه اقدام:");
    expect(dlg).toContain("پیگیری بعدی:");
    // الزام فقط برای پیشنهاد/بازدید — به‌صورت راهنمای مکمل، نه تغییر نام بخش
    expect(dlg).toContain("(الزامی برای پیشنهاد/بازدید)");
  });

  test("بند ۷ — بخش «توضیحات:» + گزینهٔ «معامله شد» حذف شد", () => {
    const dlg = read(DLG);
    expect(dlg).toContain("توضیحات:");
    // «converted» از گزینه‌های دیالوگ حذف شد
    expect(dlg).not.toContain('"converted"');
    expect(dlg).not.toContain("معامله شد");
    // بقیهٔ گزینه‌ها سر جایشان‌اند (رنگ‌ها از تک‌منبع)
    for (const r of ["liked", "disliked", "conditional", "new_offer", "no_feedback", "withdrawn"] as FollowActionResult[]) {
      expect(dlg).toContain(`"${r}"`);
    }
  });
});

describe("DIR-CUSTOMERS-TILE-003 · گام اول · بند ۱۰) هارمونی رنگی ثابت", () => {
  test("رنگ هر نتیجه تک‌منبع است (types.ts) و پسندید = سبز (مثال مالک)", () => {
    const types = read("src/lib/customer-follow/types.ts");
    expect(types).toContain("export const RESULT_CLASS");
    expect(RESULT_CLASS.liked).toContain("emerald");
    expect(RESULT_CLASS.disliked).toContain("rose");
    expect(RESULT_CLASS.conditional).toContain("sky");
    expect(RESULT_CLASS.new_offer).toContain("amber");
  });

  test("همان رنگ در هر سه نقطهٔ کاشی: دیالوگ + جدول پرونده‌ها + خط زمانی", () => {
    const dlg = read(DLG);
    const page = read(PAGE);
    // دیالوگ
    expect(dlg).toContain("RESULT_CLASS[r]");
    // جدول (نتیجهٔ آخر)
    expect(page).toContain("RESULT_CLASS[c.lastResult]");
    // خط زمانی
    expect(page).toContain("RESULT_CLASS[t.result]");
    // و هیچ نگاشت رنگی محلی موازی در UIها نیست (تک‌منبع حقیقت)
    expect(dlg).not.toMatch(/const RESULT_CLASS/);
    expect(page).not.toMatch(/const RESULT_CLASS/);
  });

  test("هر بخش دیالوگ رنگ متمایز و ثابت خود را دارد", () => {
    const dlg = read(DLG);
    expect(dlg).toContain("SECTION_ACCENT");
    expect(dlg).toContain('action: "bg-teal-500"');
    expect(dlg).toContain('result: "bg-violet-500"');
    expect(dlg).toContain('property: "bg-amber-500"');
    expect(dlg).toContain('note: "bg-sky-500"');
    expect(dlg).toContain('followUp: "bg-indigo-500"');
    // رنگ انتخاب‌شدهٔ پیگیری بعدی هم از همان هویت نیلی است
    expect(dlg).toContain("bg-indigo-600 text-white border-indigo-600");
  });
});

// ── E2E روی DB آزمون — اقدام «مذاکره» از دیالوگ جدید ──
import { db } from "../src/lib/db";
import { registerCustomerFromRequest, logFollowAction } from "../src/lib/customer-follow/store";

const MOBILE_N = "09123334455";

describe("DIR-CUSTOMERS-TILE-003 · E2E) اقدام مذاکره + پذیرش API", () => {
  beforeAll(async () => {
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_N } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_N } });
    await db.requestRecord.upsert({
      where: { id: "dir-customers-tile-003-req" },
      create: {
        id: "dir-customers-tile-003-req",
        source: "manual",
        customerName: "مشتری مذاکره",
        customerMobile: MOBILE_N,
        actorCode: "410031320",
        status: "ready",
        priceFrom: 60000000000,
        priceTo: 90000000000,
        areaNamesJson: JSON.stringify(["ولنجک", "الهیه", "تجریش", "سعادت‌آباد"]),
      },
      update: { customerName: "مشتری مذاکره", customerMobile: MOBILE_N },
    });
  });

  test("مذاکره ثبت می‌شود → پیگیری خودکار «ادامهٔ مذاکره» فردا", async () => {
    const reg = await registerCustomerFromRequest("dir-customers-tile-003-req", "410031320");
    expect(reg.created).toBe(true);
    const res = await logFollowAction({ caseMobile: MOBILE_N, kind: "negotiation" }, "410031320");
    expect(res.ok).toBe(true);
    expect(res.followUpAt).not.toBeNull();
    expect(res.nextLabel).toContain("مذاکره");
    const acts = await db.customerActionRecord.findMany({ where: { caseMobile: MOBILE_N, kind: "negotiation" } });
    expect(acts.length).toBe(1);
  });

  test("API مسیر مذاکره را می‌پذیرد (KINDS) و همچنان صفر DELETE است", () => {
    const route = read("src/app/api/customer-follow/route.ts");
    expect(route).toContain('"negotiation"');
    expect(route).not.toMatch(/export\s+async\s+function\s+DELETE/);
    expect(route).not.toContain("deleteMany");
  });
});
