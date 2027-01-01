/**
 * dir-customers-chaos-monthly.test.ts — ★ آزمون تخریبی دوره‌ای (شورا · گام دوم · قانون ۷)
 * ------------------------------------------------------------------------------------------------
 * «یک بار آزمون تخریبی روی DB تولیدی انجام شد — عالی. این آزمون به‌صورت ماهانه
 * خودکار روی یک کپی از DB تولیدی اجرا شود (نه روی خود DB تولیدی) — تا تغییرات
 * آیندهٔ کد، مقاومت را نشکسته باشد. این هم یک regression است.»
 *
 * این فایل در اجرای عادی سوئیت «کاملاً skip» است؛ فقط ارکستراتور ماهانه
 * (scripts/dir-customers-tile-001/chaos_monthly.py) آن را با:
 *   MELKA_CHAOS_DB=<مسیر کپی> + DATABASE_URL=file:<همان کپی>
 * بیدار می‌کند. ایمنی تولید سه‌لایه (تست ۰):
 *   ۱. نام DB باید «chaos» داشته باشد   ۲. نباید custom.db / test.db باشد
 *   ۳. باید زیر db/ پروژه باشد
 *
 * سناریوی تخریبی روی کپی (عین سناریوی موفق ۲۰۲۶-۱۲-۲۹ اما ماهانه و خودکار):
 *   A) کاشت واقعی از درخواست‌های واقعیِ خود کپی (ثبت مشتری + اقدام + توضیحات)
 *   B) ★ حذف کامل هر دو جدول (شبیه‌سازی ریست ویرانگر)
 *   C) بازپخش خوددرمان — همه با همان شناسه‌ها برمی‌گردند
 *   D) بازپخش دوباره — صفر تکراری (ایدمپوتنت)
 *   E) خرابی عمدی ژورنال (زنجیرهٔ جعلی) — فقط پیشوند سالم بازپخش می‌شود
 */

import { describe, expect, test, beforeAll } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, resolve } from "node:path";

const CHAOS_DB = process.env.MELKA_CHAOS_DB ?? "";
const DB_URL = process.env.DATABASE_URL ?? "";
/** اجرای عادی سوئیت = کامل skip (ایمنی تولید) */
const enabled = Boolean(CHAOS_DB) && DB_URL.includes("chaos");
const maybe = enabled ? test : test.skip;

// ── ایمنی تولید (سه‌لایه — پیش از هر چیزی) ──
describe("آزمون تخریبی ماهانه · ۰) ایمنی تولید", () => {
  maybe("کپی chaos معتبر است — هرگز DB تولیدی/آزمون نیست", () => {
    const base = basename(CHAOS_DB);
    expect(base).toContain("chaos");
    expect(base.endsWith(".db")).toBe(true);
    expect(base).not.toBe("custom.db");
    expect(base).not.toBe("test.db");
    // DATABASE_URL به همان کپی اشاره می‌کند
    expect(DB_URL.replace(/^file:/, "").split("?")[0]).toContain(base);
    // زیر db/ پروژه
    const abs = isAbsolute(CHAOS_DB) ? CHAOS_DB : resolve(CHAOS_DB);
    expect(dirname(abs).replace(/\\/g, "/").endsWith("/db")).toBe(true);
  });
});

// ── E2E تخریبی روی کپی (ایمپورت فقط وقتی فعال است کار سنگین می‌کند — ایمپورت ماژول سبک است) ──
import { db } from "../src/lib/db";
import { registerCustomerFromRequest, logFollowAction, buildSummary } from "../src/lib/customer-follow/store";
import { runReplay } from "../src/lib/customer-follow/replay";
import { primaryJournalPath, readJournalLines, verifyJournalChain } from "../src/lib/customer-follow/journal";

const NOTE_TEXT = "آزمون تخریبی ماهانه — شرح شرایط آزمون: تعهد فروش ملک فعلی پیش از خرید";

