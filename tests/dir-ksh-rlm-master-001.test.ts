/**
 * DIR-KSH-RLM-MASTER-001 · گام سوم + گام چهارم مالک — گاردهای دائمی شاهکار KSH/RLM
 * ---------------------------------------------------------------------------
 * «همانطور که برای AZM کامل‌ترین اتصال و استخراج انجام شد، برای KSH و RLM نیز
 * تکرار کن: اولاً اتصال پایدار و بی‌عیب؛ ثانیاً استخراج M1/M2/M3 به‌خصوص ستون
 * مالک و آدرس در M1 و ستون متقاضی و قیمت در M2» + گام چهارم: آدرس کامل
 * (منطقه+محله+کوی+پلاک) عین منبع در ستون آدرس M1.
 *
 * گاردها روی زنجیرهٔ واقعیِ زندهٔ امروز (قانون ۱۶ — صفر جعل):
 *   · کشف زندهٔ ۱۴۰۵/۱۰/۰۲: clientEstateRequest/pending با توکن نقش USER روی
 *     رویال‌ملک ۸۱ درخواست کامل با متقاضی {firstName,lastName,phoneNumber} +
 *     قیمت {minTotalPrice,maxTotalPrice} برمی‌گرداند (کلانشهر: 200 خالی — صادقانه)؛
 *   · آدرس کامل رجیستری v1 آذرملک (getEstateListById.address مثل «شهریار،تعاون
 *     اول شرقی ، نبش کوچه صادقی») پیش از این دور ریخته می‌شد — حالا وصله می‌شود؛
 *   · خاستگاه پلتفرم مادر (app.jahatcrm.ir) از egress کنونی در دسترس نیست؛
 *     اندپوینت‌های شاهکار عیناً روی apiBase خود دپارتمان زنده‌اند → سقوط خاستگاه.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const DISCOVERY = read("src/lib/integrations/jahat/owner-discovery.ts");
const DEPARTMENTS = read("src/lib/integrations/jahat/departments.ts");

/* ═══════════ گام سوم · اولاً — اتصال پایدار و بی‌عیب ═══════════ */

describe("DIR-KSH-RLM-MASTER-001 · گام سوم-اولاً — اتصال پایدار", () => {
  test("۱-۱) سقوط خاستگاه: authedGet با bases=[خاستگاه سشن، apiBase دپارتمان] ادامه می‌دهد", () => {
    expect(DISCOVERY).toContain("const bases = [sess.session.apiBaseOverride ?? dept.apiBase]");
    expect(DISCOVERY).toContain("bases.push(dept.apiBase)");
    expect(DISCOVERY).toContain("lastNetErr = err; // خطای شبکه — خاستگاه بعدی (اگر بود) آزموده می‌شود");
  });

  test("۱-۲) هدر خالص Bearer برای پروب‌های v2 — دیگر X-Site-Token چسبیده به Bearer نیست", () => {
    // باگ کشف‌شدهٔ زنده: kind=«account» روی سشن bearer هر دو هدر را می‌فرستاد و
    // NestJS پلتفرم ۴۰۳ می‌داد؛ همهٔ پروب‌های مالک/درخواست اکنون kind=«api» خالص‌اند.
    expect(DISCOVERY).not.toContain('kind: "account" }');
  });
});

/* ═══════════ گام سوم · ثانیاً — استخراج M2 (متقاضی + قیمت) ═══════════ */

