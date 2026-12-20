#!/usr/bin/env python3
# دیباگ ورود UI — DIR-MKT-CONNECTION-001
import json
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"

def mc():
    for line in open("/home/z/my-project/.env.local", encoding="utf-8"):
        if line.strip().startswith("MASTER_ACCESS_CODE="):
            return line.strip().split("=", 1)[1].strip()

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 950})
    reqs = []
    pg.on("request", lambda r: reqs.append(r.method + " " + r.url[-70:])
           if "localhost" in r.url and not any(x in r.url for x in [".js", ".css", ".woff", "_next/static", ".png", ".svg", ".ico"]) else None)
    pg.on("console", lambda m: reqs.append(f"CONSOLE {m.type}: {m.text[:120]}"))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_selector("#masterCode", timeout=20000)
    code = mc()
    print("code length:", len(code))
    pg.fill("#masterCode", code)
    pg.wait_for_timeout(500)
    btn_state = pg.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('ورود به ملکا'));return b? {disabled:b.disabled, type:b.type} : null}")
    print("BTN:", btn_state)
    pg.click("button:has-text('ورود به ملکا')")
    pg.wait_for_timeout(6000)
    print("REQS:", json.dumps(reqs[-10:], ensure_ascii=False))
    print("URL:", pg.url)
    t = (pg.inner_text("body") or "")[:160].replace("\n", " | ")
    print("BODY[:160]:", t)
    b.close()
