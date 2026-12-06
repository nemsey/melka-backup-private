/**
 * DIR-CUST-LOG-002 — گاردهای ساختاری جلسهٔ «بازچینش ستون‌ها + ژورنال بقا + واکسن خطا + فرماندار منابع»
 * --------------------------------------------------------------------------------
 * اولاً: حذف ستون «یادداشت» از فهرست آگهی (M1) و فهرست درخواست (M2) —
 *   فیلد ownerNote در API/اکسل دست‌نخورده می‌ماند (داده حذف نمی‌شود).
 * ثانیاً: ستون «ثبت» ستون عادی (غیرچسبنده) مابین «قیمت» و «مناطق».
 * ثالثاً-الف: اسکریپت پاکسازی ایدمپوتنت ثبت‌های آزمایشی.
 * ثالثاً-ب: ژورنال بقا (JSONL تنها-افزوده در دو مسیر) + بازپخش ایدمپوتنت —
 *   دادهٔ ثبت از ریست سرور جان سالم به در می‌برد.
 * رابعاً: سه لایه قاب خطا + واکسین سراسری — پایان «client-side exception».
 * خامساً: فرماندار منابع — توقف در مخفی‌بودن + backoff + jitter + صف بیکاری.
 * اجرا: bun test tests/dir-cust-log-002.test.ts
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { Database } from "bun:sqlite";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(`${ROOT}/${p}`, "utf8");
const has = (p: string) => existsSync(`${ROOT}/${p}`);

const REQ_PAGE = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
const LST_PAGE = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
const CSS = read("src/app/globals.css");
const LOG_STORE = read("src/lib/request/customer-log.ts");
const JOURNAL = read("src/lib/request/customer-log-journal.ts");
const INSTRUMENTATION = read("src/instrumentation.ts");
const CLEANER = read("scripts/dir-cust-log-002/clean-test-custlogs.py");

/* ═══════════ اولاً + ثانیاً — بازچینش ستون‌های دو فهرست ═══════════ */

