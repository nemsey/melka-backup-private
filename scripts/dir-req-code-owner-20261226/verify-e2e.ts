#!/usr/bin/env bun
/**
 * گارد E2E زنده — DIR-REQ-CODE-OWNER-2026-12-26 روی اپ زنده (:3000)
 * ---------------------------------------------------------------------------
 * گام ۱) M2 کارشناس: ردیف‌های RLM نام کارشناس واقعی + موبایل زیر نام (از رجیستری M4)
 *        M2 کد درخواست: نمایش فشردهٔ RLM-xxxxxxxx · AZM: بدون عنوان جعلی
 * گام ۲) M1: ستون مالک RLM صادقانه (بدون جعل) — ستون کارشناس پر
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens", { recursive: true });
const code = String(process.env.MASTER_ACCESS_CODE ?? "80211186");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 950 } })).newPage();

const results: Array<[boolean, string]> = [];
const check = (ok: boolean, label: string) => { results.push([ok, label]); console.log(`${ok ? "✓" : "✗"} ${label}`); };

await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1500);
await page.locator('input[type="password"]').first().fill(code);
await page.locator("button", { hasText: "ورود به ملکا" }).click();
await page.waitForTimeout(8000);

/** باز کردن پنل فیلتر (یک‌بار) + انتخاب چیپ دپارتمان */
let filtersPanelOpen = false;
async function filterByDept(deptLabel: string) {
  if (!filtersPanelOpen) {
    await page.locator("button", { hasText: "فیلتر فهرست درخواست" }).first().click();
    await page.waitForTimeout(900);
    filtersPanelOpen = true;
  }
  const chip = page.locator("#arm-request-departments-filter button").filter({ hasText: deptLabel }).first();
  await chip.click();
  await page.waitForTimeout(4500);
}

/** سلول‌های ستون کارشناس (td چهارم — پس از ردیف/کد/دپارتمان) */
async function actorCells(max = 30): Promise<string[]> {
  return page.evaluate((n) => {
    return Array.from(document.querySelectorAll("table tbody tr")).slice(0, n).map((tr) => {
      const tds = tr.querySelectorAll("td");
      return tds.length > 4 ? (tds[4]?.textContent ?? "").trim() : "";
    });
  }, max);
}

// ─── گام ۱: M2 — رویال‌ملک ───
await page.locator('button[aria-label*="درخواست"]').first().click();
await page.waitForTimeout(9000);
await filterByDept("RLM");
let text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/01-m2-rlm-expert.png" });

const rlmCells = await actorCells(30);
const realExperts = ["علی بابازاده", "رضا پولادی", "مهدیار فیضی", "سبحان یوسفیان", "آرش بنیادی", "فریبا دیندار"];
const foundExperts = realExperts.filter((n) => rlmCells.some((c) => c.includes(n)));
check(foundExperts.length >= 2, `M2 RLM: کارشناسان ثبت‌کنندهٔ واقعی در ستون کارشناس (${foundExperts.join(" · ") || "هیچ"} — از ${rlmCells.length} ردیف)`);
const rlmEmpty = rlmCells.filter((c) => c.includes("ثبت نشده")).length;
check(rlmCells.length > 0 && rlmEmpty <= Math.ceil(rlmCells.length * 0.1), `M2 RLM: پوشش کارشناس ≥۹۰٪ (تهی: ${rlmEmpty}/${rlmCells.length})`);
check(/RML-[0-9a-f]{8}(\D|$)/.test(text), "M2 RLM: کد درخواست فشرده (RML-xxxxxxxx) نمایش می‌یابد");
const telLinks = await page.evaluate(() => Array.from(document.querySelectorAll('a[href^="tel:"]')).map((a) => (a as HTMLAnchorElement).getAttribute("href")!.replace("tel:", "")));
const rlmExpertPhones = ["09904703515", "09145804895", "09144061662", "09051948971", "09364941075", "09051586534"];
const phoneHits = rlmExpertPhones.filter((p) => telLinks.includes(p));
check(phoneHits.length > 0, `M2 RLM: موبایل کارشناس زیر نام از رجیستری M4 (${phoneHits.join(", ") || "هیچ"})`);

