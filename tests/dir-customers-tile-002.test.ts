/**
 * گاردهای DIR-CUSTOMERS-TILE-002 — بازخورد شورا ۲۰۲۶-۱۲-۳۰ (سه گام)
 * ---------------------------------------------------------------------------
 * گام اول · بند ۱ — رخدادنگار «چانک ۴۰۴»: رخداد شفاف دیپلوی گذشته در هیچ لاگی
 *   ثبت نشده بود؛ اکنون رخدادنگار دیرپا + پوشش proxy + نمایش در health گارد می‌شود.
 * گام اول · بند ۲ — گارد «توقف دیپلوی در زمان پاک‌سازی پلتفرم» در ws-build-daemon.py.
 * گام دوم — آزمون تخریبی ماهانه روی کپی DB تولیدی (اسکریپت + تست gated + لاگ).
 * گام سوم · ثانیاً — توضیحات در دیالوگ ثبت نتیجه + نمایش فونت‌ریز در خط زمانی.
 * گام سوم · ثالثاً — سرستون چسبان جدول پرونده‌ها (قانون P6525 — بدون پوشش زائد).
 * گام سوم · رابعاً — ستون‌های قیمت/منطقه از فهرست درخواست (اسنپ‌شات + ژورنال + بازپخش).
 * گام سوم · خامساً — نام کامل مشتری + کلیدهای هم‌اندازه تماس/ثبت در یک سطر.
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync, existsSync, rmSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const ROOT = "/home/z/my-project";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const has = (p: string) => existsSync(join(ROOT, p));

// ── گام اول · رخدادنگار چانک-۴۰۴ (ماژول خالص — با ریشهٔ موقت) ──
import { logChunk404, readChunkEvents, chunk404Summary, chunkEventPaths } from "../src/lib/monitoring/chunk-events";

describe("DIR-CUSTOMERS-TILE-002 · گام ۱-الف) رخدادنگار چانک-۴۰۴", () => {
  test("۱-الف-۱ ثبت دیرپا در هر دو مقصد + خواندن بازگشتی + خلاصهٔ ۷روزه", () => {
    const root = mkdtempSync(join(tmpdir(), "chunk-ev-"));
    const paths = chunkEventPaths(root);
    // ثبت دو مسیر یکتا
    expect(logChunk404("/_next/static/chunks/aaa-test-missing.js", root)).toBe(true);
    expect(logChunk404("/_next/static/chunks/bbb-test-missing.css", root)).toBe(true);
    // هر دو مقصد نوشته شده‌اند
    expect(readFileSync(paths.primary, "utf8").trim().split("\n")).toHaveLength(2);
    expect(existsSync(paths.fortress)).toBe(true);
    // خواندن بازگشتی
    const evs = readChunkEvents(100, root);
    expect(evs).toHaveLength(2);
    expect(evs[0].v).toBe(1);
    expect(evs[0].path).toBe("/_next/static/chunks/aaa-test-missing.js");
    expect(evs[1].path).toBe("/_next/static/chunks/bbb-test-missing.css");
    // خلاصهٔ کشف‌پذیر برای health
    const s = chunk404Summary(root);
    expect(s.count7d).toBe(2);
    expect(s.lastPath).toBe("/_next/static/chunks/bbb-test-missing.css");
    expect(s.lastAt).not.toBeNull();
  });

  test("۱-الف-۲ ضد-سیلاب: همان مسیر در پنجرهٔ ۳۰دقیقه فقط یک رویداد", () => {
    const root = mkdtempSync(join(tmpdir(), "chunk-ev-"));
    expect(logChunk404("/_next/static/chunks/dup-check.js", root)).toBe(true);
    expect(logChunk404("/_next/static/chunks/dup-check.js", root)).toBe(false);
    expect(logChunk404("/_next/static/chunks/dup-check.js", root)).toBe(false);
    // مسیر متفاوت بی‌تأثیر از پنجرهٔ قبلی
    expect(logChunk404("/_next/static/chunks/other-check.js", root)).toBe(true);
    expect(readChunkEvents(100, root)).toHaveLength(2);
  });

  test("۱-الف-۳ خطوط خراب/ناقص بی‌صدا رد می‌شوند (خواندن هرگز نمی‌اندازد)", () => {
    const root = mkdtempSync(join(tmpdir(), "chunk-ev-"));
    const paths = chunkEventPaths(root);
    mkdirSync(join(root, "db"), { recursive: true });
    writeFileSync(paths.primary, "این خط خراب است\n{ناقص\n" + JSON.stringify({ v: 1, ts: new Date().toISOString(), path: "/_next/static/chunks/ok.js", buildId: null }) + "\n");
    const evs = readChunkEvents(100, root);
    expect(evs).toHaveLength(1);
    expect(evs[0].path).toBe("/_next/static/chunks/ok.js");
  });

  test("۱-الف-۴ proxy پوشش /_next/static دارد و پیش از ۴۰۴ رخداد ثبت می‌کند", () => {
    const proxy = read("src/proxy.ts");
    expect(proxy).toContain('"/_next/static/:path*"');
    expect(proxy).toContain("logChunk404");
    expect(proxy).toContain('path.startsWith("/_next/static/")');
    // هرگز سرو‌دهی را نمی‌شکند — بدنهٔ گارد در try/catch
    expect(proxy).toMatch(/catch\s*\{/);
  });

  test("۱-الف-۵ health خلاصهٔ چانک-۴۰۴ را نشان می‌دهد (کشف الگو بدون جست‌وجوی لاگ)", () => {
    const health = read("src/app/api/health/route.ts");
    expect(health).toContain("chunk404");
    expect(health).toContain("chunk404Summary");
    // best-effort — شکست خواندن health را نمی‌اندازد
    expect(health).toMatch(/catch\s*\{/);
  });

  test("۱-ب-۱ گارد توقف دیپلوی + رخدادنگار دیپلوی + ادغام چانک + پروب در دیمن بیلد", () => {
    const daemon = read("scripts/ws-build-daemon.py");
    // گارد توقف (بند ۲ شورا)
    expect(daemon).toContain("ensure_platform_stable");
    expect(daemon).toContain("platform_unstable");
    expect(daemon).toContain("abort_platform_unstable");
    // رخدادنگار دیرپای دیپلوی — دو مقصد
    expect(daemon).toContain("deploy-events.jsonl");
    expect(daemon).toContain("FORTRESS");
    // درمان ریشه‌ای پنجرهٔ ۴۰۴: ادغام چانک‌های نسل قبل + پروب پس از ری‌استارت
    expect(daemon).toContain("merge_old_static_into_build");
    expect(daemon).toContain("probe_static_chunk");
    expect(daemon).toContain("head_changed_midbuild");
  });
});

// ── گام دوم — آزمون تخریبی ماهانه روی کپی DB تولیدی ──
describe("DIR-CUSTOMERS-TILE-002 · گام ۲) آزمون تخریبی ماهانه (Regression قانون ۷)", () => {
  test("۲-۱ اسکریپت ماهانهٔ کپی‌گیر + گزارش‌نویس موجود است", () => {
    expect(has("scripts/dir-customers-tile-001/chaos_monthly.py")).toBe(true);
    const py = read("scripts/dir-customers-tile-001/chaos_monthly.py");
    // هرگز خود DB تولیدی را لمس نمی‌کند — همیشه کپی
    expect(py).toContain("sqlite3"); // backup API — نه کپی خام WAL
    expect(py).toContain("chaos");
    expect(py).toMatch(/refuse|امتناع|تولیدی/);
  });

  test("۲-۲ تست تخریبی gated — بدون MELKA_CHAOS_DB اجرا نمی‌شود (ایمنی تولید)", () => {
    const t = read("tests/dir-customers-chaos-monthly.test.ts");
    expect(t).toContain("MELKA_CHAOS_DB");
    expect(t).toContain("test.skip");
    expect(t).toContain("chaos"); // نام DB کپی باید chaos داشته باشد
  });
});

// ── گام سوم · E2E روی DB آزمون — توضیحات + قیمت/منطقه + گواه بقای ریست ──
import { db } from "../src/lib/db";
import {
  registerCustomerFromRequest,
  logFollowAction,
  buildSummary,
  priceLabelFromRequest,
  regionLabelFromRequest,
} from "../src/lib/customer-follow/store";
import { runReplay } from "../src/lib/customer-follow/replay";
import { primaryJournalPath, fortressJournalPath } from "../src/lib/customer-follow/journal";

const MOBILE_P = "09123334440";
const MOBILE_Q = "09123334441";

async function seedRequestRow(
  id: string,
  name: string,
  mobile: string,
  extra: { priceFrom?: number; priceTo?: number; areaNamesJson?: string },
): Promise<string> {
  await db.requestRecord.upsert({
    where: { id },
    create: {
      id,
      source: "manual",
      customerName: name,
      customerMobile: mobile,
      actorCode: "410031320",
      status: "ready",
      priceFrom: extra.priceFrom ?? null,
      priceTo: extra.priceTo ?? null,
      areaNamesJson: extra.areaNamesJson ?? null,
    },
    update: {
      customerName: name,
      customerMobile: mobile,
      priceFrom: extra.priceFrom ?? null,
      priceTo: extra.priceTo ?? null,
      areaNamesJson: extra.areaNamesJson ?? null,
    },
  });
  return id;
}

describe("DIR-CUSTOMERS-TILE-002 · گام ۳) E2E — قیمت/منطقه از فهرست درخواست + توضیحات", () => {
  beforeAll(async () => {
    // پاک‌سازی آزمون‌های قبلی (فقط موبایل‌های خود این تست — DB آزمون)
    await db.customerActionRecord.deleteMany({ where: { caseMobile: { in: [MOBILE_P, MOBILE_Q] } } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: { in: [MOBILE_P, MOBILE_Q] } } });
    // شروع زنجیرهٔ تازه — ژورنال آزمون از هر دو مقصد (وگرنه اجراهای قبلی در
    // قلعه می‌مانند و بازپخش، ردیف‌های اضافه برمی‌گرداند — همان درس ایدمپوتنسی)
    try {
      rmSync(primaryJournalPath());
    } catch {
      /* نبود = خوب */
    }
    try {
      writeFileSync(fortressJournalPath(), "");
    } catch {
      /* best-effort */
    }
    await seedRequestRow("dir-customers-tile-002-req-p", "مشتری آزمون قیمت", MOBILE_P, {
      priceFrom: 1500000000,
      priceTo: 3000000000,
      areaNamesJson: JSON.stringify(["ولنجک", "الهیه", "تجریش"]),
    });
    await seedRequestRow("dir-customers-tile-002-req-q", "مشتری آزمون منطقه", MOBILE_Q, {
      areaNamesJson: JSON.stringify(["سعادت‌آباد"]),
    });
  });

  test("۳-۱ برچسب قیمت عین قالب ستون قیمت M2 — بدون «تومان» (گام اول بند ۲ · ۲۰۲۶-۱۲-۳۰)", () => {
    const both = priceLabelFromRequest({ priceFrom: 1500000000, priceTo: 3000000000 });
    expect(both).toContain("از");
    expect(both).toContain("تا");
    expect(both).not.toContain("تومان");
    expect(both).toMatch(/^از .+ تا .+$/);
    expect(priceLabelFromRequest({ priceFrom: null, priceTo: 500000000 })).toMatch(/^تا .+$/);
    expect(priceLabelFromRequest({ priceFrom: 100, priceTo: null })).toMatch(/^از .+$/);
    expect(priceLabelFromRequest({ priceFrom: null, priceTo: null })).toBeNull();
  });

  test("۳-۲ برچسب منطقه از areaNamesJson ساخته می‌شود", () => {
    expect(regionLabelFromRequest({ areaNamesJson: JSON.stringify(["ولنجک", "الهیه"]) })).toBe("ولنجک، الهیه");
    expect(regionLabelFromRequest({ areaNamesJson: "[]" })).toBeNull();
    expect(regionLabelFromRequest({ areaNamesJson: "خراب" })).toBeNull();
    expect(regionLabelFromRequest({ areaNamesJson: null })).toBeNull();
  });

  test("۳-۳ ثبت مشتری — اسنپ‌شات قیمت/منطقه از درخواست در پرونده می‌نشیند", async () => {
    const res = await registerCustomerFromRequest("dir-customers-tile-002-req-p", "410031320");
    expect(res.created).toBe(true);
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_P } });
    expect(c).not.toBeNull();
    expect(c!.priceLabel).toContain("از");
    expect(c!.priceLabel).toContain("تا");
    expect(c!.priceLabel).not.toContain("تومان");
    expect(c!.regionLabel).toBe("ولنجک، الهیه، تجریش");
  });

  test("۳-۴ ثبت دوباره (درخواست دیگر) — اسنپ‌شات نخست پایدار می‌ماند (backfill فقط در جا)", async () => {
    await seedRequestRow("dir-customers-tile-002-req-q2", "مشتری آزمون منطقه", MOBILE_Q, {
      priceFrom: 999000,
      priceTo: 1000000,
      areaNamesJson: JSON.stringify(["شهران"]),
    });
    await registerCustomerFromRequest("dir-customers-tile-002-req-q", "410031320");
    const second = await registerCustomerFromRequest("dir-customers-tile-002-req-q2", "410031320");
    expect(second.created).toBe(false); // همان مشتری — فقط پیوند
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_Q } });
    expect(c!.regionLabel).toBe("سعادت‌آباد"); // اسنپ‌شات نخستین درخواست
    expect(c!.priceLabel).toContain("۹۹۹"); // backfill قیمت که در درخواست اول نبود (رقم فارسی — faAmountFull)
    // درخواست‌ها پیوند خوردند
    const linked = JSON.parse(c!.linkedRequestIds!) as string[];
    expect(linked).toContain("dir-customers-tile-002-req-q");
    expect(linked).toContain("dir-customers-tile-002-req-q2");
  });

  test("۳-۵ توضیحات (ثانیاً شورا) — در اقدام ثبت و در خط زمانی/خلاصه برمی‌گردد", async () => {
    const res = await logFollowAction(
      {
        caseMobile: MOBILE_P,
        kind: "visit",
        result: "conditional",
        note: "تعهد پرداخت نقدی پس از فروش خانهٔ فعلی — همراه مادرش بازدید می‌کند",
      },
      "410031320",
    );
    expect(res.status).toBe("conditional");
    const acts = await db.customerActionRecord.findMany({ where: { caseMobile: MOBILE_P } });
    const noted = acts.find((a) => a.note !== null);
    expect(noted).toBeDefined();
    expect(noted!.note).toContain("تعهد پرداخت نقدی");
    // خلاصه — خط زمانی همان توضیحات را می‌برد
    const s = await buildSummary({ isOwner: true, personnelCode: "410031320" });
    const mine = s.cases.find((c) => c.mobile === MOBILE_P);
    expect(mine).toBeDefined();
    expect(mine!.priceLabel).not.toContain("تومان");
    expect(mine!.regionLabel).toBe("ولنجک، الهیه، تجریش");
    const noteItem = mine!.timeline.find((t) => t.note !== null);
    expect(noteItem).toBeDefined();
    expect(noteItem!.note).toContain("مادرش");
  });

  test("۳-۶ ★ گواه بقای ریست — پاک‌سازی هر دو ردیف و بازپخش با همان شناسه‌ها + قیمت/منطقه/توضیحات", async () => {
    const idsBefore = (await db.customerActionRecord.findMany({
      where: { caseMobile: { in: [MOBILE_P, MOBILE_Q] } },
      select: { id: true },
    })).map((a) => a.id).sort();
    const caseBefore = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_P } });
    expect(idsBefore.length).toBeGreaterThanOrEqual(3);
    // ★ شبیه‌سازی ریست ویرانگر — فقط ردیف‌های خود این تست
    await db.customerActionRecord.deleteMany({ where: { caseMobile: { in: [MOBILE_P, MOBILE_Q] } } });
    await db.customerCaseRecord.deleteMany({ where: { mobile: { in: [MOBILE_P, MOBILE_Q] } } });
    expect(await db.customerCaseRecord.count({ where: { mobile: MOBILE_P } })).toBe(0);
    // بازپخش خوددرمان
    await runReplay();
    const c = await db.customerCaseRecord.findUnique({ where: { mobile: MOBILE_P } });
    expect(c).not.toBeNull();
    expect(c!.id).toBe(caseBefore!.id); // همان شناسه — بازگشت اصل، نه بازسازی
    expect(c!.priceLabel).toBe(caseBefore!.priceLabel); // قیمت از ژورنال برگشت
    expect(c!.regionLabel).toBe(caseBefore!.regionLabel); // منطقه از ژورنال برگشت
    const idsAfter = (await db.customerActionRecord.findMany({
      where: { caseMobile: { in: [MOBILE_P, MOBILE_Q] } },
      select: { id: true },
    })).map((a) => a.id).sort();
    expect(idsAfter).toEqual(idsBefore);
    const noted = await db.customerActionRecord.findFirst({ where: { caseMobile: MOBILE_P, note: { not: null } } });
    expect(noted).not.toBeNull(); // توضیحات هم از ژورنال برگشت
    // بازپخش دوباره — صفر تکراری
    const rep = await runReplay();
    expect(await db.customerActionRecord.count({ where: { caseMobile: { in: [MOBILE_P, MOBILE_Q] } } })).toBe(idsBefore.length);
    expect(rep.chainOk).toBe(true);
  });
});

