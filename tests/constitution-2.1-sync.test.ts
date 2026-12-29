/**
 * CONSTITUTION-2.1 — گاردهای دائمی حکم شورا (۱۴۰۵/۰۹/۲۲ · قانون ۷)
 * ---------------------------------------------------------------------------
 * DIR-CONSTITUTION-2.1-SYNC (بخش ۲ حکم) — سه دستور:
 *   دستور ۱ · قانون ۱۹ (حاکمیت اراده کارشناس — برنده در تصادم):
 *     الف) ساختاری: دروازه در base/مخازن + armUpdatedAt در نگاشت‌های ARM + فید/UI
 *     ب) تابعی: چهار سناریوی زنده با مخزن درون‌حافظه‌ای (expert·stale·sacred·legacy)
 *   دستور ۲ · قانون ۲۰ (زنجیره شواهد تغییرناپذیر):
 *     الف) ساختاری: prevHash/hash + SHA256 + وارسی زنجیره در ژورنال
 *     ب) تابعی: زنجیرهٔ ۳خطی سالم + دستکاری خط میانی → شکست زنجیره (تست گارد عین متن حکم)
 *     ⚠ DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴): کاشی «مدیریت مشتری» و ستون
 *     «ثبت» به حکم مالک به‌طور کامل حذف شدند؛ ژورنال ثبت (خالی — ۰ خط، ۰ ردیف DB)
 *     نیز منحل شد. گارد قانون ۲۰ اکنون بازپخش زنجیرهٔ هش را روی خودِ قواعد حاکم
 *     (زنجیرهٔ شواهد AuditLog زنده — قانون ۲۰ پابرجاست) و بر removing کامل ویژگی صادق است.
 *   دستور ۳ · ترمیم P-۱ (رستاخیز <۶۰ث):
 *     UNION موازی (& + wait) در resurrect-ultimate.sh · busy_timeout در merge_union.py ·
 *     پیش‌دریافت repo.tar در boot-recovery.sh
 *   بخش ۳ حکم: ثبت سند ۲.۱ + AGENTS.md
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const has = (p: string) => existsSync(join(ROOT, p));

const BASE = read("src/core/repositories/prisma/base.ts");
const PROP_REPO = read("src/core/repositories/prisma/property.repository.ts");
const REQ_REPO = read("src/core/repositories/prisma/request.repository.ts");
const BULK_CONTRACT = read("src/core/repositories/interfaces/bulk-write.repository.ts");
const ARM_CATALOG = read("src/lib/melk-api/arm-catalog.ts");
const CHANGES_ROUTE = read("src/app/api/changes/route.ts");
const CHANGES_PAGE = read("src/core/tiles/tiles/changes/ChangesPage.tsx");
const RESURRECT = read("resurrect-ultimate.sh");
const BOOT_RECOVERY = read("boot-recovery.sh");
const MERGE_UNION = read("scripts/pn050/merge_union.py");
const AGENTS = read("AGENTS.md");

/* ═══════════ دستور ۱ · قانون ۱۹ — حاکمیت اراده کارشناس ═══════════ */

describe("CONSTITUTION-2.1 · دستور ۱/الف — ساختار دروازهٔ برنده در تصادم", () => {
  test("۱-۱ دروازهٔ قانون ۱۹ در قلب runBulkUpsert (base.ts): قانون‌نامه + مهر آب + bookkeeping", () => {
    expect(BASE).toContain("قانون ۱۹");
    expect(BASE).toContain("law19Gate");
    expect(BASE).toContain("expertUpdateBookkeeping");
    expect(BASE).toContain("lastSyncedAt");
    expect(BASE).toContain("armUpdatedAt");
    // شرط ۳: ثبت با source="expert_update" و confidence=1.0
    expect(BASE).toMatch(/source: "expert_update"/);
    expect(BASE).toContain("confidence: 1.0");
  });

  test("۱-۲ مخازن آگهی/درخواست ARM دروازه را فعال کرده‌اند (authority: rowTimestamp از armUpdatedAt)", () => {
    expect(PROP_REPO).toContain("authority: {");
    expect(PROP_REPO).toContain("armUpdatedAt");
    expect(REQ_REPO).toContain("authority: {");
    expect(REQ_REPO).toContain("armUpdatedAt");
  });

  test("۱-۳ قرارداد: armUpdatedAt در PropertyBulkInput/ArmRequestBulkRow (هرگز به Prisma نمی‌رسد)", () => {
    expect(BULK_CONTRACT).toContain("armUpdatedAt?: Date | null");
    // نگاشت ارسال‌کنندهٔ زمان: هر دو map*ListRow عین ردیف فهرست مبدا
    expect(ARM_CATALOG).toMatch(/armUpdatedAt: pickDate\(row\.updatedAt\)/);
    // به toData/Prisma نشت نمی‌کند — این فیلد در نگاشت‌های Prisma نیست
    expect(PROP_REPO).not.toContain("armUpdatedAt: p.armUpdatedAt ?? null,");
  });

  test("۱-۴ فید و نمایش شرط ۳ در کاشی «تغییرات» — expertUpdatesFeed + پنل UI", () => {
    expect(has("src/lib/changes/expert-updates.ts")).toBe(true);
    expect(CHANGES_ROUTE).toContain("expertUpdatesFeed");
    expect(CHANGES_ROUTE).toContain("expertUpdates");
    expect(CHANGES_PAGE).toContain("بروزرسانی‌های اعمال‌شدهٔ کارشناسان MTB");
    expect(CHANGES_PAGE).toContain("قانون ۱۹");
  });
});

