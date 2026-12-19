#!/usr/bin/env python3
# یافتن دقیق متن‌های حاوی نام فارسی دپارتمان در صفحهٔ تنظیمات
import os, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("MELKA_BASE", "http://localhost:3000")
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 900}, locale="fa-IR")
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#masterCode", timeout=30000)
    page.fill("#masterCode", "80211186")
    page.click("button:has-text('ورود به ملکا')", timeout=5000)
    for _ in range(50):
        if "خوش آمدید" in (page.inner_text("body") or ""): break
        page.wait_for_timeout(500)
    page.wait_for_timeout(3000)
    # باز کردن تنظیمات (با fallback جاوااسکریپتی عین الگوی شاهد)
    try:
        page.locator('button:text-is("تنظیمات")').first.click(timeout=6000)
    except Exception:
        page.evaluate("(()=>{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='تنظیمات');if(el){el.click();return 'y'}return 'n'})()")
    page.wait_for_timeout(5000)
    # اسکرول کامل برای رندر همه بخش‌ها
    for _ in range(12):
        page.mouse.wheel(0, 1500)
        page.wait_for_timeout(700)
    text = page.inner_text("body") or ""
    words = ["ملک تبریز", "کلانشهر", "رویال ملک", "رویال‌ملک", "آذرملک", "آذر ملک", "ملکتون"]
    print("=== بافت نام‌های فارسی در متن تنظیمات ===")
    for w in words:
        idx = 0
        while True:
            i = text.find(w, idx)
            if i < 0: break
            print(f"[{w}] …{text[max(0,i-70):i+80]}…".replace("\n", " | "))
            idx = i + 1
    browser.close()