// ─── گام ۱: M2 — آذرملک (پاک‌سازی جعلی) ───
await filterByDept("RLM"); // خاموش کردن RLM
await filterByDept("AZM"); // روشن کردن AZM
await page.waitForTimeout(2000);
text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/02-m2-azm-clean.png" });
const azmCells = await actorCells(30);
const bogus = azmCells.filter((c) => /^(آقای|اقای|آقا|خانم|دکتر|دکتز|مهندس)\s*(ثبت نشده.*)?$/.test(c.replace("ثبت نشده در سامانه", "").trim()) && !c.includes("ثبت نشده"));
const bogusFirstWord = azmCells.filter((c) => !c.includes("ثبت نشده") && c.length > 0 && c.length <= 12 && !c.includes("۰۹") && !c.includes("09"));
check(bogus.length === 0, `M2 AZM: هیچ عنوان متقاضی در ستون کارشناس نیست (${azmCells.length} ردیف وارسی)`);
check(bogusFirstWord.length === 0, `M2 AZM: هیچ نام‌کوچک جعلی در ستون کارشناس نیست (${bogusFirstWord.slice(0, 3).join("|") || "پاک"})`);
const azmEmpty = azmCells.filter((c) => c.includes("ثبت نشده")).length;
check(azmCells.length > 0 && azmEmpty === azmCells.length, `M2 AZM: کارشناس تهیِ صادقانه در همهٔ ردیف‌ها (${azmEmpty}/${azmCells.length} — منبع فیلد مشاور ندارد)`);

// ─── گام ۲: M1 — رویال‌ملک ───
await page.locator('button[aria-label*="آگهی"]').first().click();
await page.waitForTimeout(9000);
// فیلتر دپارتمان M1
await page.locator("button", { hasText: "فیلتر فهرست آگهی" }).first().click().catch(async () => {
  await page.locator("button", { hasText: "فیلتر" }).first().click();
});
await page.waitForTimeout(900);
const m1Chip = page.locator("#arm-listing-departments-filter button").filter({ hasText: "RLM" }).first();
await m1Chip.click().catch(() => undefined);
await page.waitForTimeout(4500);
text = await page.evaluate(() => document.body.innerText);
await page.screenshot({ path: "/home/z/my-project/download/DIR-REQ-CODE-OWNER-20261226/screens/03-m1-rlm-owner.png" });
check(/رضا پولادی|علی بابازاده|مهدیار فیضی|فریبا دیندار|آرش بنیادی|سبحان یوسفیان/.test(text), "M1 RLM: ستون کارشناس (مشاور آگهی) پر است");
// ستون مالک (td ششم) — صادقانه «—» بدون جعل
const m1OwnerCells = await page.evaluate(() =>
  Array.from(document.querySelectorAll("table tbody tr")).slice(0, 20).map((tr) => {
    const tds = tr.querySelectorAll("td");
    return tds.length > 5 ? (tds[5]?.textContent ?? "").trim() : "";
  }).filter(Boolean),
);
const fabricatedOwner = m1OwnerCells.filter((c) => c.trim() !== "—" && c.trim() !== "" && !/فروش|اجاره|معاوضه|پیش|مشارکت/.test(c));
check(m1OwnerCells.length > 0, `M1 RLM: ستون مالک رندر می‌شود (${m1OwnerCells.length} ردیف — عین منبع: ${[...new Set(m1OwnerCells)].slice(0, 3).join(" | ")})`);
check(fabricatedOwner.length === 0, "M1 RLM: صفر نام جعلی در ستون مالک (قانون ۱۶ — صداقت)");

await browser.close();
const failed = results.filter(([ok]) => !ok);
console.log(`\n═══ ${results.length - failed.length}/${results.length} گذر ═══`);
if (failed.length > 0) { console.log("شکست‌ها:", failed.map(([, l]) => l).join(" · ")); process.exit(1); }
