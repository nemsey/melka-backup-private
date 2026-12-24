#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""گام ۳ — وارسی پوشش ستون‌های «تاریخ ثبت» و «تاریخ وضعیت» فهرست‌های M1/M2
   DIR-COUNCIL-VERIFY-2026-12-25 · گزارش زندهٔ پوشش هر دپارتمان"""
import sqlite3, json, sys, datetime

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
cur = con.cursor()

TENANT_FA = {
    "melk-tabriz": "ملک تبریز (MTB)", "kalanshahr": "کلانشهر (KSH)", "royalmelk": "رویال‌ملک (RLM)",
    "azarmelk": "آذرملک (AZM)", "ashyaneh": "آشیانه (ASH)", "melketun": "ملکتون (MKT)",
}

print("═══ M1 — ستون «تاریخ ثبت» (createdAt) ═══")
print(f"{'دپارتمان':22} {'کل':>7} {'دارای تاریخ':>12} {'پوشش':>8}")
m1_reg = {}
cur.execute("SELECT tenantId, COUNT(*), SUM(CASE WHEN createdAt IS NOT NULL THEN 1 ELSE 0 END) FROM PropertyRecord GROUP BY tenantId")
for t, total, has in cur.fetchall():
    pct = 100 * (has or 0) / total if total else 0
    print(f"{TENANT_FA.get(t, t):22} {total:>7} {has:>12} {pct:>7.1f}%")
    m1_reg[t] = (total, has)

print()
print("═══ M1 — ستون «تاریخ وضعیت» (statusDate) ═══")
print(f"{'دپارتمان':22} {'کل':>7} {'دارای متن وضعیت':>16} {'دارای تاریخ وضعیت':>19} {'پوشش (از وضعیت‌دار)':>20}")
cur.execute("""SELECT tenantId, COUNT(*),
  SUM(CASE WHEN status IS NOT NULL THEN 1 ELSE 0 END),
  SUM(CASE WHEN statusDate IS NOT NULL THEN 1 ELSE 0 END) FROM PropertyRecord GROUP BY tenantId""")
for t, total, has_status, has_date in cur.fetchall():
    pct = 100 * (has_date or 0) / has_status if has_status else 0
    note = ""
    if t in ("kalanshahr", "royalmelk", "azarmelk", "ashyaneh", "melketun"):
        note = " — منبع فاقد مفهوم تاریخ وضعیت است (وضعیت هم ندارد یا فقط متن دارد) → «—» صادقانه"
    print(f"{TENANT_FA.get(t, t):22} {total:>7} {has_status:>16} {has_date:>19} {pct:>19.1f}%{note}")

print()
print("═══ M2 — ستون «تاریخ ثبت» (createdAt) ═══")
print(f"{'دپارتمان':22} {'کل':>7} {'دارای تاریخ':>12} {'پوشش':>8}")
cur.execute("SELECT tenantId, COUNT(*), SUM(CASE WHEN createdAt IS NOT NULL THEN 1 ELSE 0 END) FROM RequestRecord GROUP BY tenantId")
for t, total, has in cur.fetchall():
    pct = 100 * (has or 0) / total if total else 0
    print(f"{TENANT_FA.get(t, t):22} {total:>7} {has:>12} {pct:>7.1f}%")

print()
print("═══ KSH M2 — تاریخ واقعی (نه تاریخ سینک) ═══")
cur.execute("SELECT requestCode, date(createdAt/1000,'unixepoch') FROM RequestRecord WHERE tenantId='kalanshahr'")
for rc, d in cur.fetchall():
    print(f"  {rc} → {d}")

con.close()