// ── گام سوم · گاردهای منبع UI (جای ستون‌ها / سرستون چسبان / چیدمان بدون-پوشش) ──
describe("DIR-CUSTOMERS-TILE-002 · گام ۳) گاردهای UI کاشی مشتریان و ستون M2", () => {
  test("۳-۷ ثالثاً — جدول پرونده‌ها: ظرف اسکرول از پریمیتیو P6525 (بدون پوشش زائد) ⇒ سرستون چسبان", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    // پوشش‌دهندهٔ زائد حذف شده است — پریمیتیو Table خودش max-h + thead sticky دارد
    expect(page).not.toMatch(/<div className="overflow-x-auto">\s*<Table>/);
    expect(page).toContain("<TableHeader>");
    expect(page).toContain("<TableHead"); // سرستون‌ها با پریمیتیو رندر می‌شوند (thead sticky + bg-card)
  });

  test("۳-۸ رابعاً — ستون‌های قیمت و منطقه بلافاصله پس از مشتری در جدول پرونده‌ها", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain('>قیمت</TableHead>');
    expect(page).toContain('>منطقه</TableHead>');
    const iCustomer = page.indexOf(">مشتری</TableHead>");
    const iPrice = page.indexOf(">قیمت</TableHead>");
    const iRegion = page.indexOf(">منطقه</TableHead>");
    const iLast = page.indexOf(">آخرین خدمت</TableHead>");
    expect(iCustomer).toBeGreaterThan(0);
    expect(iPrice).toBeGreaterThan(iCustomer);
    expect(iRegion).toBeGreaterThan(iPrice);
    expect(iLast).toBeGreaterThan(iRegion);
    // داده از درخواست — CaseView دارای فیلدهای اسنپ‌شات
    expect(page).toContain("c.priceLabel");
    expect(page).toContain("c.regionLabel");
    // ردیف خط زمانی = هر ۱۱ ستون
    expect(page).toContain('colSpan={11}');
  });

  test("۳-۹ ثانیاً — دیالوگ ثبت نتیجه دارای توضیحات اختیاری است و آن را می‌فرستد", () => {
    const dlg = read("src/core/tiles/tiles/customers/FollowUpDialog.tsx");
    expect(dlg).toContain("توضیحات");
    expect(dlg).toContain("Textarea");
    expect(dlg).toContain("NOTE_MAX");
    expect(dlg).toContain('note: note.trim() || null');
    // نمایش با فونت ریز در خط زمانی (CustomersPage)
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    expect(page).toContain("t.note");
    expect(page).toMatch(/text-\[10px\][^"]*">\s*\{t.note\}/);
  });

  test("۳-۱۰ گام اول بند ۹ — مشتری + وضعیت + تماس + ثبت نتیجه: یک سطر، یک اندازه فونت", () => {
    const page = read("src/core/tiles/tiles/customers/CustomersPage.tsx");
    // چهار عنصر در یک سطر: یک flex واحد با نام truncate + وضعیت + دو کلید
    expect(page).toMatch(/flex items-center gap-1\.5 min-w-0/);
    expect(page).toMatch(/truncate text-xs font-bold text-right/);
    expect(page).toMatch(/text-xs rounded-full border px-1\.5 py-0\.5 shrink-0/);
    // دو کلید هم‌اندازه: هر دو h-9 و text-xs و هم‌عرض حداقلی
    expect(page).toMatch(/px-3 h-9 min-w-\[84px\] text-xs font-bold/);
    expect(page).toMatch(/h-9 px-3 min-w-\[84px\] gap-1 text-xs font-bold/);
    // نام کامل در title پشتیبانی می‌شود ( accessibility)
    expect(page).toMatch(/title=\{c\.name \?\? c\.mobile\}/);
  });

  test("۳-۱۱ اولاً — ستون «ثبت مشتری» در M2 مابین شعبه و متقاضی (گارد در pn020-ب-۶ هم هست)", () => {
    const m2 = read("src/core/tiles/tiles/arm-request/ArmRequestsPage.tsx");
    const iBranch = m2.indexOf('>شعبه</TableHead>');
    const iReg = m2.indexOf('>ثبت مشتری</TableHead>');
    const iApplicant = m2.indexOf('>متقاضی</TableHead>');
    expect(iBranch).toBeGreaterThan(0);
    expect(iReg).toBeGreaterThan(iBranch);
    expect(iApplicant).toBeGreaterThan(iReg);
  });
});
