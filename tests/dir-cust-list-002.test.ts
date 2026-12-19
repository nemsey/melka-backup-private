/**
 * DIR-CUST-LIST-002 — گاردهای ساختاری جلسهٔ «دکتر دیتابیس + فهرست هوشمند ثبت»
 * --------------------------------------------------------------------------------
 * اولاً (رفع خطای UTF-8 بینش ایجنت): ریشه = صفحات خراب b-tree و ردیف‌های مسموم
 *   (سلول‌های غیر-UTF-8 + پنجره‌های malformed + ردیف‌های شبح) در چند جدول؛
 *   درمان = دکتر یو‌تی‌اف-۸ (کپی پنجره‌ای + جراحی شِما + بازسازی) + هلر
 *   (تخلیهٔ freelist + VACUUM) → شواهد در download/DIR-CUST-LIST-002/.
 * ثانیاً (حذف ثبت‌های آزمایشی): همهٔ رویدادهای custlog: پاک شدند — دیتابیس زنده
 *   باید صفر رویداد آزمایشی داشته باشد.
 * ثالثاً (فهرست زیبا/کم‌حجم/هوشمند کاشی مدیریت مشتری):
 *   الف) کم‌حجمی — جدول فشرده؛ چند ردیف در قاب دید (چند کددرخواست هم‌زمان).
 *   ب) یک‌نگاه — ستون «عملیات»: چیپ‌های شمارشی (پیشنهاد×۲ · مذاکره×۱ · بازدید×۳).
 *   ت) ساده‌ ظاهر / هوشمند باطن — رادار پیگیری + مرتب‌سازی هوشمند + زمان نسبی
 *      شمسی + ثبت همان‌جای ردیف + ردیف بازشوی خط زمانی.
 * اجرا: bun test tests/dir-cust-list-002.test.ts
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { Database } from "bun:sqlite";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(`${ROOT}/${p}`, "utf8");
const has = (p: string) => existsSync(`${ROOT}/${p}`);

const TILE_PAGE = read("src/core/tiles/tiles/customer-mgmt/CustomerMgmtPage.tsx");
const TILE_INDEX = read("src/core/tiles/tiles/customer-mgmt/index.ts");
const LOG_ROUTE = read("src/app/api/customer-log/route.ts");
const LOG_TYPES = read("src/lib/request/customer-log-types.ts");
const DOCTOR = has("scripts/repair/db-utf8-doctor.py") ? read("scripts/repair/db-utf8-doctor.py") : "";
const HEALER = has("scripts/repair/db-quick-heal.py") ? read("scripts/repair/db-quick-heal.py") : "";
const VERIFY = has("scripts/repair/verify-insight-query.ts") ? read("scripts/repair/verify-insight-query.ts") : "";
const REPAIR_REPORT = has("download/DIR-CUST-LIST-002/db-repair.json")
  ? (JSON.parse(read("download/DIR-CUST-LIST-002/db-repair.json")) as Record<string, unknown>)
  : null;
const HEAL_REPORT = has("download/DIR-CUST-LIST-002/db-heal.json")
  ? (JSON.parse(read("download/DIR-CUST-LIST-002/db-heal.json")) as Record<string, unknown>)
  : null;

/* ═══════════ اولاً — دکتر دیتابیس (ریشهٔ خطای UTF-8 بینش ایجنت) ═══════════ */

