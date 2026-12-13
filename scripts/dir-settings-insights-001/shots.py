#!/usr/bin/env python3
# DIR-SETTINGS-INSIGHTS-001 — شاهد بصری زندهٔ مرورگر (قانون ۱۶)
# پوشه خروجی: download/DIR-SETTINGS-INSIGHTS-001/
import json, os, sys, time, pathlib

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("PLAYWRIGHT-MISSING"); sys.exit(2)

BASE = os.environ.get("MELKA_BASE", "http://localhost:3000")

def master_code():
    for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
        try:
            for line in open(f, encoding="utf-8"):
                if line.strip().startswith("MASTER_ACCESS_CODE="):
                    return line.strip().split("=", 1)[1].strip()
        except OSError:
            pass
    return os.environ.get("MELKA_MASTER_CODE", "410099950")

MC = master_code()
OUT = pathlib.Path("/home/z/my-project/download/DIR-SETTINGS-INSIGHTS-001")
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
    def shot(name): page.screenshot(path=str(OUT / name), full_page=False); print("shot:", name, flush=True)
    def js(expr):
        try:
            return page.evaluate(expr)
        except Exception:
            return None
    def wait_marker(m, t=40):
        for _ in range(t):
            if m in txt(): return True
            page.wait_for_timeout(500)
        return False

    # ─ ورود مدیر (انتظار بومی Playwright — مقاوم در برابر اسپلش بازیابی نشست) ─
    page.goto(BASE, wait_until="domcontentloaded")
    try:
        page.wait_for_selector("button:has-text('ورود با کد مدیر')", timeout=30000)
        page.click("button:has-text('ورود با کد مدیر')", timeout=5000)
        page.wait_for_selector("#masterCode", timeout=10000)
        page.fill("#masterCode", MC)
        page.click("button:has-text('ورود به عنوان مدیر')", timeout=5000)
    except Exception as e:
        report["checks"]["login_flow_err"] = str(e)[:120]
    ok_login = wait_marker("خوش آمدید", 40)
    report["checks"]["login"] = ok_login
    print("login:", ok_login, flush=True)

    def open_tile(name, marker):
        # تطبیق دقیق نام کاشی (پرهیز از کاشی‌هایی که نام را در توضیح دارند — مثل فایل‌یابی/آگهی)
        try:
            page.locator(f'button:text-is("{name}")').first.click(timeout=5000)
        except Exception:
            js(f"(()=>{{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='{name}');if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(2500)
        return wait_marker(marker, 40)

    # ─ تنظیمات: دو بخش حذف شده‌اند ─
    ok_set = open_tile("تنظیمات", "اتصال به ملک تبریز")
    page.wait_for_timeout(3000)
    t = txt()
    report["checks"]["settings_opened"] = ok_set
    report["checks"]["settings_account_general_gone"] = "حساب کاربری و تنظیمات کلی" not in t
    report["checks"]["settings_personnel_access_gone"] = "مدیریت دسترسی کارشناسان ملکا" not in t
    report["checks"]["settings_owner_card"] = "سید نعمت اله سیدی" in t
    report["checks"]["settings_departments_kept"] = "دپارتمان" in t
    shot("01-settings-top.png")
    print("settings:", report["checks"], flush=True)
    # بازگشت به هوم از طریق دکمهٔ «بازگشت به خانه داشبورد» (نه history.back)
    js("(()=>{const c=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('بازگشت'));if(c){c.click();return 'y'}return 'n'})()")
    page.wait_for_timeout(3000)

    # ─ M1: برچسب تازه + ارتقای بصری ─
    ok_m1 = open_tile("آگهی", "کل آگهی ها")
    # انتظار برای بارگذاری دادهٔ سنگین M1 (چیپ‌های تفکیکی ظاهر شوند)
    for _ in range(30):
        if page.locator("[data-kpi-department-breakdown]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1000)
    t = txt()
    report["checks"]["m1_opened"] = ok_m1
    report["checks"]["m1_label_new"] = "کل آگهی ها" in t
    report["checks"]["m1_label_old_gone"] = "کل آگهی\u200cها (چهار دپارتمان)" not in t
    report["checks"]["m1_progressbars"] = page.locator('[role="progressbar"]').count()
    report["checks"]["m1_chips"] = page.locator("[data-kpi-department-breakdown]").count()
    report["checks"]["m1_cards"] = page.locator("[data-kpi-card]").count()
    report["checks"]["m1_hover_class"] = page.locator(".group\\/kpi").count()
    report["checks"]["m1_sub_total"] = "همهٔ دپارتمان".replace("\u200c", " ") in t
    report["checks"]["m1_sub_today"] = "شمارش از نیمه" in t and "امروز — تقویم تهران" in t
    # هاور روی کارت اول (بالاآمدگی + سایه) و اسکرین‌شات همان لحظه
    try:
        page.locator('[data-kpi-card="کل آگهی ها"]').first.hover(timeout=4000)
        page.wait_for_timeout(800)
    except Exception as e:
        report["checks"]["m1_hover_err"] = str(e)[:80]
    shot("02-m1-kpi-section.png")
    print("m1:", {k: v for k, v in report["checks"].items() if k.startswith("m1")}, flush=True)

    # بازگشت به هوم و گشودن M2
    js("(()=>{const c=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('بازگشت'));if(c){c.click();return 'y'}return 'n'})()")
    page.wait_for_timeout(3000)

    # ─ M2: برچسب تازه + بینش‌ها ─
    ok_m2 = open_tile("درخواست", "کل درخواست ها")
    for _ in range(30):
        if page.locator("[data-kpi-department-breakdown]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1000)
    t = txt()
    report["checks"]["m2_opened"] = ok_m2
    report["checks"]["m2_label_new"] = "کل درخواست ها" in t
    report["checks"]["m2_label_old_gone"] = "کل درخواست\u200cها (چهار دپارتمان)" not in t
    report["checks"]["m2_progressbars"] = page.locator('[role="progressbar"]').count()
    report["checks"]["m2_cards"] = page.locator("[data-kpi-card]").count()
    report["checks"]["m2_sub_total"] = "همهٔ دپارتمان".replace("\u200c", " ") in t
    report["checks"]["m2_sub_today"] = "شمارش از نیمه" in t and "امروز — تقویم تهران" in t
    shot("03-m2-kpi-section.png")
    print("m2:", {k: v for k, v in report["checks"].items() if k.startswith("m2")}, flush=True)

    browser.close()

(OUT / "visual-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("WITNESS:", json.dumps(report["checks"], ensure_ascii=False))
sys.exit(0 if ok_login else 1)