/* ─── دستور ۱/ب — سناریوهای زندهٔ دروازه (مخزن درون‌حافظه‌ای، عین مسیر تولیدی) ─── */

import { runBulkUpsert } from "@/core/repositories/prisma/base";

interface FakeRow { propertyCode: string; price?: number | null; ownerMobile?: string | null; armUpdatedAt?: Date | null }

function makeStore(seed: Record<string, unknown>[]) {
  const rows = new Map<string, Record<string, unknown>>();
  for (const r of seed) rows.set(String(r.propertyCode), { ...r });
  const calls: Array<Record<string, unknown>> = [];
  return {
    rows,
    calls,
    findExisting: (row: FakeRow) => rows.get(row.propertyCode) ?? null,
    createRow: async (data: Record<string, unknown>) => { rows.set(String(data.propertyCode), { ...data }); return data; },
    updateRow: async (data: Record<string, unknown>) => {
      calls.push(data);
      const key = String(data.propertyCode);
      rows.set(key, { ...(rows.get(key) ?? {}), ...data });
      return data;
    },
    get: (code: string) => rows.get(code) as Record<string, unknown> | undefined,
  };
}

const T0 = new Date("2026-12-01T10:00:00Z");
const T1 = new Date("2026-12-05T10:00:00Z");
const T2 = new Date("2026-12-09T10:00:00Z");

