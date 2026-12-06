#!/usr/bin/env python3
"""PN-081 — بازرسی عمیق: جدول‌های هر کاشی داده-محور + KPI + خطای کنسول/شبکه.
متمرکز روی: آگهی (مالک/آدرس)، درخواست (متقاضی)، معاملات، کارشناسان، تطبیق، مدیریت مشتری، تغییرات."""
import subprocess, time, os, json

BASE = "http://127.0.0.1:3000"
SESSION = "pn081-deep"
SHOT = "/home/z/my-project/download/PN-081/ui"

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

def wait_marker(marker, timeout=40, poll=2.0):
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

def login():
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
    ok = wait_marker("خوش آمدید", 40)
    print("ورود:", "ACTIVE" if ok else "DEAD", flush=True)
    return ok

def go_home():
    ab("back"); time.sleep(1.5)
    if "خوش آمدید" not in page_text():
        ab("back"); time.sleep(1.5)
    if "خوش آمدید" not in page_text():
        ab("open", BASE); time.sleep(4); wait_marker("خوش آمدید", 20)

def open_tile(label):
    eval_js(f"""(()=>{{const btns=[...document.querySelectorAll('button')];
        const b=btns.find(b=>((b.textContent||'')+' '+(b.getAttribute('aria-label')||'')).replace(/\\u200c/g,'').includes('{label}'));
        if(b){{b.click();return 'y'}} return 'n'}})()""")

def collect_evidence():
    """خطاهای کنسول (agent-browser errors) + شمارش API ناموفق از performance."""
    errs = ab("errors") or ""
    net = eval_js("""(()=>{try{const rs=performance.getEntriesByType('resource').filter(r=>r.responseStatus&&r.responseStatus>=400);
        return JSON.stringify(rs.map(r=>r.name.split('/api/').pop()+'#'+r.responseStatus).slice(0,12))}catch(e){return '[]'}})()""") or "[]"
    return errs, net

def table_probe():
    """ساختار جدول صفحه: تعداد ردیف، تعداد ستون، سه‌تایی نمونه."""
    return eval_js("""(()=>{
        const tbl=document.querySelector('table');
        if(!tbl) return JSON.stringify({table:false});
        const rows=[...tbl.querySelectorAll('tbody tr')].filter(r=>(r.textContent||'').trim().length>3);
        const heads=[...tbl.querySelectorAll('thead th, thead td')].map(h=>(h.textContent||'').trim()).filter(Boolean);
        const sample=rows.slice(0,2).map(r=>(r.textContent||'').replace(/\\s+/g,' ').trim().slice(0,160));
        return JSON.stringify({table:true,rows:rows.length,cols:heads.length,heads:heads.slice(0,12),sample});
    })()""")

def deep_audit(label, extra_wait=8, shot_name=None):
    print(f"\n━━━ بازرسی عمیق: {label} ━━━", flush=True)
    go_home()
    open_tile(label)
    if not wait_marker(label, 25):
        print("  FAILED: marker not found", flush=True)
        return {"label": label, "rendered": False}
    time.sleep(extra_wait)  # داده‌های سنگین: صبر بیشتر
    errs, net = collect_evidence()
    tbl = table_probe()
    txt_len = len(page_text())
    if shot_name:
        ab("screenshot", f"{SHOT}/{shot_name}.png")
    # KPI ها — اعداد بزرگ جدا شده با ٬ در متن صفحه
    kpis = eval_js("""(()=>{const nums=[...document.querySelectorAll('[class*=kpi], [data-kpi], .text-2xl, .text-3xl')].map(e=>(e.textContent||'').trim()).filter(t=>/[۰-۹0-9]/.test(t));return JSON.stringify(nums.slice(0,8))})()""")
    result = {"label": label, "rendered": True, "textLen": txt_len,
              "table": tbl, "kpis": kpis, "errors": errs[:600], "net400": net}
    print(f"  textLen={txt_len} table={tbl[:120]}", flush=True)
    print(f"  errors={errs[:200]}", flush=True)
    print(f"  net400={net[:200]}", flush=True)
    return result

# ── اجرا ──
if not login():
    raise SystemExit("login failed")

results = [
    deep_audit("آگهی", 12, "02b-arm-listings-table"),
    deep_audit("درخواست", 12, "03b-arm-requests-table"),
    deep_audit("مدیریت مشتری", 8, "04b-customer-mgmt-deep"),
    deep_audit("معاملات", 10, "05b-transactions-table"),
    deep_audit("کارشناسان", 10, "06b-experts-table"),
    deep_audit("تطبیق", 10, "07b-smart-matching-deep"),
]
with open("/home/z/my-project/download/PN-081/ui-deep-audit.json", "w", encoding="utf-8") as f:
    json.dump({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tiles": results}, f, ensure_ascii=False, indent=2)
ab("close")
print("\nDONE")
