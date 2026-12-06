#!/usr/bin/env python3
"""PN-081 — تکمیل آزمون ۲ کاشی باقی‌مانده (تغییرات + تنظیمات) — نسخه سریع."""
import subprocess, time, os, json

BASE = "http://127.0.0.1:3000"
SESSION = "pn081-b"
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

def wait_marker(marker, timeout=30, poll=2.0):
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

results = []
for label, shot_name in [("تغییرات", "08-changes"), ("تنظیمات", "09-settings")]:
    # کلیک روی کارت کاشی در هوم
    eval_js(f"""(()=>{{const btns=[...document.querySelectorAll('button')];
        const b=btns.find(b=>((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')).replace(/\\u200c/g,'').includes('{label}'));
        if(b){{b.click();return 'y'}} return 'n'}})()""")
    opened = wait_marker(label, 25)
    time.sleep(3)
    txt = page_text()
    console = ab("console", "--lines", "30") or ""
    ab("screenshot", f"{SHOT}/{shot_name}.png")
    size = os.path.isfile(f"{SHOT}/{shot_name}.png") and os.path.getsize(f"{SHOT}/{shot_name}.png") // 1024
    results.append({"label": label, "rendered": opened, "textLen": len(txt), "shotKB": size,
                    "consoleTail": console[-500:], "whiteScreen": len(txt.strip()) < 40})
    print(f"{label}: rendered={opened} textLen={len(txt)} shot={size}KB", flush=True)
    # بازگشت به هوم
    ab("back"); time.sleep(1.5); ab("back"); time.sleep(1.5)
    ab("open", BASE); time.sleep(3)

with open("/home/z/my-project/download/PN-081/ui-audit-part2.json", "w", encoding="utf-8") as f:
    json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tiles": results}, f, ensure_ascii=False, indent=2)
ab("close")
print("DONE")
