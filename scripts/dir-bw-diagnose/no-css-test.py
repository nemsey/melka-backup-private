#!/usr/bin/env python3
"""آزمایش قطعی: رندر اپ با مسدودکردن CSS خارجی — آیا عین اسکرین‌شات کاربر می‌شود؟"""
import asyncio
from playwright.async_api import async_playwright

BASE = "http://localhost:3000"
SHOT = "/home/z/my-project/download/DIR-BW-DIAGNOSE"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True)
        # مسدودکردن CSS خارجی — شبیه‌سازی شکست بارگذاری استایل‌شیت
        await ctx.route("**/_next/static/chunks/*.css", lambda route: route.abort())
        page = await ctx.new_page()
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_timeout(4000)
        await page.screenshot(path=f"{SHOT}/20-no-css.png")
        print("20-no-css done")
        await browser.close()

asyncio.run(main())
