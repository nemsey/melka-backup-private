#!/usr/bin/env python3
# debug 2: settings + M1 text dumps after real nav clicks
import json, sys, time
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"

def master_code():
    for line in open("/home/z/my-project/.env.local", encoding="utf-8"):
        if line.strip().startswith("MASTER_ACCESS_CODE="):
            return line.strip().split("=", 1)[1].strip()
    return ""

MC = master_code()
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1360, "height": 940}, locale="fa-IR")
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#masterCode", timeout=30000)
    page.wait_for_timeout(1500)
    page.fill("#masterCode", MC)
    page.click("button:has-text('ورود به ملکا')", timeout=8000)
    for _ in range(30):
        t = page.inner_text("body")
        if "خوش آمدید" in t or "فایل‌یابی" in t: break
        page.wait_for_timeout(800)

    def nav(label):
        page.locator(f'button:text-is("{label}")').first.click(timeout=8000)
        page.wait_for_timeout(4000)

    def txt(): return (page.inner_text("body") or "").replace("\u200c", " ")

    nav("تنظیمات")
    t = txt()
    print("=== SETTINGS TEXT (first 1800) ===")
    print(t[:1800].replace("\n", " | ")[:1800])
    print("\n=== SETTINGS testids ===")
    ids = page.evaluate("()=>[...document.querySelectorAll('[data-testid]')].map(e=>e.getAttribute('data-testid')).slice(0,40)")
    print(json.dumps(ids, ensure_ascii=False))

    nav("آگهی")
    t = txt()
    print("\n=== M1 TEXT (first 1200) ===")
    print(t[:1200].replace("\n", " | ")[:1200])
    print("\nM1 has آذرملک:", "آذرملک" in t, "| کل آگهی:", "کل آگهی" in t, "| مالک و آدرس:", "مالک و آدرس" in t)
    print("M1 testids:", json.dumps(page.evaluate("()=>[...document.querySelectorAll('[data-testid]')].map(e=>e.getAttribute('data-testid')).slice(0,20)"), ensure_ascii=False))

    nav("درخواست")
    t = txt()
    print("\n=== M2 TEXT (first 900) ===")
    print(t[:900].replace("\n", " | ")[:900])
    print("M2 has آذرملک:", "آذرملک" in t)
    print("M2 09xx mobile hits:", t.count("0914") + t.count("0935") + t.count("0937"))
    browser.close()