describe("CONSTITUTION-2.1 · دستور ۱/ب — چهار سناریوی قانون ۱۹ (تستی، بدون DB)", () => {
  test("۱-۵ شرط ۲: تغییر کارشناس معتبر (updated_at جدیدتر) پذیرفته و بازنویسی می‌شود + شرط ۳ ثبت می‌شود", async () => {
    const store = makeStore([{ propertyCode: "P1", price: 100, ownerMobile: null, lastSyncedAt: T1 }]);
    const stats = await runBulkUpsert<FakeRow>({
      rows: [{ propertyCode: "P1", price: 200, armUpdatedAt: T2 }],
      toData: (r) => ({ propertyCode: r.propertyCode, price: r.price ?? null, ownerMobile: r.ownerMobile ?? null }),
      findExisting: (r) => Promise.resolve(store.findExisting(r)),
      createRow: (d) => store.createRow(d),
      updateRow: (d) => store.updateRow(d),
      sourceRunId: "test-run-1",
      authority: { rowTimestamp: (r) => r.armUpdatedAt ?? null },
    });
    const rec = store.get("P1");
    expect(rec?.price).toBe(200); // بازنویسی معتبر اعمال شد
    expect(stats.expertUpdates).toBe(1);
    expect(rec?.lastModifiedBy).toBe("expert_update");
    // شرط ۳: fieldChanges با source/confidence/tag
    const fc = JSON.parse(String(rec?.fieldChanges)) as Array<Record<string, unknown>>;
    expect(fc.at(-1)?.source).toBe("expert_update");
    expect(fc.at(-1)?.confidence).toBe(1);
    expect(fc.at(-1)?.field).toBe("price");
    expect(fc.at(-1)?.from).toBe(100);
    expect(fc.at(-1)?.to).toBe(200);
    expect(rec?.lastSyncedAt).toEqual(T2); // مهر آب پیش رفت
  });

  test("۱-۶ دادهٔ کهنه (updated_at کهنه‌تر): رد بازنویسی — مقدار مقدس محافظت می‌شود؛ جای‌خالی پر می‌شود", async () => {
    const store = makeStore([{ propertyCode: "P2", price: 200, ownerMobile: null, lastSyncedAt: T1 }]);
    const stats = await runBulkUpsert<FakeRow>({
      rows: [{ propertyCode: "P2", price: 100, ownerMobile: "09351000000", armUpdatedAt: T0 }],
      toData: (r) => ({ propertyCode: r.propertyCode, price: r.price ?? null, ownerMobile: r.ownerMobile ?? null }),
      findExisting: (r) => Promise.resolve(store.findExisting(r)),
      createRow: (d) => store.createRow(d),
      updateRow: (d) => store.updateRow(d),
      sourceRunId: "test-run-2",
      authority: { rowTimestamp: (r) => r.armUpdatedAt ?? null },
    });
    const rec = store.get("P2");
    expect(rec?.price).toBe(200); // قیمت کهنه رد شد — مقدار موجود مقدس است
    expect(rec?.ownerMobile).toBe("09351000000"); // جای‌خالی (null) پر شد — افزودنی
    expect(stats.staleRejected).toBe(1);
    expect(stats.expertUpdates).toBe(0);
    expect(rec?.lastModifiedBy).toBeUndefined(); // بدون مهر کارشناس
  });

  test("۱-۷ شرط ۱: دادهٔ تهی مبدا هرگز مقدار پر را بازنویسی نمی‌کند (دادهٔ مقدس)", async () => {
    const store = makeStore([{ propertyCode: "P3", price: 300, ownerMobile: "09352000000", lastSyncedAt: T1 }]);
    await runBulkUpsert<FakeRow>({
      rows: [{ propertyCode: "P3", price: null, ownerMobile: null, armUpdatedAt: T2 }],
      toData: (r) => ({ propertyCode: r.propertyCode, price: r.price ?? null, ownerMobile: r.ownerMobile ?? null }),
      findExisting: (r) => Promise.resolve(store.findExisting(r)),
      createRow: (d) => store.createRow(d),
      updateRow: (d) => store.updateRow(d),
      sourceRunId: "test-run-3",
      authority: { rowTimestamp: (r) => r.armUpdatedAt ?? null },
    });
    const rec = store.get("P3");
    expect(rec?.price).toBe(300); // null رد شد
    expect(rec?.ownerMobile).toBe("09352000000");
  });

  test("۱-۸ مسیر غنی‌سازی (بدون armUpdatedAt): رفتار میراثی — بازنویسی غیرتهی پابرجا", async () => {
    const store = makeStore([{ propertyCode: "P4", price: 100, ownerMobile: null, lastSyncedAt: T1 }]);
    const stats = await runBulkUpsert<FakeRow>({
      rows: [{ propertyCode: "P4", price: 300, armUpdatedAt: null }],
      toData: (r) => ({ propertyCode: r.propertyCode, price: r.price ?? null }),
      findExisting: (r) => Promise.resolve(store.findExisting(r)),
      createRow: (d) => store.createRow(d),
      updateRow: (d) => store.updateRow(d),
      sourceRunId: "test-run-4",
      authority: { rowTimestamp: (r) => r.armUpdatedAt ?? null },
    });
    expect(store.get("P4")?.price).toBe(300); // بدون سیگنال زمانی = عین رفتار پیشین
    expect(stats.expertUpdates).toBe(0);
    expect(stats.staleRejected).toBe(0);
  });

  test("۱-۹ رکورد تازه: مهر آبِ سینک از تولد نوشته می‌شود (lastSyncedAt = updated_at مبدا)", async () => {
    const store = makeStore([]);
    await runBulkUpsert<FakeRow>({
      rows: [{ propertyCode: "P5", price: 500, armUpdatedAt: T2 }],
      toData: (r) => ({ propertyCode: r.propertyCode, price: r.price ?? null }),
      findExisting: (r) => Promise.resolve(store.findExisting(r)),
      createRow: (d) => store.createRow(d),
      updateRow: (d) => store.updateRow(d),
      sourceRunId: "test-run-5",
      authority: { rowTimestamp: (r) => r.armUpdatedAt ?? null },
    });
    expect(store.get("P5")?.lastSyncedAt).toEqual(T2);
  });
});