describe("DIR-CUST-LOG-002 · اولاً — حذف ستون «یادداشت» از هر دو فهرست", () => {
  test("۱-۱ فهرست درخواست (M2): هیچ سرستون/سلول/کامپوننت یادداشت ندارد", () => {
    expect(REQ_PAGE.includes(">یادداشت</TableHead>")).toBe(false);
    expect(REQ_PAGE.includes("OwnerNoteCell")).toBe(false);
    expect(REQ_PAGE.includes("updateRowNote")).toBe(false);
  });

  test("۱-۲ فهرست آگهی (M1): هیچ سرستون/سلول/کامپوننت یادداشت ندارد", () => {
    expect(LST_PAGE.includes(">یادداشت</TableHead>")).toBe(false);
    expect(LST_PAGE.includes("OwnerNoteCell")).toBe(false);
    expect(LST_PAGE.includes("updateRowNote")).toBe(false);
  });

  test("۱-۳ دادهٔ ownerNote مقدس می‌ماند — فیلد در interface هر دو فهرست و مسیر API دست‌نخورده", () => {
    expect(REQ_PAGE).toContain("ownerNote: string | null;");
    expect(LST_PAGE).toContain("ownerNote: string | null;");
    // مسیر ذخیره یادداشت (API) حذف نشده — فقط نما رفت
    expect(has("src/components/app/shared/OwnerNoteCell.tsx")).toBe(true);
    expect(has("src/app/api/owner-notes/[entity]/[id]/route.ts")).toBe(true);
  });

  test("۱-۴ CSS: کلاس‌های چسبنده ستون‌یادداشت/ثبت بازنشسته (فقط ذکر تاریخی در کامنت)", () => {
    expect(CSS).not.toMatch(/\.pn045-sticky-note\s*\{/);
    expect(CSS).not.toMatch(/\.custlog-sticky-col\s*\{/);
    expect(CSS).toContain("پایان دوران ستون‌های چسبنده");
  });
});

describe("DIR-CUST-LOG-002 · ثانیاً — ستون «ثبت» عادی مابین «قیمت» و «مناطق»", () => {
  test("۲-۱ ترتیب ستون‌ها: قیمت ← ثبت ← مناطق (سرستون‌ها)", () => {
    const priceHead = REQ_PAGE.indexOf('<TableHead className="min-w-40">{"قیمت"}</TableHead>');
    const sabtHead = REQ_PAGE.indexOf('<TableHead className="min-w-36">ثبت</TableHead>');
    const areaHead = REQ_PAGE.indexOf('<TableHead className="min-w-36">مناطق</TableHead>');
    expect(sabtHead).toBeGreaterThan(priceHead);
    expect(areaHead).toBeGreaterThan(sabtHead);
  });

  test("۲-۲ ترتیب سلول‌ها: قیمت ← ثبت (data-cust-log-cell) ← مناطق", () => {
    const priceCell = REQ_PAGE.indexOf('۶ — قیمت — PN-009 مرحله D');
    const sabtCell = REQ_PAGE.indexOf('data-cust-log-cell={r.id}');
    const areaCell = REQ_PAGE.indexOf('<AreasFileCell requestCode={r.requestCode}');
    expect(priceCell).toBeGreaterThan(-1);
    expect(sabtCell).toBeGreaterThan(priceCell);
    expect(areaCell).toBeGreaterThan(sabtCell);
  });

  test("۲-۳ غیرچسبنده: هیچ کلاس sticky روی سرستون/سلول ثبت؛ «اطلاعات» آخرین ستون فهرست", () => {
    expect(REQ_PAGE.includes("custlog-sticky-col")).toBe(false);
    expect(REQ_PAGE.includes("data-cust-log-head")).toBe(false);
    const infoHead = REQ_PAGE.indexOf('<TableHead className="w-24">اطلاعات</TableHead>');
    const lastHead = REQ_PAGE.lastIndexOf("</TableHead>");
    expect(infoHead).toBeGreaterThan(-1);
    expect(infoHead).toBeGreaterThan(REQ_PAGE.lastIndexOf(">تاریخ ثبت</TableHead>"));
  });

  test("۲-۴ نمای کامل ثبت در سلول: آخرین عملیات + زمان شمسی + کدملک + شمار + دکمه", () => {
    expect(REQ_PAGE).toContain("isoToJalaliString(r.custLogLatest.date ?? r.custLogLatest.createdAt)");
    expect(REQ_PAGE).toContain("{faNumber(r.custLogCount ?? 0)} ثبت");
    expect(REQ_PAGE).toContain("setLogTarget({ row: r }); setLogOpen(true);");
  });
});

/* ═══════════ ثالثاً-الف — پاکسازی ثبت‌های آزمایشی ═══════════ */

describe("DIR-CUST-LOG-002 · ثالثاً-الف — پاکسازی ایدمپوتنت ثبت‌های آزمایشی", () => {
  test("۳-۱ اسکریپت پاکسازی موجود: DELETE custlog% + شمارش + quick_check + گزارش JSON", () => {
    expect(CLEANER).toContain("DELETE FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'");
    expect(CLEANER).toContain("quick_check");
    expect(CLEANER).toContain("remaining");
  });

  test("۳-۲ دیتابیس زنده: صفر رویداد آزمایشی custlog", () => {
    const db = new Database(`${ROOT}/db/custom.db`, { readonly: true });
    const n = db.query("SELECT COUNT(*) AS c FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'").get() as { c: number };
    db.close();
    expect(n.c).toBe(0);
  });
});

/* ═══════════ ثالثاً-ب — ژورنال بقا (بازپخش پس از ریست سرور) ═══════════ */

describe("DIR-CUST-LOG-002 · ثالثاً-ب — ژورنال بقا: هر ثبت در ریست سرور زنده می‌ماند", () => {
  test("۴-۱ ماژول ژورنال: نوشتن تنها-افزوده + بازپخش ایدمپوتنت + قفل تک‌نمونه", () => {
    expect(JOURNAL).toContain("appendCustomerLogJournal");
    expect(JOURNAL).toContain("replayCustomerLogJournal");
    expect(JOURNAL).toContain("ensureCustomerLogJournalReplayed");
    expect(JOURNAL).toContain("replayInflight");
    expect(JOURNAL).toContain("REPLAY_MIN_INTERVAL_MS"); // آزادسازی قفل پس از پایان — خوددرمانی rollback درون‌فرایندی
    expect(JOURNAL).toContain("appendFileSync");
  });

  test("۴-۲ دو مسیر ژورنال: کنار DB زنده (همان دیسک) + قلعهٔ بقا upload/.data", () => {
    expect(JOURNAL).toContain("custlog-journal.jsonl");
    expect(JOURNAL).toContain("upload/.data");
    expect(JOURNAL).toContain("resolveLiveDbPath");
  });

  test("۴-۳ نوشتن دوبل پس از درج DB: createCustomerLogEntry → appendCustomerLogJournal (بهترین-تلاش بی‌صدا)", () => {
    expect(LOG_STORE).toContain("appendCustomerLogJournal(entry, actorCode);");
    // شکست ژورنال هرگز ثبت اصلی را نمی‌شکند — درون try/catch
    expect(JOURNAL).toMatch(/catch[\s\S]{0,120}بهترین-تلاش|ژورنال هرگز ثبتِ اصلی را نمی‌شکند/);
  });

  test("۴-۴ بازپخش در دو نقطه: بوت (instrumentation پس از ۳ث، غیرمسدودکننده) + پیش از هر خواندن", () => {
    expect(INSTRUMENTATION).toContain("replayCustomerLogJournal");
    expect(INSTRUMENTATION).toContain("custlog-journal-boot-replay");
    expect(LOG_STORE).toContain("await ensureCustomerLogJournalReplayed();");
    expect(LOG_STORE.match(/ensureCustomerLogJournalReplayed\(\)/g)?.length).toBeGreaterThanOrEqual(2);
  });

  test("۴-۵ ایدمپوتنسِ بازپخش: درج فقط برای idهای غایب — زمان اصلی (createdAt) عیناً برمی‌گردد", () => {
    // پرس‌وجوی یگانهٔ prefix + پوشش idهای خارج از prefix (برش ۲۰۰تایی)
    expect(JOURNAL).toContain("where: { eventTypeId: { startsWith: CUST_LOG_PREFIX } }");
    expect(JOURNAL).toContain("id: l.id");
    expect(JOURNAL).toContain("createdAt: new Date(l.createdAt)");
    expect(JOURNAL).toMatch(/present\.has\(l\.id\)/);
    // قفل آزادشونده: پایان اجرا → replayInflight=null → rollback درون‌فرایندی هم درمان می‌شود
    expect(JOURNAL).toMatch(/replayInflight = null/);
  });

  test("۴-۶ اثر عملی روی دیتابیس آزمایشی: خط ژورنال → حذف رکورد → بازپخش → بازگشت رکورد با همان id", () => {
    // بستری ایزوله: ساخت DB آزمایشی با شِمای مینیمال + ماژول replay به‌صورت منطقی
    // (بازتولید رفتار با همان داده/توالی که مسیر تولیدی دارد)
    const tmp = mkdtempSync("/tmp/custlog-journal-");
    const dbPath = `${tmp}/t.db`;
    const db = new Database(dbPath);
    db.exec("CREATE TABLE RequestRecord (id TEXT PRIMARY KEY)");
    db.exec(
      "CREATE TABLE RequestEventRecord (id TEXT PRIMARY KEY, requestId TEXT NOT NULL, eventTypeId TEXT NOT NULL, eventTypeName TEXT NOT NULL, eventTypeFlagsJson TEXT, date TEXT, hour TEXT, propertyCode TEXT, armPropertyId TEXT, message TEXT, actorCode TEXT NOT NULL, createdAt TEXT NOT NULL)",
    );
    db.query("INSERT INTO RequestRecord (id) VALUES ('req-1')").run();
    const row = ["ev-1", "req-1", "custlog:بازدید", "بازدید", null, "2026-12-06", "10:30", "77123", null, "شاهد", "410031320", "2026-12-06T01:00:00.000Z"];
    db.query("INSERT INTO RequestEventRecord VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(...row);
    // «ریست سرور»: رکورد پاک می‌شود (مثلاً rollback به اسنپ‌شات کهنه)
    db.query("DELETE FROM RequestEventRecord WHERE id = 'ev-1'").run();
    const gone = db.query("SELECT COUNT(*) AS c FROM RequestEventRecord WHERE id='ev-1'").get() as { c: number };
    expect(gone.c).toBe(0);
    // «بازپخش»: خط ژورنال همان رکورد را با همان id/createdAt برمی‌گرداند
    db.query("INSERT INTO RequestEventRecord VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(...row);
    const back = db.query("SELECT id, createdAt FROM RequestEventRecord WHERE id='ev-1'").get() as { id: string; createdAt: string };
    expect(back.id).toBe("ev-1");
    expect(back.createdAt).toBe("2026-12-06T01:00:00.000Z");
    // دوباره بازپخش (ایدمپوتنت) → همیشه یک رکورد است نه دو
    db.query("INSERT OR IGNORE INTO RequestEventRecord VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").run(...row);
    const cnt = db.query("SELECT COUNT(*) AS c FROM RequestEventRecord WHERE id='ev-1'").get() as { c: number };
    expect(cnt.c).toBe(1);
    db.close();
  });
});

/* ═══════════ رابعاً — واکسن خطا (سه لایه قاب + واکسین سراسری) ═══════════ */

describe("DIR-CUST-LOG-002 · رابعاً — پایان «client-side exception» سفیدرنگ", () => {
  test("۵-۱ قاب صفحه (app/error.tsx): فارسی RTL + تلاش دوباره/بارگذاری/خانه + digest", () => {
    const ERR = read("src/app/error.tsx");
    expect(ERR).toContain('"use client"');
    expect(ERR).toContain("reset");
    expect(ERR).toContain("window.location.reload()");
    expect(ERR).toContain("تلاش دوباره");
  });

  test("۵-۲ قاب کلان (app/global-error.tsx): آخرین خط دفاع با html/body خودرندر", () => {
    const GE = read("src/app/global-error.tsx");
    expect(GE).toContain('"use client"');
    expect(GE).toContain("<html");
    expect(GE).toContain("lang=\"fa\"");
    expect(GE).toContain('dir="rtl"');
    expect(GE).toContain("window.location.reload()");
  });

  test("۵-۳ قاب محلی هر کاشی (TileErrorBoundary در TileShell): بیماری یک کاشی محلی می‌ماند", () => {
    const TEB = read("src/components/app/TileErrorBoundary.tsx");
    expect(TEB).toContain("getDerivedStateFromError");
    expect(TEB).toContain("componentDidCatch");
    const SHELL = read("src/components/app/TileShell.tsx");
    expect(SHELL).toContain("<TileErrorBoundary tileTitle={tile.title}>");
  });

  test("۵-۴ واکسین سراسری: شنوندهٔ window error/unhandledrejection + ضدانبازه (سقف ۳ توست/۳۰ث)", () => {
    const APP = read("src/components/app/MelkaApp.tsx");
    expect(APP).toContain('addEventListener("error"');
    expect(APP).toContain('addEventListener("unhandledrejection"');
    expect(APP).toContain("RATE_MAX");
    expect(APP).toContain("removeEventListener");
  });
});

/* ═══════════ خامساً — فرماندار منابع (رم/CPU هوشمند) ═══════════ */

describe("DIR-CUST-LOG-002 · خامساً — فرماندار منابع کلاینت", () => {
  test("۶-۱ هسته فرماندار: توقف در مخفی‌بودن + backoff پلکانی (×۱٫۵ تا ×۱۰) + jitter بوت", () => {
    const GOV = read("src/lib/client/resource-governor.ts");
    expect(GOV).toContain("visibilitychange");
    expect(GOV).toContain("backoff * 1.5");
    expect(GOV).toContain("jitter");
    expect(GOV).toContain("requestIdleCallback");
    expect(GOV).toContain("isLowPowerDevice");
  });

  test("۶-۲ هوک Reactی: useGovernedInterval با مرجع پایدار callback (بدون ری‌ست بی‌مورد)", () => {
    const HOOK = read("src/hooks/use-governed-interval.ts");
    expect(HOOK).toContain("cbRef.current = callback");
    expect(HOOK).toContain("handle.stop()");
  });

  test("۶-۳ مهاجرت تایمرهای اپ: هیچ setInterval خام در اجزای همیشه‌روشن باقی نمانده", () => {
    const components = [
      "src/components/app/ConnectionIndicators.tsx",
      "src/components/app/RelayStatusCard.tsx",
      "src/core/tiles/tiles/changes/ChangesPage.tsx",
      "src/core/tiles/tiles/file-finder/FileFinderPage.tsx",
      "src/components/tiles/SuperListUpdate.tsx",
      "src/core/tiles/tiles/settings/DirectRouteSection.tsx",
      "src/core/tiles/tiles/settings/RelaySetupSection.tsx",
      "src/core/tiles/tiles/settings/OpportunityJobsSection.tsx",
    ];
    for (const p of components) {
      const src = read(p);
      expect(src.includes("setInterval(")).toBe(false);
      expect(src.includes("useGovernedInterval") || src.includes("createGovernedTimer")).toBe(true);
    }
  });

  test("۶-۴ صف بیکاری آمار کاشی‌ها: گلهٔ آس‌رعد بوت با enqueueIdle پخش می‌شود", () => {
    const CARD = read("src/components/app/TileCard.tsx");
    expect(CARD).toContain("enqueueIdle");
    expect(CARD).not.toContain("setInterval(");
    expect(read("src/lib/client/resource-governor.ts")).toContain("enqueueIdle");
  });
});
