/**
 * DIR-MKT-GOLDEN100-20261226 — گاردهای دائمی شاهکار MKT (مالک M1 + متقاضی M2)
 * ---------------------------------------------------------------------------
 * «با کشفیات طلایی محدودیت‌های MKT را کنار زده و شاهکار خلق می‌کنم»
 *
 * کشفیات طلایی این شاهکار (شواهد زندهٔ probe-*، ۲۰۲۶-۱۲-۲۶):
 *   ۱) فهرست آگهی سایت عمومی (adverts/Tabriz) در هر ردیف «code (ME#### — همان
 *      فضای کد CRM) + owner{id,name,mobile} + مشخصات کامل» می‌دهد — عمومی.
 *   ۲) ناشر پرآگهی = اپراتور سایت نه مالک (معصومه محمدی ۸۸ آگهیِ همه هم‌نشر
 *      CRM؛ سمانه امامی ۴۴ آگهی با هم‌نشینی CRM) → گارد POWER_POSTER.
 *   ۳) «کاربر ملکتون» = حساب عمومی/آژانسی → هیچ ستونی (NON_HUMAN).
 *   ۴) آلودگی تاریخی: موبایل ناشر آگهی (فایلر) در ستون مالک ۷۳۳/۱۳۰۸ تطبیق
 *      دقیق با M4 — پاک‌سازی سه‌اثباتی (موبایل M4 · کارشناسِ رکورد · الگوی
 *      چند-فایلی).
 *   ۵) فید getPropertyRequests — موبایل واقعی متقاضی در owner.mobile.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");
const MOD = read("src/lib/integrations/melketun/mkt-owner-golden.ts");
const ORCH = read("src/lib/integrations/jahat/orchestrator.ts");

const mod = await import("../src/lib/integrations/melketun/mkt-owner-golden");

/* ═══════════ ۱) نام نرمال مالک/مشاور ═══════════ */

describe("DIR-MKT-GOLDEN100 · نام نرمال", () => {
  test("۱-۱) نیم‌فاصله/فاصله یکسان‌سازی می‌شود (سید امیر = سیدامیر)", () => {
    expect(mod.mktNameKey("سید امیر رزمگیر")).toBe("سیدامیررزمگیر");
    expect(mod.mktNameKey("سیدامیر رزمگیر")).toBe("سیدامیررزمگیر");
  });
  test("۱-۲) لقب‌ها حذف می‌شوند (آقای/خانم/دکتر)", () => {
    expect(mod.mktNameKey("آقای حبیبی")).toBe(mod.mktNameKey("حبیبی"));
    expect(mod.mktNameKey("خانم محمدی")).toBe(mod.mktNameKey("محمدی"));
  });
  test("۱-۳) نام کوتاه/تهی → null (قانون ۱۶)", () => {
    expect(mod.mktNameKey("")).toBeNull();
    expect(mod.mktNameKey(null)).toBeNull();
    expect(mod.mktNameKey("اب")).toBeNull();
  });
});

/* ═══════════ ۲) نگاشت ردیف آگهی سایت ═══════════ */

describe("DIR-MKT-GOLDEN100 · نگاشت ردیف آگهی سایت", () => {
  const rawRow = {
    code: "ME0124", id: 3033, name: "آپارتمان-70متر-باکری در باکری", slug: "x",
    owner: { id: 934, name: "سمانه امامی", mobile: "09001143410", is_verified: 0 },
    price: { id: 2833, price: 10500000000 },
    detail: { property_size: "70", builtYear: 1400, deal_type: { label: "فروش" }, property_type: { label: "آپارتمان(شخصی)" } },
    address: { neighborhood: { name: "باکری" }, description: "وناند واقع در باکری", latitude: "38.074", longitude: "46.314" },
  };
  test("۲-۱) ردیف کامل → همهٔ فیلدهای سبک (بدون طبقه‌بندی زودهنگام)", () => {
    const ad = mod.mapSiteAdRow(rawRow);
    expect(ad).not.toBeNull();
    expect(ad!.code).toBe("ME0124");
    expect(ad!.ownerName).toBe("سمانه امامی");
    expect(ad!.ownerMobile).toBe("09001143410");
    expect(ad!.price).toBe(10500000000);
    expect(ad!.meterage).toBe(70);
    expect(ad!.dealTypeName).toBe("فروش");
    expect(ad!.areaName).toBe("باکری");
  });
  test("۲-۲) ردیف بدون کد → null (قانون ۱۶)", () => {
    expect(mod.mapSiteAdRow({ id: 1, owner: {} })).toBeNull();
  });
  test("۲-۳) موبایل فارسی/آلوده نرمال می‌شود", () => {
    const ad = mod.mapSiteAdRow({ code: "ME1", owner: { name: "x", mobile: "۰۹۱۴۴۰۶۸۴۵۰" } });
    expect(ad!.ownerMobile).toBe("09144068450");
  });
});

/* ═══════════ ۳) نگاشت درخواست سایت (MREC) ═══════════ */