describe("DIR-KSH-RLM-MASTER-001 · گام سوم-ثانیاً — M2 متقاضی و قیمت", () => {
  test("۲-۱) استخر ادعاپذیر نخستین کاندید v2 — pending و سپس atRisk", () => {
    expect(DISCOVERY).toContain('"/api/v1/clientEstateRequest/pending", // نخست — استخر ادعاپذیر (در دسترس نقش USER)');
    expect(DISCOVERY.indexOf("/api/v1/clientEstateRequest/pending")).toBeLessThan(
      DISCOVERY.indexOf('"/api/v1/clientEstateRequest/getList"'),
    );
    expect(DISCOVERY).toContain('"/api/v1/clientEstateRequest/atRisk"');
  });

  test("۲-۲) نگاشت شکل تودرتوی v2 — بازکردن estateRequest پیش از هر نگاشت", () => {
    expect(DISCOVERY).toContain("row.estateRequest && typeof row.estateRequest === \"object\"");
    expect(DISCOVERY).toContain("const nestedV2 = req !== row;");
  });

  test("۲-۳) متقاضی تودرتو: کلید «user» فقط برای شکل تودرتو (نه ردیف تخت v2)", () => {
    expect(DISCOVERY).toContain("dept.dialect === \"v1-client\" || nestedV2");
  });

  test("۲-۴) سوگیری ممنوع: بلوک user (متقاضی) هرگز کارشناس (actorName) نمی‌شود — در هر دو لهجه", () => {
    // DIR-KSH-RLM-MASTER-001 (شکل تودرتو v2) + DIR-AZM-REGISTRAR-CLEANUP-2026-12-26
    // (لهجهٔ v1 تخت نیز همان قاعده — user همیشه متقاضی است)
    expect(DISCOVERY).toContain("req.adviser ?? req.realtor ?? req.relatedRealtor ?? req.agent");
    expect(DISCOVERY).not.toContain("req.user ?? req.agent");
    expect(DISCOVERY).not.toContain("relatedRealtor ?? req.user");
  });

  test("۲-۵) قیمت متقاضی — minTotalPrice/maxTotalPrice به priceFrom/priceTo + toNum ایمپورت‌شده", () => {
    expect(DISCOVERY).toContain('import { toNum } from "./mappers"');
    expect(DISCOVERY).toContain("const priceFrom = toNum(req.minTotalPrice ?? row.minTotalPrice)");
    expect(DISCOVERY).toContain("const priceTo = toNum(req.maxTotalPrice ?? row.maxTotalPrice)");
    expect(DISCOVERY).toContain("...(priceFrom !== null ? { priceFrom } : {})");
    expect(DISCOVERY).toContain("...(priceTo !== null ? { priceTo } : {})");
  });

  test("۲-۶) عنوان و منطقه‌های درخواست (title + categories[].name) نگاشت می‌شوند", () => {
    expect(DISCOVERY).toContain("const areaNames = Array.isArray(req.categories)");
    expect(DISCOVERY).toContain("...(areaNames && areaNames.length > 0 ? { areaNames } : {})");
  });

  test("۲-۷) صداقت وضعیت: استخرِ دیده‌شدهٔ به‌روز (تکراری در برابر قانون ۱۹) = ok نه role_limited", () => {
    expect(DISCOVERY).toContain("stats.requestCandidates > 0");
    expect(DISCOVERY).toContain("استخر درخواست‌های دیده‌شده هم‌اکنون به‌روز است");
  });

  test("۲-۸) رفتاری — نگاشت ردیف pending واقعی رویال‌ملک → متقاضی + قیمت + عنوان", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("royalmelk")!;
    // عین ردیف زندهٔ clientEstateRequest/pending رویال‌ملک (کشف ۱۴۰۵/۱۰/۰۲)
    const row = {
      estateRequest: {
        id: "a22ddbeb-3bbe-4cf9-b396-04ea608a7ae4",
        title: "خرید آپارتمان مسکونی در باغمیشه",
        minTotalPrice: "7500000000",
        maxTotalPrice: "8500000000",
        updatedAt: "2026-12-22T02:00:00.000Z",
        createdAt: "2026-12-14T13:43:09.436Z",
        categories: [{ name: "باغمیشه", isRegion: true }],
        user: { firstName: "اقا", lastName: "علیزاده", phoneNumber: "09148277948" },
      },
      otherActiveAdvisors: [],
    };
    const mapped = mapDiscoveredRequestRow(dept, row as never);
    expect(mapped).not.toBeNull();
    expect(mapped!.customerName).toBe("اقا علیزاده");
    expect(mapped!.customerMobile).toBe("09148277948");
    expect(mapped!.priceFrom).toBe(7_500_000_000);
    expect(mapped!.priceTo).toBe(8_500_000_000);
    expect(mapped!.title).toBe("خرید آپهی…".replace("خرید آپهی…", "خرید آپارتمان مسکونی در باغمیشه"));
    expect(mapped!.areaNames).toEqual(["باغمیشه"]);
    expect(mapped!.requestCode).toContain("RML-");
    // متقاضی هرگز کارشناس نمی‌شود
    expect(mapped!.actorName).toBeNull();
  });

  test("۲-۹) رفتاری — ردیف تخت v2 قدیمی بدون user بی‌متقاضی = رد صادقانه", async () => {
    const { mapDiscoveredRequestRow } = await import("@/lib/integrations/jahat/owner-discovery");
    const { getJahatDepartment } = await import("@/lib/integrations/jahat/departments");
    const dept = getJahatDepartment("kalanshahr")!;
    const flat = { id: "x1", requestCode: 555, title: "t" }; // هیچ نام/موبایلی ندارد
    expect(mapDiscoveredRequestRow(dept, flat as never)).toBeNull();
  });
});

/* ═══════════ گام چهارم — آدرس کامل (منطقه+محله+کوی+پلاک) عین منبع ═══════════ */

describe("DIR-KSH-RLM-MASTER-001 · گام چهارم — آدرس کامل M1 از سامانه‌ها", () => {
  test("۴-۱) رجیستری مالک: آدرس کامل ردیف (address و سپس approximateAddress) استخراج می‌شود", () => {
    expect(DISCOVERY).toContain("const address =");
    expect(DISCOVERY).toContain("...(address ? { address } : {})");
  });

  test("۴-۲) وصلهٔ مالک: آدرس در همان وصلهٔ غیرتهی ستون آدرس M1 می‌نشیند", () => {
    expect(DISCOVERY).toContain("...(o.address ? { address: o.address } : {})");
  });

  test("۴-۳) رفتاری — ردیف زندهٔ getEstateListById آذرملک → مالک + آدرس کامل", async () => {
    const { parseOwnerRegistryRows } = await import("@/lib/integrations/jahat/owner-discovery");
    // عین ردیف زندهٔ رجیستری v1 (کشف ۱۴۰۵/۱۰/۰۲): address کامل با کوچه
    const rows = [
      {
        estateCode: 7194,
        address: "شهریار،تعاون اول شرقی ، نبش کوچه صادقی",
        approximateAddress: "",
        owners: [{ firstName: "اقای", lastName: "خردمند", phoneNumber: "09143064898" }],
      },
    ];
    const owners = parseOwnerRegistryRows(rows as never);
    expect(owners.length).toBe(1);
    expect(owners[0]!.estateCode).toBe("7194");
    expect(owners[0]!.ownerName).toBe("اقای خردمند");
    expect(owners[0]!.ownerMobile).toBe("09143064898");
    expect(owners[0]!.address).toBe("شهریار،تعاون اول شرقی ، نبش کوچه صادقی");
  });

  test("۴-۴) رجیستری دپارتمان‌های جهات — سه سامانه با پلتفرم مادر واحد", () => {
    expect(DEPARTMENTS).toContain("kalanshahr");
    expect(DEPARTMENTS).toContain("royalmelk");
    expect(DEPARTMENTS).toContain("azarmelk");
    expect(DEPARTMENTS).toContain("panel.kalanshahr.com");
    expect(DEPARTMENTS).toContain("panel.royalmelk.com");
  });
});
