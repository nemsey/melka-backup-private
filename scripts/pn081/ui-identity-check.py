#!/usr/bin/env python3
"""PN-081 — راستی‌آزمایی هویتی: عنوان کاشی فعال (h2 در TileShell) پس از هر کلیک چیست؟
تضمین اینکه هر کلیک واقعاً کاشی درست را باز کرده است."""
import subprocess, time, json

BASE = "http://127.0.0.1:3000"
SESSION = "pn081-identity"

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
    """عنوان h2 در سربرگ TileShell."""
    return eval_js("(()=>{const h=document.querySelector('main h2, [class*=tile] h2, h2');return h?h.textContent.trim():'NONE'})()")

def open_tile_from_home(label):
    return eval_js(f"""(()=>{{
        const btns=[...document.querySelectorAll('button, a, [role=button]')];
        const b=btns.find(b=>((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')).replace(/\\u200c/g,'').includes('{label}'));
        if(b){{b.click();return 'y'}} return 'n'
    }})()""")

def go_home():
    for _ in range(3):
        ab("back"); time.sleep(1.8)
        if "خوش آمدید" in page_text():
            return True
    ab("open", BASE); time.sleep(4)
    return wait_marker("خوش آمدید", 25)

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

# ── هوم: فهرست عنوان کارت‌های کاشی ──
home_cards = eval_js("""(()=>{
    const cards=[...document.querySelectorAll('button')].map(b=>((b.querySelector('h3,h4,p.font-bold')||{}).textContent||'').trim()).filter(t=>t.length>1&&t.length<30);
    return JSON.stringify(cards);
})()""")
print("کارت‌های هوم:", home_cards[:400], flush=True)

# ── آزمون هویتی هر کاشی ──
LABELS = ["فایل‌یابی", "آگهی", "درخواست", "مدیریت مشتری", "معاملات", "کارشناسان", "تطبیق", "تغییرات", "تنظیمات"]
results = []
for label in LABELS:
    go_home()
    time.sleep(1.2)
    open_tile_from_home(label)
    time.sleep(6)  # صبر رندر
    title = active_tile_title()
    txt = page_text()
    errs = ab("errors") or ""
    results.append({"clicked": label, "activeTitle": title, "textLen": len(txt),
                    "hasErrors": bool(errs.strip()), "netTest": "pending"})
    print(f"کلیک «{label}» → عنوان فعال: «{title}» | textLen={len(txt)} | consoleErr={bool(errs.strip())}", flush=True)

with open("/home/z/my-project/download/PN-081/ui-identity-check.json", "w", encoding="utf-8") as f:
    json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "homeCards": home_cards, "tiles": results}, f, ensure_ascii=False, indent=2)
ab("close")
print("DONE")