describe("DIR-MKT-GOLDEN100 · نگاشت درخواست سایت", () => {
  test("۳-۱) ردیف کامل → موبایل واقعی + بودجه + مشخصات", () => {
    const m = mod.mapSiteRequestRow({
      id: 27, code: "MREC_18", name: "واحد آپارتمانی نقلی",
      owner: { id: 1128, name: "کاربر ملکتون", mobile: "09144098209" },
      deal_type: { label: "فروش" }, min_budget: 6000000000, max_budget: 11500000000,
      min_meters: 70, max_meters: 105, room_count: 2, building_year_start: 1390, building_year_end: 1405,
      building_types: [{ label: "آپارتمان(شخصی)" }], addresses: [{ neighborhood: { name: "نقلی" } }],
      description: null, date_time: "26 آذر 1405 : 01:59",
    });
    expect(m).not.toBeNull();
    expect(m!.ownerMobile).toBe("09144098209");
    expect(m!.priceFrom).toBe(6000000000);
    expect(m!.priceTo).toBe(11500000000);
    expect(m!.areaNames).toEqual(["نقلی"]);
    expect(m!.buildingTypeName).toBe("آپارتمان(شخصی)");
  });
  test("۳-۲) بدون id → null", () => {
    expect(mod.mapSiteRequestRow({ code: "MREC_1" })).toBeNull();
  });
});

/* ═══════════ ۴) گاردهای متن ماژول (طبقه‌بندی طلایی) ═══════════ */

describe("DIR-MKT-GOLDEN100 · گاردهای طبقه‌بندی در کد", () => {
  test("۴-۱) سقف ناشر پرآگهی = ۵ (کشف معصومه محمدی ۸۸ آگهی)", () => {
    expect(MOD).toContain("POWER_POSTER_AD_CAP = 5");
  });
  test("۴-۲) گارد نام عمومی/آژانسی «کاربر ملکتون» در متن هست", () => {
    expect(MOD).toContain("NON_HUMAN_OWNER_RE");
    expect(MOD).toContain("کاربر ملکتون");
  });
  test("۴-۳) مسیر طلایی مالک مستقیم مشروط به چهار گارد", () => {
    expect(MOD).toContain("!consultant && !powerPoster && !existsInDb");
  });
  test("۴-۴) پاک‌سازی سه‌اثباتی فایلر (الف/ب/پ)", () => {
    expect(MOD).toContain("reg.mobiles.has(mob)");
    expect(MOD).toContain("pairCount.get");
    expect(MOD).toContain("owner_purge_filer");
  });
  test("۴-۵) مصون‌های دادهٔ اثبات‌شدهٔ مالک", () => {
    expect(MOD).toContain('r.rawSourceVersion === "melketun-crm"');
    expect(MOD).toContain("keptProven");
  });
  test("۴-۶) برچسب مالک مستقیم", () => {
    expect(mod.OWNER_KIND_DIRECT).toBe("مالک (کاربر مستقیم سایت)");
  });
});

/* ═══════════ ۵) سیم‌کشی چرخهٔ Worker ═══════════ */

describe("DIR-MKT-GOLDEN100 · سیم‌کشی orchestrator", () => {
  test("۵-۱) هر چهار مرحلهٔ شاهکار در چرخهٔ MKT سیم‌کشی شده‌اند", () => {
    expect(ORCH).toContain("runMktSiteAdvertsGoldenCrawl");
    expect(ORCH).toContain("runMktOwnerDecontamination");
    expect(ORCH).toContain("runMktSiteRequestsGoldenSync");
    expect(ORCH).toContain("runMktOwnerIndexResolver");
  });
  test("۵-۲) یادداشت طلایی MKT در جزئیات وضعیت سینک می‌نشیند", () => {
    expect(ORCH).toContain("goldenMktNote");
  });
});

/* ═══════════ ۶) شناسه‌های کاری و قوانین ═══════════ */

describe("DIR-MKT-GOLDEN100 · شناسه‌های کاری", () => {
  test("۶-۱) چهار شناسهٔ قفل/وضعیت یکتا", () => {
    expect(mod.mktOwnerGoldenJobId("adverts")).toBe("mkt-owner-golden-adverts");
    expect(mod.mktOwnerGoldenJobId("purge")).toBe("mkt-owner-golden-purge");
    expect(mod.mktOwnerGoldenJobId("requests")).toBe("mkt-owner-golden-requests");
    expect(mod.mktOwnerGoldenJobId("resolve")).toBe("mkt-owner-golden-resolve");
  });
  test("۶-۲) قانون ۱۳ — تأخیر فهرست سایت", () => {
    expect(MOD).toContain("SITE_LIST_DELAY_MS = 1600");
  });
  test("۶-۳) قانون ۲۰ — AuditLog شاهکار", () => {
    expect(MOD).toContain("MKT_OWNER_GOLDEN_CRAWL");
    expect(MOD).toContain("MKT_OWNER_FILER_PURGE");
    expect(MOD).toContain("MKT_SITE_REQUESTS_GOLDEN");
    expect(MOD).toContain("MKT_OWNER_INDEX_RESOLVE");
  });
});
