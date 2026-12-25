#!/usr/bin/env python3
"""login-debug — دیباگ ورود و رسیدن به داشبورد برای دیدن صفحه‌ای که کاربر می‌بیند."""
import subprocess, time, os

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

MC = master_code()
ab("set", "viewport", "412", "915")
eval_js("localStorage.clear(); 'ok'")
ab("open", BASE); time.sleep(6)

t = eval_js("document.body.innerText")
print("=== STEP0: صفحه اول ===")
print((t or "")[:600])

# کلیک «ورود با کد مدیر»
r = eval_js("(()=>{const bs=[...document.querySelectorAll('button')].map(b=>(b.textContent||'').replace(/\\u200c/g,''));return JSON.stringify(bs.slice(0,20))})()")
print("=== BUTTONS ===", r[:800])

r2 = eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').replace(/\\u200c/g,'').includes('ورود با کد مدیر'));if(b){b.click();return 'y'}return 'n'})()")
print("click login:", r2)
time.sleep(3)
t = eval_js("document.body.innerText")
print("=== STEP1: بعد از کلیک ورود ===")
print((t or "")[:500])

r3 = eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'no-input';const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
print("fill code:", r3)
time.sleep(1.5)

r4 = eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به عنوان مدیر'));if(b){b.click();return 'y'}const b2=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود'));return b2?('clicked:'+b2.textContent):'n'})()")
print("submit:", r4)
time.sleep(6)

t = eval_js("document.body.innerText")
print("=== STEP2: بعد از submit ===")
print((t or "")[:900])
ab("screenshot", f"{SHOT}/10-after-login.png")
print("DONE")
