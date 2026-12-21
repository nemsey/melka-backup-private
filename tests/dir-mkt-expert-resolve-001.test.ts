/**
 * گارد DIR-MKT-EXPERT-RESOLVE-001 — ستون «کارشناس» M1/M2 ملکتون: نام + موبایل، نه شناسهٔ خام
 * ---------------------------------------------------------------------------
 * ریشه (شواهد زندهٔ بازیابی PN-059): سینک تاریخی نام کارشناس را از vtiger حل
 * می‌کرد؛ کانکتور بازنویسی‌شدهٔ DIR-MKT-EXPAND-002 assignedUser خام (19xNNN) را
 * عیناً در ownerName/actorName نوشت → ستون «کارشناس» عدد نشان می‌داد و موبایل
 * (تطبیق نامی) هرگز نمی‌خورد.
 *
 * درمان سه‌لایه (همه بدون تماس شبکه):
 *   الف) پل محلی M2: actorCode→actorName (شواهد: پوشش ۱۰۰٪ نمونهٔ ۵۳ شناسه‌ای CRM)
 *   ب) روت‌های M1/M2: حل پیش از غنی‌سازی شعبه/موبایل
 *   پ) کانکتور: نگاشت زمان-نوشتن + قالب شناسهٔ M4 عین ردیف‌های PN-059 (ادغام، نه تکرار)
 * و گارد «اختصار» صفحهٔ خانه (گام اول پیام مالک): چیپ‌های variant=full نیز اختصاری.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  isVtigerUserId,
  buildMktSpecialistBridgeFromRows,
  resolveMktSpecialistName,
} from "@/lib/integrations/melketun/mkt-specialist-resolver";
import { mktFilingToProperty, mktPotentialToRequest } from "@/lib/integrations/melketun/mkt-connector";

const read = (p: string): string => readFileSync(p, "utf8");

/* ═══════════════ ۱) تشخیص شناسهٔ خام vtiger ═══════════════ */

describe("DIR-MKT-EXPERT-RESOLVE-001 · ۱) isVtigerUserId", () => {
  test("۱-الف: گونهٔ 19xNNN و عدد خالص شناسه‌اند؛ نام انسانی نه", () => {
    expect(isVtigerUserId("19x617")).toBe(true);
    expect(isVtigerUserId("19x166")).toBe(true);
    expect(isVtigerUserId("617")).toBe(true);
    expect(isVtigerUserId("آرزو نجفی")).toBe(false);
    expect(isVtigerUserId("رضانژاد تبریز")).toBe(false);
    expect(isVtigerUserId("کارشناس نمونه")).toBe(false);
  });
  test("۱-ب: مقدار تهی/فاصله شناسه نیست", () => {
    expect(isVtigerUserId(null)).toBe(false);
    expect(isVtigerUserId(undefined)).toBe(false);
    expect(isVtigerUserId("")).toBe(false);
    expect(isVtigerUserId("   ")).toBe(false);
  });
});

/* ═══════════════ ۲) پل محلی M2 (actorCode→actorName) ═══════════════ */

describe("DIR-MKT-EXPERT-RESOLVE-001 · ۲) پل حل شناسه از سطرهای M2", () => {
  const rows = [
    { actorCode: "19x638", actorName: "سینا کاظمی" }, // ردیف سالم — نگاشت می‌سازد
    { actorCode: "19x399", actorName: "حسام الدین قشلاق" },
    { actorCode: "19x166", actorName: "19x166" }, // ردیف بازگشتهٔ کانکتور — خودشناسه، حذف
    { actorCode: "19x777", actorName: null }, // بی‌نام — حذف
    { actorCode: null, actorName: "بدون کد" }, // بی‌کد — حذف
    { actorCode: "19x100", actorName: "هماهنگ‌سازی MKT" }, // جانشین کانکتور — نام نیست
    { actorCode: "سارا پورعباس", actorName: "نام به‌جای کد" }, // کد نام‌شکل — حذف
  ];
  const bridge = buildMktSpecialistBridgeFromRows(rows);

  test("۲-الف: فقط سطرهای سالم پل می‌شوند (۲ نگاشت، بدون خودشناسه/جانشین)", () => {
    expect(bridge.size).toBe(2);
    expect(bridge.get("19x638")).toBe("سینا کاظمی");
    expect(bridge.has("19x166")).toBe(false);
    expect(bridge.has("19x100")).toBe(false);
  });
  test("۲-ب: حل نام — یافت‌شده = نام · یافت‌نشده = null صادقانه · نام واقعی = دست‌نخورده", () => {
    expect(resolveMktSpecialistName(bridge, "19x638")).toBe("سینا کاظمی");
    expect(resolveMktSpecialistName(bridge, "19x999")).toBeNull(); // شناسهٔ خام هرگز نام نیست
    expect(resolveMktSpecialistName(bridge, "آرزو نجفی")).toBe("آرزو نجفی"); // نام واقعی دست‌نخورده
    expect(resolveMktSpecialistName(bridge, null)).toBeNull();
    expect(resolveMktSpecialistName(null, "19x638")).toBeNull(); // پل نبود = شناسه حل‌نشده
    expect(resolveMktSpecialistName(null, "آرزو نجفی")).toBe("آرزو نجفی"); // پل نبود + نام = دست‌نخورده
  });
});

