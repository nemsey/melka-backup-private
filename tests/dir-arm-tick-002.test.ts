/**
 * تست‌های DIR-ARM-TICK-002 (گام دوم دستور مالک ۱۴۰۵/۰۹/۱۴) —
 * «منطقه‌بندی سامانه ARM عیناً در فیلترها + قابلیت تیک چند منطقه به صورت همزمان»
 * ---------------------------------------------------------------------------
 * شناخت فراژرف از منطقه‌بندی ARM (مبنای پیاده‌سازی):
 *   · رجیستری یگانه: TABRIZ_AREAS = ۱۳۰ منطقه × ۹۲۶ محله با شناسه رسمی آرم
 *   · فرم ثبت آگهی آرم (گام ۲): دو دراپ‌داون وابسته «منطقه (منطقه‌بندی آرم)» ←
 *     «محله‌های همان منطقه» — تک‌انتخابی
 *   · فیلترها همان رجیستری را با تیک چندمنطقه‌ای همزمان می‌آورند: تیک منطقه =
 *     کل منطقه · تیک محله‌های همان منطقه = محدودتر شدن همان منطقه
 *
 * پوشش:
 *   A) ساختار — ArmRegionPicker دو حالت رندر (form عین قبل + tick تازه)
 *   B) ساختار — AreaLineFilter حالت tick را رندر می‌کند؛ قرارداد نامی بیرونی پابرجا
 *   C) ساختار — دو فهرست (آگهی: «آدرس ملک / منطقه» · درخواست: «مناطق») گروه تیک دارند
 *   D) رندر SSR — چک‌لیست ۱۳۰ منطقه با جست‌وجو + دکمهٔ «N محله» هر منطقه
 *   E) رندر SSR — تیک هم‌زمان چند منطقه: چیپ «کل منطقه» برای هر تیک + پاک‌کردن همه
 *   F) رندر SSR — تیک محله: چیپ محله · نام‌های رجیستری یگانه
 *   G) رجیستری — نرمال‌سازی جست‌وجو عمومی شد (normalizeText) و تعداد‌ها پابرجا
 */

