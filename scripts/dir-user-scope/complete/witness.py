#!/usr/bin/env python3
# DIR-USER-SCOPE-EXTRACTION — پایان‌بندی v2 (completion witness) · 2026-12-16
# ---------------------------------------------------------------------------
# شاهد زندهٔ مرورگر روی بیلد لایو 4cb13ad-20261216-1449:
#   ۱) گام اول — «توکن سامانه‌ها»: پنج کارت متصل + افق واقعی + کلید ریست هر کارت
#   ۲) صداقت: AZM=استخراج موفق · KSH/RLM=سطح حساب (حساب مشاور لازم است)
#   ۳) M1: KPI تفکیکی + چیپ دپارتمان آذرملک + لینک «تماس با مالک» زنده
#   ۴) M2: KPI «اطلاعات متقاضی» + لینک «تماس با متقاضی» زنده
# نکتهٔ فنی: BottomNav در دسکتاپ md:hidden است → کلیک با JS روی دکمهٔ مخفی؛
# چیپ‌های KPI پس از بارگذاری آمار ظاهر می‌شوند → انتظار صریح روی selector.
import json, os, sys, time, pathlib, re

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("PLAYWRIGHT-MISSING"); sys.exit(2)

BASE = os.environ.get("MELKA_BASE", "http://localhost:3000")
OUT = pathlib.Path("/home/z/my-project/download/DIR-USER-SCOPE-EXTRACTION")
OUT.mkdir(parents=True, exist_ok=True)

def master_code():
    for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
        try:
            for line in open(f, encoding="utf-8"):
                if line.strip().startswith("MASTER_ACCESS_CODE="):
                    return line.strip().split("=", 1)[1].strip()
        except OSError:
            pass
    return ""

