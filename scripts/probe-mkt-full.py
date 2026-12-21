#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""گام۲/۳ — نمای کامل سه رکورد نمونهٔ MKT + توزیع مقادیر فیلدهای کارشناس/شعبه"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

def dump(table, where, label, only_cols=None):
    print(f"\n===== {label} =====")
    for r in cur.execute(f"SELECT * FROM {table} WHERE {where}"):
        for k in r.keys():
            if only_cols and k not in only_cols:
                continue
            v = r[k]
            if v is None or v == "":
                continue
            print(f"  {k:28s} = {str(v)[:200]}")
        print("  ---")

# سه رکورد نمونه
dump("PropertyRecord", "propertyCode='MKT-ME8329'", "M1 · MKT-ME8329 (کارشناس=نام شعبه؟)")
dump("RequestRecord", "requestCode='MKT-POT4387'", "M2 · MKT-POT4387 (کارشناس=نام شعبه؟)")
dump("RequestRecord", "requestCode='MKT-POT4489'", "M2 · MKT-POT4489 (شعبهٔ باغلارباغی؟)")

# توزیع actorName در M2 melketun — آیا نام شعبه داخل actorName نشته است؟
print("\n===== M2 melketun: ۲۵ مقدار actorName پرتکرار =====")
for r in cur.execute("""SELECT actorName, COUNT(*) n FROM RequestRecord
                        WHERE tenantId='melketun' GROUP BY actorName ORDER BY n DESC LIMIT 25"""):
    print(f"  {str(r[0]):60s} x{r[1]}")

print("\n===== M1 melketun: ۲۵ مقدار branchId پرتکرار (ستون شعبه) =====")
for r in cur.execute("""SELECT branchId, COUNT(*) n FROM PropertyRecord
                        WHERE tenantId='melketun' GROUP BY branchId ORDER BY n DESC LIMIT 25"""):
    print(f"  {str(r[0]):60s} x{r[1]}")

print("\n===== M1 melketun: نمونهٔ armBranchTitle پرتکرار =====")
for r in cur.execute("""SELECT armBranchTitle, COUNT(*) n FROM PropertyRecord
                        WHERE tenantId='melketun' GROUP BY armBranchTitle ORDER BY n DESC LIMIT 25"""):
    print(f"  {str(r[0]):60s} x{r[1]}")

print("\n===== M2 melketun: branchId پرتکرار =====")
for r in cur.execute("""SELECT branchId, COUNT(*) n FROM RequestRecord
                        WHERE tenantId='melketun' GROUP BY branchId ORDER BY n DESC LIMIT 25"""):
    print(f"  {str(r[0]):60s} x{r[1]}")
conn.close()
