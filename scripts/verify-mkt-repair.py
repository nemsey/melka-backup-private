#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""راستی‌آزمایی پس از اصلاح — سه رکورد شاهد مالک + پوشش کل"""
import sqlite3, json

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

print("=== ۱) سه رکورد شاهد مالک پس از اصلاح ===")
for tbl, code, col in [
    ("PropertyRecord", "MKT-ME8329", "ownerName"),
    ("RequestRecord", "MKT-POT4387", "actorName"),
    ("RequestRecord", "MKT-POT4489", "actorName"),
]:
    r = cur.execute(f"SELECT {col}, fieldChanges, lastModifiedBy FROM {tbl} WHERE {'propertyCode' if tbl=='PropertyRecord' else 'requestCode'}=?", (code,)).fetchone()
    fc = None
    if r["fieldChanges"]:
        try:
            entries = json.loads(r["fieldChanges"])
            fc = [e for e in entries if isinstance(e, dict) and e.get("kind") == "mkt_expert_repair"]
        except Exception:
            pass
    print(f"  {code}: {col}={r[col]!r} lastModifiedBy={r['lastModifiedBy']!r} repair_entries={len(fc) if fc else 0}")

print("\n=== ۲) پوشش پس از اصلاح — مقادیر غیر-انسانی باقی‌مانده ===")
for tbl, col in [("PropertyRecord", "ownerName"), ("RequestRecord", "actorName")]:
    total = cur.execute(f"SELECT COUNT(*) FROM {tbl} WHERE tenantId='melketun'").fetchone()[0]
    nulls = cur.execute(f"SELECT COUNT(*) FROM {tbl} WHERE tenantId='melketun' AND {col} IS NULL").fetchone()[0]
    bad = cur.execute(f"""SELECT COUNT(*) FROM {tbl} WHERE tenantId='melketun' AND (
        {col} IN ('آسمان تبریز','رضانژاد تبریز','17 شهریور تبریز','کنترل کیفیت داده','مدیر CRM','هماهنگ‌سازی MKT')
        OR {col} LIKE 'شعبه%'
        OR {col} GLOB '*[0-9]x[0-9]*')""").fetchone()[0]
    print(f"  {tbl}.{col}: total={total} null={nulls} آلوده‌باقی={bad}")

print("\n=== ۳) نمونهٔ رکوردهای حل‌شدهٔ M1 (کارشناس واقعی) ===")
for r in cur.execute("""SELECT propertyCode, ownerName FROM PropertyRecord
                        WHERE tenantId='melketun' AND lastModifiedBy='mkt-expert-branch-purge-001'
                          AND ownerName IS NOT NULL LIMIT 5"""):
    print(f"  {r[0]} → {r[1]}")

print("\n=== ۴) POT4489 — شعبهٔ MKT پس از رفع نشت (باغلارباغی نباید باشد) ===")
r = cur.execute("SELECT actorName, armBranchTitle FROM RequestRecord WHERE requestCode='MKT-POT4489'").fetchone()
print(f"  actorName={r[0]} | armBranchTitle={r[1]}")

print("\n=== ۵) توزیع نهایی ownerName/actorName (۵ پرتکرار) ===")
for tbl, col in [("PropertyRecord", "ownerName"), ("RequestRecord", "actorName")]:
    print(f"  --- {tbl}.{col} ---")
    for r in cur.execute(f"""SELECT {col}, COUNT(*) n FROM {tbl} WHERE tenantId='melketun'
                            GROUP BY {col} ORDER BY n DESC LIMIT 5"""):
        print(f"    {str(r[0]):40s} x{r[1]}")
conn.close()
