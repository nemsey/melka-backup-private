#!/usr/bin/env python3
"""PN-081 فاز ۱-الف — آزمون UI زندهٔ ۹ کاشی در مرورگر واقعی (نمای موبایل).
ورود مدیر → باز کردن تک‌تک ۹ کاشی → ضبط خطاهای کنسول + اسکرین‌شات + شمارش API.
خروجی: download/PN-081/ui-audit/ (اسکرین‌شات‌ها) + ui-console-log.json
"""
import subprocess, time, os, json, re

BASE = "http://127.0.0.1:3000"
SESSION = "pn081-audit"
SHOT = "/home/z/my-project/download/PN-081/ui"
os.makedirs(SHOT, exist_ok=True)
console_log = []  # همه رویدادها: tile, console_errors, url, network_failures

def ab(*args, timeout=150):
    """اجرای فرمان agent-browser در نشست ایزوله."""
    try:
        r = subprocess.run(["agent-browser", "--session", SESSION] + list(args),
                           capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def eval_js(js, timeout=90):
    return ab("eval", js, timeout=timeout)

def page_text():
    return eval_js("document.body.innerText") or ""

def wait_marker(marker, timeout=45, poll=2.5):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if marker in page_text():
            return True
        time.sleep(poll)
    return False

def shot(name):
    ab("screenshot", f"{SHOT}/{name}.png")
    size = os.path.isfile(f"{SHOT}/{name}.png") and os.path.getsize(f"{SHOT}/{name}.png") // 1024
    print(f"  [shot] {name}: {size}KB", flush=True)
    return size

def master_code():
    for f in ("/home/z/my-project/.env.local", "/home/z/my-project/.env"):
        try:
            for line in open(f, encoding="utf-8"):
                if line.startswith("MASTER_ACCESS_CODE="):
                    v = line.split("=", 1)[1].strip().strip('"').strip("'")
                    if v:
                        return v
        except OSError:
            pass
    raise SystemExit("MASTER_ACCESS_CODE یافت نشد")

# ═══ ۰) راه‌اندازی مرورگر + ورود مدیر ═══
ab("set", "viewport", "412", "915")
ab("open", BASE)
time.sleep(4)
# پاک‌سازی کامل محیط: سرویس‌ورکر کهنه + کش + localStorage (درس E2E زندهٔ قبلی)
eval_js("localStorage.clear(); localStorage.setItem('theme','light'); 'ok'")
eval_js("(async()=>{const rs=await navigator.serviceWorker?.getRegistrations?.()||[];for(const r of rs)await r.unregister();const ks=await caches.keys();for(const k of ks)await caches.delete(k);return 'sw:'+rs.length})()")
time.sleep(2)
ab("open", BASE)
time.sleep(6)

# ورود با کد مدیر
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').replace(/\\u200c/g,'').includes('ورود با کد مدیر'));if(b){b.click();return 'y'}return 'n'})()")
time.sleep(2.5)
MC = master_code()
eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'n';const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
time.sleep(1.2)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به عنوان مدیر'));if(b){b.click();return 'y'}return 'n'})()")
ok = wait_marker("خوش آمدید", 40)
print("ورود مدیر:", "ACTIVE" if ok else "DEAD", flush=True)
if not ok:
    raise SystemExit("ورود مدیر شکست خورد — حسابرسی متوقف")

# ═══ ۰-ب) جمع‌آوری خطاهای کنسول و شبکه ═══
def collect_probes(tile_id, phase):
    """خطاهای کنسول (از شبانه‌گذر agent-browser errors) + شمارش درخواست‌های ناموفق شبکه."""
    console = ab("console", "--json", "--lines", "40") or ""
    errors = ab("errors") or ""
    # شمارش XHR ناموفق از performance
    net = eval_js("(async()=>{const e=await new PerformanceObserver(()=>{});const rs=performance.getEntriesByType('resource').filter(r=>r.responseStatus>=400||r.name.includes('/api/'));return JSON.stringify({failed:performance.getEntriesByType('resource').filter(r=>r.responseStatus&&r.responseStatus>=400).map(r=>r.name.slice(-60)+'#'+r.responseStatus).slice(0,10)})})()") or "n/a"
    return {"phase": phase, "consoleTail": console[-800:] if console else "", "errors": errors[:500] if errors else "", "net": net[:400]}

# ═══ ۱) هوم — شمارش کاشی‌ها و KPI ═══
home_tiles = eval_js("(()=>{const t=[...document.querySelectorAll('[data-tile-id], .grid button')].map(b=>b.getAttribute('data-tile-id')||((b.querySelector('h3,p')||{}).textContent||'').trim()).filter(Boolean);return JSON.stringify(t)})()")
print("کاشی‌های هوم:", home_tiles[:300], flush=True)
shot("00-home-9tiles")
ab("console", "--clear") if "clear" in (ab("console", "--help") or "") else None

# ═══ ۲) آزمون هر ۹ کاشی ═══
# ترتیب: فایل‌یابی، آگهی، درخواست، مدیریت مشتری، معاملات، کارشناسان، تطبیق، تغییرات، تنظیمات
TILES = [
    {"id": "file-finder", "label": "فایل‌یابی", "marker": "فایل‌یابی", "shot": "01-file-finder"},
    {"id": "arm-listings", "label": "آگهی", "marker": "آگهی", "shot": "02-arm-listings"},
    {"id": "arm-requests", "label": "درخواست", "marker": "درخواست", "shot": "03-arm-requests"},
    {"id": "customer-mgmt", "label": "مدیریت مشتری", "marker": "مدیریت مشتری", "shot": "04-customer-mgmt"},
    {"id": "transactions-contracts", "label": "معاملات", "marker": "معاملات", "shot": "05-transactions"},
    {"id": "experts", "label": "کارشناسان", "marker": "کارشناسان", "shot": "06-experts"},
    {"id": "smart-matching", "label": "تطبیق", "marker": "تطبیق", "shot": "07-smart-matching"},
    {"id": "changes", "label": "تغییرات", "marker": "تغییرات", "shot": "08-changes"},
    {"id": "settings", "label": "تنظیمات", "marker": "تنظیمات", "shot": "09-settings"},
]

def go_home():
    """بازگشت مطمئن به هوم."""
    for _ in range(3):
        ab("back")
        time.sleep(1.5)
        if "خوش آمدید" in page_text() or wait_marker("خوش آمدید", 8):
            return True
    # fallback: reload ریشه
    ab("open", BASE)
    time.sleep(4)
    return "خوش آمدید" in page_text() or wait_marker("خوش آمدید", 25)

def open_tile_by_bottomnav(idx, label):
    """باز کردن کاشی از نوار پایین (موبایل) با ایندکس دقیق — بدون متن."""
    r = eval_js(f"""(()=>{{
        const nav=document.querySelector('nav');
        if(!nav) return 'no-nav';
        const links=[...nav.querySelectorAll('button, a, li')].filter(el=>{{const t=(el.textContent||'').trim(); return t.length>0;}});
        if(links.length < {idx}+1) return 'links:'+links.length;
        links[{idx}].click();
        return 'clicked';
    }})()""")
    return r

def open_tile_from_home(label):
    """کلیک روی کارت کاشی در هوم (دسکتاپ‌گونه در نمای موبایل: کارت‌ها هم هستن)."""
    return eval_js(f"""(()=>{{
        const btns=[...document.querySelectorAll('button')];
        const b=btns.find(b=>((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')).replace(/\\u200c/g,'').includes('{label}'));
        if(b){{b.click();return 'y'}}
        return 'n'
    }})()""")

results = []
for i, tile in enumerate(TILES):
    tid, label, marker = tile["id"], tile["label"], tile["marker"]
    print(f"\n━━━ {label} ({tid}) ━━━", flush=True)
    # رفتن به هوم
    go_home()
    time.sleep(1.5)
    # باز کردن کاشی از هوم (کارت) — fallback نوار پایین
    clicked = open_tile_from_home(label)
    opened = wait_marker(marker, 30)
    if not opened:
        # تلاش دوم با نوار پایین (ایندکس آیتم)
        open_tile_by_bottomnav(i, label)
        opened = wait_marker(marker, 30)
    entry = {
        "tile": tid, "label": label,
        "openedFromHome": clicked == "y",
        "rendered": opened,
        "console": None, "net": None, "screenshotKB": 0,
        "pageLen": len(page_text()),
        "whiteScreen": False,
    }
    if opened:
        time.sleep(3.5)  # صبر برای لود داده‌ها/جدول‌ها
        probes = collect_probes(tid, "in-tile")
        entry["console"] = probes["consoleTail"]
        entry["net"] = probes["net"]
        entry["screenshotKB"] = shot(tile["shot"]) or 0
        txt = page_text()
        entry["whiteScreen"] = len(txt.strip()) < 40
        # بررسی حالت خالی بی‌جان: متن صفحه بسیار کوتاه؟
        entry["emptyState"] = "بدون داده" in txt or "موردی یافت نشد" in txt or "خالی" in txt
    results.append(entry)
    status = "HEALTHY" if (entry["rendered"] and not entry["whiteScreen"]) else "CRITICAL"
    print(f"  نتیجه: {status} | rendered={entry['rendered']} | whiteScreen={entry['whiteScreen']} | textLen={entry['pageLen']}", flush=True)

# ═══ ۳) ذخیره خروجی JSON ═══
out = {"at": new_iso if False else time.strftime("%Y-%m-%dT%H:%M:%S"), "login": "master", "tiles": results}
with open("/home/z/my-project/download/PN-081/ui-audit-raw.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
healthy = sum(1 for r in results if r["rendered"] and not r["whiteScreen"])
print(f"\n═══ خلاصه: {healthy}/۹ کاشی رندر شد ═══")
ab("close")
