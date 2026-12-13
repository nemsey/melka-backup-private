#!/usr/bin/env python3
# DIR-MASTER-TOUCH — شاهد بصری زندهٔ مرورگر (قانون ۱۶ — صداقت)
# پوشهٔ خروجی: download/DIR-MASTER-TOUCH-001/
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
    return os.environ.get("MELKA_MASTER_CODE", "")

MC = master_code()
OUT = pathlib.Path("/home/z/my-project/download/DIR-MASTER-TOUCH-001")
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

    # ═══ ثالثاً — صفحهٔ ورود: فقط کد مدیر مالک (فرم مستقیم، بدون کارشناس) ═══
    page.goto(BASE, wait_until="domcontentloaded")
    try:
        page.wait_for_selector("#masterCode", timeout=30000)
    except Exception as e:
        report["checks"]["auth_screen_err"] = str(e)[:120]
    t = txt()
    report["checks"]["auth_master_form"] = page.locator("#masterCode").count() == 1
    report["checks"]["auth_direct_master"] = "ورود مالک سامانه" in t
    report["checks"]["auth_no_personnel_form"] = "کد پرسنلی" not in t and "دریافت کد پیامکی" not in t
    report["checks"]["auth_no_otp_stage"] = "کد تأیید" not in t
    shot("00-auth-master-only.png")
    print("auth:", {k: v for k, v in report["checks"].items() if k.startswith("auth")}, flush=True)

    # ─ ورود مالک (تنها کلید) ─
    try:
        page.fill("#masterCode", MC)
        page.click("button:has-text('ورود به ملکا')", timeout=5000)
    except Exception as e:
        report["checks"]["login_flow_err"] = str(e)[:120]
    ok_login = wait_marker("خوش آمدید", 40)
    report["checks"]["login_master"] = ok_login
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

    # ═══ M1 — پنج کارت KPI (احیای «اطلاعات مالک») + اختصار MTB ═══
    ok_m1 = open_tile("آگهی", "کل آگهی ها")
    for _ in range(30):
        if page.locator("[data-kpi-department-breakdown]").count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    t = txt()
    report["checks"]["m1_opened"] = ok_m1
    report["checks"]["m1_cards_5"] = page.locator("[data-kpi-card]").count() == 5
    report["checks"]["m1_owner_card_revived"] = "اطلاعات مالک" in t
    report["checks"]["m1_cards_kept"] = all(x in t for x in ("کل آگهی ها", "آدرس تکمیل", "امروز", "کارشناسان فعال"))
    report["checks"]["m1_sub_mtb"] = "MTB · KSH · RLM · AZM" in t
    report["checks"]["m1_sub_tbm_gone"] = "TBM ·" not in t
    shot("01-m1-kpi-five-cards.png")
    print("m1-kpi:", {k: v for k, v in report["checks"].items() if k.startswith("m1")}, flush=True)

    # ═══ M1 — فیلتر دپارتمان (چیپ MTB) ═══
    t = txt()
    report["checks"]["m1_filter_hints"] = has(t, "فهرست ادغامی هر چهار دپارتمان (MTB · KSH · RLM · AZM)")
    chips = js("(()=>{const c=[...document.querySelectorAll('#arm-listing-departments-filter span, #arm-listing-departments-filter button')].map(e=>(e.textContent||'').trim());return c.slice(0,8)})()")
    report["checks"]["m1_filter_chips"] = chips
    try:
        page.locator("#arm-listing-departments-filter > *").first.click(timeout=4000)
        page.wait_for_timeout(4000)
    except Exception as e:
        report["checks"]["m1_filter_click_err"] = str(e)[:80]
    dept_cells = None
    for _ in range(10):
        dept_cells = js("(()=>{const els=[...document.querySelectorAll('[data-department-cell]')].slice(0,6);return els.map(e=>(e.textContent||'').trim())})()")
        if dept_cells: break
        page.wait_for_timeout(1000)
    report["checks"]["m1_dept_column_cells"] = dept_cells
    report["checks"]["m1_dept_column_abbrev"] = bool(dept_cells) and all(("MTB" in c or "KSH" in c or "RLM" in c or "AZM" in c or c in ("—", "-")) for c in (dept_cells or []))
    shot("02-m1-filter-and-column.png")
    print("m1-filter:", chips, dept_cells, flush=True)
    go_home()

    # ═══ M2 — زیرنویس KPI اختصاری MTB + موبایل کارشناس زیر نام ═══
    ok_m2 = open_tile("درخواست", "کل درخواست ها")
    page.wait_for_timeout(1500)
    t = txt()
    report["checks"]["m2_opened"] = ok_m2
    report["checks"]["m2_sub_mtb"] = "MTB · KSH · RLM · AZM" in t
    tel_links = page.locator("a[href^='tel:']").count()
    report["checks"]["m2_expert_tel_links"] = tel_links
    shot("03-m2-kpi-expert-phone.png")
    print("m2:", {k: v for k, v in report["checks"].items() if k.startswith("m2")}, flush=True)
    go_home()

    # ═══ تنظیمات — کارت «وضعیت همگام‌سازی دپارتمان‌ها» (بدون فرم احراز) ═══
    ok_set = open_tile("تنظیمات", "وضعیت")
    page.wait_for_timeout(3500)
    t = txt()
    report["checks"]["settings_opened"] = ok_set
    report["checks"]["settings_dept_card"] = has(t, "وضعیت همگام‌سازی دپارتمان‌ها")
    report["checks"]["settings_dept_shorts"] = all(x in t for x in ("KSH", "RLM", "AZM"))
    report["checks"]["settings_no_password_form"] = page.locator("input[type='password']").count() == 0
    shot("04-settings-departments.png")
    print("settings:", {k: v for k, v in report["checks"].items() if k.startswith("settings")}, flush=True)

    browser.close()

(OUT / "visual-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
def green(v):
    if v is True: return True
    if isinstance(v, list): return bool(v) and ("MTB" in v or "KSH" in v)
    if isinstance(v, int): return v > 0
    return False
greens = sum(1 for v in report["checks"].values() if green(v))
reds = [k for k, v in report["checks"].items() if not green(v)]
print(f"WITNESS: {greens} green, {len(reds)} non-green -> {reds}")
