/**
 * DIR-CUST-LOG-001 — گاردهای ساختاری (گزارش نهایی · تکمیل پروسه)
 * ------------------------------------------------------------------
 * گام اول: چهار فهرست بدون ستون توضیحات (راستی‌آزمایی پابرجایی).
 * گام دوم-اولاً: ستون «ثبت» فهرست درخواست — سه گزینهٔ پیش‌فرض (پیشنهاد/مذاکره/
 *   بازدید) + تاریخ/ساعت شمسی + توضیحات + ورودی کدملک + دکمهٔ ثبت + چسبندگی
 *   چهارجهته (sticky) + «نوشتن دوبل» (ستون ثبت فهرست + کاشی مدیریت مشتری).
 * گام دوم-ثانیاً: کاشی هوشمند مدیریت مشتری — خط زمانی شمسی + دو کارت اطلاعاتی +
 *   اجباراً ساده.
 * اصلاح اولاً (گزارش نهایی): کدملک آزاد — هر کدی پذیرفته می‌شود حتی اگر فعلاً
 *   در دیتابیس ملکا نباشد (مثل ۵۹۹۵۶)؛ صفر اعتبارسنجی دیتابیسی در مسیر ثبت.
 * اصلاح ثانیاً: دسترسی سریع هشت‌تایی — فایل‌یابی · آگهی · درخواست · مدیریت مشتری ·
 *   معاملات · کارشناسان · تطبیق · تنظیمات (حذف تغییرات) + فونت ریز بدون تداخل.
 * اصلاح ثالثاً: بیلد فوق‌پیشرفته — بارگذاری تنبل کاشی تازه + صفر وابستگی سرور
 *   در باندل کلاینت.
 * اجرا: bun test tests/dir-cust-log-001.test.ts
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(`${ROOT}/${p}`, "utf8");

const REQ_PAGE = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
const LST_PAGE = read("src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx");
const REQ_DIALOG = read("src/core/tiles/tiles/arm-request/CustomerLogDialog.tsx");
const CATALOG_ROUTE = read("src/app/api/crm/arm-catalog/requests/route.ts");
const LOG_TYPES = read("src/lib/request/customer-log-types.ts");
const LOG_STORE = read("src/lib/request/customer-log.ts");
const LOG_ROUTE = read("src/app/api/customer-log/route.ts");
const NAV = read("src/components/app/BottomNav.tsx");
const TILE_INDEX = read("src/core/tiles/tiles/customer-mgmt/index.ts");
const TILE_PAGE = read("src/core/tiles/tiles/customer-mgmt/CustomerMgmtPage.tsx");
const BOOTSTRAP = read("src/core/tiles/bootstrap.ts");
const CSS = read("src/app/globals.css");
const ACCESS = read("src/lib/access/personnel-access.ts");

const CLIENTS = [REQ_DIALOG, TILE_PAGE, NAV, LOG_TYPES];
const FOUR_LISTS = [
  "src/core/tiles/tiles/arm-listing/ArmListingsPage.tsx",
  "src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx",
  "src/core/tiles/tiles/transactions-contracts/TransactionsTab.tsx",
  "src/core/tiles/tiles/experts/ExpertsPage.tsx",
];

/* ═══════════ گام اول — چهار فهرست بدون ستون توضیحات ═══════════ */

describe("DIR-CUST-LOG-001 · گام اول — پابرجایی حذف ستون توضیحات چهار فهرست", () => {
  test("۱-۱ هیچ‌یک از چهار فهرست ستون «توضیحات» ندارد", () => {
    for (const p of FOUR_LISTS) {
      const src = read(p);
      expect(src.includes("توضیحات")).toBe(false);
    }
  });
});

/* ═══════════ گام دوم-اولاً — ستون ثبت فهرست درخواست ═══════════ */

