#!/usr/bin/env python3
"""شاهد بصری دقیق: اسکرول به بخش «اپلیکیشن اندروید ملکا» + اسکرین‌شات مستقیم."""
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
                                        is_mobile=True, has_touch=True, color_scheme="dark")
        page = await ctx.new_page()
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_timeout(4000)
        await page.evaluate("""(code) => {
            const i = document.querySelector('#masterCode');
            if (!i) return 'no-input';
            const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            set.call(i, code);
            const t = i._valueTracker; if (t) t.setValue('');
            i.dispatchEvent(new Event('input', { bubbles: true }));
        }""", mc)
        await page.wait_for_timeout(1000)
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
        await page.wait_for_timeout(6000)
        # اسکرول دقیق به بخش اپ اندروید
        found = await page.evaluate("""() => {
            const el = document.querySelector('[data-testid="android-app-section"]');
            if (!el) return 'not-found';
            el.scrollIntoView({ block: 'start' });
            return 'found';
        }""")
        print("section:", found, flush=True)
        await page.wait_for_timeout(2500)
        await page.screenshot(path=f"{SHOT}/32-settings-android-apk-section-focused.png")
        # شاهد متنی
        text = await page.evaluate("() => document.body.innerText")
        for marker in ("اپلیکیشن اندروید ملکا", "دانلود APK ملکا", "QR", "اپ رلهٔ ملکا"):
            print(f"  متن «{marker}»:", "✓" if marker in text else "✗", flush=True)
        await browser.close()

asyncio.run(main())