/* ═══════════════ ۳) نگاشت کانکتور — زمان-نوشتن (ریشه) ═══════════════ */

describe("DIR-MKT-EXPERT-RESOLVE-001 · ۳) نگاشت M1/M2 با پل (ریشهٔ رفع)", () => {
  const bridge = buildMktSpecialistBridgeFromRows([
    { actorCode: "19x166", actorName: "آرزو نجفی" },
    { actorCode: "19x638", actorName: "سینا کاظمی" },
  ]);

  test("۳-الف: M1 — شناسهٔ حل‌شده → نام واقعی در ownerName", () => {
    const p = mktFilingToProperty(
      {
        id: "71x407302", code: "ME8443", name: "آپارتمان ۱۴۸ متری", saleType: "فروش",
        fileType: "آپارتمان", area: "آبرسان", price: "3,500,000,000", size: "۱۴۸",
        assignedUser: "19x166", agency: "رضانژاد تبریز", createdTime: "۲۵ آذر ۱۴۰۵ ۱۴:۳۰",
      },
      "run-1", null, bridge,
    );
    expect(p.ownerName).toBe("آرزو نجفی"); // نه 19x166
    // شناسهٔ خام در detailsJson محفوظ می‌ماند (زنجیرهٔ شواهد)
    expect(JSON.stringify(p.detailsJson)).toContain("19x166");
  });

  test("۳-ب: M1 — شناسهٔ حل‌نشده → null صادقانه، نه نام آژانس (گام دوم مالک)", () => {
    const p = mktFilingToProperty(
      {
        id: "71x1", code: "ME8499", saleType: "فروش", fileType: "آپارتمان",
        assignedUser: "19x999", agency: "آسمان تبریز", createdTime: "۲۵ آذر ۱۴۰۵ ۱۰:۰۰",
      },
      "run-1", null, bridge,
    );
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — نام آژانس هرگز جانشین نام کارشناس نمی‌شود:
    // شاهد مالک ME۸۳۲۹ (رضانژاد تبریز در ستون کارشناس) — «ثبت نشده در سامانه» صادقانه.
    expect(p.ownerName).toBeNull();
  });

  test("۳-ج: M1 — نام واقعی در assignedUser (سایت عمومی) دست‌نخورده می‌ماند", () => {
    const p = mktFilingToProperty(
      {
        id: "71x2", code: "ME8500", assignedUser: "کارشناس نمونه", agency: "رضانژاد تبریز",
        createdTime: "۲۵ آذر ۱۴۰۵ ۱۰:۰۰",
      },
      "run-1", null, bridge,
    );
    expect(p.ownerName).toBe("کارشناس نمونه");
  });

  test("۳-د: M1 — بدون پل، شناسهٔ خام باز هم نام نمی‌شود (رفع ریشه، نه گریز)", () => {
    const p = mktFilingToProperty(
      {
        id: "71x3", code: "ME8501", assignedUser: "19x166", agency: "آسمان تبریز",
        createdTime: "۲۵ آذر ۱۴۰۵ ۱۰:۰۰",
      },
      "run-1", null, undefined,
    );
    expect(p.ownerName).toBeNull(); // null صادقانه — نه 19x166 و نه نام آژانس
  });

  test("۳-هـ: M2 — actorName حل‌شده + actorCode خام (بذر پل سینک‌های بعدی)", () => {
    const r = mktPotentialToRequest(
      {
        id: "13x407085", code: "POT4465", potentialName: "خرید آپارتمان آبرسان",
        customerType: "خرید", price: "2,000,000,000", areas: "آبرسان",
        assignedUser: "19x638", createdTime: "۲۶ آذر ۱۴۰۵ ۱۰:۰۰",
      },
      "run-1", bridge,
    );
    expect(r.actorName).toBe("سینا کاظمی"); // نه 19x638
    expect(r.actorCode).toBe("19x638"); // شناسهٔ خام محفوظ — بذر پل
  });

  test("۳-و: M2 — شناسهٔ حل‌نشده → null صادقانه، نه جانشین سیستمی", () => {
    const r = mktPotentialToRequest(
      {
        id: "13x2", code: "POT4470", potentialName: "خرید", customerType: "خرید",
        assignedUser: "19x999", createdTime: "۲۶ آذر ۱۴۰۵ ۱۰:۰۰",
      },
      "run-1", bridge,
    );
    // DIR-MKT-EXPERT-BRANCH-PURGE-001 — جانشین «هماهنگ‌سازی MKT» حذف شد (گام دوم مالک)
    expect(r.actorName).toBeNull();
    expect(r.actorCode).toBe("19x999");
  });
});

