#!/usr/bin/env python3
# DIR-MKT-EXPAND-002 — شاهد بصری زندهٔ نهایی چهار گام (قانون ۱۶ — صداقت)
import json, os, sys, time, pathlib

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("PLAYWRIGHT-MISSING"); sys.exit(2)

BASE = os.environ.get("MELKA_BASE", "http://localhost:3000")
MC = "80211186"
OUT = pathlib.Path("/home/z/my-project/download/DIR-MKT-EXPAND-002")
OUT.mkdir(parents=True, exist_ok=True)
report = {"base": BASE, "ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "checks": {}}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 900}, locale="fa-IR")

    def txt():
        try:
            return (page.inner_text("body") or "").replace("\u200c", " ")
        except Exception:
            return ""
    def has(t, needle):
        return needle.replace("\u200c", " ") in t.replace("\u200c", " ")
    def shot(name):
        page.screenshot(path=str(OUT / name), full_page=False)
        print("shot:", name, flush=True)
    def js(expr):
        try: return page.evaluate(expr)
        except Exception: return None
    def wait_marker(m, t=50):
        for _ in range(t):
            if m in txt(): return True
            page.wait_for_timeout(500)
        return False

    def wait_login(t=60):
        """ورود پایدار: ناپدیدشدن فرم کد + ظهور داشبورد (toast لحظه‌ای قابل‌اتکا نیست)"""
        for _ in range(t):
            gone = page.locator("#masterCode").count() == 0
            if gone and ("وضعیت اتصال" in txt() or "فایل‌یابی" in txt() or "تنظیمات" in txt()):
                return True
            page.wait_for_timeout(500)
        return False

    # ─── ورود مالک ───
    page.goto(BASE, wait_until="domcontentloaded")
    try: page.wait_for_selector("#masterCode", timeout=30000)
    except Exception as e: report["checks"]["auth_err"] = str(e)[:100]
    page.fill("#masterCode", MC)
    page.click("button:has-text('ورود به ملکا')", timeout=5000)
    report["checks"]["login_master"] = wait_login(60)
    shot("00-login.png")
    print("login:", report["checks"]["login_master"], flush=True)

    def open_tile(name, marker):
        try: page.locator(f'button:text-is("{name}")').first.click(timeout=6000)
        except Exception:
            js(f"(()=>{{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='{name}');if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(3000)
        return wait_marker(marker, 50)

    def go_home():
        js("(()=>{const c=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('بازگشت'));if(c){c.click();return 'y'}return 'n'})()")
        page.wait_for_timeout(3500)

    # ═══ گام اول — M2: ستون کد درخواست فشرده AZM (AZM-4ff95080) ═══
    ok_m2 = open_tile("درخواست", "کل درخواست ها")
    page.wait_for_timeout(2000)
    t = txt()
    report["checks"]["m2_opened"] = ok_m2
    # چیپ فیلتر AZM
    azm_chip = js("(()=>{const box=document.querySelector('#arm-request-departments-filter');if(!box)return 'no-box';const c=[...box.querySelectorAll('button,[role=button]')].find(e=>(e.textContent||'').trim()==='AZM');if(c){c.click();return 'y'}return 'no-chip'})()")
    page.wait_for_timeout(6500)
    # سلول‌های کد — فشرده و بدون UUID بلند (هر span درون جدول)
    code_cells = js("(()=>{const els=[...document.querySelectorAll('table td span')];const cells=els.map(e=>(e.textContent||'').trim()).filter(s=>/^AZM-/.test(s));return cells.slice(0,6)})()")
    report["checks"]["m2_azm_code_compact"] = bool(code_cells) and all(
        len(c) <= 12 for c in code_cells
    )
    report["checks"]["m2_azm_code_sample"] = code_cells
    # تولتیپ کد کامل (شکار title)
    full_tip = js("(()=>{const el=[...document.querySelectorAll('td,span')].find(e=>/^AZM-/.test((e.textContent||'').trim())&&e.closest('[title]'));return el?el.closest('[title]').getAttribute('title'):null})()")
    report["checks"]["m2_azm_full_tooltip"] = full_tip if isinstance(full_tip, str) else None
    shot("01-m2-azm-request-code-compact.png")
    print("گام اول — کد AZM:", code_cells[:4], "· tooltip:", (full_tip or "")[:70], flush=True)

    # چیپ MKT در فیلتر M2 (گام سوم · نقطهٔ ۴)
    go_home()
    open_tile("درخواست", "کل درخواست ها")
    page.wait_for_timeout(2500)
    t = txt()
    report["checks"]["m2_filter_has_mkt"] = has(t, "MKT")
    chips = js("(()=>{const c=[...document.querySelectorAll('#arm-request-departments-filter button, #arm-request-departments-filter [role=button], #arm-request-departments-filter span')].map(e=>(e.textContent||'').trim());return c.slice(0,8)})()")
    report["checks"]["m2_filter_chips"] = chips
    shot("02-m2-department-filter-five.png")
    print("M2 chips:", chips, flush=True)

    # فیلتر MKT → داده‌های ملکتون در M2
    mkt_click = js("(()=>{const box=document.querySelector('#arm-request-departments-filter');if(!box)return 'no-box';const c=[...box.querySelectorAll('button,[role=button]')].find(e=>(e.textContent||'').trim()==='MKT');if(c){c.click();return 'y'}return 'no-chip'})()")
    page.wait_for_timeout(4000)
    mkt_rows = js("(()=>{const rows=[...document.querySelectorAll('table tbody tr')].length;const codes=[...document.querySelectorAll('table td span')].map(e=>(e.textContent||'').trim()).filter(s=>/^MKT-POT/.test(s));return {rows, codeSample:codes.slice(0,4)}})()")
    report["checks"]["m2_mkt_rows"] = mkt_rows
    shot("03-m2-mkt-requests-restored.png")
    print("M2 MKT داده:", mkt_rows, flush=True)

    # ═══ M1 — فیلتر MKT (آگهی‌های بازگردانده‌شده) ═══
    go_home()
    open_tile("آگهی", "کل آگهی ها")
    page.wait_for_timeout(2500)
    mkt_click1 = js("(()=>{const box=document.querySelector('#arm-listing-departments-filter');if(!box)return 'no-box';const c=[...box.querySelectorAll('button,[role=button]')].find(e=>(e.textContent||'').trim()==='MKT');if(c){c.click();return 'y'}return 'no-chip'})()")
    page.wait_for_timeout(4000)
    mkt_m1 = js("(()=>{const codes=[...document.querySelectorAll('table td span')].map(e=>(e.textContent||'').trim()).filter(s=>/^MKT-ME/.test(s));return codes.slice(0,5)})()")
    report["checks"]["m1_mkt_codes"] = mkt_m1
    shot("04-m1-mkt-listings-restored.png")
    print("M1 MKT:", mkt_m1[:4], flush=True)
    go_home()

    # ═══ گام سوم/چهارم — تنظیمات: وضعیت اتصال (پنج دپارتمان با اختصار) ═══
    open_tile("تنظیمات", "تنظیمات")
    page.wait_for_timeout(3500)
    for _ in range(30):
        if page.locator("[data-testid=departments-sync-status]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(2500)
    t = txt()
    depts = js("(()=>{return [...document.querySelectorAll('[data-department-status]')].map(e=>({key:e.getAttribute('data-department-status'),label:(e.querySelector('.font-bold')?.textContent||'').trim(),tooltip:e.getAttribute('title')}))})()")
    report["checks"]["connection_status_departments"] = depts
    report["checks"]["connection_status_abbrev_only"] = bool(depts) and all(
        d["label"] in ("MTB", "KSH", "RLM", "AZM", "MKT") for d in depts if d["label"]
    )
    # نام فارسی دپارتمان در وضعیت اتصال نباید باشد (گام چهارم — خصوصاً این بخش)
    section_text = js("(()=>{const e=document.querySelector('[data-testid=departments-sync-status]');return e?e.innerText:''})()") or ""
    report["checks"]["connection_status_no_persian_names"] = not any(
        w in section_text for w in ("ملک تبریز", "کلانشهر", "رویال ملک", "رویال‌ملک", "آذرملک", "آذر ملک", "ملکتون")
    )
    shot("05-settings-connection-status-abbrev.png")
    print("وضعیت اتصال:", [(d["key"], d["label"]) for d in depts], flush=True)
    print("بدون نام فارسی:", report["checks"]["connection_status_no_persian_names"], flush=True)

    # ═══ توکن سامانه‌ها — شش کارت (ARM/PM + KSH/RLM/AZM + MKT) ═══
    page.wait_for_timeout(1500)
    t = txt()
    tokens_ok = has(t, "توکن سامانه") or has(t, "MKT")
    report["checks"]["tokens_section_visible"] = tokens_ok
    mkt_card = js("(()=>{const el=[...document.querySelectorAll('h3')].find(h=>(h.textContent||'').trim()==='MKT');return el?el.closest('div').innerText.slice(0,220):null})()")
    report["checks"]["mkt_card"] = mkt_card
    shot("06-settings-system-tokens-mkt.png")
    print("کارت MKT:", (mkt_card or "")[:100].replace("\n", " | "), flush=True)

    # ═══ جاروی نام‌های فارسی در کل صفحهٔ تنظیمات ═══
    page.wait_for_timeout(1000)
    settings_text = txt()
    persian_hits = [w for w in ("ملک تبریز", "کلانشهر", "رویال ملک", "رویال‌ملک", "آذرملک", "آذر ملک", "ملکتون") if w in settings_text]
    report["checks"]["settings_persian_remains"] = persian_hits
    print("نام فارسی باقی‌مانده در تنظیمات:", persian_hits, flush=True)

    # ═══ اسکرول برای دیدن بخش وضعیت اتصال در اسکرین‌شات کامل ═══
    page.evaluate("document.querySelector('[data-testid=departments-sync-status]')?.scrollIntoView({block:'center'})")
    page.wait_for_timeout(800)
    shot("07-settings-connection-status-focused.png")

    browser.close()

report["summary"] = {
    "gam1_request_code_compact": report["checks"].get("m2_azm_code_compact"),
    "gam3_mkt_in_lists": bool(report["checks"].get("m2_mkt_rows")),
    "gam3_mkt_in_filters": report["checks"].get("m2_filter_has_mkt"),
    "gam4_abbrev_only": report["checks"].get("connection_status_abbrev_only"),
    "gam4_no_persian_in_connection": report["checks"].get("connection_status_no_persian_names"),
}
(OUT / "final-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
print("\n═══ خلاصهٔ نهایی ═══")
print(json.dumps(report["summary"], ensure_ascii=False, indent=1))
print("saved →", OUT / "final-witness.json")
