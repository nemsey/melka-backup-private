#!/usr/bin/env python3
"""dir-trust-charter-001/witness.py — شاهد زندهٔ پس از استقرار چارتر + خزانهٔ دارایی.
خروجی: download/DIR-TRUST-CHARTER-001-EXEC/witness.json + اسکرین‌شات‌های رنگی."""
import subprocess, time, os, json

BASE = "http://localhost:3000"
OUT = "/home/z/my-project/download/DIR-TRUST-CHARTER-001-EXEC"
os.makedirs(OUT, exist_ok=True)

def ab(*args, timeout=150):
    try:
        r = subprocess.run(["agent-browser"] + list(args), capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except subprocess.TimeoutExpired:
        return "TIMEOUT"

def eval_js(js, timeout=100):
    return ab("eval", js, timeout=timeout)

def master_code():
    with open("/home/z/my-project/.env.local") as f:
        for line in f:
            if line.startswith("MASTER_ACCESS_CODE="):
                return line.split("=", 1)[1].strip()
    raise SystemExit("MASTER_ACCESS_CODE یافت نشد")

w = {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

# ── ۱) صفحهٔ ورود: CSS اعمال شده؟ ──
ab("open", BASE)
time.sleep(4)
w["login_title"] = (eval_js("document.title") or "")[:60]
w["login_css_applied"] = eval_js(
    "(()=>{const b=document.body;const cs=getComputedStyle(b);"
    "const hasColor=cs.color && cs.color!=='rgb(0,0,0)';"
    "const sheets=(document.styleSheets||[]).length;"
    "return JSON.stringify({color:cs.color, bg:cs.backgroundColor.slice(0,40), sheets});})()")
ab("screenshot", f"{OUT}/01-login.png")

# ── ۲) ورود مالک → داشبورد ──
MC = master_code()
eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'n';"
        f"const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;"
        f"s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
time.sleep(2)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(x=>/ورود|ورود به ملکا/.test(x.textContent||''));if(b){b.click();return 'y'}return 'n'})()")
time.sleep(9)
w["home_text_sample"] = (eval_js("document.body.innerText") or "")[:120].replace("\n", " | ")
w["home_css_applied"] = eval_js(
    "(()=>{const el=document.querySelector('main,div#__next,body');const cs=el?getComputedStyle(el):null;"
    "const btn=[...document.querySelectorAll('button')][0];const bcs=btn?getComputedStyle(btn):null;"
    "return JSON.stringify({bg:cs?cs.backgroundColor:'n', btnRadius:bcs?bcs.borderRadius:'n',"
    "btnBg:bcs?bcs.backgroundColor:'n', sheets:(document.styleSheets||[]).length});})()")
w["home_fonts"] = eval_js("(()=>{const cs=getComputedStyle(document.body);return cs.fontFamily.slice(0,60)})()")
ab("screenshot", f"{OUT}/02-home.png")

# ── ۳) تصاویر: آدرس‌های تصویری سالم؟ ──
w["images_ok"] = eval_js(
    "(()=>{const imgs=[...document.querySelectorAll('img')].slice(0,6);"
    "return JSON.stringify(imgs.map(i=>({src:(i.currentSrc||i.src||'').slice(-42),ok:i.complete&&i.naturalWidth>0})));})()")

# ── ۴) تنظیمات: بخش APK + دپارتمان‌ها ──
eval_js("(()=>{const nav=[...document.querySelectorAll('button,a,[role=tab]')].find(x=>/تنظیمات/.test(x.textContent||''));if(nav){nav.click();return 'y'}return 'n'})()")
time.sleep(6)
w["settings_apk_section"] = eval_js(
    "(()=>{const t=document.body.innerText;return JSON.stringify({apk:/اپلیکیشن اندروید ملکا/.test(t),download:/دانلود APK/.test(t),qr:!!document.querySelector('img[src*=\"qr-melka-app\"]')});})()")
w["settings_css_applied"] = eval_js(
    "(()=>{const cs=[...document.querySelectorAll('button')].slice(0,3).map(b=>getComputedStyle(b).borderRadius);return JSON.stringify(cs)})()")
ab("screenshot", f"{OUT}/03-settings.png")

with open(f"{OUT}/witness.json", "w") as f:
    json.dump(w, f, ensure_ascii=False, indent=2)
print(json.dumps(w, ensure_ascii=False, indent=2)[:1400])
