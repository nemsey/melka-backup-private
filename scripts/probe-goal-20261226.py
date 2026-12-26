#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""پروب عمیق ۳ — محتوای واقعی MKT و ASH: مالک M1 و متقاضی M2"""
import sqlite3, json, re

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

print("=" * 70)
print("A) MKT M1 — نمونه رکوردهایی که rawOwnerName دارند:")
for r in cur.execute("""SELECT propertyCode, rawOwnerName, rawOwnerMobile, ownerMobile
    FROM PropertyRecord WHERE propertyCode LIKE 'MKT-%' AND rawOwnerName IS NOT NULL LIMIT 5"""):
    print(" ", dict(r))

print()
print("B) MKT M1 — نمونه detailsJson با مالک:")
for r in cur.execute("""SELECT propertyCode, detailsJson FROM PropertyRecord
    WHERE propertyCode LIKE 'MKT-%' AND detailsJson LIKE '%مالک%' LIMIT 3"""):
    print(" code:", r["propertyCode"])
    try:
        dj = json.loads(r["detailsJson"])
        if isinstance(dj, list):
            for item in dj:
                if item.get("label") and ("مالک" in str(item.get("label")) or "owner" in str(item.get("label")).lower() or "GPS" in str(item.get("label"))):
                    print("   *", item.get("label"), "=>", str(item.get("value"))[:120])
    except Exception as e:
        print("  parse err", e)

print()
print("C) MKT M2 — نمونه ۵ رکورد با نام متقاضی:")
for r in cur.execute("""SELECT requestCode, customerName, customerMobile, rawCustomerName,
    rawCustomerMobile, title, actorName FROM RequestRecord
    WHERE requestCode LIKE 'MKT-%' AND customerName IS NOT NULL LIMIT 5"""):
    print(" ", dict(r))

print()
print("D) MKT M2 — توزیع منبع (source):")
for r in cur.execute("""SELECT source, COUNT(*) n,
    SUM(CASE WHEN customerName IS NOT NULL AND customerName!='' THEN 1 ELSE 0 END) name_n,
    SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile!='' THEN 1 ELSE 0 END) mob_n
    FROM RequestRecord WHERE requestCode LIKE 'MKT-%' GROUP BY source"""):
    print(" ", dict(r))

print()
print("E) ASH M1 — نمونه detailsJson با مالک:")
for r in cur.execute("""SELECT propertyCode, detailsJson FROM PropertyRecord
    WHERE propertyCode LIKE 'ASH-%' AND detailsJson LIKE '%مالک%' LIMIT 3"""):
    print(" code:", r["propertyCode"])
    try:
        dj = json.loads(r["detailsJson"])
        if isinstance(dj, list):
            for item in dj:
                if item.get("label") and "مالک" in str(item.get("label")):
                    print("   *", item.get("label"), "=>", str(item.get("value"))[:120])
    except Exception as e:
        print("  parse err", e)

print()
print("F) ASH M1 — توزیع نوع مالک در details:")
kinds = {}
for r in cur.execute("""SELECT detailsJson FROM PropertyRecord
    WHERE propertyCode LIKE 'ASH-%' AND detailsJson LIKE '%مالک%'"""):
    try:
        dj = json.loads(r["detailsJson"])
        if isinstance(dj, list):
            for item in dj:
                if item.get("label") == "مالک":
                    v = str(item.get("value", "")).strip()
                    if v:
                        # آیا موبایل داخلش هست؟
                        m = re.search(r'09\d{9}|۰۹[۰-۹]{9}', v)
                        k = ("با موبایل" if m else "بدون موبایل")
                        kinds[k] = kinds.get(k, 0) + 1
    except Exception:
        pass
print(" ", kinds)

print()
print("G) M3 (TransactionRecord) پوشش کدها:")
try:
    cols = [c[1] for c in cur.execute("PRAGMA table_info(TransactionRecord)")]
    codecol = 'code' if 'code' in cols else ('transactionCode' if 'transactionCode' in cols else cols[1])
    print("  ستون کد:", codecol)
    for r in cur.execute(f"""SELECT CASE WHEN {codecol} LIKE 'MKT-%' THEN 'MKT' WHEN {codecol} LIKE 'ASH-%' THEN 'ASH'
        WHEN {codecol} LIKE 'KSH-%' THEN 'KSH' WHEN {codecol} LIKE 'RML-%' THEN 'RLM'
        WHEN {codecol} LIKE 'AZM-%' THEN 'AZM' ELSE 'other' END dept, COUNT(*) n FROM TransactionRecord GROUP BY 1"""):
        print("  ", dict(r))
except Exception as e:
    print("  ERR", e)