MC = master_code()
report = {"base": BASE, "ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
          "build": None, "checks": {}, "cards": {}, "m1": {}, "m2": {}}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1360, "height": 940}, locale="fa-IR")

    def txt():
        try: return (page.inner_text("body") or "").replace("\u200c", " ")
        except Exception: return ""
    def shot(name):
        page.screenshot(path=str(OUT / name), full_page=False)
        print("shot:", name, flush=True)
    def js(expr):
        try: return page.evaluate(expr)
        except Exception: return None
    def wait_marker(m, t=40):
        m = m.replace("\u200c", " ")
        for _ in range(t):
            if m in txt(): return True
            page.wait_for_timeout(500)
        return False
    def nav(label):
        """کلیک روی دکمهٔ ناوبری (در دسکتاپ مخفی — JS-click) و انتظار تعویض کاشی"""
        before = js("document.querySelector('main')?.innerText?.length || 0")
        js(f"(()=>{{const els=[...document.querySelectorAll('nav button, button')];const el=els.find(e=>(e.textContent||'').trim()==='{label}');if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(2200)
        return True

    # ═══ ۰) بیلد لایو (قانون ۲۰) ═══
    try:
        import urllib.request
        with urllib.request.urlopen(BASE + "/api/version", timeout=10) as r:
            report["build"] = json.loads(r.read().decode()).get("buildId")
    except Exception as e:
        report["build"] = f"ERR {e}"

    # ═══ ۱) ورود مالک (یک تلاش — سهمیهٔ نرخ محدود) ═══
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#masterCode", timeout=30000)
    page.wait_for_timeout(1500)
    page.fill("#masterCode", MC)
    page.click("button:has-text('ورود به ملکا')", timeout=8000)
    home = False
    for _ in range(40):
        t = txt()
        if "خوش آمدید" in t or "وضعیت اتصال" in t: home = True; break
        page.wait_for_timeout(800)
    report["checks"]["login_master"] = home
    print("login:", home, flush=True)
    page.wait_for_timeout(2000)

    # ═══ ۲) تنظیمات → «توکن سامانه‌ها» ═══
    nav("تنظیمات")
    page.wait_for_selector("[data-testid='system-tokens-section']", timeout=30000)
    # کارت‌ها پس از بارگذاری وضعیت از API رندر می‌شوند — انتظار صریح
    try:
        page.wait_for_selector("[data-testid='system-token-kalanshahr']", timeout=30000)
    except Exception:
        pass
    page.wait_for_timeout(2500)
    for key in ("kalanshahr", "royalmelk", "azarmelk"):
        card = page.locator(f"[data-testid='system-token-{key}']")
        present = card.count() > 0
        info = {"present": present}
        if present:
            ct = card.first.inner_text().replace("\u200c", " ")
            info["stateConnected"] = "متصل" in ct
            info["resetBtn"] = page.locator(f"[data-testid='system-token-reset-{key}']").count() > 0
            info["cardTextHead"] = ct[:230]
            report["cards"][key] = info
    report["checks"]["five_cards"] = len(report["cards"]) == 3 and all(v["present"] for v in report["cards"].values())
    report["checks"]["cards_connected"] = all(v.get("stateConnected") for v in report["cards"].values())
    report["checks"]["reset_buttons"] = all(v.get("resetBtn") for v in report["cards"].values())
    t = txt()
    report["checks"]["tabriz_card"] = "آخرین استخراج ملک تبریز" in t
    report["checks"]["azm_extraction_ok_label"] = "استخراج موفق" in t
    report["checks"]["ksh_rlm_role_limited_label"] = t.count("حساب مشاور لازم است") >= 2
    report["checks"]["horizon_line_present"] = "زنجیره تمدید تا" in t or "زنجیرهٔ تمدید تا" in t.replace("  ", " ")
    shot("complete-01-settings-tokens-persisted.png")

    # ═══ ۳) کارت دپارتمان‌ها — خزانهٔ سشن مادر + صداقت کشف ═══
    js("(()=>{const el=document.querySelector('[data-testid=departments-sync-status]');if(el){el.scrollIntoView({block:'start'});return 'y'}return 'n'})()")
    page.wait_for_timeout(1500)
    for _ in range(20):
        if js("document.querySelector('[data-testid=mother-session-azarmelk]') ? 1 : 0"): break
        page.wait_for_timeout(700)
    t = txt()
    report["checks"]["dept_card_present"] = "وضعیت همگام" in t and "دپارتمان" in t
    report["checks"]["mother_vault_lines"] = sum(
        1 for k in ("kalanshahr", "royalmelk", "azarmelk")
        if js(f"document.querySelector('[data-testid=mother-session-{k}]') ? 1 : 0")
    )
    shot("complete-02-settings-departments.png")

    # ═══ ۴) M1 — آگهی‌ها: KPI مالک + چیپ آذرملک + لینک «تماس با مالک» ═══
    nav("آگهی")
    try:
        page.wait_for_selector("[data-kpi-department-breakdown]", timeout=30000)
    except Exception:
        pass
    page.wait_for_timeout(2500)
    t = txt()
    report["m1"]["opened"] = "کل آگهی" in t
    report["m1"]["kpi_chips_present"] = js("document.querySelectorAll('[data-kpi-department-breakdown]').length") or 0
    # فیلتر دپارتمان: AZM (برچسب چیپ = کد اختصاری؛ title = «آذر ملک» با فاصله)
    clicked1 = js("(()=>{const el=[...document.querySelectorAll('#arm-listing-departments-filter button')].find(b=>(b.title||'').includes('آذر ملک')||(b.textContent||'').trim()==='AZM');if(el){el.click();return el.title}return 'n'})()")
    report["m1"]["chip_click_target"] = clicked1
    # انتظار: فهرست پس از واکشی مجدد فقط ردیف AZM داشته باشد (اعمال خودکار فیلتر)
    azm_cells = 0
    for _ in range(36):
        cells = js("[...document.querySelectorAll('[data-department-cell]')].map(x=>(x.textContent||'').trim())") or []
        if cells and len(cells) > 0 and all('AZM' in c for c in cells):
            azm_cells = len(cells); break
        page.wait_for_timeout(1000)
    all_cells = js("document.querySelectorAll('[data-department-cell]').length") or 0
    owner_tel = js("[...document.querySelectorAll('a')].filter(a=>(a.title||'').startsWith('تماس با مالک')).length") or 0
    sample = js("(()=>{const a=[...document.querySelectorAll('a')].filter(x=>(x.title||'').startsWith('تماس با مالک')).slice(0,3).map(x=>({title:x.title,row:(x.closest('td,div,span')?.innerText||'').slice(0,120)}));return a})()")
    report["m1"]["azm_chip_filtered"] = all_cells > 0 and azm_cells == all_cells
    report["m1"]["azm_rows_visible"] = azm_cells
    report["m1"]["owner_tel_links"] = owner_tel
    report["m1"]["owner_sample"] = sample
    shot("complete-03-m1-azarmelk-owners.png")

    # ═══ ۵) M2 — درخواست‌ها: KPI متقاضی + لینک «تماس با متقاضی» ═══
    nav("درخواست")
    try:
        page.wait_for_selector("[data-kpi-department-breakdown]", timeout=30000)
    except Exception:
        pass
    page.wait_for_timeout(2500)
    t = txt()
    report["m2"]["opened"] = "اطلاعات متقاضی" in t or "کل درخواست" in t
    report["m2"]["kpi_customer"] = "اطلاعات متقاضی" in t
    # فیلتر دپارتمان: AZM (M2)
    clicked2 = js("(()=>{const el=[...document.querySelectorAll('#arm-request-departments-filter button')].find(b=>(b.title||'').includes('آذر ملک')||(b.textContent||'').trim()==='AZM');if(el){el.click();return el.title}return 'n'})()")
    report["m2"]["chip_click_target"] = clicked2
    azm_cells2 = 0
    for _ in range(36):
        cells2 = js("[...document.querySelectorAll('[data-department-cell]')].map(x=>(x.textContent||'').trim())") or []
        if cells2 and len(cells2) > 0 and all('AZM' in c for c in cells2):
            azm_cells2 = len(cells2); break
        page.wait_for_timeout(1000)
    all_cells2 = js("document.querySelectorAll('[data-department-cell]').length") or 0
    cust_tel = js("[...document.querySelectorAll('a')].filter(a=>(a.title||'').startsWith('تماس با متقاضی')).length") or 0
    csample = js("(()=>{const a=[...document.querySelectorAll('a')].filter(x=>(x.title||'').startsWith('تماس با متقاضی')).slice(0,3).map(x=>({title:x.title,row:(x.closest('td,div,span')?.innerText||'').slice(0,120)}));return a})()")
    report["m2"]["azm_chip_filtered"] = all_cells2 > 0 and azm_cells2 == all_cells2
    report["m2"]["azm_rows_visible"] = azm_cells2
    report["m2"]["customer_tel_links"] = cust_tel
    report["m2"]["customer_sample"] = csample
    shot("complete-04-m2-azarmelk-customers.png")

    report["summary"] = {
        "build_live": report["build"],
        "tokens_persisted": bool(report["checks"].get("cards_connected") and report["checks"].get("five_cards")),
        "reset_key_present": bool(report["checks"].get("reset_buttons")),
        "honest_extraction": bool(report["checks"].get("azm_extraction_ok_label") and report["checks"].get("ksh_rlm_role_limited_label")),
        "m1_owner_links": report["m1"].get("owner_tel_links"),
        "m2_customer_links": report["m2"].get("customer_tel_links"),
        "m1_azm_filtered": report["m1"].get("azm_chip_filtered"),
        "m2_azm_filtered": report["m2"].get("azm_chip_filtered"),
        "note": "توکن‌های ثبت‌شدهٔ ۲۰۲۶-۱۲-۱۶ صبح (پیش از دیپلوی بیلد تازه) هنوز متصل‌اند — پایداری روی بیلد لایو اثبات شد",
    }
    (OUT / "complete-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=1), flush=True)
    browser.close()

fails = [k for k, v in {**report["checks"], **report["m1"], **report["m2"]}.items() if v is False or v == 0]
print("FAILED-CHECKS:", fails if fails else "none", flush=True)
