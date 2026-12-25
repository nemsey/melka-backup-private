#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""گام اول — راستی‌آزمایی فراکامل سه دستور شورا در اپلیکیشن واقعی ملکا
   DIR-TRUST-CHARTER-001 · DIR-DEEP-DISCOVERY-001 · DIR-KSH-RLM-AZM-MIRROR-001
   بررسی: فایل‌ها + کد + پایگاه داده + AuditLog + سرور زنده"""
import sqlite3, os, json, re, sys, urllib.request

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
cur = con.cursor()
results = []

def check(name, ok, evidence):
    results.append((name, bool(ok), evidence))
    print(("PASS" if ok else "FAIL"), name, "→", evidence)

print("======= A) DIR-TRUST-CHARTER-001 =======")
p = "/home/z/my-project/docs/MELKA-EQUITY-CHARTER.md"
check("A1: سند MELKA-EQUITY-CHARTER.md", os.path.exists(p) and os.path.getsize(p) > 500,
      f"size={os.path.getsize(p) if os.path.exists(p) else 0}B")
p = "/home/z/my-project/src/lib/integrations/council-charter.ts"
ok = os.path.exists(p)
content = open(p, encoding="utf-8").read() if ok else ""
check("A2: council-charter.ts + CHARTER_AUTH_STATUS", ok and "owner_shareholder_council_member" in content,
      f"CHARTER_AUTH_STATUS={'owner_shareholder_council_member' in content}")
cur.execute("PRAGMA table_info(DepartmentRegistry)")
cols = [r[1] for r in cur.fetchall()]
cand = [c for c in cols if "ouncil" in c or "hareholder" in c]
print("   council-related cols:", cand)
cur.execute("SELECT COUNT(*) FROM DepartmentRegistry WHERE authorizationStatus='owner_shareholder_council_member'")
n = cur.fetchone()[0]
cur.execute("SELECT COUNT(*) FROM DepartmentRegistry")
tot = cur.fetchone()[0]
cur.execute("SELECT name, councilMemberSince, equityPercentage FROM DepartmentRegistry WHERE authorizationStatus='owner_shareholder_council_member' ORDER BY code")
rows = cur.fetchall()
dates_ok = all(r[1] and str(r[1]).startswith("2027-01-01") for r in rows)
check("A3: شش دپارتمان عضو شورا در DB + تاریخ ۱۴۰۵/۱۰/۱۱ (=2027-01-01)", n >= 6 and dates_ok,
      f"{n}/{tot} · dates={'1405/10/11 OK' if dates_ok else 'MISMATCH'} → {[(r[0], str(r[1])[:10]) for r in rows]}")
ag = open("/home/z/my-project/AGENTS.md", encoding="utf-8").read()
check("A4: بخش ۹ چارتر در AGENTS.md", "چارتر حاکمیتی ملکا" in ag, "موجود" if "چارتر حاکمیتی ملکا" in ag else "غایب")
p = "/home/z/my-project/tests/dir-trust-charter-001.test.ts"
check("A5: گارد رگرسیون tests/dir-trust-charter-001.test.ts", os.path.exists(p), f"exists={os.path.exists(p)}")
p1 = "/home/z/my-project/src/lib/integrations/ashyaneh/ashyaneh-public-site.ts"
p2 = "/home/z/my-project/src/lib/integrations/melketun/mkt-public-site.ts"
ok1 = os.path.exists(p1) and "crawlAshyanehListings" in open(p1, encoding="utf-8").read()
ok2 = os.path.exists(p2)
check("A6: مسیرهای عمومی بدون-اعتبارنامه ASH + MKT", ok1 and ok2, f"ASH={ok1} MKT={ok2}")

print()
print("======= B) DIR-DEEP-DISCOVERY-001 =======")
cur.execute("SELECT tenantId, COUNT(*) FROM PropertyRecord GROUP BY tenantId")
m1 = dict(cur.fetchall())
cur.execute("SELECT tenantId, COUNT(*) FROM RequestRecord GROUP BY tenantId")
m2 = dict(cur.fetchall())
cur.execute("SELECT tenantId, COUNT(*) FROM ExpertProfile GROUP BY tenantId")
m4 = dict(cur.fetchall())
print("   M1:", m1); print("   M2:", m2); print("   M4:", m4)
check("B1: M1 کلانشهر >= 740", m1.get("kalanshahr", 0) >= 740, f"KSH M1={m1.get('kalanshahr',0)}")
cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='kalanshahr' AND detailsJson LIKE '%ownership%'")
own = cur.fetchone()[0]
check("B1b: ownerships روی استخر authed KSH", own > 0, f"rows with ownership in detailsJson={own}")
check("B2: M2 رویال‌ملک = 85 کامل", m2.get("royalmelk", 0) == 85, f"RLM M2={m2.get('royalmelk',0)}")
cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='royalmelk' AND customerName IS NOT NULL")
rn = cur.fetchone()[0]
cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='royalmelk' AND customerMobile IS NOT NULL")
rm = cur.fetchone()[0]
check("B2b: RLM M2 نام 100% + موبایل 100%", rn == 85 and rm == 85, f"name={rn}/85 mobile={rm}/85")
check("B3: M1 آشیانه ~4810 (غنی‌سازی 99.6%)", m1.get("ashyaneh", 0) >= 4757, f"ASH M1={m1.get('ashyaneh',0)}")
cur.execute("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='ashyaneh' AND (detailsJson LIKE '%detailEnriched\": True%' OR detailsJson LIKE '%detailEnriched\":true%')")
enr = cur.fetchone()[0]
check("B3b: غنی‌سازی جزئیات ASH", enr >= 4700, f"detailEnriched={enr}")
check("B4: M1 ملکتون >= 5790", m1.get("melketun", 0) >= 5790, f"MKT M1={m1.get('melketun',0)}")
for code, minc in [("KSH_DEEP_DISCOVERY", 100), ("RLM_DEEP_DISCOVERY", 100), ("ASH_DEEP_DISCOVERY", 30), ("MKT_DEEP_DISCOVERY", 50), ("KSH_ESTATE_POOL", 10)]:
    cur.execute("SELECT COUNT(*) FROM AuditLog WHERE action LIKE ?", (code + "%",))
    c = cur.fetchone()[0]
    check(f"B5: AuditLog {code} >= {minc}", c >= minc, f"count={c}")

print()
print("======= C) DIR-KSH-RLM-AZM-MIRROR-001 =======")
cur.execute("SELECT COUNT(*), SUM(CASE WHEN customerName IS NOT NULL THEN 1 ELSE 0 END), SUM(CASE WHEN priceFrom IS NOT NULL OR priceTo IS NOT NULL THEN 1 ELSE 0 END) FROM RequestRecord WHERE tenantId='kalanshahr'")
t, nm, pr = cur.fetchone()
check("C1: KSH M2=2 · نام 2/2 · قیمت 2/2", t == 2 and nm == 2 and pr == 2, f"total={t} name={nm} price={pr}")
cur.execute("SELECT COUNT(*) FROM RequestRecord WHERE tenantId='royalmelk' AND (priceFrom IS NOT NULL OR priceTo IS NOT NULL)")
rp = cur.fetchone()[0]
# DIR-COUNCIL-VERIFY-2026-12-25 — راستی‌آزمایی سقف منبع: ۸۵ جزئیات خام clientEstateRequest/get
# فقط برای ۶۲ ردیف RLM قیمت دارد؛ DB باید همان ۶۲/۶۲ را کامل داشته باشد
# (عدد «قیمت ۶۲→۶۴» گزارش DIR-KSH-RLM-AZM-MIRROR-001 مجموع KSH+RLM بود — برچسب‌گذاری نادقیق، نه شکاف داده)
import json as _json
_raw = _json.load(open("/home/z/my-project/download/DIR-KSH-RLM-AZM-MIRROR-001/phase234-request-details.raw.json"))
_rlm_src = [x for x in _raw if x.get("dept") == "royalmelk" and ((x.get("er") or {}).get("minTotalPrice") or (x.get("er") or {}).get("maxTotalPrice"))]
check("C2: RLM M2 قیمت = سقف کامل منبع (۶۲/۶۲)", rp == len(_rlm_src) == 62, f"db={rp} · source={len(_rlm_src)} (سقف ۶۲ · «۶۴» گزارش = KSH۲+RLM۶۲)")
cur.execute("SELECT COUNT(*), SUM(CASE WHEN mobile IS NOT NULL THEN 1 ELSE 0 END) FROM ExpertProfile WHERE tenantId='kalanshahr'")
kt, km = cur.fetchone()
cur.execute("SELECT COUNT(*), SUM(CASE WHEN mobile IS NOT NULL THEN 1 ELSE 0 END) FROM ExpertProfile WHERE tenantId='royalmelk'")
rt, rmm = cur.fetchone()
check("C3: KSH M4>=32 موبایل 100% · RLM M4=6 موبایل 100%", kt >= 32 and km == kt and rt == 6 and rmm == 6,
      f"KSH={km}/{kt} · RLM={rmm}/{rt}")
cur.execute("SELECT COUNT(*) FROM AuditLog WHERE action LIKE 'MIRROR_001%'")
mm = cur.fetchone()[0]
check("C4: AuditLog MIRROR_001_* >= 100", mm >= 100, f"count={mm}")
cur.execute("SELECT action, COUNT(*) FROM AuditLog WHERE action LIKE 'MIRROR_001%' GROUP BY action ORDER BY 2 DESC LIMIT 10")
for r in cur.fetchall(): print("      ", r)
ep = open("/home/z/my-project/src/core/tiles/tiles/experts/ExpertsPage.tsx", encoding="utf-8").read()
check("C5b: شاخص «کل کارشناسان و کارکنان» حفظ", "کل کارشناسان و کارکنان" in ep, "KPI موجود")
cur.execute("SELECT COUNT(*) FROM AuditLog WHERE action='MIRROR_001_M2_KSH_NEW'")
c6 = cur.fetchone()[0]
check("C6: MIRROR_001_M2_KSH_NEW در AuditLog", c6 >= 1, f"count={c6}")

print()
print("======= D) سرور زنده =======")
try:
    with urllib.request.urlopen("http://localhost:3000/api/version", timeout=8) as resp:
        v = json.loads(resp.read().decode())
    import subprocess as _sp
    _head = _sp.run(["git", "-C", "/home/z/my-project", "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    _live = str(v.get("gitSha", "")); _ok = _head.startswith(_live) or _live.startswith(_head)
    check("D1: سرور زنده + بیلد == HEAD", _ok, f"buildId={v.get('buildId')} gitSha={_live} HEAD={_head}")
except Exception as e:
    check("D1: سرور زنده", False, str(e))

con.close()
print()
passed = sum(1 for _, ok, _ in results if ok)
print(f"======= نتیجه: {passed}/{len(results)} بررسی سبز =======")
sys.exit(0 if passed == len(results) else 1)
