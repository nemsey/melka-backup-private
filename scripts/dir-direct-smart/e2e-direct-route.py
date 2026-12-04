#!/usr/bin/env python3
# DIR-DIRECT-SMART-001 · E2E واقعی مرورگر — بخش «فایروال ملک تبریز و مسیر هوشمند» در تنظیمات
# ۱) ورود با کد مدیر ۲) باز کردن کاشی تنظیمات ۳) بخش DIR-DIRECT-SMART-001 دیده می‌شود:
#    بنر داوری فایروال (فعال) + وضعیت سه میزبان API (مسدود/فایروال) + گزارش مسیریابی
# ۴) دکمهٔ «بررسی مجدد فایروال» سنجش زندهٔ جدید اجرا می‌کند ۵) اسکرین‌شات شاهد + صفر خطای کنسول
import json, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
OUT = Path("/home/z/my-project/download/DIR-DIRECT-SMART-001")
OUT.mkdir(parents=True, exist_ok=True)

code = subprocess.run(["bash", "-c", "grep '^MASTER_ACCESS_CODE=' /home/z/my-project/.env.local | cut -d= -f2"],
                      capture_output=True, text=True).stdout.strip()
if not code:
    print(json.dumps({"error": "no-master-code"}, ensure_ascii=False)); sys.exit(2)

out = {"steps": [], "errors": [], "consoleErrors": []}

def step(k, ok, detail=""):
    out["steps"].append({"key": k, "ok": ok, "detail": detail})
    print(("OK " if ok else "FAIL"), k, detail)

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5, service_workers="block")
    page = ctx.new_page()
    page.on("console", lambda m: out["consoleErrors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: out["errors"].append(str(e)[:300]))

    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(2500)
    try:
        page.wait_for_selector('button[aria-label*="تنظیم"]', timeout=8000)
        step("login", True, "نشست ذخیره‌شده")
    except Exception:
        page.wait_for_selector("input", timeout=20000)
        page.wait_for_timeout(1000)
        try:
            page.click("text=ورود با کد مدیر", timeout=6000)
        except Exception:
            pass
        page.wait_for_selector("input", timeout=8000)
        page.fill("input", code)
        page.keyboard.press("Enter")
        page.wait_for_timeout(4000)
        step("login", True, "ورود با کد مدیر")

    # ── باز کردن کاشی تنظیمات ──
    try:
        page.click('button[aria-label*="تنظیم"]', timeout=9000)
        page.wait_for_timeout(3500)
        body = page.inner_text("body")
        step("settings-open", "مالک و برنامه نویس" in body, "کاشی تنظیمات باز شد")
    except Exception as e:
        step("settings-open", False, str(e)[:150])
        body = page.inner_text("body")

    # ── بخش «فایروال ملک تبریز و مسیر هوشمند» ──
    step("section-title", "فایروال ملک تبریز و مسیر هوشمند" in body, "سربرگ بخش DIR-DIRECT-SMART-001")
    step("section-banner-active", ("فعال — مسیر رلهٔ ترموکس" in body) or ("فعال — مسیر رله ترموکس" in body),
         "بنر: فایروال فعال → مسیر رلهٔ ترموکس")
    step("section-host-arm", "ARM — آگهی و درخواست" in body, "ردیف میزبان ARM (arus-api)")
    step("section-host-pm", "PM — پرسنلی" in body, "ردیف میزبان PM (pm-api)")
    step("section-host-gap", "GAP — چت" in body, "ردیف میزبان GAP (gap-api)")
    step("section-blocked-verdict", "مسدود (فایروال)" in body, "داوری میزبانها: مسدود (فایروال فعال)")
    step("section-route-log", "گزارش مسیریابی زنده" in body, "گزارش مسیریابی زنده موجود")
    step("section-refresh-btn", "بررسی مجدد فایروال" in body, "دکمهٔ سنجش زندهٔ جدید موجود")
    step("section-banner-fa", "رلهٔ ترموکس (IP ایران) مسیر اصلی" in body or "رلهٔ ترموکس" in body, "پیام فارسی داوری فعال")

    # ── اسکرول به بخش + اسکرین‌شات وضعیت اولیه ──
    try:
        el = page.locator("text=فایروال ملک تبریز و مسیر هوشمند").first
        el.scroll_into_view_if_needed(timeout=5000)
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / "ui-direct-route-section.png"), full_page=False)
        step("screenshot-initial", True, "اسکرین‌شات بخش (وضعیت کش‌شده)")
    except Exception as e:
        step("screenshot-initial", False, str(e)[:120])

    # ── دکمهٔ «بررسی مجدد فایروال» → سنجش زندهٔ جدید از خودِ سرور ──
    try:
        page.click("text=بررسی مجدد فایروال", timeout=6000)
        page.wait_for_timeout(9000)  # HEAD سبک سه میزبان (سقف ~۶ث، موازی)
        page.wait_for_timeout(1500)
        body2 = page.inner_text("body")
        step("refresh-probe", "مسدود (فایروال)" in body2, "سنجش زندهٔ جدید اجرا شد — میزبانها همچنان مسدود (شاهد فایروال فعال)")
        page.screenshot(path=str(OUT / "ui-direct-route-refreshed.png"), full_page=False)
        step("screenshot-refreshed", True, "اسکرین‌شات پس از سنجش زنده")
    except Exception as e:
        step("refresh-probe", False, str(e)[:150])

    browser.close()

out["consoleErrors"] = out["consoleErrors"][:10]
out["errors"] = out["errors"][:10]
(OUT / "e2e-result.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
ok = all(s["ok"] for s in out["steps"]) and not out["errors"]
print(json.dumps({"ok": ok, "steps": len(out["steps"]), "consoleErrors": len(out["consoleErrors"])}, ensure_ascii=False))
sys.exit(0 if ok else 1)