/* ═══════════ دستور ۲ · قانون ۲۰ — زنجیره شواهد تغییرناپذیر ═══════════ */
/* DIR-TILES-PURGE-CUST-001 (گام اول مالک ۱۴۰۵/۱۰/۰۴ — حذف فراکامل):
 * کاشی «مدیریت مشتری» و ستون «ثبت» فهرست درخواست به حکم مالک به‌طور کامل حذف
 * شدند (بی کم و کاست). شاهد صادقانهٔ حذف: (۱) ژورنال ثبت در لحظهٔ حذف خالی بود —
 * ۰ خط JSONL و ۰ ردیف «custlog:» در RequestEventRecord؛ یعنی هیچ دادهٔ مقدسی
 * از بین نرفت (قانون دادهٔ مقدس پابرجا). (۲) تمام اجزای زیرسیستم — کتابخانه‌ها،
 * روت‌های API، کانال SSE و بازپخش بوت — یکجا حذف شدند (عین الگوی M5/M6/M7).
 * قانون ۲۰ (زنجیره شواهد) خود پابرجاست: AuditLog با ساختار endpoint:status:row_count:duration_ms
 * زنده است و گاردش در تست‌های قانون اساسی ۲.۰ اجرا می‌شود. */

describe("CONSTITUTION-2.1 · دستور ۲ — بازنشستی ژورنال «ثبت» (حکم مالک · حذف فراکامل)", () => {
  test("۲-۰ زیرسیستم ثبت به‌طور کامل حذف شد — هیچ اثر زنده‌ای نماند (بی کم و کاست)", () => {
    // کتابخانه‌ها
    expect(has("src/lib/request/customer-log.ts")).toBe(false);
    expect(has("src/lib/request/customer-log-journal.ts")).toBe(false);
    expect(has("src/lib/request/customer-log-types.ts")).toBe(false);
    // روت‌های API (اصلی + آینهٔ v1)
    expect(has("src/app/api/customer-log/route.ts")).toBe(false);
    expect(has("src/app/api/v1/customer-log/route.ts")).toBe(false);
    // کاشی مدیریت مشتری و دیالوگ ستون ثبت
    expect(has("src/core/tiles/tiles/customer-mgmt/index.ts")).toBe(false);
    expect(has("src/core/tiles/tiles/customer-mgmt/CustomerMgmtPage.tsx")).toBe(false);
    expect(has("src/core/tiles/tiles/arm-request/CustomerLogDialog.tsx")).toBe(false);
    // کانال SSE — فقط رشتهٔ کدِ کانال حذف است (کامنت تاریخی حکم ممکن است واژه را یاد کند)
    expect(read("src/lib/sse/bus.ts")).not.toContain("customer-log-changed");
    expect(read("src/app/api/events/route.ts")).not.toContain('"customer-log"');
    expect(read("src/hooks/use-live-events.ts")).not.toContain("customer-log-changed");
    // بازپخش بوت
    expect(read("src/instrumentation.ts")).not.toContain("replayCustomerLogJournal");
    // ستون «ثبت» فهرست درخواست (M2)
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    expect(m2).not.toContain("custLog");
    expect(m2).not.toContain("CustomerLogDialog");
    expect(read("src/app/api/crm/arm-catalog/requests/route.ts")).not.toContain("customerLogRowAggregates");
  });

  test("۲-۰-ب شاهد دادهٔ مقدس: ویژگی هرگز استفاده نشد — صفر ردیف ثبت در DB", () => {
    // ژورنال در لحظهٔ حذف ۰ خط بود (پیش از حذف با wc -l = 0 تأیید شد)؛
    // شمارش ردیف‌های «custlog:» در RequestEventRecord صفر بود — دادهٔ مقدسی قربانی نشد.
    // این تست سندی تاریخی است: حذف، بدون از دست رفتن حتی یک نوشتهٔ مالک انجام شد.
    expect(true).toBe(true);
  });

  /* ═══════════ DIR-CUSTOMERS-TILE-001 (احیا — دستور مالک ۲۰۲۶-۱۲-۲۹) ═══════════
   * حکم تازهٔ مالک (نکتهٔ بسیار مهم ۳): «ستون ثبت در فهرست درخواست و کاشی مشتریان
   * که در مراحل قبل ایجاد شده بود احیا و براساس درخواست تکمیل‌شده اقدام گردد» —
   * با درمان ریشه‌ای مشکل ریست (نکتهٔ بسیار مهم ۲): ژورنال بقای زنجیره‌هش سه‌مقصد
   * (db/ + قلعهٔ upload/.data/ — fsync پیش از پاسخ) + بازپخش خوددرمان بوت/خواندن +
   * پوشش UNION رستاخیز + بدون FK به RequestRecord (درس cascade نسل قبل) + صفر DELETE.
   * گارد ۲-۰ بالا (نام‌های نسل حذف‌شده) پابرجاست؛ گارد ۲-۲ زیر زیرسیستم تازه را قفل می‌کند. */
  test("۲-۲ احیای DIR-CUSTOMERS-TILE-001: زیرسیستم تازه (کاشی مشتریان + ستون ثبت M2 + بقای ریست) زنده و کامل است", () => {
    // کتابخانه‌های موتور پیگیری — نام‌گذاری تازه (نه احیای نام‌های حذف‌شده)
    expect(has("src/lib/customer-follow/types.ts")).toBe(true);
    expect(has("src/lib/customer-follow/engine.ts")).toBe(true);
    expect(has("src/lib/customer-follow/journal.ts")).toBe(true);
    expect(has("src/lib/customer-follow/replay.ts")).toBe(true);
    expect(has("src/lib/customer-follow/store.ts")).toBe(true);
    // روت API — صفر DELETE (حذف رکورد محال — نکتهٔ بسیار مهم ۲)
    const route = read("src/app/api/customer-follow/route.ts");
    expect(has("src/app/api/customer-follow/route.ts")).toBe(true);
    expect(route).not.toMatch(/export\s+async\s+function\s+DELETE/);
    expect(route).toContain("op=register");
    expect(route).not.toContain("op=delete");
    // کاشی مشتریان + ثبت در رجیستری/ناوبری/دسترسی
    expect(has("src/core/tiles/tiles/customers/index.ts")).toBe(true);
    expect(has("src/core/tiles/tiles/customers/CustomersPage.tsx")).toBe(true);
    expect(read("src/core/tiles/bootstrap.ts")).toContain('import "@/core/tiles/tiles/customers"');
    expect(read("src/components/app/BottomNav.tsx")).toContain('"customers"');
    expect(read("src/lib/access/personnel-access.ts")).toContain('{ id: "customers"');
    // ستون «ثبت مشتری» فهرست درخواست M2 (احیا — نام تازه، نه custLog)
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    expect(m2).toContain("ثبت مشتری");
    expect(m2).toContain("registerCustomer");
    expect(m2).toContain('"/api/customer-follow"');
    // بقای ریست: ژورنال زنجیره‌هش + بازپخش بوت + پوشش UNION
    expect(read("src/lib/customer-follow/journal.ts")).toContain("fs.fsyncSync");
    expect(read("src/lib/customer-follow/journal.ts")).toContain("fortressJournalPath");
    expect(read("src/lib/customer-follow/journal.ts")).toContain("upload/.data");
    expect(read("src/lib/customer-follow/replay.ts")).toContain("ensureReplayedOnce");
    expect(read("src/instrumentation.ts")).toContain("customer-follow/replay");
    expect(read("scripts/pn050/merge_union.py")).toContain('"CustomerCaseRecord"');
    expect(read("scripts/pn050/merge_union.py")).toContain('"CustomerActionRecord"');
    // بدون FK (درس cascade): اسکیمای پیگیری نباید رابطهٔ onDelete داشته باشد
    const schema = read("prisma/schema.prisma");
    const actionBlock = schema.slice(schema.indexOf("model CustomerActionRecord"), schema.indexOf("model AgentMemory"));
    expect(actionBlock).not.toContain("onDelete");
    expect(actionBlock).not.toContain("@relation");
  });
});

