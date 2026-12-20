#!/usr/bin/env python3
# DIR-MKT-CONNECTION-001 — شاهد بصری زندهٔ مرورگر (قانون ۱۶)
# ۱) نوار وضعیت اتصال صفحهٔ خانه → وجود چیپ MKT
# ۲) تنظیمات → گرید اتصال پنج دپارتمان (MTB · KSH · RLM · AZM · MKT)
# خروجی: download/DIR-MKT-CONNECTION-001/
import os, sys, time, pathlib, json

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
OUT = pathlib.Path("/home/z/my-project/download/DIR-MKT-CONNECTION-001")
OUT.mkdir(parents=True, exist_ok=True)
report = {"base": BASE, "ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "checks": {}}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 950})
    login_log = []
    page.on("response", lambda r: login_log.append(f"{r.status} {r.url[-60:]}") if "master-login" in r.url else None)
    page.on("console", lambda m: login_log.append(f"CONSOLE {m.type}: {m.text[:150]}") if m.type in ("error", "warning") else None)

    def txt():
        try:
            return (page.inner_text("body") or "").replace("\u200c", " ")
        except Exception:
            return ""

    def has(needle):
        return needle.replace("\u200c", " ") in txt()

    def shot(name):
        page.screenshot(path=str(OUT / name), full_page=False)
        print("shot:", name, flush=True)

    def js(expr):
        try:
            return page.evaluate(expr)
        except Exception:
            return None

    def wait_marker(m, t=40):
        for _ in range(t):
            if m in txt():
                return True
            page.wait_for_timeout(500)
        return False

    # ─ ورود مدیر (فرم یک‌صفحه‌ای: #masterCode + «ورود به ملکا») ─
    page.goto(BASE, wait_until="domcontentloaded")
    try:
        page.wait_for_selector("#masterCode", timeout=30000)
        page.fill("#masterCode", MC)
        page.click("button:has-text('ورود به ملکا')", timeout=8000)
        page.wait_for_timeout(12000)
    except Exception as e:
        report["checks"]["login_flow_err"] = str(e)[:120]
    body_head = txt()[:200]
    if not body_head:
        report["checks"]["login_body_head"] = "(خالی)"
    else:
        report["checks"]["login_body_head"] = body_head.replace("\n", " | ")
    print("body head:", report["checks"]["login_body_head"][:120], flush=True)
    print("LOGIN LOG:", json.dumps(login_log[-8:], ensure_ascii=False), flush=True)
    ok_login = "وضعیت اتصال" in txt() or "مالک" in txt()
    report["checks"]["login"] = ok_login
    print("login:", ok_login, flush=True)

    # ─ ۱) صفحهٔ خانه: نوار وضعیت اتصال با چیپ MKT ─
    page.wait_for_timeout(12000)  # بارگذاری نشانگرها (نخستین بار + تایمر ۶۰ث)
    mkt_chip = js("(()=>{const els=[...document.querySelectorAll(\"section[aria-label='وضعیت اتصال‌های سامانه‌ها'] button\")];const el=els.find(e=>(e.textContent||'').trim()==='MKT');return el? (el.textContent||'').trim()+'|'+(el.getAttribute('aria-label')||'') : null})()")
    report["checks"]["home_mkt_chip"] = mkt_chip
    print("home MKT chip:", json.dumps(mkt_chip, ensure_ascii=False), flush=True)
    # اسکرول به نوار وضعیت اتصال
    js("(()=>{const s=document.querySelector(\"section[aria-label='وضعیت اتصال‌های سامانه‌ها']\");if(s){s.scrollIntoView({block:'center'});return 'y'}return 'n'})()")
    page.wait_for_timeout(800)
    shot("ui-home-connection-bar.png")

    # ─ ۲) تنظیمات: گرید اتصال پنج دپارتمان ─
    try:
        page.locator("button:text-is('تنظیمات')").first.click(timeout=8000)
    except Exception:
        js("(()=>{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim().startsWith('تنظیمات'));if(el){el.click();return 'y'}return 'n'})()")
    ok_settings = wait_marker("اتصال به دپارتمان‌ها", 40)
    report["checks"]["settings_open"] = ok_settings
    print("settings open:", ok_settings, flush=True)
    page.wait_for_timeout(2500)  # بارگذاری نشانگرهای گرید
    grid = js("(()=>{const g=document.querySelector(\"[data-testid='departments-connection-grid']\");if(!g)return null;return [...g.querySelectorAll('[data-testid^=dept-connection-]')].map(c=>c.getAttribute('data-testid')+':'+(c.textContent||'').trim())})()")
    report["checks"]["dept_grid"] = grid
    print("dept grid:", json.dumps(grid, ensure_ascii=False), flush=True)
    js("(()=>{const g=document.querySelector(\"[data-testid='departments-connection-grid']\");if(g){g.scrollIntoView({block:'center'});return 'y'}return 'n'})()")
    page.wait_for_timeout(800)
    shot("ui-settings-departments-grid.png")

    report["ok"] = bool(ok_login and grid and mkt_chip)
    browser.close()

(OUT / "ui-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("RESULT:", "PASS" if report.get("ok") else "CHECK-LOGS")
