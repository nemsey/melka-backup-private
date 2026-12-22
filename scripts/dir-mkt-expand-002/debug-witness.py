# دیباگ ناوبری شاهد — کجا گیر می‌کند؟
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
    ok = False
    for _ in range(50):
        t = page.inner_text("body") or ""
        if "خوش آمدید" in t:
            ok = True
            break
        page.wait_for_timeout(500)
    print("login:", ok)
    page.wait_for_timeout(3000)
    # کاشی‌های موجود در هوم
    tiles = page.evaluate("(()=>{const els=[...document.querySelectorAll('button,a,[role=button]')].map(e=>(e.textContent||'').trim());return els.filter(t=>t.length>0&&t.length<20).slice(0,25)})()")
    print("tiles/buttons:", tiles)
    browser.close()