/* ═══════════════ ۴) گاردهای منبع — روت‌های M1/M2 + کانکتور ═══════════════ */

describe("DIR-MKT-EXPERT-RESOLVE-001 · ۴) گاردهای منبع (همهٔ مسیرهای نمایش)", () => {
  test("۴-الف: روت M1 — حل نام پیش از غنی‌سازی شعبه/موبایل", () => {
    const src = read("src/app/api/crm/arm-catalog/listings/route.ts");
    expect(src).toContain("buildMktSpecialistBridge");
    expect(src).toContain("resolveMktSpecialistName(mktBridge, r.realtorName)");
  });
  test("۴-ب: روت M2 — حل نام پیش از غنی‌سازی شعبه/موبایل", () => {
    const src = read("src/app/api/crm/arm-catalog/requests/route.ts");
    expect(src).toContain("buildMktSpecialistBridge");
    expect(src).toContain("resolveMktSpecialistName(mktBridge, r.actorName)");
  });
  test("۴-پ: کانکتور — پل در زمان-نوشتن ساخته و به هر دو نگاشنده می‌رسد", () => {
    const src = read("src/lib/integrations/melketun/mkt-connector.ts");
    expect(src).toContain("buildMktSpecialistBridge(db)");
    expect(src).toContain("mktFilingToProperty(raw as unknown as MktFilingRow, runId, ownerByCode.get(String((raw as MktFilingRow).code ?? \"\").trim()) ?? null, specialistBridge)");
    expect(src).toContain("mktPotentialToRequest(raw as unknown as MktPotentialRow, runId, specialistBridge)");
  });
  test("۴-ت: کانکتور M4 — قالب شناسهٔ عین ردیف‌های PN-059 (ادغام، نه ردیف تکراری)", () => {
    const src = read("src/lib/integrations/melketun/mkt-connector.ts");
    expect(src).toContain("melketun-user-${rawId}");
    expect(src).toContain("MELK-${rawId}");
  });
  test("۴-ث: بک‌فیل ترمیم دادهٔ ذخیره‌شده موجود است (ستون‌های سایهٔ نرمال هم بازمحاسبه)", () => {
    const src = read("docs/archive/scripts/dir-mkt-expert-resolve-001-backfill.ts");
    expect(src).toContain("resolveMktSpecialistName(bridge");
    expect(src).toContain("realtorNameNorm");
    expect(src).toContain("actorNameNorm");
  });
});

/* ═══════════════ ۵) گام اول — «اختصار» وضعیت اتصال صفحهٔ خانه ═══════════════ */

describe("DIR-MKT-EXPERT-RESOLVE-001 · ۵) اختصار برچسب‌های صفحهٔ خانه", () => {
  test("۵-الف: چیپ‌های variant=full نیز اختصاری می‌گیرند (توضیح کامل در تولتیپ)", () => {
    const src = read("src/components/app/ConnectionIndicators.tsx");
    expect(src).toContain("const fullLabel = LABELS_FA[ind.key] ?? ind.label;");
    // در بخش full، برچسب چیپ از LABELS_SHORT_FA می‌آید — نه از LABELS_FA
    const fullSection = src.slice(src.indexOf('aria-label="وضعیت اتصال‌های سامانه‌ها"'));
    expect(fullSection).toContain("const label = LABELS_SHORT_FA[ind.key] ?? ind.label;");
  });
  test("۵-ب: برچسب‌های کامل بزرگ‌حرف استاندارد شدند (ARM/PM/GAP — نه arm/pm/gap)", () => {
    const src = read("src/components/app/ConnectionIndicators.tsx");
    expect(src).toContain('armAccount: "اتصال به حساب شخصی ARM"');
    expect(src).toContain('gapApi: "اتصال به API سامانه GAP"');
    expect(src).not.toMatch(/سامانه arm/);
    expect(src).not.toMatch(/api سامانه gap/);
  });
  test("۵-پ: برچسب کوتاه سامانهٔ عمومی هم‌خانوادهٔ اختصارها شد (MTB)", () => {
    const src = read("src/components/app/ConnectionIndicators.tsx");
    expect(src).toContain('melkPublicApi: "سامانه عمومی MTB"');
    expect(src).toContain('kalanshahrApi: "KSH"'); // پایداری گارد DIR-SYNERGY-MASTER
  });
});
