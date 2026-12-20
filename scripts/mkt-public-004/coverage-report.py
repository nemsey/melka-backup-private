#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-MKT-PUBLIC-004 — فاز ۵: گزارش پوشش منابع عمومی ملکتون (چهار فهرست)
خروجی: download/mkt-public-004/coverage-report.json + چاپ فارسی
قانون ۲۰: شمار AuditLog شاهدها؛ قانون ۱۶: صفرِ صادقانه متمایز از نبودِ داده.
"""
import json
import sqlite3
import datetime
import os

DB = "/home/z/my-project/db/custom.db"
OUT = "/home/z/my-project/download/mkt-public-004/coverage-report.json"

BEFORE = {  # شات قبل از شروع (۰۹:۰۰ ۱۴۰۵/۰۹/۲۹)
    "m1": {"total": 5189, "ownerMobile": 53, "address": 773, "gps": 0, "publicUrl": 1264},
    "m2": {"total": 4006, "name": 570, "mobile": 29},
    "m3": {"total": 0},
    "m4": {"total": 0},
}

c = sqlite3.connect(DB)

def one(q, *a):
    return c.execute(q, a).fetchone()[0]

now = {}
# ── M1 آگهی (قلمرو ملکتون) ──
now["m1"] = {
    "total": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun'"),
    "ownerName": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND ownerName IS NOT NULL"),
    "ownerMobile": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND ownerMobile IS NOT NULL"),
    "address": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND address IS NOT NULL"),
    "gps": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND (detailsJson LIKE '%\"lat\"%' OR detailsJson LIKE '%GPS (سایت عمومی%')"),
    "publicUrl": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND publicUrl IS NOT NULL"),
    "price": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND price IS NOT NULL"),
    "meterage": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND meterage IS NOT NULL"),
    "fromPublic004": one("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND rawSourceVersion='melketun-public-site-004'"),
}
# ── M2 درخواست ──
now["m2"] = {
    "total": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun'"),
    "publicSource": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND source='melketun-website-public'"),
    "name": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND customerName IS NOT NULL"),
    "mobile": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND customerMobile IS NOT NULL"),
    "budget": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND (priceFrom IS NOT NULL OR priceTo IS NOT NULL)"),
    "neighborhoods": one("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND areaNamesJson IS NOT NULL"),
}
# ── M3 معاملات ──
m3_total = one("SELECT COUNT(*) FROM TransactionRecord WHERE tenantId='melketun'")
m3_004 = one("SELECT COUNT(*) FROM TransactionRecord WHERE tenantId='melketun' AND sourceRunId='mkt-public-004'")
m3_cand = 0
if os.path.exists("/home/z/my-project/download/mkt-public-004/m3-candidates.jsonl"):
    with open("/home/z/my-project/download/mkt-public-004/m3-candidates.jsonl") as f:
        m3_cand = sum(1 for line in f if line.strip())
now["m3"] = {"total": m3_total, "fromPublic004": m3_004, "publicCandidates": m3_cand,
             "publicPathVerdict": "منبع عمومی کشف شد: وضعیت ۴ سایت = «این ملک فروخته شده است» (شاهد خام status4-detail.html) — معاملهٔ تأییدشدهٔ سایت با تاریخ مشاهده (نه تاریخ معامله) و خریدار ناشناخته (قانون ۱۶)"}
# ── M4 کارشناسان ──
now["m4"] = {
    "total": one("SELECT COUNT(*) FROM ExpertRecord WHERE tenantId='melketun'"),
    "withMobile": one("SELECT COUNT(*) FROM ExpertRecord WHERE tenantId='melketun' AND mobile IS NOT NULL"),
    "fromPublic004": one("SELECT COUNT(*) FROM ExpertRecord WHERE tenantId='melketun' AND sourceRunId='mkt-public-004'"),
}
# ── شمارنده‌های دیمن (از پروندهٔ پیشرفت — منبع حقیقت، نه وضعیتِ یک اجرا) ──
crawl = {}
pages_ok = set()
try:
    with open("/home/z/my-project/download/mkt-public-004/crawl-progress.jsonl") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                j = json.loads(line)
                if j.get("ok"):
                    pages_ok.add(j["page"])
            except Exception:
                continue
    crawl = json.load(open("/home/z/my-project/download/mkt-public-004/crawl-status.json"))
except Exception:
    pass
crawl["pagesDoneUnique"] = len(pages_ok)
crawl["lastPageDone"] = max(pages_ok) if pages_ok else 0
# ── شاهدهای AuditLog ──
audit_pages = one("SELECT COUNT(*) FROM AuditLog WHERE action='DIR_MKT_PUBLIC_004_PAGE'")
audit_total = one("SELECT COUNT(*) FROM AuditLog WHERE action LIKE 'DIR_MKT_PUBLIC_004%'")

report = {
    "generatedAt": datetime.datetime.now().isoformat(),
    "directive": "DIR-MKT-PUBLIC-004",
    "before": BEFORE,
    "after": now,
    "crawl": {k: crawl.get(k) for k in ("pagesDoneUnique", "lastPageDone", "pagesOk", "pagesFail", "m1Created", "m1Updated", "m2Created", "m4Created", "m3Candidates", "statuses", "finished", "fatal")},
    "auditWitnesses": {"pages": audit_pages, "total": audit_total},
}
with open(OUT, "w") as f:
    json.dump(report, f, ensure_ascii=False, indent=1)

print("═══ گزارش پوشش DIR-MKT-PUBLIC-004 (منابع عمومی ملکتون) ═══")
print(f"تولید: {report['generatedAt'][:19]}")
print()
print(f"M1 آگهی     : {BEFORE['m1']['total']} ← {now['m1']['total']} (از مسیر عمومی ۰۰۴: {now['m1']['fromPublic004']}) · موبایل کارشناس {BEFORE['m1']['ownerMobile']} ← {now['m1']['ownerMobile']} · GPS {BEFORE['m1']['gps']} ← {now['m1']['gps']} · آدرس {BEFORE['m1']['address']} ← {now['m1']['address']}")
print(f"M2 درخواست  : {BEFORE['m2']['total']} ← {now['m2']['total']} (عمومی: {now['m2']['publicSource']}) · موبایل {BEFORE['m2']['mobile']} ← {now['m2']['mobile']} · محله‌ها: {now['m2']['neighborhoods']}")
print(f"M3 معاملات  : {BEFORE['m3']['total']} ← {now['m3']['total']} (از مسیر عمومی ۰۰۴: {now['m3']['fromPublic004']} · نامزد در صف: {now['m3']['publicCandidates']})")
print(f"M4 کارشناس  : {BEFORE['m4']['total']} ← {now['m4']['total']} (با موبایل: {now['m4']['withMobile']})")
print()
cr = report["crawl"]
print(f"دیمن: {cr.get('pagesDoneUnique', 0)} صفحهٔ یکتا موفق (تا صفحهٔ {cr.get('lastPageDone', 0)} از ۲۱۳) · شاهد AuditLog صفحه: {audit_pages}")
print(f"شاهدهای AuditLog: {audit_pages} صفحه + {audit_total} کل")
print(f"گزارش: {OUT}")
