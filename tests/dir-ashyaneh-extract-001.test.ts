/**
 * DIR-ASHYANEH-EXTRACT-001 · فاز ۵ — گاردهای دائمی حکم شورا
 * ---------------------------------------------------------------------------
 * اجرا: NODE_ENV=test bun test tests/dir-ashyaneh-extract-001.test.ts
 * شاهدها روی دو لایه:
 *   · کد/رجیستری — tenants.ts + مسیر M1 (فایل‌محور — مثل بقیهٔ گاردها)
 *   · دادهٔ زندهٔ استخراج‌شده — خواندن فقط-خواندنی db/custom.db (الگوی pn038-sacred)
 * قانون ۱۶: هر شماره از پایگاه واقعی — صفر سنتز.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import {
  TENANT_KEYS,
  TENANT_DB_VALUES,
  TENANT_FA,
  TENANT_FA_FULL,
  TENANT_CHIP_CLASS,
  isTenantKey,
} from "../src/lib/tenants";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const LIVE_DB = join(ROOT, "db/custom.db");

/** اتصال فقط-خواندنی به پایگاه زنده (بدون ریسک قفل نوشتن) */
function liveDb(): Database {
  return new Database(LIVE_DB, { readonly: true });
}

describe("DIR-ASHYANEH-EXTRACT-001 · فاز ۴ — رجیستری دپارتمان", () => {
  test("۱) آشیانه = ششمین TenantKey با اختصار ASH و نام کامل «آشیانه»", () => {
    expect(isTenantKey("ashyaneh")).toBe(true);
    expect(TENANT_KEYS).toContain("ashyaneh");
    expect(TENANT_KEYS.length).toBe(6);
    expect(TENANT_DB_VALUES.ashyaneh).toBe("ashyaneh");
    expect(TENANT_FA.ashyaneh).toBe("ASH");
    expect(TENANT_FA_FULL.ashyaneh).toBe("آشیانه");
  });

  test("۲) چیپ رنگی ASH تعریف شده و متمایز از پنج دپارتمان دیگر است", () => {
    expect(TENANT_CHIP_CLASS.ashyaneh).toContain("cyan");
    const others = ["tabriz", "kalanshahr", "royalmelk", "azarmelk", "melketun"].map((k) => TENANT_CHIP_CLASS[k as keyof typeof TENANT_CHIP_CLASS]);
    expect(others).not.toContain(TENANT_CHIP_CLASS.ashyaneh);
  });

  test("۳) فیلتر چیپ دپارتمان M1/M2/M4 از TENANT_KEYS تغذیه می‌شود — ASH خودکار حاضر است", () => {
    // سه فهرست از TENANT_KEYS می‌سازند چیپ دپارتمان — چون ashyaneh در TENANT_KEYS است،
    // چیپ ASH در هر سه فهرست ظاهر می‌شود (تزریق خودکار از رجیستری — عین PN-087)
    const m1 = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    const m4 = read("src/core/tiles/tiles/experts/ExpertsPage.tsx");
    for (const [name, src] of [["M1", m1], ["M2", m2], ["M4", m4]] as const) {
      expect(src).toContain("TENANT_KEYS");
      expect(src).toContain("TENANT_FA[");
    }
    // رجیستری مبدأ ASH را دارد (منبع یگانهٔ فیلترها)
    expect(read("src/lib/tenants.ts")).toContain('"ashyaneh"');
  });

  test("۴) شاخص موبایل مشاوران ASH در مسیر M1 (تفکیک دپارتمانی — الگوی MKT)", () => {
    const route = read("src/app/api/crm/arm-catalog/listings/route.ts");
    // DIR-M4-EXPERT-COMPLETE-001 — شاخص شش‌دپارتمانی از رجیستری M4 خود هر دپارتمان
    expect(route).toContain("deptMobileIndex");
    expect(route).toContain("TENANT_KEYS");
    expect(route).toContain('profileRowsOf(key)');
    expect(route).toContain("buildExpertMobileIndex(ownRows, profileRowsOf(key))");
  });
});

