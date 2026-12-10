#!/usr/bin/env python3
"""DIR-OWNER-MOBILE-001 — بازبینی بصری زنده: ورود مالک → هوم → کاشی M1 (پنج KPI) → تنظیمات (کارت کشف زنده).
شواهد PNG در download/DIR-OWNER-MOBILE-001/screens/ ذخیره می‌شود (قانون ۱۶)."""
import os, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("MELKA_BASE", "http://127.0.0.1:3000")
CODE = os.environ.get("MASTER_ACCESS_CODE", "80211186")
OUT = "/home/z/my-project/download/DIR-OWNER-MOBILE-001/screens"
os.makedirs(OUT, exist_ok=True)

def log(*msgs):
    print(" ".join(str(m) for m in msgs), flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": 1280, "height": 900}, locale="fa-IR", timezone_id="Asia/Tehran")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda m: errors.append(str(m)[:200]))
    page.goto(BASE + "/", wait_until="load", timeout=60000)

    # ── ورود مالک (کد مدیر ۸ رقمی — الگوی e2e قبلی پروژه) ──
    page.wait_for_selector("input", timeout=30000)
    time.sleep(1.5)
    try:
        page.click("text=ورود با کد مدیر", timeout=6000)
    except Exception:
        pass  # شاید فرم از پیش در حالت کد مدیر است
    page.fill("#masterCode", CODE, timeout=15000)
    page.click("button[type=submit]", timeout=10000)
    # ── هوم: کارت کاشی‌ها ظاهر می‌شوند ──
    page.wait_for_selector('[aria-label="باز کردن کاشی آگهی"]', timeout=30000)
    time.sleep(2.5)
    page.screenshot(path=f"{OUT}/02-home.png")
    log("home OK — url:", page.url)

    # ── کاشی M1 — آگهی: پنج KPI کارت ──
    page.click('[aria-label="باز کردن کاشی آگهی"]', timeout=15000)
    page.wait_for_selector("#m1-kpi-section", timeout=30000)
    time.sleep(3)
    page.screenshot(path=f"{OUT}/03-m1-top.png")
    # کارت‌های KPI به‌تفکیک — شواهد تفکیک دو بینش
    try:
        cards = page.locator('[data-kpi-card]')
        log("kpi cards:", cards.count())
        cards.first.screenshot(path=f"{OUT}/04-kpi-owner-info.png")
        cards.nth(1).screenshot(path=f"{OUT}/05-kpi-address.png")
    except Exception as e:
        log("kpi card shots:", e)

    # ── دیتای زندهٔ API فهرست M1 (departmentStats) — از پاسخ خود اپ (با نشست درست) ──
    api_stats = None
    try:
        with page.expect_response(lambda r: "/api/crm/arm-catalog/listings" in r.url, timeout=20000) as resp_info:
            page.click("text=بازگشت", timeout=8000)
            page.wait_for_selector('[aria-label="باز کردن کاشی آگهی"]', timeout=20000)
            page.click('[aria-label="باز کردن کاشی آگهی"]', timeout=15000)
            page.wait_for_selector("#m1-kpi-section", timeout=30000)
        body = resp_info.value.json()
        api_stats = { "total": body.get("total"),
            "deptStats": [ { "t": s.get("tenantId"), "total": s.get("total"), "owner": s.get("ownerComplete"), "addr": s.get("addressComplete"), "both": s.get("ownerAddressComplete") } for s in body.get("departmentStats", []) ] }
    except Exception as e:
        log("api capture:", e)
    log("M1 API departmentStats:", api_stats)

    # ── بازگشت به هوم برای تنظیمات ──
    try:
        page.click("text=بازگشت", timeout=8000)
    except Exception:
        page.goto(BASE + "/", wait_until="load", timeout=60000)
        page.wait_for_selector('[aria-label="باز کردن کاشی تنظیمات"]', timeout=30000)
    time.sleep(1.5)
    page.click('[aria-label="باز کردن کاشی تنظیمات"]', timeout=15000)
    time.sleep(5)
    page.screenshot(path=f"{OUT}/06-settings-top.png")
    # ── کارت کشف زندهٔ موبایل مالک (شاهکار) ──
    card = page.locator('[data-owner-discovery-card]')
    card.scroll_into_view_if_needed(timeout=20000)
    time.sleep(1.5)
    card.screenshot(path=f"{OUT}/07-owner-discovery-card.png")
    log("owner-discovery card captured")
    page.screenshot(path=f"{OUT}/08-settings-with-owner-card.png")

    # ── وضعیت GET روت کشف (پوشش صادقانه) ──
    status = page.evaluate("""async () => {
        const r = await fetch('/api/crm/departments/owner-discovery', { headers: { Accept: 'application/json' } });
        return { status: r.status, body: (await r.json().catch(() => null)) };
    }""")
    log("owner-discovery GET:", status)

    log("pageerrors:", errors[:4] if errors else "none")
    browser.close()
print("DONE", flush=True)
