/**
 * tests/dir-mkt-public-004-relay.test.ts — سوئیت تخصصی دستور مالک DIR-MKT-PUBLIC-004
 * ---------------------------------------------------------------------------
 * دستور مالک (۲۰۲۶-۱۲-۲۰ · ۱۴۰۵/۰۹/۲۹):
 *   «داده‌های ضروری ملکا را از منابع عمومی ملکتون استخراج کن و در این راستا
 *    کدنصب رله ترموکس را بروزرسانی کن»
 * این سوئیت نسل T کدنصب رله را تثبیت می‌کند:
 *   TR-A) کلاس مهلت اختصاصی ملکتون (MKT_TIMEOUT=150ث) — ریشهٔ یافته‌شده از
 *         RelayQueue: صفحهٔ فهرست عمومی melketun.com از موبایل مالک ۲۵–۱۲۰ث
 *         اجرا می‌شود؛ کلاس سنگین ۵۰ث هر صفحه را با قطعِ‌زودهنگام + تلاش دوم
 *         هدر می‌داد. گارد: melketun.com/app پیش از کلاس‌بندی عمومی گرفته شود.
 *   TR-B) انتقال فشرده --compressed — صفحهٔ ۵۵۷KB فهرست به ~۶۰KB می‌رسد
 *         (~۱۰ برابر اقتصاد دیتای موبایل مالک در خزش ۲۱۳صفحه‌ای چهار فهرست).
 *         curl پاسخ gzip را خودش باز می‌کند → قرارداد bodyB64 تغییر نمی‌کند.
 *   TR-C) سازگاری عقبه: نسل‌های کهنهٔ بدون این دو ویژگی همچنان poll می‌کنند
 *         (پروتکل poll بدون تغییر) — فقط کارایی بهتر پس از نصب تازه.
 */

import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { buildInstallCommand, buildRelayScript } from "../src/lib/melk-api/relay-script";

const URL = "https://preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai";
const CODE = "deadbeefcafe0123456789abcdef0123";

const install = buildInstallCommand(URL, CODE);
const core = buildRelayScript({ serverUrl: "http://localhost:3000", deviceId: "sandbox-verify-mkt004", deviceSecret: "c".repeat(64), altServerUrl: "" });

const T = mkdtempSync(join(tmpdir(), "melka-mkt004-"));
const corePath = join(T, "core-relay.sh");
writeFileSync(corePath, core, "utf8");

/** کد خالص bash — بدون خطوط کامنت (سوزن‌های اثباتِ ک باید کد باشند نه متن) */
function bashCodeOf(s: string): string {
  return s.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
}
const coreCode = bashCodeOf(core);

/* ═══════════════════ TR-A — کلاس مهلت اختصاصی ملکتون ═══════════════════ */
describe("DIR-MKT-PUBLIC-004 · TR-A — کلاس مهلت ملکتون ۱۵۰ث", () => {
  test("MKT_TIMEOUT=150 تعریف شده است", () => {
    expect(coreCode).toContain("MKT_TIMEOUT=150");
  });

  test("is_mkt_host هر دو میزبان ملکتون را می‌شناسد و پیش از کلاس سنگین گرفته می‌شود", () => {
    expect(coreCode).toContain("is_mkt_host() {");
    // هر دو میزبان در الگوی case
    expect(coreCode).toMatch(/https:\/\/melketun\.com\/\*\|https:\/\/melketun\.app\/\*\)/);
    // شاخهٔ is_mkt_host در انتخاب مهلت، پیش از is_list بیاید
    const sel = coreCode.indexOf('elif is_mkt_host "$RURL"');
    const list = coreCode.indexOf('elif is_list "$RURL"');
    expect(sel).toBeGreaterThan(0);
    expect(list).toBeGreaterThan(sel);
    // مهلت شاخهٔ ملکتون = MKT_TIMEOUT
    expect(coreCode).toContain('local MAX_TIME="$MKT_TIMEOUT"');
  });

  test("شروع به کار بنر نسل T با شاهد مهلت ملکتون چاپ می‌شود", () => {
    expect(core).toContain("نسل T (DIR-MKT-PUBLIC-004)");
  });
});

/* ═══════════════════ TR-B — انتقال فشرده gzip ═══════════════════ */
describe("DIR-MKT-PUBLIC-004 · TR-B — انتقال فشرده --compressed", () => {
  test("curl با --compressed اجرا می‌شود (اقتصاد ~۱۰ برابری دیتای موبایل)", () => {
    expect(coreCode).toContain("--compressed");
    // در آرگومان‌های اصلی curl (نه فقط کامنت)
    expect(coreCode).toMatch(/ARGS=\(-sS --compressed --max-time/);
  });

  test("سند نسل T در سرآیند مولد ثبت است", () => {
    const head = core.slice(0, 6000);
    expect(head).toContain("DIR-MKT-PUBLIC-004");
  });
});

/* ═══════════════════ TR-C — سلامت ساختار و سازگاری ═══════════════════ */
describe("DIR-MKT-PUBLIC-004 · TR-C — سلامت و سازگاری عقبه", () => {
  test("اسکریپت تولیدی از نظر bash سالم است (bash -n)", () => {
    expect(() => execSync(`bash -n ${JSON.stringify(corePath)}`)).not.toThrow();
  });

  test("whitelist میزبان دست‌نخورده مانده (قلمرو قانون ۲۲)", () => {
    expect(coreCode).toContain("https://melketun.com/*)");
    expect(coreCode).toContain("https://melketun.app/*)");
    // خواب دفاع دولایه ملکتون سر جایش است
    const sleepCom = coreCode.indexOf("https://melketun.com/*)");
    expect(coreCode.slice(sleepCom, sleepCom + 80)).toContain("sleep 2");
  });

  test("کدنصب (install) هم می‌سازد و bash سالم دارد", () => {
    const installPath = join(T, "install.sh");
    writeFileSync(installPath, install, "utf8");
    expect(() => execSync(`bash -n ${JSON.stringify(installPath)}`)).not.toThrow();
  });
});
