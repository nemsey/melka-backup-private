#!/usr/bin/env python3
"""PN-081 — نهایی و مطمئن: باز کردن هر ۹ کاشی با تطابق «دقیق» عنوان
از نوار پایین (۸ کاشی) + کارت هوم (تغییرات)؛ راستی‌آزمایی هویت از طریق
h2 سربرگ کاشی + ثبت خطای کنسول/شبکه + اسکرین‌شات نهایی هر کاشی."""
import subprocess, time, os, json

BASE = "http://127.0.0.1:3000"
SESSION = "pn081-final"
SHOT = "/home/z/my-project/download/PN-081/ui"
os.makedirs(SHOT, exist_ok=True)

def ab(*args, timeout=100):
    try:
        r = subprocess.run(["agent-browser", "--session", SESSION] + list(args), capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def eval_js(js, timeout=60):
    return ab("eval", js, timeout=timeout)

def page_text():
    return eval_js("document.body.innerText") or ""

def wait_marker(marker, timeout=35, poll=2.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if marker in page_text():
            return True
        time.sleep(poll)
    return False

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

def active_tile_title():
    return eval_js("(()=>{const h=document.querySelector('h2');return h?h.textContent.trim():'NONE'})()")

def click_bottomnav_exact(label):
    """کلیک آیتم نوار پایین با تطابق دقیق متن آیتم."""
    return eval_js(f"""(()=>{{
        const nav=document.querySelector('nav');
        if(!nav) return 'no-nav';
        const items=[...nav.querySelectorAll('button, a')];
        const it=items.find(el=>((el.textContent||'').replace(/\\u200c/g,'').trim()==='{label}'));
        if(it){{it.click();return 'y'}}
        return 'not-found:'+items.map(i=>(i.textContent||'').trim().slice(0,10)).join(',');
    }})()""")

def click_home_card_exact(label):
    """کلیک کارت هوم با تطابق دقیق عنوان h3 کارت."""
    return eval_js(f"""(()=>{{
        const cards=[...document.querySelectorAll('button, [role=button], div[class*=grid] > div')];
        const card=cards.find(c=>{{
            const h=c.querySelector&&c.querySelector('h3,h4');
            return h&&(h.textContent||'').replace(/\\u200c/g,'').trim()==='{label}';
        }});
        if(card){{card.click();return 'y'}}
        // fallback: هر عنصری که h3 دقیق دارد
        const hs=[...document.querySelectorAll('h3,h4')].find(h=>(h.textContent||'').replace(/\\u200c/g,'').trim()==='{label}');
        if(hs){{(hs.closest('button,[role=button],div')||hs).click();return 'y2'}}
        return 'n';
    }})()""")

def ensure_home():
    """اگر روی کاشی هستیم، از دکمه بازگشت هوم شویم؛ در نهایت رفرش ریشه."""
    t = active_tile_title()
    if t and t != "NONE":
        # دکمه بازگشت (onBack) در سربرگ کاشی
        eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('بازگشت')||((b.textContent||'').includes('بازگشت')&&(b.textContent||'').length<15));if(b){b.click();return 'y'}return 'n'})()")
        time.sleep(2.5)
    if "خوش آمدید" in page_text():
        return True
    ab("open", BASE); time.sleep(4)
    return "خوش آمدید" in page_text() or wait_marker("خوش آمدید", 20)

# ── ورود ──
ab("set", "viewport", "412", "915")
ab("open", BASE); time.sleep(4)
eval_js("localStorage.clear(); localStorage.setItem('theme','light'); 'ok'")
eval_js("(async()=>{const rs=await navigator.serviceWorker?.getRegistrations?.()||[];for(const r of rs)await r.unregister();const ks=await caches.keys();for(const k of ks)await caches.delete(k);return 'ok'})()")
time.sleep(2)
ab("open", BASE); time.sleep(6)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').replace(/\\u200c/g,'').includes('ورود با کد مدیر'));if(b){b.click();return 'y'}return 'n'})()")
time.sleep(2.5)
MC = master_code()
eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'n';const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
time.sleep(1.2)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به عنوان مدیر'));if(b){b.click();return 'y'}return 'n'})()")
print("ورود:", "ACTIVE" if wait_marker("خوش آمدید", 40) else "DEAD", flush=True)

# ── تکرار مجدد کامل ۹ کاشی با ناوبری مطمئن ──
TILES = [
    {"label": "فایل‌یابی", "expect": "فایل یابی", "via": "nav", "shot": "11-final-file-finder"},
    {"label": "آگهی", "expect": "آگهی", "via": "nav", "shot": "12-final-arm-listings"},
    {"label": "درخواست", "expect": "درخواست", "via": "nav", "shot": "13-final-arm-requests"},
    {"label": "مدیریت مشتری", "expect": "مدیریت مشتری", "via": "nav", "shot": "14-final-customer-mgmt"},
    {"label": "معاملات", "expect": "معاملات", "via": "nav", "shot": "15-final-transactions"},
    {"label": "کارشناسان", "expect": "کارشناسان", "via": "nav", "shot": "16-final-experts"},
    {"label": "تطبیق", "expect": "تطبیق", "via": "nav", "shot": "17-final-smart-matching"},
    {"label": "تنظیمات", "expect": "تنظیمات", "via": "nav", "shot": "19-final-settings"},
    {"label": "تغییرات", "expect": "تغییرات", "via": "home-card", "shot": "18-final-changes"},
]

results = []
for tile in TILES:
    label, expect = tile["label"], tile["expect"]
    ensure_home(); time.sleep(1.2)
    if tile["via"] == "nav":
        r = click_bottomnav_exact(label)
    else:
        r = click_home_card_exact(label)
    time.sleep(5.5)  # رندر + لود داده
    title = active_tile_title()
    identity_ok = title.replace("\u200c", " ") == expect.replace("\u200c", " ") or title == expect
    txt = page_text()
    errs = (ab("errors") or "").strip()
    net = eval_js("""(()=>{try{const rs=performance.getEntriesByType('resource').filter(r=>r.responseStatus&&r.responseStatus>=400);
        return JSON.stringify(rs.map(r=>r.name.split('/api/').pop()+'#'+r.responseStatus).slice(0,8))}catch(e){return '[]'}})()""") or "[]"
    ab("screenshot", f"{SHOT}/{tile['shot']}.png")
    size = os.path.isfile(f"{SHOT}/{tile['shot']}.png") and os.path.getsize(f"{SHOT}/{tile['shot']}.png") // 1024
    results.append({
        "clicked": label, "clickResult": r, "activeTitle": title,
        "identityOk": bool(identity_ok), "textLen": len(txt),
        "consoleErrors": bool(errs), "consoleErrText": errs[:300] if errs else "",
        "net400": net, "shotKB": size,
    })
    print(f"«{label}» → عنوان: «{title}» | هویت: {'✓' if identity_ok else '✗'} | textLen={len(txt)} | کنسول‌خطا={bool(errs)} | نت4xx={net[:80]} | شات={size}KB", flush=True)

with open("/home/z/my-project/download/PN-081/ui-final-audit.json", "w", encoding="utf-8") as f:
    json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tiles": results}, f, ensure_ascii=False, indent=2)
ok = sum(1 for r in results if r["identityOk"] and not r["consoleErrors"])
print(f"\n═══ نتیجه نهایی: {ok}/۹ کاشی هویت‌دار و بدون خطا ═══")
ab("close")