describe("آزمون تخریبی ماهانه · موتور بقای پیگیری مشتریان (روی کپی DB تولیدی)", () => {
  const registeredMobiles: string[] = [];
  let caseIdsBefore: string[] = [];
  let actionIdsBefore: string[] = [];
  let totalActionsAfterC = 0; // کل ردیف‌ها پس از بازپخش C (شامل میراث کپی prod — نه فقط خود تست)

  beforeAll(async () => {
    if (!enabled) return; // اجرای عادی سوئیت — هیچ کاشتی روی DB آزمون
    // A) کاشت واقعی از درخواست‌های واقعیِ خود کپی — ردیف‌هایی که موبایلِ متقاضی دارند
    const candidates = await db.requestRecord.findMany({
      where: { customerMobile: { not: null } },
      select: { id: true, customerMobile: true },
      take: 400,
    });
    const seen = new Set<string>();
    const picks: Array<{ id: string; mobile: string }> = [];
    for (const r of candidates) {
      const m = (r.customerMobile ?? "").replace(/\D/g, "");
      if (m.length < 10 || seen.has(m)) continue;
      seen.add(m);
      picks.push({ id: r.id, mobile: m });
      if (picks.length >= 8) break;
    }
    expect(picks.length).toBeGreaterThanOrEqual(1); // DB واقعی همیشه موبایل دارد
    for (const p of picks) {
      const res = await registerCustomerFromRequest(p.id, "CHAOS-MONTHLY");
      if (res.ok) registeredMobiles.push(res.mobile);
    }
    expect(registeredMobiles.length).toBeGreaterThanOrEqual(1);
    // یک اقدام با نتیجه + توضیحات روی نخستین پرونده (پوشش مسیر توضیحات)
    await logFollowAction(
      { caseMobile: registeredMobiles[0], kind: "visit", result: "conditional", note: NOTE_TEXT },
      "CHAOS-MONTHLY",
    );
    // شاهدهای پیش از تخریب
    const cases = await db.customerCaseRecord.findMany({
      where: { mobile: { in: registeredMobiles } },
      select: { id: true },
    });
    caseIdsBefore = cases.map((c) => c.id).sort();
    const actions = await db.customerActionRecord.findMany({
      where: { caseMobile: { in: registeredMobiles } },
      select: { id: true },
    });
    actionIdsBefore = actions.map((a) => a.id).sort();
    expect(caseIdsBefore.length).toBeGreaterThanOrEqual(1);
    expect(actionIdsBefore.length).toBeGreaterThanOrEqual(2);
  }, 30000); // DIR-CHAOS-COLD-001: محیط سرد (نصب تازه deps) کاشت می‌تواند >5s شود

  maybe("A) پس از کاشت — خلاصه سالم و زنجیرهٔ ژورنال معتبر است", async () => {
    const s = await buildSummary({ isOwner: true, personnelCode: "CHAOS-MONTHLY" });
    for (const m of registeredMobiles) expect(s.registeredMobiles).toContain(m);
    const chain = verifyJournalChain(readJournalLines(primaryJournalPath()));
    expect(chain.ok).toBe(true);
  }, 30000);

  maybe("B) ★ تخریب کامل — هر دو جدول صفر می‌شوند", async () => {
    await db.customerActionRecord.deleteMany({});
    await db.customerCaseRecord.deleteMany({});
    expect(await db.customerCaseRecord.count()).toBe(0);
    expect(await db.customerActionRecord.count()).toBe(0);
  }, 30000);

  maybe("C) بازپخش خوددرمان — همه با همان شناسه‌ها برمی‌گردند (شامل توضیحات)", async () => {
    const rep = await runReplay();
    // بازپخش همهٔ خطوط ژورنال را برمی‌گرداند: کاشتِ خود تست + میراث کپی prod
    // (ردیف‌های واقعی دیروز) — شاهد اصلی، بازگشت «همهٔ» ردیف‌های پاک‌شده است
    expect(rep.actionsReplayed).toBeGreaterThanOrEqual(actionIdsBefore.length);
    expect(rep.casesReplayed).toBeGreaterThanOrEqual(caseIdsBefore.length);
    const cases = await db.customerCaseRecord.findMany({
      where: { mobile: { in: registeredMobiles } },
      select: { id: true },
    });
    expect(cases.map((c) => c.id).sort()).toEqual(caseIdsBefore);
    const noted = await db.customerActionRecord.findFirst({ where: { note: { not: null } } });
    expect(noted).not.toBeNull();
    expect(noted!.note).toContain("آزمون تخریبی");
    totalActionsAfterC = await db.customerActionRecord.count(); // میراث + کاشت — شاهد ایدمپوتنسی D
  }, 30000); // DIR-CHAOS-COLD-001: بازپخش روی DB ۸۸۴MB سرد تا ۸s — timeout صریح، پایان مسابقه با D

  maybe("D) بازپخش دوباره — صفر تکراری (ایدمپوتنت پس از ریست‌های مکرر)", async () => {
    const rep = await runReplay();
    expect(rep.actionsReplayed).toBe(0);
    expect(rep.casesReplayed).toBe(0);
    // شمار کل ردیف‌ها دست‌نخورده (میراث کپی + کاشت — هیچ تکراری ساخته نشد)
    expect(await db.customerActionRecord.count()).toBe(totalActionsAfterC);
  }, 30000);

  maybe("E) خرابی عمدی ژورنال — زنجیرهٔ جعلی: فقط پیشوند سالم بازپخش می‌شود", async () => {
    const p = primaryJournalPath();
    const lines = readJournalLines(p);
    expect(lines.length).toBeGreaterThan(2);
    // دستکاری خط میانی: prevHash جعلی (زنجیره می‌شکند — گواه دستکاری‌ناپذیری)
    const forged = [...lines];
    forged[1] = { ...forged[1], prevHash: "0".repeat(64) };
    writeFileSync(p, forged.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const chain = verifyJournalChain(readJournalLines(p));
    expect(chain.ok).toBe(false); // زنجیره عمداً شکسته — کشف شد
    // بازپخش بدون کرش — فقط پیشوند سالمِ همان فایل خوانده می‌شود (گزارش files شاهد است)
    const rep = await runReplay();
    const primaryReport = rep.files.find((f) => f.path === p);
    expect(primaryReport).toBeDefined();
    expect(primaryReport!.ok).toBe(false); // شکست در همان فایل دستکاری‌شده کشف شد
    expect(primaryReport!.lines).toBeLessThan(lines.length); // فقط پیشوند سالم
  }, 30000);
});
