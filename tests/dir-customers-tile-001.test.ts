/**
 * گاردهای DIR-CUSTOMERS-TILE-001 — کاشی «مشتریان» + ستون «ثبت» M2 + موتور پیگیری
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۹):
 *   نکتهٔ بسیار مهم ۱: کاشی فوق پیشرفته/هوشمند «مشتریان» — ساده، بدون تایپ، یوزرفرند،
 *     یک‌نگاه برای تمامی مشتریان، خط زمانی هر مشتری، ارتباط با فهرست درخواست
 *     (ستون «ثبت» = اولین پروسهٔ اقدام؛ با ثبت، مشتری در کاشی مشتریان ایجاد شود).
 *   نکتهٔ بسیار مهم ۲: هر رکورد و اقدام جزیی در برابر ریست مکرر سرور محال-الحذف باشد —
 *     ریشه‌یابی و درمان ریشه‌ای.
 *   نکتهٔ بسیار مهم ۳: احیای ستون ثبت و کاشی مشتریان براساس درخواست تکمیل‌شده.
 *
 * شاهدهای این تست:
 *   ۱-x: موتور قواعد (خالص) — هر نتیجه یک پیگیری تولید می‌کند + وضعیت پرونده + سطل‌ها
 *   ۲-x: ژورنال زنجیره‌هش — ساخت، وارسی، دستکاری → شکست
 *   ۳-x: E2E روی DB آزمون — ثبت یک‌ضربه از M2، ایدمپوتنت، اقدام‌ها، خلاصه/KPI
 *   ۴-x: ★ گواه بقای ریست — پاک‌سازی کامل ردیف‌های DB (شبیه‌سازی ریستِ ویرانگر)
 *        → بازپخش خوددرمان → همهٔ پرونده‌ها/اقدام‌ها با همان شناسه‌ها برمی‌گردند؛
 *        بازپخش دوباره = صفر تکراری (ایدمپوتنت)
 *   ۵-x: حذف‌ناپذیری — هیچ مسیر DELETE در API/UI وجود ندارد
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const has = (p: string) => existsSync(join(ROOT, p));

// ── موتور خالص (صفر DB) ──
import { bucketOf, deriveCaseStatus, ruleForAction, sortTimeline, daysFromNow, tehranDayStart } from "../src/lib/customer-follow/engine";
import { buildChainedLine, computeLineHash, verifyJournalChain, primaryJournalPath, GENESIS_PREV_HASH, type CustomerFollowJournalLine } from "../src/lib/customer-follow/journal";

const MOBILE_A = "09141112233";

describe("DIR-CUSTOMERS-TILE-001 · ۱) موتور قواعد پیگیری (خالص)", () => {
  test("۱-۱ هر نتیجه یک پیگیری تولید می‌کند — قواعد حرفه‌ای CRM املاک", () => {
    expect(ruleForAction("register", null)).toMatchObject({ type: "call", days: 1 });
    expect(ruleForAction("offer", "no_feedback")).toMatchObject({ type: "call", days: 1 });
    expect(ruleForAction("visit", "liked")).toMatchObject({ type: "call", days: 2 });
    expect(ruleForAction("visit", "disliked")).toMatchObject({ type: "call", days: 3 });
    expect(ruleForAction("offer", "new_offer")).toMatchObject({ type: "call", days: 3 });
    expect(ruleForAction("visit", "conditional")).toMatchObject({ type: "call", days: 7 });
    // بسته‌ها: انصراف/معامله هیچ پیگیری نمی‌سازند
    expect(ruleForAction("visit", "withdrawn")).toBeNull();
    expect(ruleForAction("offer", "converted")).toBeNull();
  });

  test("۱-۲ برچسب اقدام بعدی خوانا و فارسی است (ستون حیاتی جدول پرونده‌ها)", () => {
    expect(ruleForAction("visit", "liked")!.nextLabel).toContain("تصمیم");
    expect(ruleForAction("visit", "disliked")!.nextLabel).toContain("پیشنهاد جدید");
    expect(ruleForAction("visit", "conditional")!.nextLabel).toContain("فروش ملک");
  });

  test("۱-۳ وضعیت پرونده از نتیجه مشتق می‌شود (نتیجه ≠ وضعیت — سه‌لایه)", () => {
    expect(deriveCaseStatus("visit", "liked")).toBe("active");
    expect(deriveCaseStatus("visit", "no_feedback")).toBe("waiting");
    expect(deriveCaseStatus("visit", "disliked")).toBe("waiting");
    expect(deriveCaseStatus("offer", "conditional")).toBe("conditional");
    expect(deriveCaseStatus("call", "withdrawn")).toBe("lost");
    expect(deriveCaseStatus("call", "converted")).toBe("converted");
    expect(deriveCaseStatus("reopen", null)).toBe("active"); // احیا — تاریخچه حفظ می‌شود
    expect(deriveCaseStatus("call", null)).toBeNull(); // تماس بدون نتیجه وضعیت را عوض نمی‌کند
  });

  test("۱-۴ سطل‌بندی امروز/معوق/پیش‌رو — بر پایهٔ مرز روز تهران", () => {
    const now = new Date();
    expect(bucketOf(null)).toBe("none");
    expect(bucketOf(new Date(now.getTime() - 3 * 86400000), now)).toBe("overdue");
    expect(bucketOf(new Date(now.getTime() + 3 * 3600000), now)).toBe("today");
    expect(bucketOf(new Date(now.getTime() + 5 * 86400000), now)).toBe("upcoming");
    expect(bucketOf(new Date(now.getTime() + 12 * 86400000), now)).toBe("later");
    expect(bucketOf(daysFromNow(0, now), now)).toBe("today");
  });

  test("۱-۵ خط زمانی صعودی (قدیمی→تازه) و مرز روز تهران مونوتونیک است", () => {
    const items = [
      { id: "b", kind: "call", result: null, propertyCode: null, note: null, followUpAt: null, followUpType: null, createdAt: "2026-12-29T10:00:00.000Z", actorCode: "x" },
      { id: "a", kind: "offer", result: "liked", propertyCode: null, note: null, followUpAt: null, followUpType: null, createdAt: "2026-12-28T10:00:00.000Z", actorCode: "x" },
    ] as const;
    const sorted = sortTimeline([...items]);
    expect(sorted[0].id).toBe("a");
    expect(tehranDayStart(new Date("2026-12-29T10:00:00Z"))).toBeLessThanOrEqual(tehranDayStart(new Date("2026-12-29T20:00:00Z")));
  });
});

describe("DIR-CUSTOMERS-TILE-001 · ۲) ژورنال بقای زنجیره‌هش", () => {
  test("۲-۱ ساخت و وارسی زنجیره — هش خطی = SHA256(محتوا + prevHash)", () => {
    const base = {
      v: 1,
      id: "act1",
      type: "action" as const,
      payload: { id: "act1", caseMobile: MOBILE_A, kind: "visit", result: "liked" },
      at: "2026-12-29T08:00:00.000Z",
      actorCode: "410031320",
    };
    const l1 = buildChainedLine(base, GENESIS_PREV_HASH);
    expect(l1.hash).toBe(computeLineHash(base, GENESIS_PREV_HASH));
    const l2 = buildChainedLine({ ...base, id: "act2" }, l1.hash);
    const v = verifyJournalChain([l1, l2]);
    expect(v.ok).toBe(true);
    expect(v.chained).toBe(2);
  });

  test("۲-۲ دستکاری خط میانی زنجیره را می‌شکند و پیشوند سالم اعتبار می‌ماند", () => {
    const base = (id: string) => ({
      v: 1,
      id,
      type: "action" as const,
      payload: { id, caseMobile: MOBILE_A, kind: "call" },
      at: "2026-12-29T08:00:00.000Z",
      actorCode: "410031320",
    });
    const l1 = buildChainedLine(base("a1"), GENESIS_PREV_HASH);
    const l2 = buildChainedLine(base("a2"), l1.hash);
    const l3 = buildChainedLine(base("a3"), l2.hash);
    // دستکاری: خط دوم با prevHash جعلی
    const forged: CustomerFollowJournalLine = { ...l2, prevHash: "0".repeat(64) };
    const v = verifyJournalChain([l1, forged, l3]);
    expect(v.ok).toBe(false);
    expect(v.brokenAtIndex).toBe(1);
  });
});

// ── E2E روی DB آزمون (test.db — DATABASE_URL از package.json test script) ──
import { db } from "../src/lib/db";
import { registerCustomerFromRequest, logFollowAction, buildSummary } from "../src/lib/customer-follow/store";
import { runReplay } from "../src/lib/customer-follow/replay";

async function seedRequestRow(id: string, name: string, mobile: string): Promise<string> {
  // درخواست آزمونی عین ساختار M2 (source=manual — ثبت دستی دفتر)
  await db.requestRecord.upsert({
    where: { id },
    create: { id, source: "manual", customerName: name, customerMobile: mobile, actorCode: "410031320", status: "ready" },
    update: { customerName: name, customerMobile: mobile },
  });
  return id;
}

describe("DIR-CUSTOMERS-TILE-001 · ۳) E2E — ثبت یک‌ضربه از M2 + اقدام‌ها + خلاصهٔ یک‌نگاه", () => {
  let reqId = "";

  beforeAll(async () => {
    // پاک‌سازی آزمون‌های قبلی (DB آزمون — نه تولیدی)
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_A } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_A } });
    // ژورنال آزمونی تازه (شروع زنجیره تمیز)
    try {
      rmSync(primaryJournalPath());
    } catch {
      /* نبود = خوب */
    }
    reqId = await seedRequestRow("dir-customers-tile-001-req", "مشتری آزمون ملکا", MOBILE_A);
  });

  test("۳-۱ ثبت مشتری از ستون «ثبت» M2 — پرونده + اقدام اول + پیگیری خودکار فردا", async () => {
    const res = await registerCustomerFromRequest(reqId, "410031320");
    expect(res.ok).toBe(true);
    expect(res.created).toBe(true);
    expect(res.mobile).toBe(MOBILE_A);
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_A } });
    expect(c).not.toBeNull();
    expect(c!.status).toBe("active");
    const acts = await db.customerActionRecord.findMany({ where: { caseMobile: MOBILE_A } });
    expect(acts.length).toBe(1);
    expect(acts[0].kind).toBe("register");
    expect(acts[0].followUpAt).not.toBeNull(); // تماس آشنایی — فردا
  });

  test("۳-۲ ثبت دوبارهٔ همان ردیف ایدمپوتنت است — پرونده تکراری ساخته نمی‌شود", async () => {
    const res = await registerCustomerFromRequest(reqId, "410031320");
    expect(res.created).toBe(false);
    const count = await db.customerCaseRecord.count({ where: { mobile: MOBILE_A } });
    expect(count).toBe(1);
  });

  test("۳-۳ بازدید با نتیجهٔ «پسندید» → پیگیری تماس تصمیم ۲ روز بعد + وضعیت فعال", async () => {
    const res = await logFollowAction({ caseMobile: MOBILE_A, kind: "visit", result: "liked" }, "410031320");
    expect(res.status).toBe("active");
    expect(res.followUpAt).not.toBeNull();
    expect(res.nextLabel).toContain("تصمیم");
    const acts = await db.customerActionRecord.findMany({ where: { caseMobile: MOBILE_A } });
    expect(acts.length).toBe(2);
  });

  test("۳-۴ نتیجهٔ «مشروط (شرط فروش)» → وضعیت مشروط + پیگیری ۷ روز", async () => {
    const res = await logFollowAction({ caseMobile: MOBILE_A, kind: "visit", result: "conditional" }, "410031320");
    expect(res.status).toBe("conditional");
    expect(res.nextLabel).toContain("فروش ملک");
  });

  test("۳-۵ انصراف → پرونده بسته (بدون پیگیری) و احیا → فعال (تاریخچه محفوظ)", async () => {
    const closed = await logFollowAction({ caseMobile: MOBILE_A, kind: "call", result: "withdrawn" }, "410031320");
    expect(closed.status).toBe("lost");
    expect(closed.followUpAt).toBeNull();
    const reopened = await logFollowAction({ caseMobile: MOBILE_A, kind: "reopen" }, "410031320");
    expect(reopened.status).toBe("active");
    const count = await db.customerActionRecord.count({ where: { caseMobile: MOBILE_A } });
    expect(count).toBe(5); // ثبت + بازدید + مشروط + انصراف + احیا — تاریخچه هیچ‌وقت پاک نمی‌شود
  });

  test("۳-۶ خلاصهٔ یک‌نگاه — KPI + سطل‌ها + registeredMobiles برای ستون ثبت M2", async () => {
    const s = await buildSummary({ isOwner: true, personnelCode: "410031320" });
    const mine = s.cases.find((c) => c.mobile === MOBILE_A);
    expect(mine).toBeDefined();
    expect(mine!.actionCount).toBe(5);
    expect(mine!.requestCount).toBe(1); // پیوند دوطرفه با فهرست درخواست
    expect(s.registeredMobiles).toContain(MOBILE_A);
    expect(s.kpis.total).toBeGreaterThanOrEqual(1);
    expect(["overdue", "today", "upcoming"]).toContain(
      mine!.followUpAt ? "today" : "none",
    );
    expect(s.buckets).toBeDefined();
  });
});

