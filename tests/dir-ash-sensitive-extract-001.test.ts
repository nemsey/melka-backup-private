/**
 * DIR-ASH-SENSITIVE-EXTRACT-001 — گاردهای دائمی شاهکار ASH (گام سوم مالک · ۲۰۲۶-۱۲-۲۳)
 * ---------------------------------------------------------------------------
 * «همانطور که برای AZM داده‌های حساس M1 (ستون مالک و ستون آدرس) و داده‌های حساس M2
 * (کل داده‌های درخواست به‌خصوص ستون متقاضی) را استخراج کردی، برای ASH نیز تکرار کن»
 *
 * ده گارد (همه آفلاین — روی HTML واقعی ذخیره‌شده + فیکسچر ساختگی با الگوی رسمی):
 *   ۱) ساختار موتور — ورود ASP.NET + خزانه + استخراج M1/M2 + صداقت auth_required
 *   ۲) برداشت توکن ضدجعل از صفحهٔ ورود (HTML واقعی)
 *   ۳) فیلدهای فرم ورود رمزی (HTML واقعی — RequestedUrl/PasswordLogin/PhoneNumber/Password)
 *   ۴) پارسر M1 داشبورد — مالک (نام+موبایل) + آدرس (فیکسچر الگوی جدول سایت)
 *   ۵) پارسر M2 داشبورد — متقاضی (نام+موبایل+کد آگهی) (فیکسچر)
 *   ۶) صداقت پارسر — الگوی ناشناخته = صفر ردیف (قانون ۱۶)
 *   ۷) نرمال‌سازی موبایل ایران (فارسی/عربی/+98)
 *   ۸) کلید درخواست پایدار (fallback hash)
 *   ۹) پارسر صفحهٔ جزئیات روی HTML واقعی (اتاق/طبقه/سال/سند/سکونت/گرمایش/قیمت کارشناسی)
 *  ۱۰) UI + روت + ارکستراتور — کارت ASH، عملیات connect-ash، گرهٔ رجیستری ASH
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const CONNECTOR = readFileSync("src/lib/integrations/ashyaneh/ashyaneh-connector.ts", "utf8");
const PUBLIC_SITE = readFileSync("src/lib/integrations/ashyaneh/ashyaneh-public-site.ts", "utf8");
const TOKENS_ROUTE = readFileSync("src/app/api/settings/system-tokens/route.ts", "utf8");
const TOKENS_UI = readFileSync("src/core/tiles/tiles/settings/SystemTokensSection.tsx", "utf8");
const ORCHESTRATOR = readFileSync("src/lib/integrations/jahat/orchestrator.ts", "utf8");
const INDICATORS = readFileSync("src/lib/indicators.ts", "utf8");
const CONN_UI = readFileSync("src/components/app/ConnectionIndicators.tsx", "utf8");

const LOGIN_HTML = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/ash-login-pass.html", "utf8");
const LOGIN_OTP_HTML = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/ash-login.html", "utf8");
const DETAIL_HTML = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/ash-detail-70480.html", "utf8");
const DETAIL_GPS_HTML = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/ash-detail-70424.html", "utf8");
const SYNTH_M1 = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/synthetic-dashboard-m1.html", "utf8");
const SYNTH_M2 = readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/html-witnesses/synthetic-dashboard-m2.html", "utf8");

import {
  parseAntiforgeryToken,
  extractAshMobile,
  parseAshDashboardListings,
  parseAshDashboardRequests,
  ashRequestFallbackCode,
} from "../src/lib/integrations/ashyaneh/ashyaneh-connector";
import { parseAshDetailPage } from "../src/lib/integrations/ashyaneh/ashyaneh-public-site";

describe("DIR-ASH-SENSITIVE-EXTRACT-001 — شاهکار ASH", () => {
  /* ─────────── ۱) ساختار موتور ─────────── */
  test("۱) موتور کامل — ورود ASP.NET + خزانه AES-256 + استخراج M1/M2 + صداقت", () => {
    // ورود کامل (توکن ضدجعل + فرم رسمی + کوکی + راستی‌آزمایی داشبورد)
    expect(CONNECTOR).toContain("parseAntiforgeryToken");
    expect(CONNECTOR).toContain("__RequestVerificationToken");
    expect(CONNECTOR).toContain("PasswordLogin");
    expect(CONNECTOR).toContain("PhoneNumber");
    expect(CONNECTOR).toContain("ASH_CONNECTOR_BASE");
    // خزانهٔ رمزنگاری‌شده — عین الگوی MKT
    expect(CONNECTOR).toContain('ASH_VAULT_DEPARTMENT_KEY = "ashyaneh"');
    expect(CONNECTOR).toContain("encryptSecret");
    expect(CONNECTOR).toContain("decryptSecret");
    // استخراج حساس — M1 مالک/آدرس + M2 متقاضی (عین هدف حکم)
    expect(CONNECTOR).toContain('"/Dashboard/Properties"');
    expect(CONNECTOR).toContain('"/Dashboard/VisitRequests"');
    expect(CONNECTOR).toContain("rawOwnerName");
    expect(CONNECTOR).toContain("rawOwnerMobile");
    expect(CONNECTOR).toContain("address");
    expect(CONNECTOR).toContain("customerName");
    expect(CONNECTOR).toContain("customerMobile");
    expect(CONNECTOR).toContain("ASH-REQ-");
    // وصلهٔ غیرتهی (قانون ۴) + کاندید API
    expect(CONNECTOR).toContain("if (!existing.rawOwnerName && row.ownerName)");
    expect(CONNECTOR).toContain('"/api/properties"');
    // صداقت قانون ۱۶ — بی‌اعتبارنامه = auth_required صادقانه
    expect(CONNECTOR).toContain("auth_required");
    expect(CONNECTOR).toContain("صفر جعل");
    // قانون ۱۳ — تأخیر بین صفحات
    expect(CONNECTOR).toContain("PAGE_DELAY_MS");
  });

  /* ─────────── ۲) توکن ضدجعل ─────────── */
  test("۲) برداشت توکن ضدجعل از صفحهٔ ورود واقعی", () => {
    const token = parseAntiforgeryToken(LOGIN_HTML);
    expect(token).toBeTruthy();
    expect(token!.startsWith("CfDJ8")).toBe(true); // فرمت استاندارد ASP.NET Core Data Protection
    expect(parseAntiforgeryToken("<html>بدون فرم</html>")).toBeNull();
  });

  /* ─────────── ۳) فیلدهای فرم ورود ─────────── */
  test("۳) فرم ورود رسمی — فیلدهای رمزی و مسیر OTP (HTML واقعی)", () => {
    expect(LOGIN_HTML).toContain('method="POST" action="/Login"');
    expect(LOGIN_HTML).toContain('name="RequestedUrl" value="/Dashboard"');
    expect(LOGIN_HTML).toContain('name="PasswordLogin" value="true"');
    expect(LOGIN_HTML).toContain('id="PhoneNumber"');
    expect(LOGIN_HTML).toContain('name="Password"');
    expect(LOGIN_OTP_HTML).not.toContain('name="Password"'); // مسیر پیش‌فرض = موبایل → کد پیامکی
  });

  /* ─────────── ۴) پارسر M1 داشبورد (مالک + آدرس) ─────────── */
  test("۴) پارسر M1 — ستون مالک (نام+موبایل) و ستون آدرس از جدول داشبورد", () => {
    const rows = parseAshDashboardListings(SYNTH_M1);
    expect(rows.length).toBe(2);
    const first = rows.find((r) => r.code === "20463")!;
    expect(first).toBeDefined();
    expect(first.ownerMobile).toBe("09143434015");
    expect(first.ownerName).toContain("شجاعی");
    expect(first.address).toContain("ائل گلی");
    expect(first.propertyUrlId).toBe("70480");
    const second = rows.find((r) => r.code === "20470")!;
    expect(second.ownerMobile).toBe("09141112233"); // +98 نرمال می‌شود (۰۹ + ۱۰ رقم)
    expect(second.address).toContain("نصف راه");
  });

  /* ─────────── ۵) پارسر M2 داشبورد (متقاضی) ─────────── */
  test("۵) پارسر M2 — ستون متقاضی (نام + موبایل فارسی) + کد آگهی", () => {
    const rows = parseAshDashboardRequests(SYNTH_M2);
    expect(rows.length).toBe(1);
    const r = rows[0];
    expect(r.applicantName).toBe("یعقوب مجتهدزاده");
    expect(r.applicantMobile).toBe("09141106712"); // ارقام فارسی نرمال می‌شوند
    expect(r.listingCode).toBe("20408");
    expect(r.listingTitle).toContain("الهیه");
  });

  /* ─────────── ۶) صداقت پارسر — قانون ۱۶ ─────────── */
  test("۶) الگوی ناشناخته = صفر ردیف (صفر جعل — قانون ۱۶)", () => {
    expect(parseAshDashboardListings("<table><tr><td>بدون</td><td>سیگنال</td></tr></table>")).toHaveLength(0);
    expect(parseAshDashboardRequests("<div>صفحهٔ بدون جدول</div>")).toHaveLength(0);
    // جدول بدون هیچ سیگنال قوی مالک (نه موبایل، نه برچسب مالک، نه آدرس) پذیرفته نمی‌شود
    expect(parseAshDashboardListings("<table><tr><td>۱</td><td>فروش خانه</td></tr></table>")).toHaveLength(0);
  });

  /* ─────────── ۷) نرمال‌سازی موبایل ─────────── */
  test("۷) نرمال‌سازی موبایل ایران — فارسی/عربی/+۹۸/بدون صفر", () => {
    expect(extractAshMobile("۰۹۱۴۳۴۳۴۰۱۵")).toBe("09143434015");
    expect(extractAshMobile("+98 914 111 2233")).toBe("09141112233");
    expect(extractAshMobile("9143434015")).toBe("09143434015");
    expect(extractAshMobile("۰۲۱۳۳۳۳")).toBeNull(); // شمارهٔ تلفن ثابت = نیست موبایل
  });

  /* ─────────── ۸) کلید درخواست پایدار ─────────── */
  test("۸) کلید درخواست fallback پایدار و یکتا در مواد", () => {
    const base = { requestId: null, applicantName: "یعقوب مجتهدزاده", applicantMobile: "09141106712", listingCode: "20408", listingTitle: null, dateRaw: null, note: null };
    const a = ashRequestFallbackCode(base);
    const b = ashRequestFallbackCode({ ...base, applicantName: "دیگری" });
    expect(a).toBe(ashRequestFallbackCode(base)); // پایدار
    expect(a).not.toBe(b); // حساس به مواد
    expect(a.startsWith("ASH-REQ-")).toBe(true);
  });

  /* ─────────── ۹) پارسر صفحهٔ جزئیات (HTML واقعی) ─────────── */
  test("۹) جزئیات واقعی — اتاق/طبقه/سال/سند/سکونت/گرمایش/قیمت کارشناسی (ASH-20463)", () => {
    const f = parseAshDetailPage(DETAIL_HTML);
    expect(f.code).toBe("20463");
    expect(f.rooms).toBe(1);
    expect(f.floor).toBe("11");
    expect(f.buildYear).toBe(1405);
    expect(f.docType).toBe("در دست اقدام");
    expect(f.constructionType).toBe("بتنی");
    expect(f.occupancy).toBe("کلید نخورده");
    expect(f.heating).toBe("شوفاژ");
    expect(f.priceEvaluation).toBe("گرون");
    expect(f.areaName).toBe("ائل گلی");
    expect(f.gpsLat).toBeNull(); // این آگهی مختصات ندارد (نقشهٔ خالی) — صادقانه
  });

  test("۹-ب) جزئیات واقعی با مختصات Leaflet (ASH-20408 — ممی فارسی)", () => {
    const f = parseAshDetailPage(DETAIL_GPS_HTML);
    expect(f.gpsLat).not.toBeNull();
    expect(f.gpsLng).not.toBeNull();
    expect(f.gpsLat!).toBeGreaterThan(38);
    expect(f.gpsLng!).toBeGreaterThan(46);
    expect(f.gpsLng!).toBeLessThan(47);
  });

  /* ─────────── ۱۰) UI + روت + ارکستراتور ─────────── */
  test("۱۰-الف) کارت ASH در «توکن سامانه‌ها» — موبایل مالک + کدپیامکی (گام سوم مالک — اصلاح) + ریست + استخراج فوری", () => {
    expect(TOKENS_UI).toContain('data-testid="system-token-ashyaneh"');
    expect(TOKENS_UI).toContain('data-testid="system-token-reset-ashyaneh"');
    // جریان OTP دومرحله‌ای: دریافت کد پیامکی + تأیید کد (عین کارت‌های جهات)
    expect(TOKENS_UI).toContain('"request-otp-ash"');
    expect(TOKENS_UI).toContain('"verify-ash-otp"');
    expect(TOKENS_UI).toContain('data-testid="system-token-ash-otp"');
    expect(TOKENS_UI).toContain('data-testid="system-token-ash-verify"');
    expect(TOKENS_UI).toContain("موبایل مالک (۰۹…)");
    expect(TOKENS_UI).toContain('"reset-ash"');
    expect(TOKENS_UI).toContain('"sync-ash"');
    expect(TOKENS_UI).toContain("ashyaneh.co");
  });

  test("۱۰-ب) روت توکن سامانه‌ها — عملیات OTP + رمزی + وضعیت در GET + گارد OWNER", () => {
    expect(TOKENS_ROUTE).toContain('"request-otp-ash"');
    expect(TOKENS_ROUTE).toContain('"verify-ash-otp"');
    expect(TOKENS_ROUTE).toContain('"connect-ash"');
    expect(TOKENS_ROUTE).toContain('"reset-ash"');
    expect(TOKENS_ROUTE).toContain('"sync-ash"');
    expect(TOKENS_ROUTE).toContain("ashyaneh: ash");
    expect(TOKENS_ROUTE).toContain("ASH_TOKEN_CONNECT");
    expect(TOKENS_ROUTE).toContain("ASH_TOKEN_OTP_VERIFY");
    // راز هرگز در حسابرسی نمی‌نشیند
    expect(TOKENS_ROUTE).toContain("راز هرگز در حسابرسی نمی‌نشیند");
  });

  test("۱۰-ج) گرهٔ ASH در ارکستراتور رجیستری — بذر idempotent + آداپتور چرخه", () => {
    expect(ORCHESTRATOR).toContain('code: "ASH"');
    expect(ORCHESTRATOR).toContain('baseUrl: "https://ashyaneh.co"');
    expect(ORCHESTRATOR).toContain('"ashyaneh-mvc"');
    expect(ORCHESTRATOR).toContain('kind: "jahat" | "tabriz" | "auto" | "melketun" | "ashyaneh";');
    expect(ORCHESTRATOR).toContain("runAshyanehNode");
    expect(ORCHESTRATOR).toContain('row.code.toUpperCase() === "ASH"');
  });

  test("۱۰-د) چراغ ASH در وضعیت اتصال — قبل از MKT (گام دوم مالک پابرجا)", () => {
    expect(INDICATORS).toContain('key: "ashyanehApi"');
    expect(INDICATORS).toContain("...jahatProbes, ashyanehApi, melketunApi]");
    expect(CONN_UI).toContain('"azarmelkApi", "ashyanehApi", "melketunApi"');
    expect(CONN_UI).toContain('ashyanehApi: "ASH"');
  });

  /* ─────────── شاهد زندهٔ صداقت (قانون ۱۶) ─────────── */
  test("۱۱) شاهد زندهٔ ثبت‌شده — حکم صادقانهٔ auth_required بدون اعتبارنامه", () => {
    const witness = JSON.parse(readFileSync("download/DIR-ASH-SENSITIVE-EXTRACT-001/live-witness.json", "utf8"));
    expect(witness.extractionRun.state).toBe("auth_required");
    expect(witness.extractionRun.ran).toBe(true);
    expect(witness.cardStatus.hasCredentials).toBe(false);
    expect(witness.dbCounts.m1Ash).toBe(4777);
    expect(witness.dbCounts.m4Ash).toBe(62);
    expect(witness.registrySeed.nodes.some((n: string) => n.startsWith("ASH"))).toBe(true);
  });
});
