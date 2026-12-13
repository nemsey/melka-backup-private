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
 *   دستور ۳ · ترمیم P-۱ (رستاخیز <۶۰ث):
 *     UNION موازی (& + wait) در resurrect-ultimate.sh · busy_timeout در merge_union.py ·
 *     پیش‌دریافت repo.tar در boot-recovery.sh
 *   بخش ۳ حکم: ثبت سند ۲.۱ + AGENTS.md
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const has = (p: string) => existsSync(join(ROOT, p));

const BASE = read("src/core/repositories/prisma/base.ts");
const PROP_REPO = read("src/core/repositories/prisma/property.repository.ts");
const REQ_REPO = read("src/core/repositories/prisma/request.repository.ts");
const BULK_CONTRACT = read("src/core/repositories/interfaces/bulk-write.repository.ts");
const ARM_CATALOG = read("src/lib/melk-api/arm-catalog.ts");
const JOURNAL = read("src/lib/request/customer-log-journal.ts");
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
    expect(CHANGES_PAGE).toContain("بروزرسانی‌های اعمال‌شدهٔ کارشناسان ملک تبریز");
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

import {
  buildChainedJournalLine,
  computeJournalLineHash,
  verifyJournalChain,
  GENESIS_PREV_HASH,
  type CustLogJournalLine,
} from "@/lib/request/customer-log-journal";

const mkEntry = (i: number) => ({
  id: `ev-${i}`,
  requestId: "req-1",
  action: "بازدید" as never,
  date: "2026-12-09",
  hour: "10:30",
  propertyCode: "77123",
  note: `شاهد-${i}`,
  createdAt: `2026-12-09T0${i}:00:00.000Z`,
});

