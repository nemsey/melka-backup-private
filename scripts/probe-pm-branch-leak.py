#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تأیید نهایی نشت باغلارباغی: ExpertProfile + ExpertRecord.findAll"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

print("=== ExpertProfile: ردیف‌های «جواد فتحی» + شمارش شعبه‌ها ===")
try:
    cols = [c["name"] for c in cur.execute("PRAGMA table_info(ExpertProfile)")]
    print("cols:", cols)
    for r in cur.execute("SELECT fullName, branchTitle, tenantId FROM ExpertProfile WHERE fullName LIKE '%فتحی%'"):
        print(f"   {r[0]} | branch={r[1]} | tenant={r[2]}")
    print("\n   توزیع branchTitle در ExpertProfile (کل):")
    for r in cur.execute("SELECT branchTitle, tenantId, COUNT(*) n FROM ExpertProfile GROUP BY branchTitle, tenantId ORDER BY n DESC LIMIT 20"):
        print(f"   branch={str(r[0]):20s} tenant={str(r[1]):14s} x{r[2]}")
    print("\n   tenantId در ExpertProfile:", )
    for r in cur.execute("SELECT tenantId, COUNT(*) n FROM ExpertProfile GROUP BY tenantId"):
        print(f"   tenant={r[0]} x{r[1]}")
except Exception as e:
    print("ERR ExpertProfile:", e)

print("\n=== ExpertRecord.findAll — بدون فیلتر tenant؟ توزیع tenantId ===")
for r in cur.execute("SELECT tenantId, COUNT(*) n FROM ExpertRecord GROUP BY tenantId"):
    print(f"   {r[0]} x{r[1]}")

print("\n=== ExpertProfile فاقد tenantId؟ (ستون tenant وجود ندارد؟) ===")
try:
    for r in cur.execute("SELECT COUNT(*) FROM ExpertProfile"):
        print("   کل ردیف‌ها:", r[0])
except Exception as e:
    print("ERR:", e)

# فیلتر tenantId در ExpertRecord — کدام اسکیمای ExpertRecord؟
print("\n=== ExpertProfile با tenant=melketun که branchTitle تبریز دارند (نشت) ===")
try:
    for r in cur.execute("""SELECT fullName, branchTitle, tenantId FROM ExpertProfile
                            WHERE branchTitle IN ('ارتش','باغلارباغی','ملکی تبریزی','هتل مرمر')
                            ORDER BY tenantId LIMIT 30"""):
        print(f"   {r[0]} | {r[1]} | {r[2]}")
except Exception as e:
    print("ERR:", e)
conn.close()
