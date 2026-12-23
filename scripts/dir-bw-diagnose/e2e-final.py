#!/usr/bin/env python3
"""E2E نهایی DIR-CSS-RESILIENCE-001 + DIR-APK-MELKA-001:
۱) شبیه‌سازی عینی حادثهٔ کاربر: مسدودکردن نخستین درخواست CSS (عین پراکسی خراب)
   → نگهبان باید با cache-buster تلاش مجدد کند → اپ استایل‌دار شود.
۲) کش SW چانک CSS را نگه می‌دارد (منبع fallback برای بارهای بعد).
۳) صفحهٔ تنظیمات: بخش «اپلیکیشن اندروید ملکا» + دانلود APK تایید واقعی (sha256).
خروجی: download/DIR-BW-DIAGNOSE/*.png + گزارش متنی."""
import asyncio
from playwright.async_api import async_playwright

BASE = "http://localhost:3000"
SHOT = "/home/z/my-project/download/DIR-BW-DIAGNOSE"
EXPECTED_SHA = "5063042611cc819088f8acbeace0789d1a68fc86302251c728cced6d8893dd72"

def ok(msg):
    print(f"  ✓ {msg}", flush=True)

def fail(msg):
    print(f"  ✗ {msg}", flush=True)

async def probe_styled(page):
    return await page.evaluate("""() => {
        const p = document.createElement('div');
        p.className = 'hidden';
        p.style.cssText = 'position:absolute;left:-9999px';
        document.body.appendChild(p);
        const applied = getComputedStyle(p).display === 'none';
        p.remove();
        return applied;
    }""")

async def main():
    results = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 412, "height": 915},
                                        is_mobile=True, has_touch=True,
                                        color_scheme="dark")
        page = await ctx.new_page()

        # ═══ ۱) شبیه‌سازی حادثهٔ کاربر: نخستین CSS مسدود، تلاش مجدد آزاد ═══
        blocked = {"count": 0}
        async def block_first_css(route):
            url = route.request.url
            if "cssretry" not in url and ".css" in url:
                blocked["count"] += 1
                await route.abort()
            else:
                await route.continue_()
        await ctx.route("**/_next/static/chunks/*.css", block_first_css)

        print("═══ سناریو ۱: شکست نخستین CSS (عین پراکسی خراب) + بهبود خودکار ═══", flush=True)
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_timeout(9000)  # window.load + 500ms + تلاش‌های مجدد
        styled = await probe_styled(page)
        if styled and blocked["count"] >= 1:
            ok(f"CSS نخست مسدود شد ({blocked['count']} بار) و نگهبان با تلاش مجدد بازیابی کرد → اپ استایل‌دار")
            results["watchdog_recovery"] = True
        else:
            fail(f"styled={styled} blocked={blocked['count']}")
            results["watchdog_recovery"] = False
        await page.screenshot(path=f"{SHOT}/30-after-css-failure-recovery.png")

        # ═══ ۲) کش SW چانک CSS (منبع fallback) ═══
        print("═══ سناریو ۲: کش SW برای چانک CSS ═══", flush=True)
        await ctx.unroute("**/_next/static/chunks/*.css")
        await page.wait_for_timeout(3000)
        sw_cached = await page.evaluate("""async () => {
            if (!('caches' in window)) return 'no-caches-api';
            const keys = await caches.keys();
            const rt = keys.find(k => k.includes('rt-chunks'));
            if (!rt) return 'no-rt-cache:' + keys.join(',');
            const cache = await caches.open(rt);
            const reqs = await cache.keys();
            return 'rt-cache-entries:' + reqs.length + ' | ' + reqs.map(r => r.url.split('/').pop().slice(0, 40)).join(',').slice(0, 120);
        }""")
        if isinstance(sw_cached, str) and "rt-cache-entries" in sw_cached and "entries:0" not in sw_cached:
            ok(f"SW چانک‌ها را در کش runtime نگه می‌دارد → {sw_cached[:100]}")
            results["sw_cache"] = True
        else:
            fail(f"SW cache: {sw_cached}")
            results["sw_cache"] = sw_cached

        # ═══ ۳) صفحهٔ تنظیمات: بخش اپ اندروید + APK ═══
        print("═══ سناریو ۳: بخش «اپلیکیشن اندروید ملکا» در تنظیمات ═══", flush=True)
        # اسکرول به پایین هوم تا کاشی تنظیمات پیدا شود — از store باز نشده؛ مستقیم UI چک می‌کنیم با ورود
        # (ورود با کدمستر همان الگوی داشبورد)
        mc = None
        for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
            try:
                for line in open(f, encoding="utf-8"):
                    if line.startswith("MASTER_ACCESS_CODE="):
                        mc = line.split("=", 1)[1].strip().strip('"').strip("'")
                        break
            except OSError:
                pass
        if not mc:
            fail("MASTER_ACCESS_CODE یافت نشد")
        else:
            await page.goto(BASE, wait_until="domcontentloaded")
            await page.wait_for_timeout(3000)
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
            await page.wait_for_timeout(7000)
            # باز کردن کاشی تنظیمات
            opened = await page.evaluate("""() => {
                const b = [...document.querySelectorAll('button, a')].find(b => (b.textContent || '').includes('تنظیمات'));
                if (b) { b.click(); return 'y'; } return 'n';
            }""")
            await page.wait_for_timeout(5000)
            text = await page.evaluate("() => document.body.innerText")
            has_section = "اپلیکیشن اندروید ملکا" in text
            has_download_btn = "دانلود APK ملکا" in text
            if has_section and has_download_btn:
                ok("بخش «اپلیکیشن اندروید ملکا» + دکمهٔ دانلود در تنظیمات رندر شده")
                results["settings_section"] = True
            else:
                fail(f"section={has_section} btn={has_download_btn}")
                results["settings_section"] = False
            await page.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.7)")
            await page.wait_for_timeout(1500)
            await page.screenshot(path=f"{SHOT}/31-settings-android-apk-section.png")

            # دانلود واقعی APK از مسیر عمومی + تطبیق sha256
            apk_bytes = await page.evaluate("""async () => {
                const r = await fetch('/deliver/apk/melka-app.apk');
                if (!r.ok) return null;
                const buf = await r.arrayBuffer();
                return Array.from(new Uint8Array(buf));
            }""")
            if apk_bytes:
                import hashlib
                h = hashlib.sha256(bytes(apk_bytes)).hexdigest()
                if h == EXPECTED_SHA:
                    ok(f"APK از مسیر عمومی دانلود شد — sha256 منطبق ({h[:16]}…) · {len(apk_bytes)} bytes")
                    results["apk_download"] = True
                else:
                    fail(f"sha mismatch: {h}")
                    results["apk_download"] = False
            else:
                fail("دانلود APK ناموفق")
                results["apk_download"] = False

        await browser.close()
    print("\n═══ نتیجهٔ نهایی ═══", flush=True)
    for k, v in results.items():
        print(f"  {k}: {'PASS' if v is True else v if v is not True else 'PASS'}")
    print("E2E-DONE", flush=True)

asyncio.run(main())
