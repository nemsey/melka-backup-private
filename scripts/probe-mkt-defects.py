#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""گام۲/۳ — بازجویی رکوردهای نمونهٔ MKT: ME8329 (M1), POT4387/POT4489 (M2)"""
import sqlite3, json, sys

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

def cols(table):
    return [r["name"] for r in cur.execute(f"PRAGMA table_info({table})")]

def show(table, where, label):
    print(f"\n===== {label} =====")
    try:
        rows = list(cur.execute(f"SELECT * FROM {table} WHERE {where}"))
    except Exception as e:
        print("ERR:", e)
        return
    if not rows:
        print("(no rows)")
        return
    for r in rows:
        for k in r.keys():
            v = r[k]
            if v is None or v == "":
                continue
            s = str(v)
            print(f"  {k:32s} = {s[:120]}")
        print("  ---")

# 1) M1 آگهی — ME8329
show("PropertyRecord", "propertyCode IN ('ME8329','ME۸۳۲۹')", "M1 PropertyRecord ME8329")
# 2) M2 درخواست — POT4387, POT4489
show("RequestRecord", "requestCode IN ('POT4387','POT4489','POT۴۳۸۷','POT۴۴۸۹')", "M2 RequestRecord POT4387/POT4489")

# 3) شمارش رکوردهای melketun در M1/M2
print("\n===== tenant counts =====")
for t in ("PropertyRecord", "RequestRecord", "TransactionRecord", "ExpertRecord"):
    n = cur.execute(f"SELECT COUNT(*) FROM {t} WHERE tenantId='melketun'").fetchone()[0]
    tot = cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
    print(f"{t:20s} melketun={n:6d} / total={tot}")

print("\nPropertyRecord cols:", cols("PropertyRecord"))
print("\nRequestRecord cols:", cols("RequestRecord"))
conn.close()