describe("DIR-CUST-LIST-002 · اولاً — درمان ریشه‌ی خطای «Couldn't convert data to UTF-8»", () => {
  test("۱-۱ دکتر یو‌تی‌اف-۸ موجود است — کپی پنجره‌ای + جراحی شِما + کوکی شِما", () => {
    expect(DOCTOR).toContain("writable_schema");
    expect(DOCTOR).toContain("PRAGMA schema_version = ");
    expect(DOCTOR).toContain("copy_range");
    expect(DOCTOR).toContain("reconnect()");
  });

  test("۱-۲ هلر موجود است — تخلیهٔ freelist با زهرباگ + بازسازی جدول پرچم‌خورده + VACUUM", () => {
    expect(HEALER).toContain("zeroblob");
    expect(HEALER).toContain("flagged_tables");
    expect(HEALER).toContain("VACUUM");
  });

  test("۱-۳ گزارش درمان: پنجرهٔ خرابی پیش از درمان و اسکن پاک پس از درمان", () => {
    expect(REPAIR_REPORT).not.toBeNull();
    const before = JSON.stringify(REPAIR_REPORT!.before ?? {});
    expect(before).toContain("RequestRecord");
    expect(REPAIR_REPORT!.after).toEqual({});
  });

  test("۱-۴ گزارش هلر: quick_check نهایی «ok» + VACUUM موفق + اسکن پاک", () => {
    expect(HEAL_REPORT).not.toBeNull();
    expect(HEAL_REPORT!.quick_check_after).toEqual(["ok"]);
    expect((HEAL_REPORT!.vacuum as Record<string, unknown>)?.ok).toBe(true);
    expect(HEAL_REPORT!.scan_after).toEqual({});
  });

  test("۱-۵ دیتابیس زنده: صفر رویداد آزمایشی custlog + سلامت شمار جدول‌ها", () => {
    const db = new Database(`${ROOT}/db/custom.db`, { readonly: true });
    try {
      const custlog = (db.query("SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'").get() as { "COUNT(*)": number })["COUNT(*)"];
      expect(custlog).toBe(0);
      const requests = (db.query("SELECT COUNT(*) FROM RequestRecord").get() as { "COUNT(*)": number })["COUNT(*)"];
      expect(requests).toBeGreaterThan(20000);
      // ردیف مسموم اصلی (سه سلول غیر-UTF-8) دیگر وجود ندارد
      const poisoned = (db.query("SELECT COUNT(*) FROM RequestRecord WHERE id='64a004761d9f3bbfe79792b6'").get() as { "COUNT(*)": number })["COUNT(*)"];
      expect(poisoned).toBe(0);
    } finally {
      db.close();
    }
  });

  test("۱-۶ اسکریپت بازتولید فراخوانی شکست‌خورده (عین زنجیرهٔ بینش ایجنت)", () => {
    expect(VERIFY).toContain("listArmCatalog({}, 2000)");
    expect(VERIFY).toContain("db.requestRecord.findMany");
  });

  test("۱-۷ پشتیبان پیش از جراحی موجود است (قانون ایمنی)", () => {
    const out = execSync("ls -1 /home/z/my-project/backups/ | grep dir-cust-list-002 || true").toString().trim();
    expect(out.length).toBeGreaterThan(0);
  });
});

/* ═══════════ ثالثاً — فهرست زیبا، کم‌حجم، هوشمند (کاشی مدیریت مشتری) ═══════════ */

