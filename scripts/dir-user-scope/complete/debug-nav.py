#!/usr/bin/env python3
# debug: dump DOM text at each navigation step
import json, os, sys, time, pathlib
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"

def master_code():
    for line in open("/home/z/my-project/.env.local", encoding="utf-8"):
        if line.strip().startswith("MASTER_ACCESS_CODE="):
            return line.strip().split("=", 1)[1].strip()
    return ""

MC = master_code()
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1360, "height": 940}, locale="fa-IR")
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_selector("#masterCode", timeout=30000)
    page.wait_for_timeout(1500)
    page.fill("#masterCode", MC)
    page.click("button:has-text('ورود به ملکا')", timeout=8000)
    for _ in range(30):
        t = page.inner_text("body")
        if "خوش آمدید" in t or "فایل‌یابی" in t: break
        page.wait_for_timeout(800)
    print("=== HOME (nav buttons) ===")
    btns = page.evaluate("()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').replace(/\\u200c/g,' ').trim()).filter(t=>t&&t.length<24)")
    print(json.dumps(btns[:40], ensure_ascii=False))
    page.wait_for_timeout(1500)
    btns = page.evaluate("()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').replace(/\\u200c/g,' ').trim()).filter(t=>t&&t.length<24)")
    print(json.dumps(btns[:40], ensure_ascii=False))
    t = page.inner_text("body").replace("\u200c", " ")
    print("HOME-HEAD:", t[:600].replace("\n", " | "))
    browser.close()