describe("CONSTITUTION-2.1 · دستور ۲ — زنجیره هش ژورنال «ثبت»", () => {
  test("۲-۱ ساختار: prevHash + SHA256(محتوا + prevHash) + وارسی زنجیره در ژورنال", () => {
    expect(JOURNAL).toContain("prevHash");
    expect(JOURNAL).toContain("createHash(\"sha256\")");
    expect(JOURNAL).toContain("verifyJournalChain");
    expect(JOURNAL).toContain("verifyCustomerLogJournalChain");
    expect(JOURNAL).toContain("GENESIS_PREV_HASH");
    // قانون ۲۰ مستند شده در سربرگ فایل
    expect(JOURNAL).toContain("قانون ۲۰");
  });

  test("۲-۲ زنجیرهٔ سه‌خطی سالم: هر خط به خط پیشین گره خورده و وارسی سبز است", () => {
    const l1 = buildChainedJournalLine(mkEntry(1), "410031320", GENESIS_PREV_HASH);
    const l2 = buildChainedJournalLine(mkEntry(2), "410031320", l1.hash!);
    const l3 = buildChainedJournalLine(mkEntry(3), "410031320", l2.hash!);
    const res = verifyJournalChain([l1, l2, l3]);
    expect(res.ok).toBe(true);
    expect(res.chained).toBe(3);
    expect(res.brokenAtIndex).toBeNull();
    // جابه‌جایی حساس است: prevHash متفاوت → hash متفاوت؛ محتوا یکسان → hash پایدار
    expect(l2.hash).not.toBe(l3.hash);
    const base1 = { ...mkEntry(1), v: 2, actorCode: "410031320" };
    const hA = computeJournalLineHash(base1, "a".repeat(64));
    const hB = computeJournalLineHash(base1, "b".repeat(64));
    expect(hA).not.toBe(hB);
    expect(hA).toBe(computeJournalLineHash(base1, "a".repeat(64)));
  });

  test("۲-۳ تست گارد عین متن حکم: دستکاری یک خط گذشته → زنجیره هش می‌شکند", () => {
    const l1 = buildChainedJournalLine(mkEntry(1), "410031320", GENESIS_PREV_HASH);
    const l2 = buildChainedJournalLine(mkEntry(2), "410031320", l1.hash!);
    const l3 = buildChainedJournalLine(mkEntry(3), "410031320", l2.hash!);
    // مهاجم خط میانی را در گذشته ویرایش می‌کند (note تغییر کرده، hash همان ماند)
    const tampered: CustLogJournalLine = { ...l2, note: "دستکاری‌شده" };
    const res = verifyJournalChain([l1, tampered, l3]);
    expect(res.ok).toBe(false);
    expect(res.brokenAtIndex).toBe(1); // خط دستکاری‌شده خودش رسوا می‌شود
    // و خط بعدی هم گره‌اش قطع می‌شود (prevHash-broken)
    const res2 = verifyJournalChain([l1, l2, { ...l3, prevHash: l1.hash! }]);
    expect(res2.ok).toBe(false);
  });

  test("۲-۴ میراث v1: خطوط قدیمیِ بی‌هش در آغاز مجازند؛ v1 پس از v2 ممنوع است", () => {
    const legacy: CustLogJournalLine = { v: 1, ...mkEntry(0), actorCode: "410031320" };
    const l1 = buildChainedJournalLine(mkEntry(1), "410031320", GENESIS_PREV_HASH);
    expect(verifyJournalChain([legacy, l1]).ok).toBe(true);
    expect(verifyJournalChain([l1, legacy]).ok).toBe(false);
  });

  test("۲-۵ زنجیرهٔ ژورنال واقعی روی دیسک: خطوط تازه حتماً hash ۶۴هگز دارند", () => {
    // آینده‌نگر: پس از نخستین ثبت تازه، خطوط v2 روی دیسک زنجیره سالم می‌دهند
    const JOURNAL_FILE = join(ROOT, "db/custlog-journal.jsonl");
    if (!existsSync(JOURNAL_FILE)) return; // هنوز ژورنالی نیست — گارد ساختاری کافی است
    const raw = readFileSync(JOURNAL_FILE, "utf8").trim().split("\n").filter(Boolean);
    const v2 = raw.filter((l) => { try { return (JSON.parse(l) as CustLogJournalLine).v >= 2; } catch { return false; } });
    if (v2.length === 0) return; // میراث v1 — زنجیره با نخستین ثبت تازه آغاز می‌شود
    const lines = raw.map((l) => { try { return JSON.parse(l) as CustLogJournalLine; } catch { return null; } }).filter((x): x is CustLogJournalLine => !!x);
    const res = verifyJournalChain(lines);
    expect(res.ok).toBe(true);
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

/* ═══════════ سناریوی انتها-به-انتها روی دیسک — زنجیرهٔ واقعی ژورنال ═══════════ */

describe("CONSTITUTION-2.1 · زنجیرهٔ هش روی فایل ژورنال واقعی (دیسک)", () => {
  test("۲-۶ اثر عملی: append دو خط تازه → زنجیره روی دیسک سالم → دستکاری → شکست", () => {
    const tmp = mkdtempSync("/tmp/chain-journal-");
    const file = join(tmp, "custlog-journal.jsonl");
    // دو خط زنجیره‌دار عین مسیر تولیدی می‌نویسیم
    const l1 = buildChainedJournalLine(mkEntry(1), "410031320", GENESIS_PREV_HASH);
    const l2 = buildChainedJournalLine(mkEntry(2), "410031320", l1.hash!);
    writeFileSync(file, JSON.stringify(l1) + "\n" + JSON.stringify(l2) + "\n", "utf8");
    const lines = () =>
      readFileSync(file, "utf8").trim().split("\n")
        .map((l) => { try { return JSON.parse(l) as CustLogJournalLine; } catch { return null; } })
        .filter((x): x is CustLogJournalLine => !!x);
    expect(verifyJournalChain(lines()).ok).toBe(true);
    // مهاجم خط نخست را در گذشته بازنویسی می‌کند
    const raw = readFileSync(file, "utf8").split("\n");
    const first = JSON.parse(raw[0]) as CustLogJournalLine;
    first.note = "تاریخ بازنویسی شد";
    raw[0] = JSON.stringify(first);
    writeFileSync(file, raw.join("\n"), "utf8");
    const res = verifyJournalChain(lines());
    expect(res.ok).toBe(false);
    expect(res.brokenAtIndex).toBe(0);
    rmSync(tmp, { recursive: true, force: true });
  });
});
