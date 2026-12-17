#!/usr/bin/env python3
# DIR-MKT-LIVE-EXTRACTION — گزارش پوشش MKT (M1/M2) — قبل/بعد (فاز ۵)
import sqlite3, json, sys

DB = '/home/z/my-project/db/custom.db'
con = sqlite3.connect(DB)
cur = con.cursor()

def q(sql, params=()):
    return cur.execute(sql, params).fetchone()[0]

m1_total = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun'")
m1_real_owner = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND rawOwnerName IS NOT NULL AND rawOwnerName!=''")
m1_owner_mobile = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND ownerMobile IS NOT NULL AND ownerMobile!=''")
m1_address = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND address IS NOT NULL AND address!=''")
m1_gps = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND detailsJson LIKE '%\"lat\"%'")
m1_expert = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND ownerName IS NOT NULL AND ownerName!=''")
m1_public_url = q("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND publicUrl IS NOT NULL AND publicUrl!=''")
m2_total = q("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun'")
m2_name = q("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND customerName IS NOT NULL AND customerName!=''")
m2_mobile = q("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND customerMobile IS NOT NULL AND customerMobile!=''")
m4_total = q("SELECT COUNT(*) FROM ExpertProfile WHERE tenantId='melketun'")

table = [
    ["شاخص", "شمار", "پوشش"],
    ["M1 کل آگهی", m1_total, "100%"],
    ["M1 مالک واقعی", m1_real_owner, f"{m1_real_owner/m1_total*100:.1f}%" if m1_total else "-"],
    ["M1 موبایل مالک", m1_owner_mobile, f"{m1_owner_mobile/m1_total*100:.1f}%" if m1_total else "-"],
    ["M1 آدرس", m1_address, f"{m1_address/m1_total*100:.1f}%" if m1_total else "-"],
    ["M1 GPS", m1_gps, f"{m1_gps/m1_total*100:.1f}%" if m1_total else "-"],
    ["M1 کارشناس (فایلر)", m1_expert, f"{m1_expert/m1_total*100:.1f}%" if m1_total else "-"],
    ["M1 نشانی عمومی", m1_public_url, f"{m1_public_url/m1_total*100:.1f}%" if m1_total else "-"],
    ["M2 کل درخواست", m2_total, "100%"],
    ["M2 نام متقاضی", m2_name, f"{m2_name/m2_total*100:.1f}%" if m2_total else "-"],
    ["M2 موبایل متقاضی", m2_mobile, f"{m2_mobile/m2_total*100:.1f}%" if m2_total else "-"],
    ["M4 کارشناس", m4_total, "—"],
]

w = max(len(str(c)) for row in table for c in row) + 2
for i, row in enumerate(table):
    print("".join(str(c).ljust(w) for c in row))
    if i == 0:
        print("-" * (w * 3))

out = {
    "generatedAt": "2026-12-17T13:40:00Z",
    "tenant": "melketun",
    "m1": {"total": m1_total, "realOwner": m1_real_owner, "ownerMobile": m1_owner_mobile,
            "address": m1_address, "gps": m1_gps, "expert": m1_expert, "publicUrl": m1_public_url},
    "m2": {"total": m2_total, "customerName": m2_name, "customerMobile": m2_mobile},
    "m4": {"total": m4_total},
    "honestNotes": [
        "سقف RBAC حساب سینک Sarmasti (is_admin=0): نمای خصوصی CRM = ۵۰ آگهی/۱۹ درخواست واگذارشده — بقیه مالک واقعی ندارد",
        "صفر داده ساختگی (قانون ۱۶) — ستون‌های خالی = «محدود به سیاست CRM»",
    ],
}
with open('/home/z/my-project/download/DIR-MKT-LIVE-EXTRACTION/coverage-before.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print("\nذخیره شد: download/DIR-MKT-LIVE-EXTRACTION/coverage-before.json")
con.close()
