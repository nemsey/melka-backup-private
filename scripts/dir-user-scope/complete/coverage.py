#!/usr/bin/env python3
# DIR-USER-SCOPE-EXTRACTION completion — M1/M2 coverage by department code prefix
import sqlite3, json

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

depts = {"AZM": "آذرملک", "KSH": "کلانشهر", "RLM": "رویال‌ملک"}

print("=== M1 (PropertyRecord) owner coverage by propertyCode prefix ===")
for code, name in depts.items():
    cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE propertyCode LIKE ?", (code + "-%",))
    total = cur.fetchone()[0]
    cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE propertyCode LIKE ? AND ownerMobile IS NOT NULL AND ownerMobile != ''", (code + "-%",))
    with_owner = cur.fetchone()[0]
    cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE propertyCode LIKE ? AND ownerName IS NOT NULL AND ownerName != ''", (code + "-%",))
    with_name = cur.fetchone()[0]
    print(f"{code} ({name}): total={total} · withOwnerMobile={with_owner} · withOwnerName={with_name}")

print("\n=== M1 tenantId distribution (top 10) ===")
cur.execute("SELECT tenantId, COUNT(*) c FROM PropertyRecord GROUP BY tenantId ORDER BY c DESC LIMIT 10")
for r in cur.fetchall():
    print(dict(r))

print("\n=== M2 (RequestRecord) customer coverage by requestCode prefix ===")
for code, name in depts.items():
    cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE requestCode LIKE ?", (code + "-%",))
    total = cur.fetchone()[0]
    cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE requestCode LIKE ? AND customerMobile IS NOT NULL AND customerMobile != ''", (code + "-%",))
    with_cust = cur.fetchone()[0]
    cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE requestCode LIKE ? AND customerName IS NOT NULL AND customerName != ''", (code + "-%",))
    with_name = cur.fetchone()[0]
    print(f"{code} ({name}): total={total} · withCustomerMobile={with_cust} · withCustomerName={with_name}")

print("\n=== M2 source distribution (top 10) ===")
cur.execute("SELECT source, COUNT(*) c FROM RequestRecord GROUP BY source ORDER BY c DESC LIMIT 10")
for r in cur.fetchall():
    print(dict(r))

print("\n=== AZM sample (M1) ===")
cur.execute("SELECT propertyCode, ownerName, ownerMobile FROM PropertyRecord WHERE propertyCode LIKE 'AZM-%' AND ownerMobile != '' LIMIT 3")
for r in cur.fetchall():
    print(dict(r))

print("\n=== AZM sample (M2) ===")
cur.execute("SELECT requestCode, customerName, customerMobile FROM RequestRecord WHERE requestCode LIKE 'AZM-%' AND customerMobile != '' LIMIT 3")
for r in cur.fetchall():
    print(dict(r))

print("\n=== Latest USER_SCOPE audit entries ===")
cur.execute("SELECT action, createdAt, recordCount, substr(detail,1,200) d FROM AuditLog WHERE action LIKE '%USER_SCOPE%' ORDER BY createdAt DESC LIMIT 8")
for r in cur.fetchall():
    print(dict(r))

con.close()