describe("DIR-CUST-LIST-002 · ثالثاً — فهرست فشرده و هوشمند ثبت‌های مشتری", () => {
  test("۲-۱ کم‌حجمی — جدول فشرده (نه کارت حجیم) با سرستون چسبنده (قانون فهرست‌ها)", () => {
    expect(TILE_PAGE).toContain("<Table>");
    expect(TILE_PAGE).toContain("data-cust-mgmt-list");
    expect(TILE_PAGE).toContain('<TableHead className="min-w-36">عملیات</TableHead>');
    expect(read("src/components/ui/table.tsx")).toContain("sticky top-0 z-10 bg-card");
  });

  test("۲-۲ یک‌نگاه — ستون عملیات: چیپ شمارشی هر عملیات + شمار کل ردیف", () => {
    expect(TILE_PAGE).toContain("data-cust-mgmt-ops");
    expect(TILE_PAGE).toContain("valueSoftClass(a)");
    expect(TILE_PAGE).toContain("{faNumber(g.tallies[a] ?? 0)}");
    expect(TILE_PAGE).toContain("{faNumber(g.entries.length)} ثبت");
  });

  test("۲-۳ هوشمندی درونی — رادار پیگیری (نقطهٔ رنگی سه‌حالته + فیلتر نیازمند پیگیری)", () => {
    expect(TILE_PAGE).toContain("data-cust-mgmt-radar");
    expect(TILE_PAGE).toContain("FOLLOWUP_HOURS = 72");
    expect(TILE_PAGE).toContain("NEEDS_FOLLOWUP");
    expect(TILE_PAGE).toContain("if (filter === NEEDS_FOLLOWUP)");
    expect(TILE_PAGE).toContain("followUpState(g.hoursAgo)");
  });

  test("۲-۴ هوشمندی درونی — زمان نسبی شمسی هوشمند + لحظهٔ دقیق روی hover + مرتب‌سازی دوگانه", () => {
    expect(TILE_PAGE).toContain("smartRelative");
    expect(TILE_PAGE).toContain("faRelative");
    expect(TILE_PAGE).toContain("title={`لحظهٔ دقیق: ${faDateTime(g.latest.createdAt)}`}");
    expect(TILE_PAGE).toContain("مرتب: آخرین فعالیت");
    expect(TILE_PAGE).toContain("مرتب: بیشترین ثبت");
  });

  test("۲-۵ ثبت همان‌جای ردیف — دیالوگ همان ستون ثبت فهرست درخواست (نوشتن دوبل از خود کاشی)", () => {
    expect(TILE_PAGE).toContain("data-cust-mgmt-add={key}");
    expect(TILE_PAGE).toContain("openLog(g)");
    expect(TILE_PAGE).toContain("CustomerLogDialog");
    expect(TILE_PAGE).toContain("onSaved={applySaved}");
    expect(TILE_PAGE).toContain("totalEntries: prev.stats.totalEntries + 1");
  });

  test("۲-۶ سادگی ظاهری — بدون چارت/موتور تحلیلی؛ جست‌وجو + فیلتر چیپی + حالت خالی", () => {
    expect(TILE_PAGE).toContain('placeholder="جست‌وجو: کددرخواست، کدملک یا نام متقاضی…"');
    for (const heavy of ["buildCustomerManagement", "Chart", "chart.js", "recharts"]) {
      expect(TILE_PAGE).not.toContain(heavy);
    }
    expect(TILE_PAGE).toContain("هنوز ثبتی ثبت نشده است");
    // ردیف بازشو: خط زمانی شمسی + کارت‌های کددرخواست/کدملک همان نیازهای پیشین
    expect(TILE_PAGE).toContain("data-cust-mgmt-timeline");
    expect(TILE_PAGE).toContain("{faDateTime(e.createdAt)}");
    expect(TILE_PAGE).toContain("isoToJalaliString(e.date)");
    expect(TILE_PAGE).toContain("faDigits(e.hour)");
    // DIR-MKT-EXPAND-002 · گام اول — کدهای UUID-پایهٔ دپارتمانی فشرده نمایش می‌یابند (کد کامل در تولتیپ)
    expect(TILE_PAGE).toContain("کددرخواست {isUuidRequestCode(g.info.requestCode) ? compactRequestCode(g.info.requestCode) : faDigits(g.info.requestCode");
    expect(TILE_PAGE).toContain("faAmountFull(g.info.priceFrom");
    expect(TILE_PAGE).toContain("faAmountFull(p.price");
    expect(TILE_PAGE).toContain("در دیتابیس ملکا هنوز موجود نیست — ثبت پذیرفته شد");
  });

  test("۲-۷ بیلد سبک باقی می‌ماند — lazyPage + صفر وابستگی سرور در باندل کلاینت", () => {
    expect(TILE_INDEX).toContain('lazyPage(() => import("./CustomerMgmtPage"))');
    for (const src of [TILE_PAGE, LOG_TYPES]) {
      expect(src).not.toContain('from "@prisma/client"');
      expect(src).not.toContain('from "@/lib/db"');
      expect(src).not.toContain("import { db }");
    }
  });
});

/* ═══════════ ثالثاً (دروازهٔ ثبت) — POST از دو نما ═══════════ */

describe("DIR-CUST-LIST-002 · دروازهٔ ثبت — دسترسی به هر یک از دو کاشی کافی است", () => {
  test("۳-۱ POST: هر دو دروازهٔ دسترسی پرسیده می‌شوند (فهرست درخواست + مدیریت مشتری)", () => {
    const body = LOG_ROUTE.slice(LOG_ROUTE.indexOf("export async function POST"));
    expect(body).toContain('requireTileAccessFor(guard, "arm-requests")');
    expect(body).toContain('requireTileAccessFor(guard, "customer-mgmt")');
    expect(body).toContain("tileA instanceof MelkApiError && tileB instanceof MelkApiError");
  });

  test("۳-۲ GET همچنان فقط دروازهٔ کاشی مدیریت مشتری را می‌پرسد", () => {
    const body = LOG_ROUTE.slice(0, LOG_ROUTE.indexOf("export async function POST"));
    expect(body).toContain('requireTileAccessFor(guard, "customer-mgmt")');
    expect(body).not.toContain('requireTileAccessFor(guard, "arm-requests")');
  });
});
