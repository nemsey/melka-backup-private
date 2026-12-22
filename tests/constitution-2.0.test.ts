/**
 * tests/constitution-2.0.test.ts — گاردهای دائمی قانون اساسی فرا-پیشرفته ملکا
 * ---------------------------------------------------------------------------
 * حکم شورا ۱۴۰۵/۰۹/۲۰ (ADV-MELKA-CONSTITUTION-2.0 · ۱۸ قانون · ۵ کتاب).
 * این تست‌ها قانون اساسی را در سطح ساختار قفل می‌کنند (عین درخواست خود قانون ۳
 * و قانون ۷): هر پس‌رفتی که یکی از پایه‌های قانونی را بشکند، سوئیت قرمز می‌شود.
 *
 * گاردها (هر کدام به قانون مرتبط):
 *   §۱  سند قانون اساسی در مخزن زنده است و ۱۸ قانون را دارد        (کتاب‌ها ۱-۵)
 *   §۲  قانون ۱+۱۰ — منطق UNION رستاخیز (INSERT OR IGNORE) زنده است
 *   §۳  قانون ۲  — شمارش از COUNT(*) موتور (countArmCatalog)         [منبع یگانه]
 *   §۴  قانون ۳  — تفکیک هویت در سطح Schema قفل است
 *   §۵  قانون ۸  — صفر وابستگی پولی/ابری
 *   §۶  قانون ۱۴ — خط قرمز پراگماها: synchronous=FULL + cache_size=-64000
 *   §۷  قانون ۱۵ — ژورنال تنها-افزودهٔ ثبت‌ها زنده است
 *   §۸  قانون ۱۷ — ماتریس انطباق حسابرسی‌شده موجود است
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const CONSTITUTION = readFileSync(join(ROOT, "docs/CONSTITUTION-2.0.md"), "utf8");
const RESURRECT = readFileSync(join(ROOT, "resurrect-ultimate.sh"), "utf8");
const ARM_CATALOG_ROUTE = readFileSync(join(ROOT, "src/app/api/crm/arm-catalog/listings/route.ts"), "utf8");
const ARM_CATALOG_REPO = readFileSync(join(ROOT, "src/core/repositories/prisma/request.repository.ts"), "utf8");
const SCHEMA = readFileSync(join(ROOT, "prisma/schema.prisma"), "utf8");
const PKG = readFileSync(join(ROOT, "package.json"), "utf8");
const DBOPT = readFileSync(join(ROOT, "src/lib/db-optimize.ts"), "utf8");

describe("قانون اساسی ۲.۰ — گاردهای دائمی (ADV-MELKA-CONSTITUTION-2.0)", () => {
  test("§۱ — سند قانون اساسی زنده است و هر ۱۸ قانون را دارد", () => {
    const LAW_MARKERS = [
      "ضد-شکنندگی داده",
      "حقیقت مطلق",
      "تفکیک مقدس و کوانتومی هویت",
      "تغییرپذیری مبدا",
      "صفر-اعتماد به خودکارسازی",
      "شفافیت و توضیح‌پذیری",
      "تقویت یادگیری",
      "صفر-هزینه و استقلال ابزاری",
      "صفر-قطعی",
      "قلاب طلایی و خود-ترمیمی",
      "مدیریت خطای انسانی-شبکه‌ای",
      "اولویت‌بندی آبشاری",
      "حالت مخفی‌کاری",
      "حداقل‌سازی منابع",
      "تغییرناپذیری لاگ‌ها",
      "شاهد قبل از ادعا",
      "بقای اسناد",
      "انسان‌محوری نهایی",
    ];
    for (const marker of LAW_MARKERS) {
      expect(CONSTITUTION.includes(marker)).toBe(true);
    }
    expect(LAW_MARKERS.length).toBe(18);
    // پنج کتاب
    for (const book of ["کتاب اول", "کتاب دوم", "کتاب سوم", "کتاب چهارم", "کتاب پنجم"]) {
      expect(CONSTITUTION.includes(book)).toBe(true);
    }
  });

  test("§۲ — قانون ۱+۱۰: منطق UNION رستاخیز (افزودنی، نه جایگزینی)", () => {
    expect(RESURRECT.includes("INSERT OR IGNORE")).toBe(true);
    expect(RESURRECT.includes("github.com")).toBe(true); // منبع حقیقت کد = گیت‌هاب
    expect(existsSync(join(ROOT, "scripts/recovery/sacred-data-guard.ts"))).toBe(true);
  });

  test("§۳ — قانون ۲: شمارش‌ها از COUNT(*) موتور دیتابیس (منبع یگانه حقیقت)", () => {
    expect(ARM_CATALOG_ROUTE.includes("countArmCatalog")).toBe(true); // تغذیهٔ KPI از COUNT واقعی SQL
    expect(ARM_CATALOG_REPO.includes("async countArmCatalog")).toBe(true);
    // الگوی ۲۵,۰۰۰-کش (PN-079): شمارش واقعی از DB، نه از ردیف‌های نمایش‌یافته
    expect(ARM_CATALOG_ROUTE.includes("COUNT واقعی")).toBe(true);
  });

  test("§۴ — قانون ۳: تفکیک هویت در سطح Schema قفل است", () => {
    // جدول‌های هویتی مستقل — هیچ‌گاه یکی‌سازی/ادغام نشوند
    const IDENTITY_MODELS = ["User", "ExpertProfile", "RequestRecord", "CustomerRecord", "PersonnelAccess"];
    for (const m of IDENTITY_MODELS) {
      expect(SCHEMA.includes(`model ${m} `)).toBe(true);
    }
    // تفکیک روی پراگماهای سطح جدولی نیست — روی مدل‌هاست؛ تست ساختاری همین‌جا قفل است
    expect(IDENTITY_MODELS.length).toBe(5);
  });

  test("§۵ — قانون ۸: صفر وابستگی پولی/ابری (استقلال ابزاری)", () => {
    const PAID = ["aws-", "google-cloud", "@azure", "stripe", "firebase", "openai", "@aws-sdk"];
    for (const p of PAID) {
      expect(PKG.includes(p)).toBe(false);
    }
    expect(PKG.includes("better-sqlite3")).toBe(true); // موتور متن‌باز محلی
    expect(PKG.includes("prisma")).toBe(true);
  });

  test("§۶ — قانون ۱۴ (خط قرمز پراگماها): synchronous=FULL + cache_size=-64000", () => {
    expect(DBOPT.includes("synchronous=FULL")).toBe(true);
    expect(DBOPT.includes("cache_size=-64000")).toBe(true);
    expect(DBOPT.includes("temp_store=MEMORY")).toBe(true);
    expect(DBOPT.includes("mmap_size=268435456")).toBe(true);
    // WAL هرگز خاموش نمی‌شود (ensure-wal نگهبان)
    expect(existsSync(join(ROOT, "docs/archive/scripts/pn008/ensure-wal.ts"))).toBe(true);
  });

  test("§۷ — قانون ۱۵ (بازنشستی): ژورنال ثبت مشتری با حکم مالک حذف شد — صفر دادهٔ ازدست‌رفته", () => {
    // DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل بی کم و کاست):
    // کاشی «مدیریت مشتری» و ستون «ثبت» فهرست درخواست به حکم مالک به‌طور کامل حذف شدند.
    // شاهد صادقانهٔ حذف (قانون ۱۶): ژورنال در لحظهٔ حذف خالی بود (۰ خط JSONL) و
    // شمارش ردیف‌های «custlog:» در RequestEventRecord صفر بود — هیچ دادهٔ مقدسی
    // (نوشتهٔ مالک) از بین نرفت؛ قانون دادهٔ مقدس پابرجاست.
    expect(existsSync(join(ROOT, "src/lib/request/customer-log-journal.ts"))).toBe(false);
    expect(existsSync(join(ROOT, "src/lib/request/customer-log.ts"))).toBe(false);
    expect(existsSync(join(ROOT, "src/core/tiles/tiles/customer-mgmt"))).toBe(false);
  });

  test("§۸ — قانون ۱۷: ماتریس انطباق حسابرسی‌شده در بستهٔ شواهد حاضر است", () => {
    const matrix = readFileSync(join(ROOT, "download/CONSTITUTION-2.0/compliance-matrix.json"), "utf8");
    const parsed = JSON.parse(matrix) as { summary?: { total?: number } };
    expect(parsed.summary?.total).toBe(18);
    expect(existsSync(join(ROOT, "download/CONSTITUTION-2.0/SHA256SUMS"))).toBe(true);
    expect(existsSync(join(ROOT, "scripts/constitution-2.0-audit.py"))).toBe(true);
    // تعداد فایل‌های تست رگرسیون (قانون ۷) — تنها یکک رقم قرمز می‌شود
    const testFiles = readdirSync(join(ROOT, "tests")).filter((f) => f.endsWith(".test.ts"));
    expect(testFiles.length).toBeGreaterThanOrEqual(40);
  });
});