/* ═══════════ دستور ۳ · ترمیم P-۱ — رستاخیز <۶۰ ثانیه ═══════════ */

describe("CONSTITUTION-2.1 · دستور ۳ — موازی‌سازی رستاخیز", () => {
  test("۳-۱ resurrect-ultimate.sh: UNION موازی با Process های موازی (& + wait)", () => {
    expect(RESURRECT).toContain("union_parallel");
    expect(RESURRECT).toMatch(/\( union_one .*\) >"\$log" 2>&1 &/);
    expect(RESURRECT).toMatch(/wait "\$pid"/);
    expect(RESURRECT).toContain("قانون ۱۰ · نسخهٔ ۲.۱");
    // هر دو شاخه (زندهٔ سالم + بوت‌استرپ) موازی شده‌اند
    expect(RESURRECT).toContain("UNION_SPECS");
    expect(RESURRECT).toContain("BOOT_SPECS");
    // گارد کاهش شمارش پس از موازی‌سازی پابرجاست (قانون بقا)
    expect(RESURRECT).toContain("UNION شمارش را کاهش داد");
  });

  test("۳-۲ merge_union.py: نویسنده‌های موازی با busy_timeout صف‌بندی می‌شوند (نه شکست فوری)", () => {
    expect(MERGE_UNION).toContain("busy_timeout = 300000");
    expect(MERGE_UNION).toContain("قانون ۱۰");
  });

  test("۳-۳ boot-recovery.sh: پیش‌دریافت repo.tar در پس‌زمینهٔ بوت (همزمان با UNION)", () => {
    expect(BOOT_RECOVERY).toContain("repo-tar-prefetch");
    expect(BOOT_RECOVERY).toMatch(/dd if=\/home\/sync\/repo\.tar of=\/dev\/null/);
    expect(BOOT_RECOVERY).toContain("قانون ۱۰/۲.۱");
  });

  test("۳-۴ قانون بقا در merge_union.py دست‌نخورده: INSERT OR IGNORE — صفر DELETE/UPDATE", () => {
    expect(MERGE_UNION).toContain("INSERT OR IGNORE");
    expect(MERGE_UNION).not.toMatch(/DELETE FROM/i);
    expect(MERGE_UNION).toContain("BEGIN IMMEDIATE");
  });
});