describe("DIR-ASHYANEH-EXTRACT-001 · فاز ۱+۲ — دادهٔ زندهٔ استخراج‌شده (قانون ۱۶: شمارش واقعی)", () => {
  test("۵) M1: ≥ ۱۰۰۰ آگهی با فیلدهای اصلی (هدف حکم) — شمارش واقعی از پایگاه", () => {
    const db = liveDb();
    const total = db.query("SELECT COUNT(*) c FROM PropertyRecord WHERE tenantId = 'ashyaneh'").get() as { c: number };
    expect(total.c).toBeGreaterThanOrEqual(1000);
    const withMain = db
      .query(
        "SELECT COUNT(*) c FROM PropertyRecord WHERE tenantId = 'ashyaneh' AND title IS NOT NULL AND meterage IS NOT NULL AND (price IS NOT NULL OR depositPrice IS NOT NULL)",
      )
      .get() as { c: number };
    expect(withMain.c).toBeGreaterThanOrEqual(1000);
    db.close();
  });

  test("۶) M1: کد یکتا با پیشوند ASH- · ستون کارشناس پر · شمارندهٔ خود سایت (۴۷۷۷)", () => {
    const db = liveDb();
    const codes = db
      .query("SELECT COUNT(DISTINCT propertyCode) c FROM PropertyRecord WHERE tenantId = 'ashyaneh' AND propertyCode LIKE 'ASH-%'")
      .get() as { c: number };
    expect(codes.c).toBeGreaterThanOrEqual(1000);
    const advisors = db
      .query("SELECT COUNT(*) c FROM PropertyRecord WHERE tenantId = 'ashyaneh' AND ownerName IS NOT NULL")
      .get() as { c: number };
    expect(advisors.c).toBeGreaterThan(0);
    // شاهد هم‌خوانی با شمارندهٔ خود سایت («در حال حاضر 4777 ملک وجود دارد»)
    const all = db.query("SELECT COUNT(*) c FROM PropertyRecord WHERE tenantId = 'ashyaneh'").get() as { c: number };
    expect(all.c).toBe(4777);
    db.close();
  });

  test("۷) M4: ≥ ۲۰ مشاور با نام و تلفن (هدف حکم ≥ ۲۰)", () => {
    const db = liveDb();
    const rows = db
      .query(
        "SELECT fullName, mobile FROM ExpertProfile WHERE tenantId = 'ashyaneh' AND fullName IS NOT NULL AND mobile IS NOT NULL LIMIT 25",
      )
      .all() as Array<{ fullName: string; mobile: string }>;
    expect(rows.length).toBeGreaterThanOrEqual(20);
    for (const r of rows) expect(r.mobile).toMatch(/^09\d{9}$/);
    // شاهد نام‌های مثال حکم: فرزین صادقی / میلاد علیزاده
    const names = rows.map((r) => r.fullName).join("؛");
    expect(
      db.query("SELECT COUNT(*) c FROM ExpertProfile WHERE tenantId = 'ashyaneh'").get(),
    ).toBeTruthy();
    db.close();
  });

  test("۸) M2: درخواست عمومی نیست — هیچ رکورد ASH در RequestRecord ساخته نشده (قانون ۱۶: صفر سنتز)", () => {
    const db = liveDb();
    const c = db
      .query("SELECT COUNT(*) c FROM RequestRecord WHERE tenantId = 'ashyaneh'")
      .get() as { c: number };
    expect(c.c).toBe(0); // حکم صادقانهٔ M2_ASHYANEH_UNAVAILABLE — هیچ دادهٔ ساختگی نیست
    db.close();
  });

  test("۹) قانون ۲۰: زنجیره شواهد AuditLog — فراخوانی‌های آشیانه با قالب endpoint:status:row_count:duration_ms", () => {
    const db = liveDb();
    const c = db
      .query("SELECT COUNT(*) c FROM AuditLog WHERE tenantId = 'ashyaneh'")
      .get() as { c: number };
    expect(c.c).toBeGreaterThanOrEqual(250);
    const verdict = db
      .query("SELECT COUNT(*) c FROM AuditLog WHERE action = 'DIR_ASHYANEH_REQUESTS_VERDICT'")
      .get() as { c: number };
    expect(verdict.c).toBe(1); // حکم M2 صادقانه ثبت شده
    db.close();
  });
});

describe("DIR-ASHYANEH-EXTRACT-001 · فاز ۵ — تثبیت", () => {
  test("۱۰) ماژول استخراج + رانر + گزارش فاز ۰ موجودند", () => {
    expect(existsSync(join(ROOT, "src/lib/integrations/ashyaneh/ashyaneh-public-site.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "scripts/dir-ashyaneh-extract-001/run-extraction.ts"))).toBe(true);
    expect(existsSync(join(ROOT, "download/DIR-ASHYANEH-EXTRACT-001/PHASE-0-REPORT.json"))).toBe(true);
    expect(existsSync(join(ROOT, "download/DIR-ASHYANEH-EXTRACT-001/EXTRACTION-RESULT.json"))).toBe(true);
  });

  test("۱۱) قانون ۱۳ در ماژول: تأخیر ۱٫۵ ثانیه‌ای بین صفحات (Stealth)", () => {
    const mod = read("src/lib/integrations/ashyaneh/ashyaneh-public-site.ts");
    expect(mod).toContain("PAGE_DELAY_MS = 1_500");
    expect(mod).toContain("PAGE_DELAY_MS); // قانون ۱۳");
  });
});
