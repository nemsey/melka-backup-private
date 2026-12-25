/**
 * tests/dir-css-resilience-001.test.ts — گام اول مالک (۲ دی ۱۴۰۵ · ۱۰:۵۰)
 * ---------------------------------------------------------------------------
 * ریشه‌یابی «ظاهر اپلیکیشن سیاه و سفید شده و به هم ریخته»:
 *   شاهد زندهٔ اسکرین‌شات گوشی مالک: DOM کامل رندر شده (متن‌ها/کارت‌ها درست)،
 *   فقط استایل از دست رفته — فونت سیستمی، کارت‌های خاکستری، بدون گرادیان.
 *   کالبدشکافی: HTML و JS و فونت‌ها می‌رسند ولی چانک CSS اصلی (۲۶۱KB هش‌محور)
 *   در مسیر پراکسی پیش‌نمایش → گوشی مالک شکسته می‌شود (ERR_INVALID_RESPONSE
 *   هم‌خانوادهٔ همین پراکسی است: 403 FCCommonError گذرا).
 *
 * درمان چندلایه (رگرسیون این فایل):
 *   الف) SW: چانک‌های /_next/static/ — شبکه اول + کش پایدار runtime پشتیبان
 *        (URL هش‌محور = بایت‌های کش همیشه معتبر؛ HTML همچنان هرگز کش نمی‌شود)
 *   ب) layout.tsx: نگهبان استایل‌شیت درون‌خطی — پروب «hidden»، تلاش مجدد ×۳
 *        با cache-buster، روکش فارسی با دکمهٔ «تلاش مجدد» در شکست نهایی
 *
 * اجرا: bun test tests/dir-css-resilience-001.test.ts
 */

import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const REPO = join(import.meta.dir, "..");
const SW = readFileSync(join(REPO, "public/sw.js"), "utf8");
const LAYOUT = readFileSync(join(REPO, "src/app/layout.tsx"), "utf8");

describe("DIR-CSS-RESILIENCE-001 · الف) SW — کش پشتیبان چانک‌های هش‌محور", () => {
  test("A-1: کش runtime پایدار تعریف شده و در activate پاک نمی‌شود", () => {
    expect(SW).toContain('const RUNTIME_CHUNK_CACHE = "melk-dash-rt-chunks-v1"');
    expect(SW).toContain("k !== STATIC_CACHE && k !== RUNTIME_CHUNK_CACHE");
  });

  test("A-2: مسیر /_next/static/ در fetch handler پوشش داده شده است (شبکه اول)", () => {
    expect(SW).toContain('url.pathname.startsWith("/_next/static/")');
    expect(SW).toContain("DIR-CSS-RESILIENCE-001");
  });

  test("A-3: در شکست شبکه، پاسخ از کش پشتیبان سرو می‌شود", () => {
    expect(SW).toMatch(/\.catch\(\(\) =>\s*caches/);
    expect(SW).toContain("caches.match(request)");
    expect(SW).toContain("caches.open(RUNTIME_CHUNK_CACHE)");
  });

  test("A-4: قانون PN-031-E دست‌نخورده — HTML و /api هرگز کش نمی‌شوند", () => {
    // مسیر /api عمداً respondWith نمی‌شود
    expect(SW).toContain('url.pathname.startsWith("/api/")');
    // HTML در IMMUTABLE_ASSETS نیست و only-network می‌ماند
    expect(SW).toContain("HTML هرگز کش نمی‌شود");
  });
});

describe("DIR-CSS-RESILIENCE-001 · ب) نگهبان استایل‌شیت در layout", () => {
  test("B-1: اسکریپت نگهبان درون‌خطی در head تزریق می‌شود", () => {
    expect(LAYOUT).toContain("CSS_WATCHDOG_JS");
    expect(LAYOUT).toContain('id="melka-css-watchdog"');
    expect(LAYOUT).toContain("melka-critical-boot");
  });

  test("B-2: پروب تشخیص اعمال استایل (کلاس hidden) موجود است", () => {
    expect(LAYOUT).toContain('p.className = "hidden"');
    expect(LAYOUT).toContain("getComputedStyle(p).display");
  });

  test("B-3: تلاش مجدد با cache-buster حداکثر ۳ بار", () => {
    expect(LAYOUT).toContain("MAX_RETRY = 3");
    expect(LAYOUT).toContain("cssretry=");
  });

  test("B-4: روکش راهنمای فارسی با دکمهٔ تلاش مجدد در شکست نهایی", () => {
    expect(LAYOUT).toContain("melka-css-watchdog-overlay");
    expect(LAYOUT).toContain("استایل برنامه بارگذاری نشد");
    expect(LAYOUT).toContain("تلاش مجدد");
  });
});
