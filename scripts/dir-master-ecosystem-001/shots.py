#!/usr/bin/env python3
# DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — شاهد بصری زندهٔ مرورگر (قانون ۱۶ — صداقت)
# ۱) تنظیمات: کارت وضعیت دپارتمان‌ها + خط «خزانه سشن مادر» هر سه دپارتمان + صفر فرم
# ۲) کاشی M1 (آگهی): موبایل کارشناسان دپارتمان‌ها (KSH/AZM) زیر نام — لینک tel زنده
# ۳) کاشی M2 (درخواست): همان الگو برای کارشناسان دپارتمان‌ها
# خروجی: download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001/visual-witness.json + اسکرین‌شات‌ها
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
OUT = pathlib.Path("/home/z/my-project/download/DIR-MASTER-ECOSYSTEM-ORCHESTRATOR-001")
OUT.mkdir(parents=True, exist_ok=True)
report = {"base": BASE, "ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "checks": {}, "expertSamples": {"m1": {}, "m2": {}}}

def collect_expert_mobiles():
    """جفت‌های (نام کارشناس، موبایل) از ستون کارشناس — از لینک tel با عنوان «تماس با کارشناس»"""
    return page.evaluate(
        """() => {
            const links = [...document.querySelectorAll('a[href^="tel:"]')].filter(a => (a.title || '').includes('تماس با کارشناس'));
            const out = [];
            for (const a of links.slice(0, 6)) {
                let cell = a.closest('td, div, li') || a.parentElement;
                for (let i = 0; i < 4 && cell && cell.parentElement; i++) {
                    const t = (cell.innerText || '').trim();
                    if (t.includes('\\n')) { cell = cell.parentElement; }
                    else break;
                }
                const container = a.closest('td, div, li') || a.parentElement;
                const name = container ? (container.innerText || '').split('\\n')[0].trim() : '';
                out.push({ name, mobile: (a.getAttribute('href') || '').replace('tel:', '') });
            }
            return out;
        }"""
    )

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1360, "height": 940}, locale="fa-IR")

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
        m = m.replace("\u200c", " ")  # نیم‌فاصلهٔ نشانه هم‌نرمال متن دام
        for _ in range(t):
            if m in txt(): return True
            page.wait_for_timeout(500)
        return False

    # ═══ ورود مالک (تنها کلید) — با تلاش مجدد (درمان مسابقهٔ هیدراسیون SPA) ═══
    def try_login():
        page.goto(BASE, wait_until="domcontentloaded")
        try:
            page.wait_for_selector("#masterCode", timeout=30000)
            page.wait_for_timeout(1200)  # هیدراسیون React کامل شود
            page.fill("#masterCode", MC)
            page.click("button:has-text('ورود به ملکا')", timeout=5000)
        except Exception as e:
            report["checks"]["login_err"] = str(e)[:120]
        return wait_marker("اتصال به حساب اینستاگرام", 30)

    report["checks"]["login_master"] = try_login()
    if not report["checks"]["login_master"]:
        report["checks"]["login_master"] = try_login()  # تلاش دوم
    print("login:", report["checks"]["login_master"], "| err:", report["checks"].get("login_err"), "| MC.len:", len(MC), flush=True)
    page.screenshot(path=str(OUT / "00-login-state.png"))

    def open_tile(name, marker):
        try:
            page.locator(f'button:text-is("{name}")').first.click(timeout=5000)
        except Exception:
            js(f"(()=>{{const els=[...document.querySelectorAll('button,a,[role=button]')];const el=els.find(e=>(e.textContent||'').trim()==='{name}');if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(2500)
        return wait_marker(marker, 40)

    def click_dept_chip(label):
        """چیپ فیلتر دپارتمان (KSH/AZM/RLM) — کلیک و انتظار بازآرایی فهرست"""
        js(f"(()=>{{const els=[...document.querySelectorAll('button,[role=button],label,div,span')];const el=els.find(e=>(e.textContent||'').trim()==='{label}' && !e.querySelector('*'));if(el){{el.click();return 'y'}}return 'n'}})()")
        page.wait_for_timeout(3500)

    def tel_links_count():
        return js("document.querySelectorAll('a[href^=\"tel:\"]').length") or 0

    # ═══ ثانیاً/۴ — تنظیمات: خزانه سشن مادر + صفر فرم ═══
    ok_set = open_tile("تنظیمات", "وضعیت همگام‌سازی دپارتمان‌ها")
    for _ in range(20):
        if page.locator("[data-testid='mother-session-kalanshahr']").count() > 0: break
        page.wait_for_timeout(1000)
    t = txt()
    report["checks"]["settings_opened"] = ok_set
    report["checks"]["vault_line_ksh"] = page.locator("[data-testid='mother-session-kalanshahr']").count() == 1
    report["checks"]["vault_line_rlm"] = page.locator("[data-testid='mother-session-royalmelk']").count() == 1
    report["checks"]["vault_line_azm"] = page.locator("[data-testid='mother-session-azarmelk']").count() == 1
    report["checks"]["vault_pending_honest"] = "در انتظار نخستین بوت استرپ" in t.replace("\u200c", " ")  # خزانه زنده تهی — صادقانه (قانون ۱۶)
    report["checks"]["settings_zero_forms"] = page.locator("input[type=password], input[type=tel]").count() == 0
    shot("01-settings-mother-session-vault.png")
    print("settings:", {k: v for k, v in report["checks"].items() if k.startswith(("settings", "vault"))}, flush=True)

    # ═══ اولاً — کاشی M1 (آگهی): موبایل کارشناسان دپارتمان‌ها زیر نام ═══
    ok_m1 = open_tile("آگهی", "کل آگهی ها")
    for _ in range(30):
        if (js("document.querySelectorAll('a[href^=\"tel:\"]').length") or 0) > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    tel_all = tel_links_count()
    report["checks"]["m1_opened"] = ok_m1
    report["checks"]["m1_expert_tel_links"] = tel_all
    report["expertSamples"]["m1"]["all"] = collect_expert_mobiles()[:4]
    shot("02-m1-expert-mobile-all.png")

    # فیلتر دپارتمان KSH (کلانشهر) — کارشناسان دپارتمان با موبایل
    click_dept_chip("KSH")
    page.wait_for_timeout(2500)
    report["checks"]["m1_ksh_tel_links"] = tel_links_count()
    report["expertSamples"]["m1"]["ksh"] = collect_expert_mobiles()[:4]
    shot("03-m1-expert-mobile-kalanshahr.png")

    # فیلتر دپارتمان AZM (آذرملک)
    click_dept_chip("KSH")  # خاموش‌کردن KSH
    click_dept_chip("AZM")
    page.wait_for_timeout(2500)
    report["checks"]["m1_azm_tel_links"] = tel_links_count()
    report["expertSamples"]["m1"]["azm"] = collect_expert_mobiles()[:4]
    shot("04-m1-expert-mobile-azarmelk.png")
    click_dept_chip("AZM")
    print("m1:", {k: v for k, v in report["checks"].items() if k.startswith("m1")}, flush=True)

    # ═══ اولاً — کاشی M2 (درخواست): همان الگو ═══
    ok_m2 = open_tile("درخواست", "کل درخواست ها")
    for _ in range(30):
        if tel_links_count() > 0: break
        page.wait_for_timeout(1000)
    page.wait_for_timeout(1500)
    report["checks"]["m2_opened"] = ok_m2
    report["checks"]["m2_expert_tel_links"] = tel_links_count()
    report["expertSamples"]["m2"]["all"] = collect_expert_mobiles()[:4]
    shot("05-m2-expert-mobile-all.png")
    print("m2:", {k: v for k, v in report["checks"].items() if k.startswith("m2")}, flush=True)

    browser.close()

report["summary"] = {
    "vaultLinesAll": all(report["checks"].get(k) for k in ("vault_line_ksh", "vault_line_rlm", "vault_line_azm")),
    "m1ExpertTel": report["checks"].get("m1_expert_tel_links"),
    "m2ExpertTel": report["checks"].get("m2_expert_tel_links"),
}
(OUT / "visual-witness.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(report, ensure_ascii=False, indent=1))
