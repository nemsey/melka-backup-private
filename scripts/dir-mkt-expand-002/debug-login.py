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
    page.wait_for_timeout(6000)
    print("متن صفحه بعد از ورود:")
    print((page.inner_text("body") or "")[:600])
    page.screenshot(path="scripts/dir-mkt-expand-002/debug-login.png")
    browser.close()
