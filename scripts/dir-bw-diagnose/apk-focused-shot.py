#!/usr/bin/env python3
"""اسکرین‌شات متمرکز بخش APK در تنظیمات — DIR-CSS-RESILIENCE-001/DIR-APK-MELKA-001"""
import asyncio
from playwright.async_api import async_playwright

BASE = "http://localhost:3000"
SHOT = "/home/z/my-project/download/DIR-BW-DIAGNOSE"

async def main():
    mc = None
    for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
        try:
            for line in open(f, encoding="utf-8"):
                if line.startswith("MASTER_ACCESS_CODE="):
                    mc = line.split("=", 1)[1].strip().strip('"').strip("'")
                    break
        except OSError:
            pass
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 412, "height": 915},
                                        is_mobile=True, has_touch=True,
                                        color_scheme="dark")
        page = await ctx.new_page()
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_timeout(3500)
        # ورود با کدمستر
        await page.evaluate("""(code) => {
            const i = document.querySelector('#masterCode');
            if (!i) return 'no-input';
            const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            set.call(i, code);
            const t = i._valueTracker; if (t) t.setValue('');
            i.dispatchEvent(new Event('input', { bubbles: true }));
            return 'filled';
        }""", mc)
        await page.wait_for_timeout(1200)
        await page.evaluate("""() => {
            const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').includes('ورود به ملکا'));
            if (b) b.click();
        }""")
        await page.wait_for_timeout(8000)
        # باز کردن تنظیمات
        await page.evaluate("""() => {
            const b = [...document.querySelectorAll('button, a')].find(b => (b.textContent || '').includes('تنظیمات'));
            if (b) b.click();
        }""")
        await page.wait_for_timeout(5000)
        # اسکرول تا خودِ بخش APK (المان کارت را پیدا و در دید بگذار)
        found = await page.evaluate("""() => {
            const el = document.querySelector('[data-testid="android-app-section"]');
            if (el) { el.scrollIntoView({ block: 'start' }); return 'y'; }
            return 'n';
        }""")
        await page.wait_for_timeout(2500)
        await page.screenshot(path=f"{SHOT}/33-settings-apk-section-focused.png")
        # راستی‌آزمایی متنی نهایی
        text = await page.evaluate("() => document.body.innerText")
        checks = {
            "apk_card_focused": found == "y",
            "section_title": "اپلیکیشن اندروید ملکا" in text,
            "download_btn": "دانلود APK ملکا" in text,
            "qr_alt_visible": "QR دانلود APK ملکا" in text,
            "relay_row": "اپ رلهٔ ملکا" in text,
            "owner_name": "سید نعمت اله سیدی" in text,
        }
        for k, v in checks.items():
            print(f"  {'✓' if v else '✗'} {k}")
        await browser.close()

asyncio.run(main())
