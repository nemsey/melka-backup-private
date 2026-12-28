#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DIR-step2-GOLDEN300 — تحلیل عمیق گلوگاه‌ها با معناشناسی صحیح ستون‌ها (فقط‌خواندنی)"""
import sqlite3, json, re, collections

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
cur = con.cursor()
T = {"melk-tabriz": "MTB", "kalanshahr": "KSH", "royalmelk": "RLM", "azarmelk": "AZM", "melketun": "MKT", "ashyaneh": "ASH"}

def norm_mobile(v):
    if not v: return None
    import re as _re
    d = _re.sub(r"\D", "", str(v).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")))
    if d.startswith("98") and len(d) == 12: d = "0" + d[2:]
    if len(d) == 10 and d.startswith("9"): d = "0" + d
    return d if _re.match(r"^09\d{9}$", d) else None

# ---------- ۱) M1 «مالک» (rawOwnerName + ownerMobile) — شکاف واقعی ----------
print("═" * 70)
print("M1 مالک (rawOwnerName + ownerMobile):")
cur.execute("SELECT tenantId, COUNT(*), SUM(rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>''), SUM(ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>''), SUM((rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>'') AND (ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>'')) FROM PropertyRecord GROUP BY tenantId")
m1_gap = {}
for tid, total, named, mob, both in cur.fetchall():
    m1_gap[T.get(tid, tid)] = (total, named, mob, both)
    print(f"  {T.get(tid,tid):5s} total={total:6d} نام={named:6d} موبایل={mob:6d} کامل={both:6d} ({100.0*both/max(total,1):5.1f}%)  شکاف={total-both}")

# ---------- ۲) M1 mobile→name: rawOwnerMobile هست اما rawOwnerName نیست ----------
cur.execute("SELECT tenantId, COUNT(*) FROM PropertyRecord WHERE rawOwnerMobile IS NOT NULL AND TRIM(rawOwnerMobile)<>'' AND (rawOwnerName IS NULL OR TRIM(rawOwnerName)='') GROUP BY tenantId")
print("\nM1 mobile→name (rawOwnerMobile بدون rawOwnerName):", {T.get(t,t):c for t,c in cur.fetchall()})

# ---------- ۳) M1 name→mobile: rawOwnerName هست اما rawOwnerMobile نیست ----------
cur.execute("SELECT tenantId, COUNT(*) FROM PropertyRecord WHERE rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>'' AND (rawOwnerMobile IS NULL OR TRIM(rawOwnerMobile)='') AND (ownerMobile IS NULL OR TRIM(ownerMobile)='') GROUP BY tenantId")
print("M1 name→mobile (rawOwnerName بدون هیچ موبایل):", {T.get(t,t):c for t,c in cur.fetchall()})

# ---------- ۴) M1 کارشناس (ownerName=realtor): ownerCode هست اما ownerName نیست ----------
cur.execute("SELECT tenantId, COUNT(*) FROM PropertyRecord WHERE ownerCode IS NOT NULL AND TRIM(ownerCode)<>'' AND (ownerName IS NULL OR TRIM(ownerName)='') GROUP BY tenantId")
print("M1 کارشناس ownerCode بی‌نام:", {T.get(t,t):c for t,c in cur.fetchall()})
cur.execute("SELECT COUNT(*) FROM ExpertRecord WHERE TRIM(personnelCode)<>''")
print("M4 ExpertRecord (رجیستری کدپرسنلی):", cur.fetchone()[0])

# ---------- ۵) M2 mobile→name: customerMobile هست اما customerName نیست ----------
cur.execute("SELECT tenantId, COUNT(*) FROM RequestRecord WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>'' AND (customerName IS NULL OR TRIM(customerName)='') GROUP BY tenantId")
print("M2 mobile→name:", {T.get(t,t):c for t,c in cur.fetchall()})

# ---------- ۶) شاخص موبایل→نام اکوسیستم (یکتایی نام برای هر موبایل) ----------
name_by_mobile = collections.defaultdict(set)
cur.execute("SELECT customerMobile, customerName FROM RequestRecord WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>'' AND customerName IS NOT NULL AND TRIM(customerName)<>''")
for m, n in cur.fetchall():
    m = norm_mobile(m)
    if m and n: name_by_mobile[m].add(n.strip())
cur.execute("SELECT rawOwnerMobile, rawOwnerName FROM PropertyRecord WHERE rawOwnerMobile IS NOT NULL AND TRIM(rawOwnerMobile)<>'' AND rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>''")
for m, n in cur.fetchall():
    m = norm_mobile(m)
    if m and n: name_by_mobile[m].add(n.strip())
uniq_mobile_one_name = sum(1 for v in name_by_mobile.values() if len(v) == 1)
multi = sum(1 for v in name_by_mobile.values() if len(v) > 1)
print(f"\nشاخص موبایل→نام: {len(name_by_mobile):,} موبایل یکتا · {uniq_mobile_one_name:,} با نام یگانه · {multi:,} چندنامی (مبهم)")

# ---------- ۷) گارد سوگیری: موبایل‌های کارشناسان M4 ----------
expert_mobiles = set()
cur.execute("SELECT mobile, tenantId FROM ExpertRecord WHERE mobile IS NOT NULL AND TRIM(mobile)<>''")
for m, tid in cur.fetchall():
    m = norm_mobile(m)
    if m: expert_mobiles.add(m)
cur.execute("SELECT mobile FROM ExpertProfile WHERE mobile IS NOT NULL AND TRIM(mobile)<>''")
try:
    for (m,) in cur.fetchall():
        m = norm_mobile(m)
        if m: expert_mobiles.add(m)
except Exception:
    pass
print(f"موبایل‌های کارشناسان M4 (گارد): {len(expert_mobiles):,}")

# ---------- ۸) چند نفر از M1 mobile→name داوطلبان با شاخص قابل‌حل‌اند ----------
cur.execute("SELECT rawOwnerMobile, tenantId FROM PropertyRecord WHERE rawOwnerMobile IS NOT NULL AND TRIM(rawOwnerMobile)<>'' AND (rawOwnerName IS NULL OR TRIM(rawOwnerName)='')")
solvable_m1, guard_m1 = 0, 0
for m, tid in cur.fetchall():
    m = norm_mobile(m)
    if not m: continue
    names = name_by_mobile.get(m)
    if names and len(names) == 1:
        if m in expert_mobiles: guard_m1 += 1
        else: solvable_m1 += 1
print(f"M1 داوطلب mobile→name قابل‌حل: {solvable_m1} · رد گارد کارشناس: {guard_m1}")

cur.execute("SELECT customerMobile FROM RequestRecord WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>'' AND (customerName IS NULL OR TRIM(customerName)='')")
solvable_m2, guard_m2 = 0, 0
for (m,) in cur.fetchall():
    m = norm_mobile(m)
    if not m: continue
    names = name_by_mobile.get(m)
    if names and len(names) == 1:
        if m in expert_mobiles: guard_m2 += 1
        else: solvable_m2 += 1
print(f"M2 داوطلب mobile→name قابل‌حل: {solvable_m2} · رد گارد کارشناس: {guard_m2}")

# ---------- ۹) M2 name→mobile: یکتایی موبایل برای نام ----------
mob_by_name = collections.defaultdict(set)
cur.execute("SELECT customerName, customerMobile FROM RequestRecord WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>'' AND customerName IS NOT NULL AND TRIM(customerName)<>''")
for n, m in cur.fetchall():
    m = norm_mobile(m)
    if m and n: mob_by_name[n.strip()].add(m)
cur.execute("SELECT rawOwnerName, rawOwnerMobile FROM PropertyRecord WHERE rawOwnerMobile IS NOT NULL AND TRIM(rawOwnerMobile)<>'' AND rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>''")
for n, m in cur.fetchall():
    m = norm_mobile(m)
    if m and n: mob_by_name[n.strip()].add(m)
unamb_names = sum(1 for v in mob_by_name.values() if len(v) == 1)
print(f"شاخص نام→موبایل: {len(mob_by_name):,} نام · {unamb_names:,} با موبایل یگانه")

# نام‌های منبع MKT M2 بدون موبایل — چندتا نام یکتا داریم؟
cur.execute("SELECT customerName FROM RequestRecord WHERE tenantId='melketun' AND customerName IS NOT NULL AND TRIM(customerName)<>'' AND (customerMobile IS NULL OR TRIM(customerMobile)='')")
solvable_ksh = 0
ksh_total = 0
for (n,) in cur.fetchall():
    ksh_total += 1
    v = mob_by_name.get(n.strip())
    if v and len(v) == 1: solvable_ksh += 1
print(f"M2 MKT نام‌دار بی‌موبایل: {ksh_total} · با نام یکتای اکوسیستم قابل‌حل: {solvable_ksh}")
cur.execute("SELECT tenantId, COUNT(*) FROM RequestRecord WHERE customerName IS NOT NULL AND TRIM(customerName)<>'' AND (customerMobile IS NULL OR TRIM(customerMobile)='') GROUP BY tenantId")
for tid, c in cur.fetchall():
    solvable = 0
    cur2 = con.cursor()
    cur2.execute("SELECT customerName FROM RequestRecord WHERE tenantId=? AND customerName IS NOT NULL AND TRIM(customerName)<>'' AND (customerMobile IS NULL OR TRIM(customerMobile)='')", (tid,))
    for (n,) in cur2.fetchall():
        v = mob_by_name.get(n.strip())
        if v and len(v) == 1: solvable += 1
    print(f"  M2 {T.get(tid,tid):5s} نام‌دار بی‌موبایل={c} · قابل‌حل با نام یکتا={solvable}")

# ---------- ۱۰) M1 «کارشناس» ستون ownerName — داوطلبان ownerCode ----------
cur.execute("""
  SELECT p.tenantId, COUNT(*) FROM PropertyRecord p
  WHERE p.ownerCode IS NOT NULL AND TRIM(p.ownerCode)<>''
    AND (p.ownerName IS NULL OR TRIM(p.ownerName)='')
  GROUP BY p.tenantId
""")
res = {T.get(t,t): c for t,c in cur.fetchall()}
# چندتا از ownerCodeها در ExpertRecord هستند؟
cur.execute("SELECT DISTINCT TRIM(personnelCode) FROM ExpertRecord")
codes = {r[0] for r in cur.fetchall()}
cur.execute("SELECT DISTINCT p.ownerCode FROM PropertyRecord p WHERE p.ownerCode IS NOT NULL AND (p.ownerName IS NULL OR TRIM(p.ownerName)='')")
allc = [r[0].strip() for r in cur.fetchall() if r[0] and r[0].strip()]
inreg = sum(1 for c in allc if c in codes)
print(f"\nM1 کارشناس: ownerCode بی‌نام {res} · از {len(allc)} کد، {inreg} در رجیستری M4 موجود")
con.close()
