/**
 * DIR-LISTS-SURVIVAL-001 — گام سوم: معماری چهارلایهٔ بقای فهرستهای چهارگانه ملکا
 * ------------------------------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۳۰): «ریشهٔ "چرا داده‌های فهرست مشتریان در ریست گم می‌شدند" با
 * معماری چهارلایه که حتی حذف عمدی هم نمی‌تواند آن را بشکند رفع شد؛ لذا این معماری
 * چهار لایه رو برای فهرستهای چهارگانه ملکا نیز تعمیم، پیاده سازی و اجرای واقعی کن.»
 *
 * چهار فهرست (منبع یگانه — چهار کاشی ریشهٔ هوم · DIR-FF-TILE-003):
 *   M1 آگهی‌ها (PropertyRecord) · M2 درخواست‌ها (RequestRecord)
 *   M3 معاملات (TransactionRecord) · M4 مشاوران (ExpertRecord) + TXE غنی‌سازی
 *
 * پوشش آزمون‌ها:
 *   ۱) قلاب‌های db.$extends — هر نوشتن روی پنج مدل، خط ژورنال زنجیره‌دار می‌نویسد
 *   ۲) دوگانه‌نویسی (اصلی + قلعهٔ بقا) و سلامت زنجیرهٔ هش هر دو مقصد
 *   ۳) گواه بقای ریست — حذفِ خصمانهٔ مستقیم SQL خام (شبیه‌سازی ازدست‌رفتن ردیف‌ها
 *      در ریست/بازگردانی اسنپ‌شات کهنه) ← بازپخش، ردیف‌ها را با همان شناسه برمی‌گرداند
 *   ۴) ایدمپوتنسی بازپخش — اجرای دوباره، تکراری نمی‌سازد
 *   ۵) قانون پاکسازی مالک (DIR-CHANGES-TILE-002) — deleteMany با کلید طبیعی =
 *      سنگ‌قبر؛ بازپخش، ردیفِ پاک‌شده را بازنمی‌گرداند
 *   ۶) آخرین وضعیت برنده — به‌روزرسانی پس از ایجاد، در بازگشتِ ریست با مقدار تازه برمی‌گردد
 *   ۷) گاردهای اتصال — بوت (instrumentation) + نخستین GET چهار فهرست
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const { db } = await import("@/lib/db");
const {
  listsFortressJournalPath,
  listsPrimaryJournalPath,
  readListsJournalLines,
  verifyListsJournalChain,
  validListsPrefix,
} = await import("@/lib/lists-survival/journal");
const { runListsReplay } = await import("@/lib/lists-survival/replay");

const ROOT = "/home/z/my-project";
const STAMP = Date.now().toString(36);
const pid = (s: string) => `lsrv-${STAMP}-${s}`;

// ───────────────────── ۱-۲) قلاب‌ها + دوگانه‌نویسی + زنجیره ─────────────────────

describe("DIR-LISTS-SURVIVAL-001 · قلاب‌های ژورنال و زنجیرهٔ هش", () => {
  test("اول فهرست‌ها: هر نوشتن روی پنج مدل، خطِ ژورنالِ زنجیره‌دار در «هر دو» مقصد می‌نویسد", async () => {
    await db.propertyRecord.create({
      data: { id: pid("m1"), propertyCode: pid("m1-c"), areaName: "ولیعصر", price: 90_000_000_000, tradeTypeName: "فروش" },
    });
    await db.requestRecord.create({
      data: { id: pid("m2"), actorCode: "410031320", customerName: "مشتری آزمون بقا", priceFrom: 60_000_000_000, priceTo: 90_000_000_000 },
    });
    await db.transactionRecord.create({
      data: { id: pid("m3"), contractDate: new Date(), propertyCode: pid("m3-c") },
    });
    await db.expertRecord.create({
      data: { id: pid("m4"), personnelCode: pid("m4-p"), fullName: "کارشناس آزمون بقا", mobile: "09120000000", role: "expert", businessTitle: "ملکا", createdAt: new Date() },
    });
    await db.transactionEnrichment.create({
      data: { txId: pid("txe"), contractType: "مبایعه نامه" },
    });

    const primary = readListsJournalLines(listsPrimaryJournalPath());
    const fortress = readListsJournalLines(listsFortressJournalPath());
    for (const model of ["m1", "m2", "m3", "m4", "txe"] as const) {
      expect(primary.some((l) => l.payload.key === pid(model))).toBe(true);
      expect(fortress.some((l) => l.payload.key === pid(model))).toBe(true);
    }
    // سلامت زنجیرهٔ هر دو مقصد (پیشوند معتبر کامل است)
    expect(verifyListsJournalChain(validListsPrefix(primary)).ok).toBe(true);
    expect(verifyListsJournalChain(validListsPrefix(fortress)).ok).toBe(true);
    // میدان‌های چهارگانهٔ گام اول در خط M1 حمل می‌شوند (کدملک + دپارتمان)
    const m1Line = primary.find((l) => l.payload.key === pid("m1"))!;
    expect((m1Line.payload.data as Record<string, unknown>).propertyCode).toBe(pid("m1-c"));
  });

  test("دوم نوشتنِ به‌روزرسانی هم ژورنال می‌شود (آخرین وضعیت در زنجیره)", async () => {
    await db.propertyRecord.update({
      where: { id: pid("m1") },
      data: { price: 93_000_000_000 },
    });
    const lines = validListsPrefix(readListsJournalLines(listsPrimaryJournalPath()));
    const ups = lines.filter((l) => l.payload.key === pid("m1"));
    expect(ups.length).toBeGreaterThanOrEqual(2);
    const last = ups[ups.length - 1];
    expect((last.payload.data as Record<string, unknown>).price).toBe(93_000_000_000);
  });
});

// ───────────────────── ۳-۶) بقای ریست + ایدمپوتنسی + سنگ‌قبر + تازگی ─────────────────────

describe("DIR-LISTS-SURVIVAL-001 · گواه بقای ریست (بازپخش خوددرمان)", () => {
  test("سوم حذف خصمانهٔ SQL خام (شبیه‌سازی ریست) — بازپخش، ردیف‌ها را با همان شناسه برمی‌گرداند", async () => {
    expect(await db.propertyRecord.findUnique({ where: { id: pid("m1") } })).not.toBeNull();
    expect(await db.requestRecord.findUnique({ where: { id: pid("m2") } })).not.toBeNull();
    expect(await db.transactionRecord.findUnique({ where: { id: pid("m3") } })).not.toBeNull();
    expect(await db.expertRecord.findUnique({ where: { id: pid("m4") } })).not.toBeNull();
    expect(await db.transactionEnrichment.findUnique({ where: { txId: pid("txe") } })).not.toBeNull();

    // حذفِ مستقیم در سطح SQL خام — دور زدن قلاب‌ها = شبیه‌سازی ازدست‌رفتن ردیف‌ها
    await db.$executeRawUnsafe(`DELETE FROM PropertyRecord WHERE id = '${pid("m1")}'`);
    await db.$executeRawUnsafe(`DELETE FROM RequestRecord WHERE id = '${pid("m2")}'`);
    await db.$executeRawUnsafe(`DELETE FROM TransactionRecord WHERE id = '${pid("m3")}'`);
    await db.$executeRawUnsafe(`DELETE FROM ExpertRecord WHERE id = '${pid("m4")}'`);
    await db.$executeRawUnsafe(`DELETE FROM TransactionEnrichment WHERE txId = '${pid("txe")}'`);

    expect(await db.propertyRecord.findUnique({ where: { id: pid("m1") } })).toBeNull();
    expect(await db.requestRecord.findUnique({ where: { id: pid("m2") } })).toBeNull();
    expect(await db.transactionRecord.findUnique({ where: { id: pid("m3") } })).toBeNull();
    expect(await db.expertRecord.findUnique({ where: { id: pid("m4") } })).toBeNull();
    expect(await db.transactionEnrichment.findUnique({ where: { txId: pid("txe") } })).toBeNull();

    // بازپخش خوددرمان — هر پنج مدل با همان شناسه/محتوا برمی‌گردند
    const rep = await runListsReplay();
    expect(rep.rowsByModel.M1.inserted).toBeGreaterThanOrEqual(1);
    expect(rep.rowsByModel.M2.inserted).toBeGreaterThanOrEqual(1);
    expect(rep.rowsByModel.M3.inserted).toBeGreaterThanOrEqual(1);
    expect(rep.rowsByModel.M4.inserted).toBeGreaterThanOrEqual(1);
    expect(rep.rowsByModel.TXE.inserted).toBeGreaterThanOrEqual(1);
    expect(rep.chainOk).toBe(true);

    const m1 = await db.propertyRecord.findUnique({ where: { id: pid("m1") } });
    expect(m1).not.toBeNull();
    expect(m1!.propertyCode).toBe(pid("m1-c"));
    // آخرین وضعیت برنده — قیمتِ به‌روزشده ۹۳ میلیارد برمی‌گردد نه مقدار نخستین
    expect(m1!.price).toBe(93_000_000_000);
    const m2 = await db.requestRecord.findUnique({ where: { id: pid("m2") } });
    expect(m2).not.toBeNull();
    expect(m2!.customerName).toBe("مشتری آزمون بقا");
  });

  test("چهارم ایدمپوتنسی — بازپخش دوباره، تکراری نمی‌سازد و بازنویسی نمی‌کند", async () => {
    const before = await db.propertyRecord.count({ where: { id: pid("m1") } });
    await runListsReplay();
    await runListsReplay();
    const after = await db.propertyRecord.count({ where: { id: pid("m1") } });
    expect(after).toBe(before);
  });

  test("پنجم قانون پاکسازی مالک — deleteMany با کلید طبیعی = سنگ‌قبر؛ بازپخش بازنمی‌گرداند", async () => {
    // ردیف تازه با کد یکتا + پاکسازی رسمی از مسیر مالک (deleteMany با propertyCode)
    await db.propertyRecord.create({
      data: { id: pid("tomb"), propertyCode: pid("tomb-c"), areaName: "فرشته شمالی", price: 10_000_000_000 },
    });
    expect(await db.propertyRecord.findUnique({ where: { id: pid("tomb") } })).not.toBeNull();
    await db.propertyRecord.deleteMany({ where: { propertyCode: pid("tomb-c") } });
    expect(await db.propertyRecord.findUnique({ where: { id: pid("tomb") } })).toBeNull();

    // بازپخش — سنگ‌قبر جلوی بازگشت را می‌گیرد (حتی حذف عمدی هم نمی‌تواند بشکند = برعکس:
    // حذفِ عمدیِ مالک هم پس از ریست برقرار می‌ماند)
    await runListsReplay();
    expect(await db.propertyRecord.findUnique({ where: { id: pid("tomb") } })).toBeNull();
  });

  test("ششم تازگی — ردیفِ موجودِ تازه‌تر از ژورنال، در بازپخش بازنویسی نمی‌شود", async () => {
    // ردیف m1 اکنون موجود است؛ ژورنالش هم همین حالا نوشته شده — بازپخش نباید دست بزند
    const m1 = (await db.propertyRecord.findUnique({ where: { id: pid("m1") } }))!;
    expect(m1.areaName).toBe("ولیعصر");
    const rep = await runListsReplay();
    // مهر ژورنال ≈ مهر ردیف — درون حاشیهٔ اطمینان → صرفاً skipped، نه updated
    expect(rep.rowsByModel.M1.updated).toBe(0);
    const m1After = await db.propertyRecord.findUnique({ where: { id: pid("m1") } });
    expect(m1After!.areaName).toBe("ولیعصر");
  });
});

// ───────────────────── ۷) گاردهای اتصال — بوت + نخستین GET ─────────────────────

describe("DIR-LISTS-SURVIVAL-001 · گاردهای اتصال (بوت + نخستین GET چهار فهرست)", () => {
  const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

  test("هفتم بوت سرور — instrumentation بازپخش فهرست‌ها را اجرا می‌کند", () => {
    const src = read("src/instrumentation.ts");
    expect(src).toContain("runListsReplay");
    expect(src).toContain("lists-survival/replay");
  });

  test("هشتم نخستین GET — هر چهار فهرست + غنی‌سازی: قلاب بازپخش دارند", () => {
    for (const route of [
      "src/app/api/crm/arm-catalog/listings/route.ts", // M1
      "src/app/api/crm/arm-catalog/requests/route.ts", // M2
      "src/app/api/crm/transactions/route.ts", // M3
      "src/app/api/experts/route.ts", // M4
    ]) {
      expect(read(route)).toContain("ensureListsReplayedOnce");
    }
  });

  test("نهم قلاب‌های db — پنج مدل زیر پوشش ژورنال بقای فهرست‌ها", () => {
    const src = read("src/lib/db.ts");
    expect(src).toContain(`journalListsWrite("M1"`);
    expect(src).toContain(`journalListsWrite("M2"`);
    expect(src).toContain(`makeListsJournalHooks("M3")`);
    expect(src).toContain(`makeListsJournalHooks("M4")`);
    expect(src).toContain(`makeListsJournalHooks("TXE")`);
  });

  test("دهم گام اول — منطق تطبیق چهاربند در موتور شاهکار تطبیق (±۵٪ سقف · شش‌ماهه · کدملک)", () => {
    // DIR-MATCH-MASTERPIECE-001: منطق چهاربند از intelligence.ts به match-engine.ts ارتقا یافت
    const engine = read("src/lib/customers/match-engine.ts");
    expect(engine).toContain("RELATED_LISTING_CEILING_BAND = 0.05");
    expect(engine).toContain("RELATED_LISTING_MAX_AGE_DAYS = 183");
    expect(engine).toContain("propertyCode: l.propertyCode?.trim() || l.id");
    const store = read("src/lib/customer-follow/store.ts");
    expect(store).toContain("RELATED_LISTING_MAX_AGE_DAYS");
    // اولاً — هیچ فیلتر tenantId در پرس‌وجوی تطبیق نیست
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain('data-testid="related-listing-code"');
    expect(page).toContain("کدملک {faDigits(l.propertyCode)}");
  });

  test("یازدهم گام دوم — راست‌چینی پایدار خط زمانی (باکس چسبان به راستِ ناحیهٔ مرئی)", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("w-[min(94vw,44rem)] sticky start-0");
  });
});
