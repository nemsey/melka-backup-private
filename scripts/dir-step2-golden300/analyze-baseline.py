#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-step2-GOLDEN300 — تحلیل خط پایهٔ زندهٔ چهار فهرست M1-M4 (شش‌استانداردی)
============================================================================
فقط-خواندنی — هیچ نوشتنی روی DB انجام نمی‌شود (قانون دادهٔ مقدس).
خروجی: scripts/dir-step2-golden300/baseline.json + چاپ خلاصهٔ فارسی
"""
import sqlite3, json, os, sys, datetime

DB = "/home/z/my-project/db/custom.db"
OUT = "/home/z/my-project/scripts/dir-step2-golden300/baseline.json"

TENANTS = {
    "melk-tabriz": "MTB (ملک تبریز)",
    "kalanshahr": "KSH (کلانشهر)",
    "royalmelk": "RLM (رویال‌ملک)",
    "azarmelk": "AZM (آذرملک)",
    "melketun": "MKT (ملکتون)",
    "ashyaneh": "ASH (آشینله)",
}

def q(cur, sql, args=()):
    cur.execute(sql, args)
    return cur.fetchone()[0]

def main():
    if not os.path.exists(DB):
        print("DB NOT FOUND"); sys.exit(1)
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    cur = con.cursor()

    result = {"generatedAt": datetime.datetime.now().isoformat(), "m1": {}, "m2": {}, "m3": {}, "m4": {}, "m5match": {}}

    # ---------------- M1 — فهرست آگهی (PropertyRecord) ----------------
    # مالک کامل = ownerName + ownerMobile هر دو پر
    cur.execute("""
        SELECT tenantId,
               COUNT(*) AS total,
               SUM(CASE WHEN ownerName IS NOT NULL AND TRIM(ownerName)<>'' THEN 1 ELSE 0 END) AS name_only,
               SUM(CASE WHEN ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>'' THEN 1 ELSE 0 END) AS mobile_only,
               SUM(CASE WHEN (ownerName IS NOT NULL AND TRIM(ownerName)<>'')
                     AND (ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>'') THEN 1 ELSE 0 END) AS owner_complete,
               SUM(CASE WHEN (ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>'') THEN 1 ELSE 0 END) AS mobile_complete,
               SUM(CASE WHEN (address IS NOT NULL AND TRIM(address)<>'')
                     OR (areaName IS NOT NULL AND TRIM(areaName)<>'') THEN 1 ELSE 0 END) AS address_some,
               SUM(CASE WHEN rawOwnerName IS NOT NULL AND TRIM(rawOwnerName)<>'' THEN 1 ELSE 0 END) AS raw_name,
               SUM(CASE WHEN rawOwnerMobile IS NOT NULL AND TRIM(rawOwnerMobile)<>'' THEN 1 ELSE 0 END) AS raw_mobile
        FROM PropertyRecord GROUP BY tenantId
    """)
    for tid, total, name_only, mob_only, owner_complete, mobile_complete, address_some, raw_name, raw_mobile in cur.fetchall():
        t = TENANTS.get(tid, tid)
        result["m1"][t] = {
            "total": total,
            "ownerName": name_only,
            "ownerMobile": mobile_complete,
            "ownerComplete(name+mobile)": owner_complete,
            "ownerCompletePct": round(100.0 * owner_complete / total, 2) if total else 0,
            "addressSome": address_some,
            "rawOwnerName": raw_name,
            "rawOwnerMobile": raw_mobile,
            "nameButNoMobile": (name_only or 0) - (owner_complete or 0),
        }

    # ---------------- M2 — فهرست درخواست (RequestRecord) ----------------
    # متقاضی کامل = customerName + customerMobile هر دو پر
    cur.execute("""
        SELECT tenantId,
               COUNT(*) AS total,
               SUM(CASE WHEN customerName IS NOT NULL AND TRIM(customerName)<>'' THEN 1 ELSE 0 END) AS name_only,
               SUM(CASE WHEN customerMobile IS NOT NULL AND TRIM(customerMobile)<>'' THEN 1 ELSE 0 END) AS mob,
               SUM(CASE WHEN (customerName IS NOT NULL AND TRIM(customerName)<>'')
                     AND (customerMobile IS NOT NULL AND TRIM(customerMobile)<>'') THEN 1 ELSE 0 END) AS complete,
               SUM(CASE WHEN actorName IS NOT NULL AND TRIM(actorName)<>'' THEN 1 ELSE 0 END) AS actor_name,
               SUM(CASE WHEN armRequestId IS NOT NULL AND TRIM(armRequestId)<>'' THEN 1 ELSE 0 END) AS has_extid
        FROM RequestRecord GROUP BY tenantId
    """)
    for tid, total, name_only, mob, complete, actor_name, has_extid in cur.fetchall():
        t = TENANTS.get(tid, tid)
        result["m2"][t] = {
            "total": total,
            "applicantName": name_only,
            "applicantMobile": mob,
            "applicantComplete(name+mobile)": complete,
            "applicantCompletePct": round(100.0 * complete / total, 2) if total else 0,
            "registrarName(actorName)": actor_name,
            "hasExternalId": has_extid,
        }

    # ---------------- M3 — معاملات (TransactionRecord) ----------------
    try:
        cur.execute("""
            SELECT tenantId, COUNT(*),
                   SUM(CASE WHEN registrarName IS NOT NULL AND TRIM(registrarName)<>'' THEN 1 ELSE 0 END)
            FROM TransactionRecord GROUP BY tenantId
        """)
        for tid, total, reg in cur.fetchall():
            t = TENANTS.get(tid, tid)
            result["m3"][t] = {"total": total, "registrarName": reg}
    except Exception as e:
        # نام ستون ممکن است متفاوت باشد — ستون‌ها را کشف کن
        cur.execute("PRAGMA table_info(TransactionRecord)")
        cols = [r[1] for r in cur.fetchall()]
        result["m3"]["_columns"] = cols
        cur.execute("SELECT tenantId, COUNT(*) FROM TransactionRecord GROUP BY tenantId")
        for tid, total in cur.fetchall():
            result["m3"][TENANTS.get(tid, tid)] = {"total": total}

    # ---------------- M4 — رجیستری کارشناسان (ExpertRecord + ExpertProfile) ----------------
    try:
        cur.execute("""
            SELECT tenantId, COUNT(*),
                   SUM(CASE WHEN mobile IS NOT NULL AND TRIM(mobile)<>'' THEN 1 ELSE 0 END)
            FROM ExpertRecord GROUP BY tenantId
        """)
        for tid, total, mob in cur.fetchall():
            result["m4"][TENANTS.get(tid, tid)] = {"total": total, "mobile": mob}
    except Exception:
        cur.execute("PRAGMA table_info(ExpertRecord)")
        result["m4"]["_columns"] = [r[1] for r in cur.fetchall()]
        cur.execute("SELECT tenantId, COUNT(*) FROM ExpertRecord GROUP BY tenantId")
        for tid, total in cur.fetchall():
            result["m4"][TENANTS.get(tid, tid)] = {"total": total}

    # ---------------- پیوند طلایی: گلوگاه‌های باقی‌مانده M1 ----------------
    # ۱) مالک نام‌دار بی‌موبایل (نام هست، موبایل نیست) — هدف حل‌گر نام→موبایل
    cur.execute("""
        SELECT tenantId, COUNT(*) FROM PropertyRecord
        WHERE (ownerName IS NOT NULL AND TRIM(ownerName)<>'')
          AND (ownerMobile IS NULL OR TRIM(ownerMobile)='')
        GROUP BY tenantId
    """)
    result["m5match"]["m1_name_without_mobile"] = {TENANTS.get(t, t): c for t, c in cur.fetchall()}

    # ۲) مالک موبایل‌دار بی‌نام
    cur.execute("""
        SELECT tenantId, COUNT(*) FROM PropertyRecord
        WHERE (ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>'')
          AND (ownerName IS NULL OR TRIM(ownerName)='')
        GROUP BY tenantId
    """)
    result["m5match"]["m1_mobile_without_name"] = {TENANTS.get(t, t): c for t, c in cur.fetchall()}

    # ۳) متقاضی نام‌دار بی‌موبایل M2
    cur.execute("""
        SELECT tenantId, COUNT(*) FROM RequestRecord
        WHERE (customerName IS NOT NULL AND TRIM(customerName)<>'')
          AND (customerMobile IS NULL OR TRIM(customerMobile)='')
        GROUP BY tenantId
    """)
    result["m5match"]["m2_name_without_mobile"] = {TENANTS.get(t, t): c for t, c in cur.fetchall()}

    # ۴) متقاضی موبایل‌دار بی‌نام M2
    cur.execute("""
        SELECT tenantId, COUNT(*) FROM RequestRecord
        WHERE (customerMobile IS NOT NULL AND TRIM(customerMobile)<>'')
          AND (customerName IS NULL OR TRIM(customerName)='')
        GROUP BY tenantId
    """)
    result["m5match"]["m2_mobile_without_name"] = {TENANTS.get(t, t): c for t, c in cur.fetchall()}

    # ۵) شاخص نام→موبایل اکوسیستم (از M1 کامل + M2 کامل + M4) — پتانسیل حل‌گر
    cur.execute("""
        SELECT COUNT(DISTINCT ownerMobile) FROM PropertyRecord
        WHERE ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>''
          AND ownerName IS NOT NULL AND TRIM(ownerName)<>''
    """)
    result["m5match"]["ecosystem_owner_pairs_m1"] = cur.fetchone()[0]
    cur.execute("""
        SELECT COUNT(*) FROM (
          SELECT ownerName, COUNT(DISTINCT ownerMobile) AS cm
          FROM PropertyRecord
          WHERE ownerName IS NOT NULL AND TRIM(ownerName)<>''
            AND ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>''
          GROUP BY ownerName HAVING cm = 1
        )
    """)
    result["m5match"]["unambiguous_owner_names_m1"] = cur.fetchone()[0]
    cur.execute("""
        SELECT COUNT(DISTINCT customerMobile) FROM RequestRecord
        WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>''
          AND customerName IS NOT NULL AND TRIM(customerName)<>''
    """)
    result["m5match"]["ecosystem_applicant_pairs_m2"] = cur.fetchone()[0]

    # ۶) موبایل‌های یکتای کل اکوسیستم (برای مثلث‌بندی)
    cur.execute("""
        SELECT COUNT(*) FROM (
          SELECT ownerMobile AS m FROM PropertyRecord WHERE ownerMobile IS NOT NULL AND TRIM(ownerMobile)<>''
          UNION
          SELECT customerMobile FROM RequestRecord WHERE customerMobile IS NOT NULL AND TRIM(customerMobile)<>''
        )
    """)
    result["m5match"]["unique_mobiles_ecosystem"] = cur.fetchone()[0]

    # ۷) حجم جداول (بهینه‌سازی حجم)
    cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = [r[0] for r in cur.fetchall()]
    sizes = {}
    for tb in tables:
        try:
            cur.execute(f'SELECT COUNT(*) FROM "{tb}"')
            sizes[tb] = cur.fetchone()[0]
        except Exception:
            pass
    result["tableCounts"] = dict(sorted(sizes.items(), key=lambda x: -x[1])[:25])

    # ۸) detailsJson حجم متوسط M1 (برای بهینه‌سازی حجم)
    cur.execute("SELECT AVG(LENGTH(detailsJson)), MAX(LENGTH(detailsJson)) FROM PropertyRecord WHERE detailsJson IS NOT NULL")
    avg_len, max_len = cur.fetchone()
    result["m1_detailsJson"] = {"avgBytes": avg_len, "maxBytes": max_len}

    con.close()
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    # ---------- چاپ خلاصهٔ فارسی ----------
    print("═" * 72)
    print("M1 — ستون مالک (نام+موبایل)")
    for t, s in sorted(result["m1"].items(), key=lambda x: -x[1]["total"]):
        print(f"  {t:22s} total={s['total']:7,d}  کامل={s['ownerComplete(name+mobile)']:7,d} ({s['ownerCompletePct']:6.2f}%)  نام‌دار بی‌موبایل={s['nameButNoMobile']:,}")
    print("═" * 72)
    print("M2 — ستون متقاضی (نام+موبایل)")
    for t, s in sorted(result["m2"].items(), key=lambda x: -x[1]["total"]):
        print(f"  {t:22s} total={s['total']:7,d}  کامل={s['applicantComplete(name+mobile)']:7,d} ({s['applicantCompletePct']:6.2f}%)  نام‌دار بی‌موبایل={(s['applicantName'] or 0)-(s['applicantComplete(name+mobile)'] or 0):,}")
    print("═" * 72)
    print("M3:", json.dumps(result["m3"], ensure_ascii=False)[:400])
    print("M4:", json.dumps(result["m4"], ensure_ascii=False)[:400])
    print("═" * 72)
    print("گلوگاه‌ها:", json.dumps(result["m5match"], ensure_ascii=False, indent=1))
    print("═" * 72)
    print("حجم جداول (۲۵ تای اول):", json.dumps(result["tableCounts"], ensure_ascii=False))
    print("detailsJson M1:", result["m1_detailsJson"])
    print(f"\n✓ نوشته شد: {OUT}")

if __name__ == "__main__":
    main()