describe("DIR-CUST-LOG-001 · گام دوم-اولاً — ستون «ثبت» فهرست درخواست", () => {
  test("۲-۱ [DIR-CUST-LOG-002] سرستون «ثبت» = ستون عادی مابین «قیمت» و «مناطق» · «اطلاعات» آخرین ستون", () => {
    const priceHead = REQ_PAGE.indexOf('<TableHead className="min-w-40">{"قیمت"}</TableHead>');
    const sabtHead = REQ_PAGE.indexOf('<TableHead className="min-w-36">ثبت</TableHead>');
    const areaHead = REQ_PAGE.indexOf('<TableHead className="min-w-36">مناطق</TableHead>');
    const infoHead = REQ_PAGE.indexOf('<TableHead className="w-24">اطلاعات</TableHead>');
    expect(priceHead).toBeGreaterThan(-1);
    expect(sabtHead).toBeGreaterThan(priceHead);
    expect(areaHead).toBeGreaterThan(sabtHead);
    expect(infoHead).toBeGreaterThan(areaHead);
    // عادی بودن: هیچ کلاس/اتریبیوت چسبندگی روی سرستون نیست
    expect(REQ_PAGE.includes("custlog-sticky-col")).toBe(false);
    expect(REQ_PAGE.includes("data-cust-log-head")).toBe(false);
  });

  test("۲-۲ سه گزینهٔ پیش‌فرض به ترتیب مالک + پیش‌فرض = پیشنهاد", () => {
    expect(LOG_TYPES).toContain('export const CUST_LOG_ACTIONS = ["پیشنهاد", "مذاکره", "بازدید"] as const;');
    expect(LOG_TYPES).toContain('export const CUST_LOG_DEFAULT_ACTION: CustLogAction = "پیشنهاد";');
  });

  test("۲-۳ دیالوگ ثبت: چیپ سه‌گانه + انتخاب‌گر تاریخ جلالی + ساعت + کدملک + توضیحات + دکمهٔ ثبت", () => {
    expect(REQ_DIALOG).toContain("JalaliDatePicker");
    expect(REQ_DIALOG).toContain("ثبت");
    expect(REQ_DIALOG).toContain("کدملک");
    expect(REQ_DIALOG).toContain("(اختیاری) توضیحات");
    expect(REQ_DIALOG).toContain("api<{ ok: boolean; entry: CustLogEntry; message: string }>(\"/api/customer-log\"");
    expect(REQ_DIALOG).toContain("tehranParts"); // خودپرشدن ساعت/تاریخ از اکنون تهران
  });

  test("۲-۴ سلول ثبت ردیف: آخرین ثبت (نوع + شمسی + کدملک) + شمار + دکمهٔ ثبت", () => {
    expect(REQ_PAGE).toContain("data-cust-log-cell={r.id}");
    expect(REQ_PAGE).toContain("isoToJalaliString(r.custLogLatest.date ?? r.custLogLatest.createdAt)");
    expect(REQ_PAGE).toContain("{faNumber(r.custLogCount ?? 0)} ثبت");
    expect(REQ_PAGE).toContain("setLogTarget({ row: r }); setLogOpen(true);");
  });

  test("۲-۵ [DIR-CUST-LOG-002] غیرچسبنده — کلاس‌های sticky بازنشسته؛ فقط thead عمودی از قانون جدول", () => {
    // بلاک‌های CSS حذف شده‌اند (فقط ذکر تاریخی در کامنت بازنشستگی)
    expect(CSS).not.toMatch(/\.custlog-sticky-col\s*\{/);
    expect(CSS).not.toMatch(/\.pn045-sticky-note\s*\{/);
    // سرستونِ جدول خودش sticky عمودی است (قانون فهرست‌ها) — پابرجا
    expect(read("src/components/ui/table.tsx")).toContain("sticky top-0 z-10 bg-card");
    // صفحه‌های فهرست هیچ کلاس چسبندهٔ ستونی ندارند
    expect(REQ_PAGE.includes("custlog-sticky-col")).toBe(false);
    expect(LST_PAGE.includes("pn045-sticky-note")).toBe(false);
  });

  test("۲-۶ ردیف فهرست تجمع ثبت را می‌گیرد (custLogCount/custLogLatest از روت کاتالوگ)", () => {
    expect(REQ_PAGE).toContain("custLogCount?: number;");
    expect(REQ_PAGE).toContain("custLogLatest?:");
    expect(CATALOG_ROUTE).toContain("customerLogRowAggregates");
    expect(CATALOG_ROUTE).toContain("custLogCount: agg.count, custLogLatest: agg.latest");
  });

  test("۲-۷ «نوشتن دوبل» — یک ذخیره، دو نما: نمای اول = ردیف فهرست همان‌جا؛ نمای دوم = کاشی از همان منبع", () => {
    expect(REQ_PAGE).toContain("applyCustLogSaved");
    expect(REQ_PAGE).toContain("custLogCount: (r.custLogCount ?? 0) + 1");
    expect(TILE_PAGE).toContain('api<CustomerLogResponse>("/api/customer-log")');
    expect(LOG_STORE).toContain("RequestEventRecord");
    expect(LOG_STORE).toContain('CUST_LOG_PREFIX');
  });
});

/* ═══════════ اصلاح اولاً — کدملک آزاد (مثل ۵۹۹۵۶ بدون رکورد دیتابیسی) ═══════════ */

describe("DIR-CUST-LOG-001 · اصلاح اولاً — پذیرش تمامی کدملک‌ها بدون اعتبارسنجی دیتابیسی", () => {
  test("۳-۱ روت ثبت هیچ‌گاه propertyRecord را برای پذیرش/رد کدملک نمی‌پرسد", () => {
    const body = LOG_ROUTE.slice(LOG_ROUTE.indexOf("export async function POST"));
    expect(body).not.toContain("propertyRecord");
    expect(body).not.toContain("findFirst");
    // تنها رکوردِ درخواست (بدنهٔ ستون) اعتبارسنجی می‌شود — نه کدملک
    // (P2-03: پرس‌وجوی وجود از لایهٔ ذخیره — مرز مخزن؛ کدملک همچنان آزاد)
    expect(body).toContain("customerLogRequestExists(requestId)");
  });

  test("۳-۲ ماژول ذخیره نیز مسیر ثبت را بدون جست‌وجوی ملک نگه می‌دارد (جست‌وجوی ملک فقط در خواندنِ کاشی است)", () => {
    const from = LOG_STORE.indexOf("export async function createCustomerLogEntry");
    const to = LOG_STORE.indexOf("/** کارت‌های اطلاعاتی درخواست");
    const createFn = LOG_STORE.slice(from, to);
    expect(createFn).not.toContain("propertyRecord");
  });

  test("۳-۳ کدملک در روت: فقط سقف طول — نه چک موجودیت؛ پیام صریح پذیرش همهٔ کدها", () => {
    expect(LOG_ROUTE).toContain("هر کدملکی پذیرفته می‌شود");
    expect(LOG_ROUTE).toContain("بدون هیچ اعتبارسنجی دیتابیسی");
  });

  test("۳-۴ دیالوگ: راهنمای صریح (کدهای هنوز-بروزرسانی-نشده پذیرفته می‌شوند) + ورود ارقام آزاد", () => {
    expect(REQ_DIALOG).toContain("هر کدملکی پذیرفته می‌شود — حتی اگر فعلاً در دیتابیس ملکا بروزرسانی نشده باشد");
    expect(REQ_DIALOG).toContain("replace(/\\D/g, \"\")");
  });

  test("۳-۵ کاشی مدیریت مشتری: کدملکِ بدون رکورد به‌صورت صادقانه نمایش می‌شود — نه حذف، نه رد", () => {
    expect(LOG_STORE).toContain("found: false");
    expect(TILE_PAGE).toContain("در دیتابیس ملکا هنوز موجود نیست — ثبت پذیرفته شد");
  });
});

/* ═══════════ گام دوم-ثانیاً — کاشی هوشمند مدیریت مشتری ═══════════ */

describe("DIR-CUST-LOG-001 · گام دوم-ثانیاً — کاشی هوشمند مدیریت مشتری", () => {
  test("۴-۱ کاشی ثبت و صادر شده (bootstrap) و در رجیستری با شناسهٔ پایدار", () => {
    expect(TILE_INDEX).toContain('id: "customer-mgmt"');
    expect(TILE_INDEX).toContain("tileRegistry.register(customerMgmtTile)");
    expect(BOOTSTRAP).toContain('import "@/core/tiles/tiles/customer-mgmt";');
    expect(BOOTSTRAP).toContain('export { customerMgmtTile }');
  });

  test("۴-۲ خط زمانی رخداد با لحظهٔ دقیق شمسی (faDateTime روی createdAt ثبت)", () => {
    expect(TILE_PAGE).toContain("data-cust-mgmt-timeline");
    expect(TILE_PAGE).toContain("{faDateTime(e.createdAt)}");
    expect(TILE_PAGE).toContain("isoToJalaliString(e.date)");
    expect(TILE_PAGE).toContain("faDigits(e.hour)");
  });

  test("۴-۳ دو کارت اطلاعاتی — کددرخواست (متقاضی+موبایل+قیمت از فهرست درخواست) و کدملک (مالک+موبایل+قیمت از فهرست آگهی)", () => {
    expect(TILE_PAGE).toContain("data-cust-mgmt-request-card");
    expect(TILE_PAGE).toContain("data-cust-mgmt-property-card");
    // DIR-MKT-EXPAND-002 · گام اول — کدهای UUID-پایهٔ دپارتمانی فشرده نمایش می‌یابند (کد کامل در تولتیپ)
    expect(TILE_PAGE).toContain("کددرخواست {isUuidRequestCode(g.info.requestCode) ? compactRequestCode(g.info.requestCode) : faDigits(g.info.requestCode");
    expect(TILE_PAGE).toContain("faAmountFull(g.info.priceFrom");
    expect(TILE_PAGE).toContain("faAmountFull(p.price");
  });

  test("۴-۴ اجباراً ساده — بدون چارت/موتور تحلیلی؛ تنها جست‌وجو + کارت‌ها + خط زمانی", () => {
    expect(TILE_PAGE).toContain('placeholder="جست‌وجو: کددرخواست، کدملک یا نام متقاضی…"');
    for (const heavy of ["buildCustomerManagement", "Chart", "chart.js", "recharts"]) {
      expect(TILE_PAGE).not.toContain(heavy);
    }
    // سادگی ساختاری — DIR-CUST-LIST-002: بازطراحی فهرست فشرده (جدول + ردیف بازشو +
    // دیالوگ ثبت همان‌جا)؛ سقف نوسازی‌شده با همان روحیهٔ سادگی
    expect(TILE_PAGE.split("\n").length).toBeLessThan(560);
  });

  test("۴-۵ روت GET /api/customer-log: ورودی‌ها + دو کارت اطلاعاتی + آمار کوچک — با دروازهٔ دسترسی کاشی", () => {
    expect(LOG_ROUTE).toContain('requireTileAccessFor(guard, "customer-mgmt")');
    expect(LOG_ROUTE).toContain("listCustomerLogEntries()");
    expect(LOG_ROUTE).toContain("customerLogPropertyInfos");
    expect(LOG_ROUTE).toContain("customerLogRequestInfos");
  });
});

/* ═══════════ اصلاح ثانیاً — دسترسی سریع هشت‌تایی ═══════════ */

describe("DIR-CUST-LOG-001 · اصلاح ثانیاً — نوار دسترسی سریع (فونت ریز، بدون تداخل)", () => {
  test("۵-۱ دقیقاً هفت آیتم به ترتیب الزامی مالک (DIR-TILES-DELETE-001: تطبیق حذف شد)", () => {
    const expected = [
      { id: "file-finder", label: "فایل‌یابی" },
      { id: "arm-listings", label: "آگهی" },
      { id: "arm-requests", label: "درخواست" },
      { id: "customer-mgmt", label: "مدیریت مشتری" },
      { id: "transactions-contracts", label: "معاملات" },
      { id: "experts", label: "کارشناسان" },
      { id: "settings", label: "تنظیمات" },
    ];
    const block = NAV.slice(NAV.indexOf("const ITEMS"), NAV.indexOf("export function BottomNav"));
    const ids = [...block.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
    const labels = [...block.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(expected.map((e) => e.id));
    expect(labels).toEqual(expected.map((e) => e.label));
  });

  test("۵-۲ کاشی «تغییرات» و «تطبیق» از نوار حذف شد", () => {
    const block = NAV.slice(NAV.indexOf("const ITEMS"), NAV.indexOf("export function BottomNav"));
    const ids = [...block.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
    const labels = [...block.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
    expect(ids).not.toContain("changes");
    expect(labels).not.toContain("تغییرات");
    // DIR-TILES-DELETE-001 — تطبیق (دستور مالک «تغییرات در کاشی‌ها/گام اول")
    expect(ids).not.toContain("smart-matching");
    expect(labels).not.toContain("تطبیق");
  });

  test("۵-۳ فونت ریز و بدون تداخل — ۸.۵px + چرخش دوخطی مجاز (بدون whitespace-nowrap سرکوب‌کننده)", () => {
    expect(NAV).toContain("text-[8.5px]");
    expect(NAV).toContain("size-3.5");
    // برچسب‌ها درون سلول خود می‌مانند: break-words + بدون nowrap
    const labelSpan = NAV.slice(NAV.indexOf('<span className="text-[8.5px]'));
    expect(labelSpan).toContain("break-words");
    expect(labelSpan).not.toContain("whitespace-nowrap");
  });

  test("۵-۴ دسترسی کاشی «مدیریت مشتری» برای کدپرسنلی‌ها قابل مدیریت است (چهارم، پس از درخواست)", () => {
    const idxReq = ACCESS.indexOf('{ id: "arm-requests", title: "درخواست" }');
    const idxCust = ACCESS.indexOf('{ id: "customer-mgmt", title: "مدیریت مشتری" }');
    const idxTx = ACCESS.indexOf('{ id: "transactions-contracts", title: "معاملات" }');
    expect(idxCust).toBeGreaterThan(idxReq);
    expect(idxCust).toBeLessThan(idxTx);
  });
});

/* ═══════════ اصلاح ثالثاً — بیلد فوق‌پیشرفته ═══════════ */

describe("DIR-CUST-LOG-001 · اصلاح ثالثاً — عملکرد بیلد", () => {
  test("۶-۱ کاشی تازه با بارگذاری تنبل (lazyPage) — سبک‌ترین چانک اولیه", () => {
    expect(TILE_INDEX).toContain('lazyPage(() => import("./CustomerMgmtPage"))');
  });

  test("۶-۲ صفر وابستگی سرور در باندل کلاینت — Prisma/db هرگز به کلاینت نمی‌رسد", () => {
    for (const src of CLIENTS) {
      // فقط importهای واقعی — نه ذکر در کامنت/متن
      expect(src).not.toContain('from "@prisma/client"');
      expect(src).not.toContain('from "@/lib/db"');
      expect(src).not.toContain('import { db }');
    }
    // ماژول انواعِ مشترک، خالص است (الگوی customer-lifecycle)
    expect(LOG_TYPES).not.toContain('from "@prisma/client"');
    expect(LOG_TYPES).not.toContain('from "@/lib/db"');
  });

  test("۶-۳ فهرست درخواست سنگین نمی‌شود — تجمع ثبت‌ها کم‌هزینه (یک پرس‌وجوی startsWith، بدون join سنگین)", () => {
    expect(LOG_STORE).toContain('eventTypeId: { startsWith: CUST_LOG_PREFIX }');
    expect(CATALOG_ROUTE.indexOf("customerLogRowAggregates")).toBeGreaterThan(-1);
  });

  test("۶-۴ ثبت فوری و محلی — صفر فراخوانی ARM/رله در مسیر ثبت (پاسخ آنی)", () => {
    const body = LOG_ROUTE.slice(LOG_ROUTE.indexOf("export async function POST"));
    expect(body).not.toContain("armCall");
    expect(body).not.toContain("syncEventToArm");
    expect(body).not.toContain("execWithArmToken");
  });
});
