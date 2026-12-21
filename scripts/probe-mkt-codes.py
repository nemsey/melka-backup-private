#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""گام۲/۳ — جستجوی کدهای نمونه با ارقام فارسی/لاتین در همهٔ گونه‌ها"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

FA = "۰۱۲۳۴۵۶۷۸۹"
LA = "0123456789"

def variants(base_letters, digits_str):
    """تولید همهٔ گونه‌های ارقام فارسی/لاتین و حروف کوچک/بزرگ"""
    out = set()
    for L in (base_letters.upper(), base_letters.lower()):
        for d in (digits_str, "".join(FA[LA.index(c)] for c in digits_str)):
            out.add(L + d)
    return sorted(out)

targets = [("ME", "8329"), ("POT", "4387"), ("POT", "4489")]
for letters, digits in targets:
    for v in variants(letters, digits):
        row = cur.execute(
            "SELECT id, propertyCode FROM PropertyRecord WHERE propertyCode=? LIMIT 1", (v,)
        ).fetchone()
        if row:
            print("FOUND PropertyRecord:", dict(row))
        row = cur.execute(
            "SELECT id, requestCode FROM RequestRecord WHERE requestCode=? LIMIT 1", (v,)
        ).fetchone()
        if row:
            print("FOUND RequestRecord:", dict(row))

# نمونهٔ الگوی کدهای MKT
print("\n--- نمونهٔ کدهای M1 melketun (۵ اخیر) ---")
for r in cur.execute("SELECT propertyCode FROM PropertyRecord WHERE tenantId='melketun' ORDER BY rowid DESC LIMIT 5"):
    print(" ", r[0])
print("\n--- نمونهٔ کدهای M2 melketun (۵ اخیر) ---")
for r in cur.execute("SELECT requestCode FROM RequestRecord WHERE tenantId='melketun' ORDER BY rowid DESC LIMIT 5"):
    print(" ", r[0])

# جستجوی مهربان: هر کدی شامل 8329 یا ۴۳۸۷ یا ۴۴۸۹ (هر دو الفبای رقم)
import re
def fa_to_la(s):
    return "".join(LA[FA.index(c)] if c in FA else c for c in s)

print("\n--- جستجوی مهربان (شمارهٔ داخل کد) ---")
for tbl, col in (("PropertyRecord", "propertyCode"), ("RequestRecord", "requestCode")):
    for r in cur.execute(f"SELECT id, {col}, tenantId FROM {tbl}"):
        digits = re.sub(r"\D", "", fa_to_la(r[col] or ""))
        if digits.endswith(("8329", "4387", "4489")):
            print(f"{tbl}: id={r['id']} {col}={r[col]} tenant={r['tenantId']}")
conn.close()