import { describe, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const ARM_PICKER = readFileSync(join(ROOT, "src/components/app/shared/arm-region-picker.tsx"), "utf8");
const AREA_LINE_FILTER = readFileSync(join(ROOT, "src/components/app/shared/area-line-filter.tsx"), "utf8");
const ARM_LISTINGS_PAGE = readFileSync(join(ROOT, "src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx"), "utf8");
const ARM_REQUESTS_PAGE = readFileSync(join(ROOT, "src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx"), "utf8");

const { ArmRegionPicker } = await import("@/components/app/shared/arm-region-picker");
const { TABRIZ_AREAS, ALL_LINES, normalizeText } = await import("@/lib/divar/tabriz-locations");

// ═══════════════ A) ساختار — دو حالت رندر ═══════════════

describe("DIR-ARM-TICK-002 · A) ArmRegionPicker — دو حالت رندر", () => {
  test("A-۱ پر prop «mode» با پیش‌فرض form — سازگار عقبه", () => {
    expect(ARM_PICKER).toContain('mode?: "form" | "tick"');
    expect(ARM_PICKER).toContain('mode = "form"');
  });
  test("A-۲ حالت tick به کامپوننت تیک رندر می‌رسد؛ form به دراپ‌داون‌های وابسته", () => {
    expect(ARM_PICKER).toContain("ArmRegionTickPicker");
    expect(ARM_PICKER).toContain("ArmRegionFormPicker");
    expect(ARM_PICKER).toContain('if (mode === "tick")');
  });
  test("A-۳ حالت form عین فرم ثبت آگهی آرم دست‌نخورده (گام سوم ۴steps پابرجا)", () => {
    expect(ARM_PICKER).toContain("منطقه (منطقه‌بندی آرم)");
    expect(ARM_PICKER).toContain("ابتدا منطقه را انتخاب کنید");
    expect(ARM_PICKER).toContain('SelectValue placeholder="انتخاب کنید"');
    expect(ARM_PICKER).toContain("disabled={!currentArea}");
  });
  test("A-۴ تیک هم‌زمان چند منطقه — چک‌لیست + جست‌وجو + محله‌های همان منطقه", () => {
    expect(ARM_PICKER).toContain("arm-area-checklist");
    expect(ARM_PICKER).toContain("arm-area-search");
    expect(ARM_PICKER).toContain("area-tick-");
    expect(ARM_PICKER).toContain("line-tick-");
    expect(ARM_PICKER).toContain("تیک چندمنطقه‌ای");
    expect(ARM_PICKER).toContain("تیک منطقه ${a.n}");
    expect(ARM_PICKER).toContain("تیک هم‌زمان چند منطقه مجاز است");
  });
  test("A-۵ منطق عین فرم آرم: تیک کل منطقه مقدم است؛ تیک همهٔ محله‌ها ≡ کل منطقه", () => {
    expect(ARM_PICKER).toContain("کل منطقه مقدم");
    expect(ARM_PICKER).toContain("≡ کل منطقه — نرمال‌سازی");
  });
});

// ═══════════════ B) AreaLineFilter ═══════════════

describe("DIR-ARM-TICK-002 · B) AreaLineFilter — حالت tick، قرارداد بیرونی پابرجا", () => {
  test("B-۱ حالت tick پاس داده می‌شود و همچنان پوشش همان ArmRegionPicker است", () => {
    expect(AREA_LINE_FILTER).toContain('from "./arm-region-picker"');
    expect(AREA_LINE_FILTER).toContain("ArmRegionPicker idPrefix={idPrefix}");
    expect(AREA_LINE_FILTER).toContain('mode="tick"');
  });
  test("B-۲ قرارداد نامی بیرونی (نام آرم — نه شناسه) تغییر نکرد", () => {
    expect(AREA_LINE_FILTER).toContain("export interface AreaLineSelection {");
    expect(AREA_LINE_FILTER).toContain("areas: string[]");
    expect(AREA_LINE_FILTER).toContain("lines: string[]");
  });
});

// ═══════════════ C) دو فهرست ═══════════════

describe("DIR-ARM-TICK-002 · C) فهرست آگهی و فهرست درخواست — گروه‌های نام‌گذاری‌شدهٔ مالک", () => {
  test("C-۱ فهرست آگهی: «آدرس ملک / منطقه (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)»", () => {
    expect(ARM_LISTINGS_PAGE).toContain("<AreaLineFilter");
    expect(ARM_LISTINGS_PAGE).toContain('label="آدرس ملک / منطقه (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)"');
    // فیلد متنی مکمل با نام تمایزی — نه هم‌نام گروه تیک
    expect(ARM_LISTINGS_PAGE).toContain("آدرس ملک (جست‌وجوی متنی)");
  });
  test("C-۲ فهرست درخواست: «مناطق (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)»", () => {
    expect(ARM_REQUESTS_PAGE).toContain("<AreaLineFilter");
    expect(ARM_REQUESTS_PAGE).toContain('label="مناطق (منطقه‌بندی آرم — تیک چندمنطقه‌ای همزمان)"');
    expect(ARM_REQUESTS_PAGE).toContain("مناطق (جست‌وجوی متنی آزاد)");
  });
  test("C-۳ هر دو فهرست هنوز پارامترهای area/line تکرارشونده می‌فرستند (اجتماع OR سرور)", () => {
    expect(ARM_LISTINGS_PAGE).toContain('params.append("area", a)');
    expect(ARM_LISTINGS_PAGE).toContain('params.append("line", l)');
    expect(ARM_REQUESTS_PAGE).toContain('params.append("area", a)');
    expect(ARM_REQUESTS_PAGE).toContain('params.append("line", l)');
  });
});

// ═══════════════ D) رندر SSR — چک‌لیست و جست‌وجو ═══════════════

describe("DIR-ARM-TICK-002 · D) رندر SSR — چک‌لیست تیک چندمنطقه‌ای", () => {
  test("D-۱ جست‌وجوی منطقه + گروه چک‌لیست + همهٔ ۱۳۰ ردیف منطقه", () => {
    const html = renderToString(
      h(ArmRegionPicker, {
        idPrefix: "tick-test",
        selection: { areaIds: [], lineIds: [] },
        onChange: () => undefined,
        mode: "tick",
      })
    );
    expect(html).toContain("جست‌وجوی منطقه…");
    expect(html).toContain('role="group"');
    expect(html).toContain("تیک چندمنطقه‌ای هم‌زمان از رجیستری آرم");
    const checkboxCount = (html.match(/role="checkbox"/g) ?? []).length;
    expect(checkboxCount).toBe(TABRIZ_AREAS.length); // یک چک‌باکس برای هر منطقه
    // دکمهٔ «N محله» هر منطقه برای گشودن محله‌های همان منطقه
    expect(html).toContain("محله");
    expect(html).toContain("فیلتر خاموش است — همهٔ تبریز");
  });

  test("D-۲ حالت پیش‌فرض (بدون mode) همچنان فرم آرم رندر می‌کند — سازگار عقبه", () => {
    const html = renderToString(
      h(ArmRegionPicker, { idPrefix: "form-test", selection: { areaIds: [], lineIds: [] }, onChange: () => undefined })
    );
    expect(html).toContain("منطقه (منطقه‌بندی آرم)");
    expect(html).not.toContain("arm-area-checklist");
  });
});

// ═══════════════ E) تیک هم‌زمان چند منطقه ═══════════════

describe("DIR-ARM-TICK-002 · E) رندر SSR — تیک هم‌زمان چند منطقه", () => {
  test("E-۱ سه منطقه هم‌زمان → سه چک‌باکس تیک‌خورده + سه چیپ «کل منطقه»", () => {
    const a1 = TABRIZ_AREAS[0];
    const a2 = TABRIZ_AREAS[5];
    const a3 = TABRIZ_AREAS[129];
    const html = renderToString(
      h(ArmRegionPicker, {
        idPrefix: "multi",
        selection: { areaIds: [a1.id, a2.id, a3.id], lineIds: [] },
        onChange: () => undefined,
        mode: "tick",
      })
    );
    // سه چک‌باکس منطقه در حالت checked — تیک هم‌زمان (aria-checked فقط روی ریشهٔ رادیکس)
    const checked = (html.match(/aria-checked="true"/g) ?? []).length;
    expect(checked).toBe(3);
    // «(کل منطقه)» دو جا می‌نشیند: برچسب ردیف چک‌لیست + چیپ — هر کدام ۳
    expect((html.match(/\(کل منطقه\)/g) ?? []).length).toBe(6);
    expect(html).toContain(a1.n);
    expect(html).toContain(a2.n);
    expect(html).toContain(a3.n);
    // شمارندهٔ انتخاب (سه منطقه، صفر محله)
    expect(html).toContain("۳ منطقه و ۰ محله تیک خورده");
    expect(html).toContain("پاک کردن همه");
  });

  test("E-۲ تیک منطقه + تیک محله‌های منطقهٔ دیگر هم‌زمان (ترکیب عین رجیستری)", () => {
    const area = TABRIZ_AREAS[0];
    const other = TABRIZ_AREAS[1];
    const lineOfOther = other.l[0];
    const html = renderToString(
      h(ArmRegionPicker, {
        idPrefix: "mix",
        selection: { areaIds: [area.id], lineIds: [lineOfOther.id] },
        onChange: () => undefined,
        mode: "tick",
      })
    );
    expect(html).toContain(area.n);
    expect(html).toContain(lineOfOther.n);
    expect(html).toContain(other.n); // نام منطقهٔ مادر محلهٔ تیک‌خورده در چک‌لیست/چیپ
    expect(html).toContain("۱ منطقه و ۱ محله تیک خورده");
  });
});

// ═══════════════ F) نام‌های رجیستری یگانه ═══════════════

describe("DIR-ARM-TICK-002 · F) نام‌های چک‌لیست = نام‌های رجیستری آرم (هیچ نام بیرونی)", () => {
  test("F-۱ ردیف نخست و آخر چک‌لیست از خود رجیستری می‌آیند", () => {
    const html = renderToString(
      h(ArmRegionPicker, {
        idPrefix: "names",
        selection: { areaIds: [], lineIds: [] },
        onChange: () => undefined,
        mode: "tick",
      })
    );
    expect(html).toContain(TABRIZ_AREAS[0].n);
    expect(html).toContain(TABRIZ_AREAS[TABRIZ_AREAS.length - 1].n);
  });
});

// ═══════════════ G) رجیستری و نرمال‌سازی ═══════════════

describe("DIR-ARM-TICK-002 · G) رجیستری یگانه — نرمال‌سازی جست‌وجو عمومی شد", () => {
  test("G-۱ normalizeText عمومی — فاصله/ZWNJ/آ→ا/ارقام فارسی", () => {
    expect(normalizeText("خ  وادی")).toBe(normalizeText("خوادی"));
    expect(normalizeText("آبشار")).toBe(normalizeText("ابشار"));
    expect(normalizeText("۵۹")).toBe(normalizeText("59"));
  });
  test("G-۲ رجیستری پابرجا — ۱۳۰ منطقه × ۹۲۶ محله", () => {
    expect(TABRIZ_AREAS.length).toBe(130);
    expect(ALL_LINES.length).toBe(926);
    expect(ARM_PICKER).toContain('from "@/lib/divar/tabriz-locations"');
  });
});
