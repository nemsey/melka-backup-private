#!/usr/bin/env python3
"""dir-bw-diagnose — تشخیص ظاهر سیاه‌وسفید و به‌هم‌ریختگی (دستور مالک).
نمای موبایل، هر دو تم روشن و تیره. خروجی: download/DIR-BW-DIAGNOSE/*.png
همچنین کالرکت CSS اِپلای‌شده روی المان‌های کلیدی برای تشخیص ریشه‌ای."""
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

def probe_colors(tag):
    """کالرکت واقعی computed-style از المان‌های نماینده + کلاس html"""
    js = """(()=>{const r={};
      r.htmlClass=document.documentElement.className;
      r.bodyBg=getComputedStyle(document.body).backgroundColor;
      r.bodyColor=getComputedStyle(document.body).color;
      const sels=['h1','[class*=card]','[class*=primary]','[class*=badge]','button','[class*=chip]','[class*=tile]','nav','header','[class*=gradient]','[class*=sec-]'];
      r.samples={};
      for(const s of sels){const el=document.querySelector(s);if(el){const cs=getComputedStyle(el);r.samples[s]={bg:cs.backgroundColor,color:cs.color,cls:(el.className||'').toString().slice(0,80)}}}
      r.cssVarBg=getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
      r.cssVarPrimary=getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      r.cssVarSecM1=getComputedStyle(document.documentElement).getPropertyValue('--sec-m1-500').trim();
      r.stylesheets=[...document.styleSheets].map(x=>{try{return (x.href||'inline')+':'+x.cssRules.length}catch(e){return (x.href||'inline')+':ERR'}}).slice(0,8);
      return JSON.stringify(r)})()"""
    out = eval_js(js, timeout=60)
    print(f"--- PROBE {tag} ---", flush=True)
    try:
        d = json.loads(out)
        print("htmlClass:", d.get("htmlClass"), "| bodyBg:", d.get("bodyBg"), "| bodyColor:", d.get("bodyColor"))
        print("cssVar --background:", repr(d.get("cssVarBg")), "| --primary:", repr(d.get("cssVarPrimary")), "| --sec-m1-500:", repr(d.get("cssVarSecM1")))
        for k, v in (d.get("samples") or {}).items():
            print(f"  {k}: bg={v['bg']} color={v['color']}")
        print("stylesheets:", d.get("stylesheets"))
    except Exception as e:
        print("RAW:", str(out)[:2000])
    print(f"--- END PROBE {tag} ---", flush=True)

MC = master_code()
ab("set", "viewport", "412", "915")

# ═══ تم روشن ═══
eval_js("localStorage.clear(); localStorage.setItem('theme','light'); 'ok'")
ab("open", BASE); time.sleep(5)
eval_js("(async()=>{const rs=await navigator.serviceWorker?.getRegistrations?.()||[];for(const r of rs)await r.unregister();const ks=await caches.keys();for(const k of ks)await caches.delete(k);return 'sw:'+rs.length})()")
time.sleep(2)
ab("open", BASE); time.sleep(6)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').replace(/\\u200c/g,'').includes('ورود با کد مدیر'));if(b){b.click();return 'y'}return 'n'})()")
time.sleep(2.5)
eval_js(f"(()=>{{const i=document.querySelector('#masterCode');if(!i)return 'n';const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(i,'{MC}');i.dispatchEvent(new Event('input',{{bubbles:true}}));return 'y'}})()")
time.sleep(1.2)
eval_js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به عنوان مدیر'));if(b){b.click();return 'y'}return 'n'})()")
print("نشست (روشن):", "ACTIVE" if wait_marker("خوش آمدید", 40) else "DEAD", flush=True)
time.sleep(4)
probe_colors("LIGHT home")
shot("01-light-home.png")

# اسکرول عمیق برای دیدن به‌هم‌ریختگی
eval_js("window.scrollTo(0, 900)"); time.sleep(1.5)
shot("02-light-home-scrolled.png")

# ═══ تم تیره ═══
eval_js("(()=>{try{localStorage.setItem('theme','dark')}catch(e){} return 'ok'})()")
time.sleep(1)
ab("open", BASE); time.sleep(6)
time.sleep(3)
probe_colors("DARK home")
shot("03-dark-home.png")
eval_js("window.scrollTo(0, 900)"); time.sleep(1.5)
shot("04-dark-home-scrolled.png")
print("DONE", flush=True)
