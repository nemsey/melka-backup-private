/**
 * tests/dir-apk-melka-001.test.ts — گام دوم مالک (۲ دی ۱۴۰۵)
 * ---------------------------------------------------------------------------
 * «فایل apk قابل دانلود اپلیکیشن اندروید ملکا ساخته شود و در تنظیمات ملکا
 *  قرار گیرد» — رگرسیون ساخت و تحویل APK:
 *
 *   A) APK بومی ملکا (com.melka.app · WebView جاوای خالص):
 *      موجود در مخزن تحویل + امضای v2/v3 + شناسنامهٔ بیلد (aapt2 badging)
 *   B) مسیر سرو: روت /deliver — MIME صحیح APK + تصاویر inline (QR)
 *   C) UI تنظیمات: بخش «اپلیکیشن اندروید ملکا» + دکمهٔ دانلود + QR + ردیف رله
 *   D) پایداری تحویل: فایل‌ها gitignored در deliver-store (قانون فایل v3) و
 *      از درخت بیلد مستقل‌اند؛ بیلد قابل تکرار با اسکریپت مستند
 *
 * اجرا: bun test tests/dir-apk-melka-001.test.ts
 */

import { describe, test, expect } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const REPO = join(import.meta.dir, "..");
const APK = join(REPO, "deliver-store/apk/melka-app.apk");
const QR = join(REPO, "deliver-store/apk/qr-melka-app.png");
const ROUTE = readFileSync(join(REPO, "src/app/deliver/[...path]/route.ts"), "utf8");
const SECTION = readFileSync(join(REPO, "src/core/tiles/tiles/settings/AndroidAppSection.tsx"), "utf8");
const SETTINGS = readFileSync(join(REPO, "src/core/tiles/tiles/settings/SettingsPage.tsx"), "utf8");
const BUILD_SH = readFileSync(join(REPO, "scripts/dir-apk-melka-001/build-apk.sh"), "utf8");
const AAPT2 = "/home/z/android-sdk/build-tools/34/aapt2";
const APKSIGNER = "/home/z/android-sdk/build-tools/34/apksigner";

const APK_SHA_EXPECTED = "5063042611cc819088f8acbeace0789d1a68fc86302251c728cced6d8893dd72";

describe("DIR-APK-MELKA-001 · A) APK بومی ملکا", () => {
  test("A-1: فایل APK در مخزن تحویل موجود و معقول است", () => {
    expect(existsSync(APK)).toBe(true);
    const size = statSync(APK).size;
    // اپ WebView خالص (~۵۰KB) — بدون بسته‌های سنگین androidx/kotlin
    expect(size).toBeGreaterThan(20_000);
    expect(size).toBeLessThan(2_000_000);
  });

  test("A-2: شناسنامهٔ بیلد (aapt2 badging) — پکیج/نسخه/لیبل/آیکن صحیح", () => {
    const badging = execSync(`${AAPT2} dump badging "${APK}"`, { encoding: "utf8" });
    expect(badging).toContain("package: name='com.melka.app'");
    expect(badging).toContain("versionName='1.0.0'");
    expect(badging).toContain("sdkVersion:'26'");
    expect(badging).toContain("targetSdkVersion:'34'");
    expect(badging).toContain("application-label:'ملکا'");
    expect(badging).toContain("launchable-activity: name='com.melka.app.MainActivity'");
  });

  test("A-3: امضای v2/v3 با keystore مالک تایید می‌شود", () => {
    const verify = execSync(`${APKSIGNER} verify --verbose "${APK}" 2>&1`, { encoding: "utf8" });
    expect(verify).toContain("Verified using v2 scheme (APK Signature Scheme v2): true");
    expect(verify).toContain("Verified using v3 scheme (APK Signature Scheme v3): true");
    const certs = execSync(`${APKSIGNER} verify --print-certs "${APK}" 2>&1`, { encoding: "utf8" });
    expect(certs).toContain("CN=Melka Relay");
  });

  test("A-4: اثر انگشت sha256 با شاهد بیلد یکی است (صفر سنتز)", () => {
    const actual = createHash("sha256").update(readFileSync(APK)).digest("hex");
    expect(actual).toBe(APK_SHA_EXPECTED);
  });

  test("A-5: QR دانلود موجود است (تصویر معتبر)", () => {
    expect(existsSync(QR)).toBe(true);
    expect(statSync(QR).size).toBeGreaterThan(500);
    expect(statSync(QR).size).toBeLessThan(50_000);
  });
});

describe("DIR-APK-MELKA-001 · B) مسیر سرو /deliver", () => {
  test("B-1: MIME صحیح APK در روت تحویل ثبت شده است", () => {
    expect(ROUTE).toContain('".apk": "application/vnd.android.package-archive"');
  });

  test("B-2: تصاویر inline سرو می‌شوند (QR قابل مشاهده — نه دانلود اجباری)", () => {
    expect(ROUTE).toContain("INLINE_EXTS");
    expect(ROUTE).toContain('".png"');
  });

  test("B-3: مخزن تحویل همان deliver-store است (قانون فایل v3)", () => {
    expect(ROUTE).toContain("deliver-store");
  });
});

describe("DIR-APK-MELKA-001 · C) UI تنظیمات ملکا", () => {
  test("C-1: بخش اپ اندروید در صفحهٔ تنظیمات رندر می‌شود", () => {
    expect(SETTINGS).toContain("AndroidAppSection");
    expect(SETTINGS).toContain("DIR-APK-MELKA-001");
  });

  test("C-2: دکمهٔ دانلود + مسیر پایدار + QR درون‌خطی + ردیف اپ رله", () => {
    expect(SECTION).toContain('href: "/deliver/apk/melka-app.apk"');
    expect(SECTION).toContain('download="melka-app.apk"');
    expect(SECTION).toContain('src="/deliver/apk/qr-melka-app.png"');
    expect(SECTION).toContain('href: "/deliver/pn031d/melka-relay.apk"');
    expect(SECTION).toContain("APK_INFO");
  });

  test("C-3: شاهد زندهٔ موجودیت فایل (HEAD) در UI فعال است", () => {
    expect(SECTION).toContain('method: "HEAD"');
  });
});

describe("DIR-APK-MELKA-001 · D) پایداری و تکرارپذیری", () => {
  test("D-1: اسکریپت بیلد مستند — ابزارها/امضا/مسیر تحویل", () => {
    expect(BUILD_SH).toContain("aapt2");
    expect(BUILD_SH).toContain("zipalign");
    expect(BUILD_SH).toContain("apksigner");
    expect(BUILD_SH).toContain("melka-relay.jks");
    expect(BUILD_SH).toContain("deliver-store/apk");
  });

  test("D-2: مخزن تحویل gitignored است — بیلد را متورم نمی‌کند (قانون فایل v3)", () => {
    const gi = readFileSync(join(REPO, ".gitignore"), "utf8");
    expect(gi).toContain("/deliver-store/");
  });
});
