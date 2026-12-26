#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""راستی‌آزمایی نهایی شاهکار طلایی — DIR-GOLDEN-DISCOVERIES-2026-12-26"""
import sqlite3, json

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

print("═" * 70)
print("۱) ستون مالک M1 (rawOwnerName + ownerMobile) — همهٔ دپارتمان‌ها:")
rows = cur.execute("""
    SELECT tenantId, COUNT(*) total,
      SUM(CASE WHEN rawOwnerName IS NOT NULL AND rawOwnerName != '' THEN 1 ELSE 0 END) ownerName,
      SUM(CASE WHEN ownerMobile IS NOT NULL AND ownerMobile != '' THEN 1 ELSE 0 END) ownerMobile
    FROM PropertyRecord WHERE tenantId IN ('kalanshahr','royalmelk','melketun','azarmelk','ashyaneh','melk-tabriz')
    GROUP BY tenantId
""").fetchall()
for r in rows:
    pct = (r["ownerMobile"] / r["total"] * 100) if r["total"] else 0
    print(f"  {r['tenantId']:14} total={r['total']:6} نام مالک={r['ownerName']:6} موبایل مالک={r['ownerMobile']:6} ({pct:.1f}%)")

print()
print("═" * 70)
print("۲) ستون متقاضی M2 (customerName + customerMobile) + کارشناس (actorName):")
rows = cur.execute("""
    SELECT tenantId, COUNT(*) total,
      SUM(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END) named,
      SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) mobile,
      SUM(CASE WHEN actorName IS NOT NULL AND actorName != '' THEN 1 ELSE 0 END) advisor
    FROM RequestRecord WHERE tenantId IN ('kalanshahr','royalmelk','melketun','azarmelk','melk-tabriz')
    GROUP BY tenantId
""").fetchall()
for r in rows:
    print(f"  {r['tenantId']:14} total={r['total']:6} نام متقاضی={r['named']:6} موبایل={r['mobile']:6} کارشناس={r['advisor']:6}")

print()
print("═" * 70)
print("۳) نمونهٔ زندهٔ KSH M2 (۵ رکورد تازه):")
for r in cur.execute("""SELECT requestCode, customerName, actorName, actorCode, title FROM RequestRecord
    WHERE tenantId='kalanshahr' ORDER BY createdAt DESC LIMIT 5"""):
    print(f"  {r['requestCode'][:22]}… | متقاضی: {r['customerName']} | کارشناس: {r['actorName']} ({r['actorCode']}) | {str(r['title'])[:40]}")

print()
print("═" * 70)
print("۴) نمونهٔ زندهٔ مالک M1 (KSH/RLM):")
for t in ["kalanshahr", "royalmelk"]:
    for r in cur.execute(f"""SELECT propertyCode, rawOwnerName, ownerMobile FROM PropertyRecord
        WHERE tenantId='{t}' AND rawOwnerName IS NOT NULL ORDER BY updatedAt DESC LIMIT 3"""):
        print(f"  {r['propertyCode']:10} → {r['rawOwnerName']} · {r['ownerMobile']}")

print()
print("═" * 70)
print("۵) ترمیم MKT — موبایل فایلر (09145333818) در ستون مالک:")
n = cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='melketun' AND ownerMobile='09145333818'").fetchone()[0]
print(f"  رکوردهای باقی‌مانده با موبایل فایلر: {n} (پیش از شاهکار: ۷)")
print()
print("۶) AuditLog شاهکار:")
for r in cur.execute("""SELECT action, detail, createdAt FROM AuditLog WHERE action LIKE 'GOLDEN_%' ORDER BY createdAt"""):
    print(f"  {r['action']}: {r['detail'][:100]}")

print()
print("═" * 70)
print("۷) SyncJobState مراحل طلایی:")
for r in cur.execute("""SELECT jobId, status, substr(detailJson,1,150) d FROM SyncJobState WHERE jobId LIKE 'golden-%'"""):
    print(f"  {r['jobId']} [{r['status']}]: {r['d']}")
