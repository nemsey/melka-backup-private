# دیباگ: چرا فیلتر MKT ردیف نشان نمی‌دهد؟
import os, time, json
from playwright.sync_api import sync_playwright
BASE = os.environ.get("MELKA_BASE", "http://localhost:3000")
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 900}, locale="fa-IR")
    # شبکه را ببینیم
    api_calls = []
    page.on("response", lambda res: api_calls.append(f"{res.status} {res.url[-90:]}") if "/api/" in res.url else None)
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#masterCode", timeout=30000)
    page.fill("#masterCode", "80211186")
    page.click("button:has-text('ورود به ملکا')", timeout=5000)
    for _ in range(40):
        if page.locator("#masterCode").count() == 0: break
        page.wait_for_timeout(500)
    page.wait_for_timeout(2500)
    # باز کردن M2
    page.evaluate("(()=>{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='درخواست');if(el){el.click();return 'y'}return 'n'})()")
    page.wait_for_timeout(5000)
    print("M2 باز شد:", "کل درخواست ها" in (page.inner_text("body") or ""))
    # کلیک چیپ MKT
    r = page.evaluate("(()=>{const box=document.querySelector('#arm-request-departments-filter');if(!box)return 'no-box';const c=[...box.querySelectorAll('button,[role=button]')].find(e=>(e.textContent||'').trim()==='MKT');if(c){c.click();return 'clicked'}return 'no-chip'})()")
    print("chip click:", r)
    page.wait_for_timeout(7000)
    body = page.inner_text("body") or ""
    # شمار ردیف‌ها + متن وضعیت
    rows = page.evaluate("(()=>{return [...document.querySelectorAll('table tbody tr')].length})()")
    print("rows:", rows)
    print("متن شامل MKT-POT؟", "MKT-POT" in body)
    print("متن شامل «درخواستی یافت نشد»؟", "یافت نشد" in body)
    for line in body.split("\n"):
        if "کل درخواست" in line or "نمایش" in line or "از" in line and "درخواست" in line:
            print("  خط:", line[:90]); break
    print("=== API calls اخیر ===")
    for c in api_calls[-8:]: print(" ", c)
    page.screenshot(path="scripts/dir-mkt-expand-002/debug-mkt-filter.png", fullPage=False)
    browser.close()