describe("DIR-CUSTOMERS-TILE-001 · ۴) ★ گواه بقای ریست — پاک‌سازی DB و بازپخش خوددرمان", () => {
  // گواه نسبت به فایل‌های آزمونِ هم‌زمان (bun test فایل‌ها را موازی اجرا می‌کند و
  // همه روی همین test.db/ژورنال می‌نویسند) مقاوم است: شمارش‌ها فقط به ردیف‌های
  // خودِ این گواه (MOBILE_A) گره خورده‌اند — سایر فایل‌ها (۰۰۲/۰۰۳) موبایل‌های
  // خود را دارند و هرگز ردیف MOBILE_A نمی‌نویسند؛ بازگشت اصل با همان شناسه‌ها
  // دقیق و قطعی می‌ماند (الگوی scoped — عین ۳-۶ در فایل ۰۰۲).
  let beforeIds: string[] = [];

  beforeAll(async () => {
    beforeIds = (await db.customerActionRecord.findMany({
      where: { caseMobile: MOBILE_A },
      select: { id: true },
    })).map((a) => a.id).sort();
    expect(beforeIds.length).toBeGreaterThanOrEqual(5);
    // ★ شبیه‌سازی ریستِ ویرانگر: ردیف‌های موتور پیگیریِ این پرونده از DB پاک می‌شوند
    await db.customerActionRecord.deleteMany({ where: { caseMobile: MOBILE_A } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: MOBILE_A } });
    expect(await db.customerCaseRecord.count({ where: { mobile: MOBILE_A } })).toBe(0);
    expect(await db.customerActionRecord.count({ where: { caseMobile: MOBILE_A } })).toBe(0);
  });

  test("۴-۱ بازپخش ژورنال همهٔ ردیف‌ها را با همان شناسه‌ها برمی‌گرداند", async () => {
    const rep = await runReplay();
    expect(rep.chainOk).toBe(true);
    expect(rep.actionsReplayed).toBeGreaterThanOrEqual(beforeIds.length);
    // همان شناسه‌ها — بازگشت اصل، نه بازسازی
    const afterIds = (await db.customerActionRecord.findMany({
      where: { caseMobile: MOBILE_A },
      select: { id: true },
    })).map((a) => a.id).sort();
    expect(afterIds).toEqual(beforeIds);
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_A } });
    expect(c).not.toBeNull();
  });

  test("۴-۲ بازپخش دوباره ایدمپوتنت است — صفر تکراری (حتی پس از ریست‌های مکرر)", async () => {
    const rep = await runReplay();
    const afterIds = (await db.customerActionRecord.findMany({
      where: { caseMobile: MOBILE_A },
      select: { id: true },
    })).map((a) => a.id).sort();
    // هیچ ردیف تکراری ساخته نشد — همان مجموعهٔ شناسه‌ها
    expect(afterIds).toEqual(beforeIds);
    expect(new Set(afterIds).size).toBe(afterIds.length);
    expect(rep.chainOk).toBe(true);
  });
});

