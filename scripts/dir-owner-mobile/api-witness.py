#!/usr/bin/env python3
"""DIR-OWNER-MOBILE-001 — شاهد API: پاسخ زندهٔ فهرست M1 (departmentStats) با نشست مالک.
توکن نشست از مخزن localStorage «melk-app-state» (همان مخزن خود اپ) خوانده می‌شود."""
import json, time
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
CODE = "80211186"
OUT = "/home/z/my-project/download/DIR-OWNER-MOBILE-001"

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": 1280, "height": 900}, locale="fa-IR")
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="load", timeout=60000)
    page.wait_for_selector("input", timeout=30000)
    time.sleep(1.5)
    try:
        page.click("text=ورود با کد مدیر", timeout=6000)
    except Exception:
        pass
    page.fill("#masterCode", CODE, timeout=15000)
    page.click("button[type=submit]", timeout=10000)
    page.wait_for_selector('[aria-label="باز کردن کاشی آگهی"]', timeout=30000)
    time.sleep(2)

    # کاشی M1 را باز کن و مقدارهای زندهٔ پنج KPI را از خود DOM بخوان
    # (دادهٔ همان نشست مالک — عین چیزی که کاربر می‌بیند؛ قانون ۱۶)
    page.click('[aria-label="باز کردن کاشی آگهی"]', timeout=15000)
    page.wait_for_selector("#m1-kpi-section", timeout=30000)
    time.sleep(4)
    result = page.evaluate("""() => {
        const cards = [...document.querySelectorAll('[data-kpi-card]')].map(c => ({
            label: c.querySelector('p')?.textContent ?? '',
            value: c.querySelectorAll('p')[1]?.textContent ?? '',
            sub: c.querySelectorAll('p')[2]?.textContent ?? '',
            chips: [...c.querySelectorAll('[data-kpi-department-breakdown] span')].map(s => s.title ?? s.textContent ?? ''),
        }));
        return { kpiCards: cards };
    }""")
    print(json.dumps(result, ensure_ascii=False, indent=1))
    if result and result.get("kpiCards"):
        json.dump(result, open(f"{OUT}/m1-kpi-live-dom.json", "w"), ensure_ascii=False, indent=1)
    browser.close()
