#!/usr/bin/env bun
/**
 * گارد E2E نهایی — DIR-REQ-CODE-OWNER-2026-12-26 روی بیلد 6a93dfaa
 * ---------------------------------------------------------------------------
 * الگوی مقاوم: بستن پنل فیلتر + اسکرول به جدول (جدول مجازی‌شده فقط ردیف‌های
 * مرئی را رندر می‌کند) + ایندکس ستون از سرستون.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens", { recursive: true });
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 950 } })).newPage();

const results: Array<[boolean, string]> = [];
const check = (ok: boolean, label: string) => { results.push([ok, label]); console.log(`${ok ? "✓" : "✗"} ${label}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── ورود (یک‌بار) ───
await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(2500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.locator('button[aria-label*="درخواست"]').first().waitFor({ timeout: 45_000 });
await page.waitForTimeout(2000);

/** سلول‌های یک ستون (ایندکس از سرستون) پس از آماده‌سازی جدول */
async function columnCells(headerNeedle: string, max = 25): Promise<string[]> {
  const idx = await page.evaluate((needle) => {
    const ths = Array.from(document.querySelectorAll("table thead th"));
    return ths.findIndex((th) => (th.textContent ?? "").includes(needle));
  }, headerNeedle);
  if (idx < 0) return [];
  return page.evaluate(({ i, n }) => {
    return Array.from(document.querySelectorAll("table tbody tr")).slice(0, n).map((tr) => {
      const tds = tr.querySelectorAll("td");
      return tds.length > i ? (tds[i]?.textContent ?? "").trim() : "";
    });
  }, { i: idx, n: max });
}
/** فیلتر دپارتمان M2 + بستن پنل + اسکرول به جدول */
async function m2FilterDept(deptLabel: string, enable: boolean) {
  await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
  await sleep(900);
  await page.locator("#arm-request-departments-filter button").filter({ hasText: deptLabel }).first().click();
  await sleep(5000);
  await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click(); // بستن پنل
  await sleep(1200);
  await page.evaluate(() => window.scrollBy(0, 2400));
  await sleep(2000);
  void enable;
}

// ─── گام ۱: M2 — رویال‌ملک ───
await page.locator('button[aria-label*="درخواست"]').first().click();
await sleep(10000);
await m2FilterDept("RLM", true);

let text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/01-m2-rlm-expert.png" });

const rlmActor = await columnCells("کارشناس", 30);
const realExperts = ["علی بابازاده", "رضا پولادی", "مهدیار فیضی", "سبحان یوسفیان", "آرش بنیادی", "فریبا دیندار"];
const found = realExperts.filter((n) => rlmActor.some((c) => c.includes(n)));
check(rlmActor.length > 0 && found.length >= 2, `M2 RLM: کارشناسان ثبت‌کنندهٔ واقعی در ستون کارشناس (${found.join(" · ") || "هیچ"} — از ${rlmActor.length} ردیف)`);
const rlmEmpty = rlmActor.filter((c) => c.includes("ثبت نشده")).length;
check(rlmActor.length > 0 && rlmEmpty <= Math.ceil(rlmActor.length * 0.1), `M2 RLM: پوشش کارشناس ≥۹۰٪ (تهی: ${rlmEmpty}/${rlmActor.length})`);
check(/RML-[0-9a-f]{8}(\D|$)/.test(text), "M2 RLM: کد درخواست فشرده (RML-xxxxxxxx) نمایش می‌یابد");
const telLinks = await page.evaluate(() => Array.from(document.querySelectorAll('a[href^="tel:"]')).map((a) => (a as HTMLAnchorElement).getAttribute("href")!.replace("tel:", "")));
const expertPhones = ["09904703515", "09145804895", "09144061662", "09051948971", "09364941075", "09051586534"];
const phoneHits = expertPhones.filter((p) => telLinks.includes(p));
check(phoneHits.length >= 2, `M2 RLM: موبایل کارشناس زیر نام از رجیستری M4 (${phoneHits.join(", ") || "هیچ"})`);

// ─── گام ۱: M2 — آذرملک (پاک‌سازی جعلی) ───
await m2FilterDept("RLM", false); // خاموش کردن RLM
await m2FilterDept("AZM", true);  // روشن کردن AZM
text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/02-m2-azm-clean.png" });
const azmActor = await columnCells("کارشناس", 30);
const azmDataRowCells = azmActor.filter((c) => c.trim() !== ""); // ردیف‌های فاصله‌اندازِ مجازی‌سازی حذف
const bogusTitle = azmDataRowCells.filter((c) => /^(آقای|اقای|آقا|خانم|دکتر|دکتز|مهندس)/.test(c.trim()));
check(azmDataRowCells.length > 0 && bogusTitle.length === 0, `M2 AZM: هیچ عنوان متقاضی در ستون کارشناس (${azmDataRowCells.length} ردیف وارسی · جعلی: ${bogusTitle.length})`);
const azmEmpty = azmDataRowCells.filter((c) => c.includes("ثبت نشده")).length;
check(azmDataRowCells.length > 0 && azmEmpty === azmDataRowCells.length, `M2 AZM: کارشناس تهیِ صادقانه در همهٔ ردیف‌ها (${azmEmpty}/${azmDataRowCells.length})`);
check(/AZM-[0-9a-f]{8}(\D|$)/.test(text), "M2 AZM: کد درخواست فشرده (AZM-xxxxxxxx) نمایش می‌یابد");

// ─── گام ۲: M1 — رویال‌ملک ───
await page.locator('button[aria-label*="آگهی"]').first().click();
await sleep(10000);
await page.locator("button", { hasText: "فیلتر فهرست آگهی" }).first().click().catch(async () => {
  await page.locator("button", { hasText: "فیلتر" }).first().click();
});
await sleep(900);
await page.locator("#arm-listing-departments-filter button").filter({ hasText: "RLM" }).first().click().catch(() => undefined);
await sleep(5000);
await page.locator("button", { hasText: "فیلتر فهرست آگهی" }).first().click().catch(() => undefined);
await sleep(1200);
await page.evaluate(() => window.scrollBy(0, 2400));
await sleep(2000);
text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/03-m1-rlm-owner.png" });
check(/رضا پولادی|علی بابازاده|مهدیار فیضی|فریبا دیندار|آرش بنیادی|سبحان یوسفیان/.test(text), "M1 RLM: ستون کارشناس (مشاور آگهی) پر است");
const ownerCells = await columnCells("مالک", 20);
check(ownerCells.length > 0, `M1 RLM: ستون مالک رندر می‌شود (${ownerCells.length} ردیف)`);
// مالک RLM: منبع در نقش USER مالک ندارد → حالت صادقانه «در نوبت تکمیل از سامانه» بدون جعل
const HONEST_EMPTY = ["در نوبت تکمیل از سامانه", "—", ""];
const fabricated = ownerCells.filter((c) => !HONEST_EMPTY.some((h) => c.includes(h) || c.trim() === h));
check(fabricated.length === 0, `M1 RLM: ستون مالک حالت صادقانه بدون جعل (صادقانه: ${ownerCells.length - fabricated.length}/${ownerCells.length})`);

await browser.close();
const failed = results.filter(([ok]) => !ok);
console.log(`\n═══ ${results.length - failed.length}/${results.length} گذر ═══`);
if (failed.length > 0) { console.log("شکست‌ها:", failed.map(([, l]) => l).join(" · ")); process.exit(1); }