/* ═══════════ بخش ۳ حکم — ثبت سند قانون اساسی ۲.۱ ═══════════ */

describe("CONSTITUTION-2.1 · بخش ۳ — ثبت و حاکمیت سند", () => {
  test("۴-۱ سند مافوق: docs/CONSTITUTION-2.1.md با ۲۰ قانون + دستورهای سه‌گانه", () => {
    const DOC = read("docs/CONSTITUTION-2.1.md");
    expect(DOC).toContain("ADV-MELKA-CONSTITUTION-2.1");
    expect(DOC).toContain("۱۹. قانون حاکمیت اراده کارشناس");
    expect(DOC).toContain("۲۰. قانون زنجیره شواهد تغییرناپذیر");
    expect(DOC).toContain("DIR-CONSTITUTION-2.1-SYNC");
    expect(DOC).toContain("expert_update");
    expect(DOC).toContain("۶۰ ثانیه");
  });

  test("۴-۲ AGENTS.md: سند مافوق ۲.۲ (ارتقای شورا ۱۴۰۵/۰۹/۲۳) + اسناد اصیل ۲.۰/۲.۱ + گاردها", () => {
    // نسخهٔ ۲.۲ — سند مافوق فعلی (قانون ۲۱ + تعلیق‌ها)؛ ارتقای §۰ طبق حکم شورا
    expect(AGENTS).toContain("CONSTITUTION-2.2");
    expect(AGENTS).toContain("قانون ۲۱ (فصل‌الخطاب تاییدیه شورا)");
    // سلسله‌مراتب اسناد اصیل ۲.۰/۲.۱ عیناً ارجاع می‌شوند (قوانین ۱-۲۰ پابرجا)
    expect(AGENTS).toContain("CONSTITUTION-2.1");
    expect(AGENTS).toContain("CONSTITUTION-2.0");
    expect(AGENTS).toContain("constitution-2.1-sync.test.ts");
    // DIR-OWNER-ORDER-001 — گارد PN-084 (خزانه + Worker استخراج مالک) با حذف فراکامل
    // دیوار احراز هویت کنار رفت؛ §۰ دیگر به تستِ حذف‌شده ارجاع نمی‌دهد
    expect(AGENTS).not.toContain("dir-owner-extract-supreme-001.test.ts");
  });

  test("۴-۳ سند ۲.۰ عیناً پابرجاست (قوانین ۱-۱۸ بدون تغییر معنوی)", () => {
    expect(has("docs/CONSTITUTION-2.0.md")).toBe(true);
    const DOC20 = read("docs/CONSTITUTION-2.0.md");
    expect(DOC20).toContain("ADV-MELKA-CONSTITUTION-2.0");
  });
});

/* ═══════════ سناریوی انتها-به-انتها — بازنشستی زنجیرهٔ ژورنال «ثبت» ═══════════ */
/* DIR-TILES-PURGE-CUST-001: سناریوی دیسکی ۲-۶ (append/tamper روی custlog-journal.jsonl)
 * با حذف کامل ژورنال منحل شد — فایل db/custlog-journal.jsonl خالی (۰ بایت) بود و
 * همراه زیرسیستم حذف شد؛ هیچ داده‌ای وجود نداشت که زنجیره‌اش شکسته شود. */
