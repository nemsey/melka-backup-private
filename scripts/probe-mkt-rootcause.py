#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ریشه‌یابی جامع گام ۲ و ۳ — آلودگی ستون کارشناس/شعبهٔ MKT در M1/M2"""
import sqlite3, json, re

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

print("=== ۱) detailsJson کامل MKT-ME8329 ===")
r = cur.execute("SELECT detailsJson FROM PropertyRecord WHERE propertyCode='MKT-ME8329'").fetchone()
if r and r[0]:
    try:
        for item in json.loads(r[0]):
            print(f"   {item.get('label')}: {str(item.get('value'))[:80]}")
    except Exception as e:
        print("   parse err:", e, str(r[0])[:300])

print("\n=== ۲) توزیع آلودگی ownerName در M1 melketun (نام آژانس به‌جای کارشناس) ===")
for r in cur.execute("""SELECT ownerName, COUNT(*) n FROM PropertyRecord
                        WHERE tenantId='melketun' GROUP BY ownerName ORDER BY n DESC LIMIT 15"""):
    print(f"   {str(r[0]):50s} x{r[1]}")

print("\n=== ۳) آلودگی actorName در M2 melketun (شعبه/سیستمی به‌جای کارشناس) ===")
bad_patterns = ("شعبه%", "کنترل کیفیت%", "مدیر CRM", "هماهنگ%")
for pat in bad_patterns:
    r = cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND actorName LIKE ?", (pat,)).fetchone()
    print(f"   LIKE '{pat}' => {r[0]}")
r = cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='melketun' AND actorName IN ('آسمان تبریز','رضانژاد تبریز')").fetchone()
print(f"   actorName = نام آژانس دقیق => {r[0]}")

print("\n=== ۴) نمونهٔ ردیف‌های M2 آلوده به «شعبه» + actorCode آن‌ها ===")
for r in cur.execute("""SELECT requestCode, actorCode, actorName FROM RequestRecord
                        WHERE tenantId='melketun' AND actorName LIKE 'شعبه%' LIMIT 8"""):
    print(f"   {r[0]} actorCode={r[1]} actorName={r[2]}")

print("\n=== ۵) آیا «جواد فتحی» در رجیستری تبریز هست؟ (نشت شعبهٔ باغلارباغی) ===")
# ExpertRecord تبریز (businessTitle) — کل جدول بدون فیلتر tenant
for r in cur.execute("""SELECT fullName, businessTitle, mobile, tenantId FROM ExpertRecord
                        WHERE fullName LIKE '%فتحی%' OR fullName LIKE '%جواد%' LIMIT 10"""):
    print(f"   ExpertRecord: {r[0]} | business={r[1]} | mobile={r[2]} | tenant={r[3]}")

print("\n=== ۶) M4 ExpertRecord(melketun) — نمونهٔ ۱۰ کارشناس با موبایل ===")
for r in cur.execute("""SELECT fullName, mobile, businessTitle FROM ExpertRecord
                        WHERE tenantId='melketun' AND mobile IS NOT NULL LIMIT 10"""):
    print(f"   {r[0]} | {r[1]} | biz={r[2]}")

print("\n=== ۷) پل M2: actorCode→actorName (نمونهٔ حل‌شده‌ها) ===")
seen = set()
for r in cur.execute("""SELECT actorCode, actorName FROM RequestRecord
                        WHERE tenantId='melketun' AND actorCode LIKE '%x%' AND actorName NOT LIKE '%x%' LIMIT 10"""):
    if r[0] not in seen:
        seen.add(r[0])
        print(f"   {r[0]} → {r[1]}")

print("\n=== ۸) آیا 19x617 در پل حل می‌شود؟ (POT4387) ===")
for r in cur.execute("""SELECT DISTINCT actorCode, actorName FROM RequestRecord
                        WHERE tenantId='melketun' AND (actorCode='19x617' OR actorCode='19x658')"""):
    print(f"   {r[0]} → {r[1]}")

print("\n=== ۹) رکوردهای M1 melketun با realtorNameNorm یا detailsJson شامل assignedUser ===")
r = cur.execute("""SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun'
                  AND (detailsJson LIKE '%assignedUser%' OR detailsJson LIKE '%کارشناس%')""").fetchone()
print(f"   M1 با assignedUser/کارشناس در detailsJson: {r[0]}")
r = cur.execute("SELECT detailsJson FROM PropertyRecord WHERE tenantId='melketun' AND detailsJson LIKE '%کارشناس%' LIMIT 1").fetchone()
if r and r[0]:
    try:
        for item in json.loads(r[0]):
            print(f"   {item.get('label')}: {str(item.get('value'))[:80]}")
    except Exception as e:
        print("   parse err:", e)

print("\n=== ۱۰) ownerName آلوده در M1 — شمارش کل و سهم آژانسی ===")
r = cur.execute("""SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun'
                  AND ownerName IN ('آسمان تبریز','رضانژاد تبریز','17 شهریور تبریز')""").fetchone()
print(f"   M1 با ownerName=نام آژانس: {r[0]} از 5790")
conn.close()
