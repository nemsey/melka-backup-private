#!/usr/bin/env python3
"""dash-shots — ورود صحیح (ترفند value-tracker رئکت) + شاهد بصری داشبورد هوم."""
import subprocess, time, os, json

BASE = "http://localhost:3000"
SHOT = "/home/z/my-project/download/DIR-BW-DIAGNOSE"
os.makedirs(SHOT, exist_ok=True)

def ab(*args, timeout=150):
    try:
        r = subprocess.run(["agent-browser"] + list(args), capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def eval_js(js, timeout=100):
    return ab("eval", js, timeout=timeout)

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

def shot(name):
    ab("screenshot", f"{SHOT}/{name}.png")
    size = os.path.isfile(f"{SHOT}/{name}.png") and os.path.getsize(f"{SHOT}/{name}.png") // 1024
    print(f"{name}: {size}KB", flush=True)

def fill_input(sel, value):
    js = f"""(()=>{{
      const i=document.querySelector('{sel}');if(!i)return 'no-input';
      const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
      set.call(i,'{value}');
      const t=i._valueTracker;if(t){{t.setValue('');}}
      i.dispatchEvent(new Event('input',{{bubbles:true}}));
      return 'filled';
    }})()"""
    return eval_js(js)

def click_btn(text):
    js = f"""(()=>{{
      const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('{text}'));
      if(b){{b.click();return 'y'}}return 'n';
    }})()"""
    return eval_js(js)

MC = master_code()
ab("set", "viewport", "412", "915")
eval_js("localStorage.clear(); localStorage.setItem('theme','dark'); 'ok'")
ab("open", BASE); time.sleep(6)
print("fill:", fill_input("#masterCode", MC))
time.sleep(1)
print("submit:", click_btn("ورود به ملکا"))
# منتظر داشبورد
ok = False
t0 = time.time()
while time.time() - t0 < 40:
    t = eval_js("document.body.innerText") or ""
    if "مالک و برنامه‌نویس و طراح" in t and "ورود مالک سامانه" not in t:
        ok = True
        break
    time.sleep(2.5)
print("داشبورد:", "ACTIVE" if ok else "DEAD", flush=True)
time.sleep(5)

t = eval_js("document.body.innerText")
print("=== TEXT (اول ۷۰۰ حرف) ===")
print((t or "")[:700])
shot("11-dark-dashboard-home")
eval_js("window.scrollTo(0, 1200)"); time.sleep(1.5)
shot("12-dark-dashboard-scrolled")
print("DONE", flush=True)
