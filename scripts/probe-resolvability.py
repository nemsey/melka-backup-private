#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کمی‌سازی پوشش حل — پل M2 vs شناسه‌های خام M1 (کارشناس مسئول) و M2 (assignedUser)"""
import sqlite3, json, re

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
cur = conn.cursor()

# --- پل M2: actorCode → actorName (فقط کدهای vtiger با نام واقعی) ---
def is_vtiger_id(s):
    if not s: return False
    s = s.strip()
    return bool(re.fullmatch(r"\d+x\d+", s) or re.fullmatch(r"\d{1,6}", s))

SYSTEM_NAMES = {"کنترل کیفیت داده", "مدیر CRM", "هماهنگ‌سازی MKT"}
AGENCIES = {"آسمان تبریز", "رضانژاد تبریز", "17 شهریور تبریز"}

def is_person_name(name):
    if not name: return False
    s = name.strip()
    if is_vtiger_id(s): return False
    if s in SYSTEM_NAMES: return False
    if s in AGENCIES: return False
    if s.startswith("شعبه"): return False
    return True

bridge = {}
for r in cur.execute("SELECT actorCode, actorName FROM RequestRecord WHERE tenantId='melketun'"):
    code, name = (r[0] or "").strip(), (r[1] or "").strip()
    if code and name and is_vtiger_id(code) and is_person_name(name):
        bridge.setdefault(code, name)
print(f"پل M2: {len(bridge)} کد vtiger → نام واقعی")

# --- M1: شناسه‌های «کارشناس مسئول» از detailsJson ---
m1_ids = {}
contaminated_m1 = 0
for r in cur.execute("SELECT propertyCode, ownerName, detailsJson FROM PropertyRecord WHERE tenantId='melketun'"):
    pc, on, dj = r[0], r[1] or "", r[2] or ""
    try:
        details = json.loads(dj) if dj.startswith("[") else {}
    except Exception:
        details = {}
    spec_id = None
    for d in details if isinstance(details, list) else []:
        if isinstance(d, dict) and d.get("label") == "کارشناس مسئول":
            spec_id = str(d.get("value") or "").strip()
            break
    if spec_id:
        m1_ids[pc] = spec_id
    # آلودگی فعلی ownerName
    if not is_person_name(on):
        contaminated_m1 += 1

resolvable_m1 = sum(1 for sid in m1_ids.values() if sid in bridge)
print(f"M1: {len(m1_ids)} ردیف با «کارشناس مسئول» در detailsJson | قابل‌حل از پل: {resolvable_m1}")
print(f"M1: ownerName آلوده (آژانس/سیستمی/شناسه): {contaminated_m1} از 5790")

# --- M2: رکوردهای actorName آلوده + assignedUser در inputsJson ---
m2_contaminated = 0
m2_resolvable = 0
m2_no_id = 0
for r in cur.execute("SELECT requestCode, actorName, inputsJson FROM RequestRecord WHERE tenantId='melketun'"):
    actor, ij = r[1] or "", r[2] or ""
    if is_person_name(actor):
        continue
    m2_contaminated += 1
    au = None
    try:
        obj = json.loads(ij)
        au = str(obj.get("assignedUser") or "").strip()
    except Exception:
        pass
    if au and au in bridge:
        m2_resolvable += 1
    else:
        m2_no_id += 1
print(f"M2: actorName آلوده: {m2_contaminated} | از inputsJson.assignedUser قابل‌حل: {m2_resolvable} | حل‌نشده: {m2_no_id}")

# --- توزیع actorName آلوده به تفکیک نوع ---
print("\n--- توزیع نوع آلودگی M2 ---")
kinds = {}
for r in cur.execute("SELECT actorName FROM RequestRecord WHERE tenantId='melketun'"):
    a = r[0] or ""
    if is_person_name(a):
        kind = "نام واقعی"
    elif a in SYSTEM_NAMES:
        kind = f"سیستمی ({a})"
    elif a in AGENCIES:
        kind = "نام آژانس"
    elif a.startswith("شعبه"):
        kind = "پیشوند شعبه"
    elif is_vtiger_id(a):
        kind = "شناسهٔ خام"
    else:
        kind = "سایر: " + a[:30]
    kinds[kind] = kinds.get(kind, 0) + 1
for k, v in sorted(kinds.items(), key=lambda x: -x[1]):
    print(f"   {k}: {v}")

# --- M1: شناسه‌های خام ownerName (19x...) که مستقیم قابل حل‌اند ---
m1_owner_id = 0
for r in cur.execute("SELECT ownerName FROM PropertyRecord WHERE tenantId='melketun'"):
    if is_vtiger_id(r[0]):
        m1_owner_id += 1
print(f"\nM1: ownerName = شناسهٔ خام vtiger: {m1_owner_id}")

# --- موبایل کارشناسان M4 (melketun) برای نام‌های حل‌شده ---
mob = {}
for r in cur.execute("SELECT fullName, mobile FROM ExpertRecord WHERE tenantId='melketun' AND mobile IS NOT NULL"):
    mob[r[0]] = r[1]
sample_resolved = [(sid, name) for sid, name in bridge.items() if name in mob]
print(f"M4 موبایل: {len(mob)} کارشناس | نام‌های پل دارای موبایل: {len(sample_resolved)} از {len(bridge)}")
conn.close()