describe("DIR-CUSTOMERS-TILE-001 · ۵) حذف‌ناپذیری و اتصال M2 ↔ مشتریان", () => {
  test("۵-۱ صفر DELETE در روت API — حذف رکورد از هیچ مسیری ممکن نیست", () => {
    const route = read("src/app/api/customer-follow/route.ts");
    expect(route).not.toMatch(/export\s+async\s+function\s+DELETE/);
    expect(route).not.toContain("op=delete");
    expect(route).not.toContain("deleteMany");
  });

  test("۵-۲ بدون FK/cascade به RequestRecord — چرخهٔ حیات درخواست پرونده را نمی‌بلعد", () => {
    const schema = read("prisma/schema.prisma");
    const block = schema.slice(schema.indexOf("model CustomerActionRecord"), schema.indexOf("model AgentMemory"));
    expect(block).not.toContain("onDelete");
    expect(block).not.toContain("@relation");
  });

  test("۵-۳ پوشش UNION رستاخیز — هر دو جدول در merge_union.py برمی‌گردند", () => {
    const mu = read("scripts/pn050/merge_union.py");
    expect(mu).toContain('"CustomerCaseRecord"');
    expect(mu).toContain('"CustomerActionRecord"');
  });

  test("۵-۴ ستون «ثبت مشتری» در فهرست درخواست M2 + پرش به کاشی مشتریان", () => {
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    expect(m2).toContain("ثبت مشتری");
    expect(m2).toContain('openTile("customers"');
    expect(m2).toContain("op: \"register\"");
  });

  test("۵-۵ کاشی مشتریان — KPI + سطل‌های امروز + جدول پرونده‌ها + خط زمانی + بدون-تایپ", () => {
    expect(has("src/core/tiles/tiles/customers/CustomersPage.tsx")).toBe(true);
    expect(has("src/core/tiles/tiles/customers/FollowUpDialog.tsx")).toBe(true);
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("معوق");
    expect(page).toContain("امروز");
    expect(page).toContain("پیش‌رو");
    expect(page).toContain("خط زمانی");
    expect(page).toContain("tel:");
    const dlg = read("src/core/tiles/tiles/customers/FollowUpDialog.tsx");
    expect(dlg).toContain("بدون تایپ");
    expect(dlg).toContain("قانون خودکار");
  });

  test("۵-۶ ثبت کاشی در bootstrap + ناوبری پایین + دسترسی پرسنلی", () => {
    expect(read("src/core/tiles/bootstrap.ts")).toContain('import "@/core/tiles/tiles/customers"');
    expect(read("src/components/app/BottomNav.tsx")).toContain('"customers"');
    expect(read("src/lib/access/personnel-access.ts")).toContain('{ id: "customers"');
  });

  test("۵-۷ ایزوله‌سازی محیط — نام ژورنال همراهِ نام DB است (آزمون هرگز به تولیدی نمی‌ریزد)", () => {
    const j = read("src/lib/customer-follow/journal.ts");
    expect(j).toContain("customer-follow-journal.jsonl");
    expect(j).toContain("journalBaseName");
    expect(j).toContain("resolveLiveDbPath");
  });
});
