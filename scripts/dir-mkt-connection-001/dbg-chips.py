#!/usr/bin/env python3
# دیباگ ۲ — چیپ‌های نوار اتصال و دکمهٔ تنظیمات
import json
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"

def mc():
    for line in open("/home/z/my-project/.env.local", encoding="utf-8"):
        if line.strip().startswith("MASTER_ACCESS_CODE="):
            return line.strip().split("=", 1)[1].strip()

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 950})
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_selector("#masterCode", timeout=20000)
    pg.fill("#masterCode", mc())
    pg.click("button:has-text('ورود به ملکا')")
    pg.wait_for_timeout(12000)  # نشانگرها: بار اول + تایمر
    chips = pg.evaluate("()=>[...document.querySelectorAll(\"section[aria-label='وضعیت اتصال‌های سامانه‌ها'] button\")].map(b=>({t:(b.textContent||'').trim(), a:(b.getAttribute('aria-label')||'').slice(0,60)}))")
    print("CHIPS:", json.dumps(chips, ensure_ascii=False))
    btns = pg.evaluate("()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>t.includes('تنظیم')||t.includes('مغز')).slice(0,10)")
    print("SETTINGS BUTTONS:", json.dumps(btns, ensure_ascii=False))
    b.close()
