#!/usr/bin/env python3
"""dir-m1-dept-001/shots.py — شاهد بصری زندهٔ دستور مالک «تغییرات در کاشی‌ها» (۱۴۰۵/۰۹/۲۲):
گام اول (حذف تطبیق + تنظیماتش) + گام دوم M1 (KPI تفکیکی · حذف بینش/جدول‌ها).
مرورگر واقعی، نمای موبایل. خروجی: download/DIR-M1-DEPT-001/*.png
"""
import subprocess, time, os

BASE = "http://localhost:3000"
SHOT = "/home/z/my-project/download/DIR-M1-DEPT-001"
os.makedirs(SHOT, exist_ok=True)

def ab(*args, timeout=150):
    try:
        r = subprocess.run(["agent-browser"] + list(args), capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def eval_js(js, timeout=100):
    return ab("eval", js, timeout=timeout)

def page_text():
    return eval_js("document.body.innerText") or ""

def wait_marker(marker, timeout=45):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if marker in page_text(): return True
        time.sleep(2.5)
    return False

def shot(name):
    ab("screenshot", f"{SHOT}/{name}.png")
    size = os.path.isfile(f"{SHOT}/{name}.png") and os.path.getsize(f"{SHOT}/{name}.png") // 1024
    print(f"{name}: {size}KB", flush=True)

def master_code():
    for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
        try:
            for line in open(f, encoding="utf-8"):
                if line.startswith("MASTER_ACCESS_CODE="):
                    v = line.split("=", 1)[1].strip().strip('"').strip("'")
                    if v: return v
        except OSError:
            pass
    raise SystemExit("MASTER_ACCESS_CODE یافت نشد")

def open_tile(label, wait_marker_txt, timeout=70):
    ab("open", BASE); time.sleep(5)
    wait_marker("وضعیت اتصال", 40)
    eval_js("(()=>{const b=[...document.querySelectorAll('button, a')].find(b=>(b.textContent||'').trim().includes('" + label + "'));if(b){b.click();return 'y'}return 'n'})()")
    return wait_marker(wait_marker_txt, timeout)

MC = master_code()
ab("set", "viewport", "412", "915")
eval_js("localStorage.clear(); localStorage.setItem('theme','light'); 'ok'")
ab("open", BASE); time.sleep(4)
eval_js("(async()=>{const rs=await navigator.serviceWorker?.getRegistrations?.()||[];for(const r of rs)await r.unregister();const ks=await caches.keys();for(const k of ks)await caches.delete(k);return 'sw:'+rs.length})()")
time.sleep(2)
ab("open", BASE); time.sleep(6)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').replace(/\\u200c/g,'').includes('ورود با کد مدیر'));if(b){b.click();return 'y'}return 'n'})()")
time.sleep(2.5)
eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'n';const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
time.sleep(1.2)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به عنوان مدیر'));if(b){b.click();return 'y'}return 'n'})()")
print("نشست:", "ACTIVE" if wait_marker("خوش آمدید", 40) else "DEAD", flush=True)

# ═══ هوم — کاشی تطبیق حذف شده است (گام اول) ═══
t = page_text()
print("هوم: کاشی «تطبیق» حذف شد:", "تطبیق" not in t, flush=True)
shot("01-home-no-matching-tile.png")

# ═══ M1 — چهار KPI با تفکیک دپارتمان (اولاً) — برچسب تازه DIR-SETTINGS-INSIGHTS-001 ═══
print("M1 باز شد:", "OK" if open_tile("آگهی", "کل آگهی ها") else "NO-MARKER", flush=True)
time.sleep(4)
t = page_text()
checks = {
    "KPI کل (کل آگهی ها)": "کل آگهی ها" in t,
    "KPI مالک+آدرس": "اطلاعات مالک و آدرس تکمیل‌شده" in t,
    "KPI امروز": "آگهی امروز" in t,
    "KPI کارشناسان فعال": "کارشناسان فعال" in t,
    "چیپ ملک تبریز در KPI": "ملک تبریز" in t,
    "چیپ کلانشهر در KPI": "کلانشهر" in t,
    "چیپ رویال ملک در KPI": "رویال ملک" in t,
    "چیپ آذرملک در KPI": "آذرملک" in t,
}
for k, v in checks.items():
    print(("✓ " if v else "✗ ") + k, v, flush=True)
eval_js("window.scrollTo(0,0)"); time.sleep(1.2)
shot("02-m1-kpi-department-breakdown.png")

# ═══ M1 — حذف بینش توزیع وضعیت + جدول‌ها (ثالثاً) ═══
gone = {
    "بینش توزیع وضعیت ده‌حالته حذف شد": "توزیع وضعیت آگهی‌ها (نظام ده‌حالته)" not in t,
    "جدول ۱۰ کارشناسان پرآگهی حذف شد": "جدول ۱۰ کارشناسان پرآگهی" not in t,
    "جدول ۱۰ قطب‌های عرضه حذف شد": "جدول ۱۰ قطب‌های عرضه" not in t,
    "جدول پوشش اطلاعات حذف شد": "جدول پوشش اطلاعات فهرست" not in t and "پوشش اطلاعات" not in t.split("فیلتر فهرست آگهی")[0],
}
for k, v in gone.items():
    print(("✓ " if v else "✗ ") + k, v, flush=True)
# اسکرول به میانه برای شاهد نمایی فهرست
eval_js("window.scrollTo(0,1200)"); time.sleep(1.2)
shot("03-m1-list-no-tables.png")

# ═══ M1 — ستون آدرس آذرملک پر شده (ثانیاً) ═══
eval_js("(()=>{const c=[...document.querySelectorAll('[data-department-cell]')];const azm=c.filter(x=>x.textContent.includes('آذرملک'));const row=azm[0]?.closest('tr');const txt=row?row.innerText:'';return 'azm-cells:'+azm.length+' | '+txt.slice(0,220)})()", timeout=60)
time.sleep(1)
shot("04-m1-azarmelk-address-column.png")

# ═══ تنظیمات — بخش «هشدار فرصت» حذف شده (گام اول-تنظیمات) ═══
print("تنظیمات باز شد:", "OK" if open_tile("تنظیمات", "کارهای پس‌زمینه") else "NO-MARKER", flush=True)
time.sleep(4)
t = page_text()
print("تنظیمات: «هشدار فرصت (تطبیق هوشمند)» حذف شد:", "هشدار فرصت" not in t, flush=True)
print("تنظیمات: کارهای پس‌زمینه ماند:", "کارهای پس‌زمینه" in t, flush=True)
print("تنظیمات: دپارتمان‌های املاک ماند:", "دپارتمان‌های املاک" in t or "کلانشهر" in t, flush=True)
eval_js("window.scrollTo(0,0)"); time.sleep(1.2)
shot("05-settings-no-opportunity-card.png")
print("DONE", flush=True)
