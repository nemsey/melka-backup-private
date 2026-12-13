#!/usr/bin/env python3
# DIR-SYNERGY-MASTER — شاهد بصری زندهٔ مرورگر (قانون ۱۶)
# پوشهٔ خروجی: download/DIR-SYNERGY-MASTER-001/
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
OUT = pathlib.Path("/home/z/my-project/download/DIR-SYNERGY-MASTER-001")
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
        # مقایسهٔ نرمال‌شدهٔ ZWNJ — متون فارسی با نیم‌فاصله
        return needle.replace("\u200c", " ") in t.replace("\u200c", " ")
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

    # ─ ورود مدیر ─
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
        try:
            page.locator(f'button:text-is("{name}")').first.click(timeout=5000)
        except Exception:
            js(f"(()=>{{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='{name}');if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(2500)
        return wait_marker(marker, 40)

    def go_home():
        js("(()=>{const c=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('بازگشت'));if(c){c.click();return 'y'}return 'n'})()")
        page.wait_for_timeout(3000)

    # ═══ M1 — چهار کارت KPI (حذف «اطلاعات مالک») + اختصار دپارتمان‌ها ═══
    ok_m1 = open_tile("آگهی", "کل آگهی ها")
    for _ in range(30):
        if page.locator("[data-kpi-department-breakdown]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    t = txt()
    report["checks"]["m1_opened"] = ok_m1
    report["checks"]["m1_cards_4"] = page.locator("[data-kpi-card]").count() == 4
    report["checks"]["m1_owner_card_gone"] = "اطلاعات مالک" not in t
    report["checks"]["m1_cards_kept"] = all(x in t for x in ("کل آگهی ها", "آدرس تکمیل", "امروز", "کارشناسان فعال"))
    report["checks"]["m1_sub_abbrev"] = "TBM · KSH · RLM · AZM" in t
    report["checks"]["m1_sub_oldname_gone"] = "ملک تبریز · کلانشهر · رویال ملک · آذرملک" not in t
    # نوار دپارتمان‌های بخش فوق پیشرفته (دروازهٔ یکپارچه‌سازی — بینش کاشی)
    report["checks"]["m1_super_dept_abbrev"] = "پلتفرم جهات — KSH · RLM · AZM" in t
    shot("01-m1-kpi-four-cards.png")
    print("m1-kpi:", {k: v for k, v in report["checks"].items() if k.startswith("m1")}, flush=True)

    # ═══ M1 — فیلتر دپارتمان (چیپ‌های اختصاری — آکاردئون دسکتاپ پیش‌فرض باز است) ═══
    t = txt()
    report["checks"]["m1_filter_hints"] = has(t, "فهرست ادغامی هر چهار دپارتمان (TBM · KSH · RLM · AZM)")
    chips = page.locator("#arm-listing-departments-filter > *").count()
    report["checks"]["m1_filter_chip_count"] = chips
    report["checks"]["m1_filter_chips_abbrev"] = js("(()=>{const c=[...document.querySelectorAll('#arm-listing-departments-filter [data-testid], #arm-listing-departments-filter span, #arm-listing-departments-filter button')].map(e=>(e.textContent||'').trim());return c.slice(0,8)})()")
    shot("02-m1-department-filter.png")
    # چیپ دپارتمان تبریز را برای دیدن ستون فهرست فعال کن (رنگ چیپ TBM)
    try:
        page.locator("#arm-listing-departments-filter > *").first.click(timeout=4000)
        page.wait_for_timeout(2500)
    except Exception as e:
        report["checks"]["m1_filter_click_err"] = str(e)[:80]
    shot("03-m1-filter-applied.png")
    print("m1-filter:", {k: v for k, v in report["checks"].items() if "filter" in k}, flush=True)

    # ═══ M1 — ستون دپارتمان فهرست (چیپ اختصاری در ردیف‌ها) ═══
    dept_cells = js("(()=>{const els=[...document.querySelectorAll('[data-department-cell]')].slice(0,6);return els.map(e=>(e.textContent||'').trim())})()")
    report["checks"]["m1_dept_column_cells"] = dept_cells
    report["checks"]["m1_dept_column_abbrev"] = bool(dept_cells) and all(("TBM" in c or "KSH" in c or "RLM" in c or "AZM" in c or c == "—" or c == "-") for c in (dept_cells or []))
    shot("04-m1-department-column.png")
    print("m1-column:", dept_cells, flush=True)
    go_home()

    # ═══ M2 — KPI + ستون کارشناس (موبایل زیر نام) ═══
    ok_m2 = open_tile("درخواست", "کل درخواست ها")
    for _ in range(30):
        if page.locator("[data-kpi-department-breakdown]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    t = txt()
    report["checks"]["m2_opened"] = ok_m2
    report["checks"]["m2_sub_abbrev"] = "TBM · KSH · RLM · AZM" in t
    shot("05-m2-kpi.png")
    # فیلتر M2 (چیپ‌های اختصاری — آکاردئون دسکتاپ پیش‌فرض باز)
    t = txt()
    report["checks"]["m2_filter_hints"] = has(t, "فهرست ادغامی هر چهار دپارتمان (TBM · KSH · RLM · AZM)")
    report["checks"]["m2_filter_chips_abbrev"] = js("(()=>{const c=[...document.querySelectorAll('#arm-request-departments-filter [data-testid], #arm-request-departments-filter span, #arm-request-departments-filter button')].map(e=>(e.textContent||'').trim());return c.slice(0,8)})()")
    shot("06-m2-department-filter.png")
    # ستون کارشناس: موبایل زیر نام (tel: لینک‌ها)
    tel_links = js("(()=>{const els=[...document.querySelectorAll('a[href^=\"tel:\"]')].slice(0,5);return els.map(e=>(e.textContent||'').trim())})()")
    report["checks"]["m2_expert_tel_links"] = tel_links
    shot("07-m2-expert-phone.png")
    print("m2:", {k: v for k, v in report["checks"].items() if k.startswith("m2")}, flush=True)
    go_home()

    # ═══ M4 — فیلتر دپارتمان اختصاری ═══
    ok_m4 = open_tile("کارشناسان", "کل کارشناسان")
    page.wait_for_timeout(2500)
    try:
        # آکاردئون M4 حالت بسته دارد — باز کردن
        page.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('فیلتر فهرست کارشناسان'));if(b&&b.getAttribute('aria-expanded')==='false'){b.click();return 'opened'}return 'noop'})()")
        page.wait_for_timeout(1500)
    except Exception as e:
        report["checks"]["m4_filter_open_err"] = str(e)[:80]
    t = txt()
    report["checks"]["m4_opened"] = ok_m4
    report["checks"]["m4_filter_hints"] = has(t, "فهرست ادغامی هر چهار دپارتمان (TBM · KSH · RLM · AZM)")
    shot("08-m4-department-filter.png")
    print("m4:", {k: v for k, v in report["checks"].items() if k.startswith("m4")}, flush=True)
    go_home()

    # ═══ تنظیمات — کارت «وضعیت همگام‌سازی دپارتمان‌ها» (فقط وضعیت) ═══
    ok_set = open_tile("تنظیمات", "اتصال به ملک تبریز")
    page.wait_for_timeout(3500)
    t = txt()
    report["checks"]["settings_opened"] = ok_set
    report["checks"]["settings_sync_card_title"] = has(t, "وضعیت همگام‌سازی دپارتمان‌ها")
    report["checks"]["settings_sync_card_abbrev"] = ("KSH" in t) and ("RLM" in t) and ("AZM" in t)
    report["checks"]["settings_sync_receive"] = "دریافت" in t and "آگهی" in t
    report["checks"]["settings_no_password_form"] = 'type="password"' not in (page.content() or "")
    report["checks"]["settings_discovery_state"] = js("(()=>{const c=[...document.querySelectorAll('[data-testid=\"departments-sync-status\"]')];return c.length})()")
    shot("09-settings-sync-status-card.png")
    # اسکرول به کارت وضعیت برای نمای کامل‌تر
    try:
        page.locator('[data-testid="departments-sync-status"]').scroll_into_view_if_needed(timeout=4000)
        page.wait_for_timeout(800)
    except Exception:
        pass
    shot("10-settings-sync-status-card-focus.png")
    print("settings:", {k: v for k, v in report["checks"].items() if k.startswith("settings")}, flush=True)

    browser.close()

(OUT / "visual-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("REPORT:", json.dumps(report["checks"], ensure_ascii=False, indent=1))
