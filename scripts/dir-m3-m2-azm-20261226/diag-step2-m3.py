#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
گام دوم (M3) + گام چهارم (AZM) — عیب‌یابی عمیق دادهٔ زنده:
  ۱) M3: ستون کدملک/کددرخواست — چند رکورد فاقد «نام کارشناس ثبت‌کننده» است؟
  ۲) M3: ستون تجمیع حق‌السهم — چند رکورد فاقد realtorShares/contract match است؟
  ۳) AZM (گام چهارم): ستون کارشناس در M1 (آگهی AZM) — پوشش نام/موبایل از M4
  ۴) M1/M2 (گام پنجم-الف): پوشش ستون کارشناس + موبایل به تفکیک دپارتمان
"""
import sqlite3, json, sys

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

def q(sql, args=()):
    return cur.execute(sql, args).fetchall()

print("=" * 70)
print("A) M3 — رکوردهای فاقد کارشناس ثبت‌کننده (registrar)")
print("=" * 70)
tot = q("SELECT COUNT(*) c FROM TransactionRecord")[0]["c"]
print(f"کل معاملات M3: {tot}")

rows = q("""
  SELECT t.propertyCode, p.ownerName, p.ownerCode, p.department
  FROM TransactionRecord t
  LEFT JOIN PropertyRecord p ON p.propertyCode = t.propertyCode
  WHERE t.propertyCode IS NOT NULL AND t.propertyCode != ''
    AND (p.ownerName IS NULL OR TRIM(p.ownerName) = '')
  GROUP BY t.propertyCode
""")
print(f"M3: کدهای ملکِ فاقد نام کارشناس ثبت‌کننده (بدون رجیستری آگهی): {len(rows)}")
for s in [dict(r) for r in rows[:10]]:
    print("  -", s)

req_tot = q("SELECT COUNT(*) c FROM TransactionRecord WHERE requestCode IS NOT NULL AND TRIM(requestCode)!=''")[0]["c"]
print(f"\nM3: معاملات دارای کد درخواست: {req_tot} از {tot}")
rows2 = q("""
  SELECT t.requestCode, r.actorName, r.actorCode, r.department
  FROM TransactionRecord t
  LEFT JOIN RequestRecord r ON r.requestCode = t.requestCode
  WHERE t.requestCode IS NOT NULL AND TRIM(t.requestCode) != ''
    AND (r.actorName IS NULL OR TRIM(r.actorName) = '')
  GROUP BY t.requestCode
""")
print(f"M3: کدهای درخواستِ فاقد نام کارشناس ثبت‌کننده: {len(rows2)}")
for s in [dict(r) for r in rows2[:10]]:
    print("  -", s)

print()
print("=" * 70)
print("B) M3 — رکوردهای فاقد تجمیع حق‌السهم (realtorShares)")
print("=" * 70)
txinfo = q("SELECT COUNT(*) c FROM TransactionEnrichment WHERE realtorSharesJson IS NOT NULL AND TRIM(realtorSharesJson)!=''")[0]["c"]
print(f"M3: TransactionEnrichment با realtorSharesJson: {txinfo}")
ct = q("SELECT COUNT(*) c FROM ContractRecord WHERE realtorListJson IS NOT NULL AND TRIM(realtorListJson)!=''")[0]["c"]
print(f"ContractRecord با realtorListJson: {ct}")
rows3 = q("""
  SELECT COUNT(*) c FROM TransactionRecord t
  WHERE NOT EXISTS (SELECT 1 FROM TransactionEnrichment e WHERE e.txId=t.id AND e.realtorSharesJson IS NOT NULL AND TRIM(e.realtorSharesJson)!='')
    AND NOT EXISTS (
      SELECT 1 FROM ContractRecord c
      WHERE (c.contractHolo IS NOT NULL AND c.contractHolo=t.contractHolo)
         OR (c.propertyCode=t.propertyCode)
         OR (c.requestCode=t.requestCode)
    )
""")[0]["c"]
print(f"M3: معاملاتِ فاقد هیچ منبع حق‌السهم: {rows3}")
rows4 = q("""
  SELECT COUNT(*) c FROM TransactionRecord t
  WHERE EXISTS (SELECT 1 FROM TransactionEnrichment e WHERE e.txId=t.id)
    AND NOT EXISTS (SELECT 1 FROM TransactionEnrichment e WHERE e.txId=t.id AND e.realtorSharesJson IS NOT NULL AND TRIM(e.realtorSharesJson)!='')
""")
print(f"M3: معاملات دارای tx-info ولی realtorSharesJson تهی: {rows4[0]['c']}")

print()
print("=" * 70)
print("C) ستون کارشناس M1 (آگهی‌ها) — به تفکیک دپارتمان")
print("=" * 70)
m1 = q("""
  SELECT department, COUNT(*) total,
    SUM(CASE WHEN ownerName IS NOT NULL AND TRIM(ownerName)!='' THEN 1 ELSE 0 END) has_expert,
    SUM(CASE WHEN ownerMobile IS NOT NULL AND TRIM(ownerMobile)!='' THEN 1 ELSE 0 END) has_mobile
  FROM PropertyRecord GROUP BY department ORDER BY department
""")
for r in m1:
    print(f"  M1 [{r['department'] or 'NULL'}]: total={r['total']} expert={r['has_expert']} mobile={r['has_mobile']}")

azm_missing = q("""
  SELECT propertyCode, ownerName, ownerMobile FROM PropertyRecord
  WHERE department='azarmelk' AND (ownerName IS NULL OR TRIM(ownerName)='' OR ownerMobile IS NULL OR TRIM(ownerMobile)='')
  LIMIT 15
""")
print(f"\nM1 AZM — نمونهٔ رکوردهای ناقص (نام یا موبایل): {len(azm_missing)}")
for r in azm_missing:
    print("  -", dict(r))

print()
print("=" * 70)
print("D) ستون کارشناس M2 (درخواست‌ها) — به تفکیک دپارتمان")
print("=" * 70)
m2 = q("""
  SELECT department, COUNT(*) total,
    SUM(CASE WHEN actorName IS NOT NULL AND TRIM(actorName)!='' THEN 1 ELSE 0 END) has_actor,
    SUM(CASE WHEN actorMobile IS NOT NULL AND TRIM(actorMobile)!='' THEN 1 ELSE 0 END) has_actor_mobile
  FROM RequestRecord GROUP BY department ORDER BY department
""")
for r in m2:
    print(f"  M2 [{r['department'] or 'NULL'}]: total={r['total']} actor={r['has_actor']} actor_mobile={r['has_actor_mobile']}")

print()
print("=" * 70)
print("E) رجیستری M4 کارشناسان — نام+موبایل به تفکیک دپارتمان")
print("=" * 70)
m4 = q("""
  SELECT department, COUNT(*) total,
    SUM(CASE WHEN fullName IS NOT NULL AND TRIM(fullName)!='' THEN 1 ELSE 0 END) has_name,
    SUM(CASE WHEN mobile IS NOT NULL AND TRIM(mobile)!='' THEN 1 ELSE 0 END) has_mobile
  FROM ExpertRecord GROUP BY department ORDER BY department
""")
for r in m4:
    print(f"  M4 [{r['department'] or 'NULL'}]: total={r['total']} name={r['has_name']} mobile={r['has_mobile']}")

con.close()
