#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PN-083 (Hyper-Optimization) — Phase 0 baseline: DB engine A/B lab + EXPLAIN audit
-------------------------------------------------------------------------------------
دو رژیم پراگمایی روی همان فایل DB می‌سنجیم (A/B کنترل‌شده، قابل بازاجرا):
  BEFORE (سرور فعلی): cache_size=-20000 (20MB) · mmap=256MB · temp_store=FILE
  AFTER  (دستور PN-083): cache_size=-64000 (64MB) · mmap=256MB · temp_store=MEMORY
هر کوئری کلیدی ۹ کاشی ۵ بار (۱ گرم + ۴ اندازه) اجرا می‌شود؛
بهترین و میانه گزارش + EXPLAIN QUERY PLAN (SCAN vs SEARCH + TEMP B-TREE).
خروجی: JSON به download/PN-083/baseline-db-timings.json
"""
import json
import os
import sqlite3
import statistics
import sys
import time

DB = "/home/z/my-project/db/custom.db"
OUT_DIR = "/home/z/my-project/download/PN-083"
TENANT = "melk-tabriz"

# ─── کوئری‌های کلیدی ۹ کاشی (عین لایهٔ زنده) ───
M1_COLS = ("id,propertyCode,title,status,ownerName,rawOwnerName,ownerMobile,price,pricePerMeter,"
           "tradeTypeName,propertyTypeName,meterage,rooms,floor,buildYear,address,areaName,lineName,"
           "extractedAt,createdAt,updatedAt,isRental,depositPrice,rentPrice,viewCount,imageCount,"
           "addedToDivar,addedToInsta,isReposted,isTarget,armBranchTitle,stateName,cityName,publicUrl,statusDate,ownerNote")
M2_COLS = ("id,requestCode,title,status,actorName,customerName,rawCustomerName,customerMobile,"
           "areaNamesJson,json_array_length(lineNamesJson) AS lineCount,tradeTypeName,userPaymentMethodName,"
           "userSeriousityName,urgent,luxury,changeable,propertyTypeName,buildingTypeName,priceFrom,priceTo,"
           "depositBudget,rentBudget,extractedAt,createdAt,updatedAt,spaceFrom,spaceTo,roomsFrom,roomsTo,"
           "floorFrom,floorTo,buildYearFrom,buildYearTo,sanadNames,constructTypeNames,sideNames,occasion,"
           "deposit,confirmSms,notifyMe,changeWithNames,armBranchTitle,stateName,cityName,platform,customerDescription,ownerNote")

QUERIES = {
    # سنگین‌ها (معیار ۱-۱): COUNT/JOIN/کاتالوگ کامل
    "M1-count": ("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId=?", [TENANT]),
    "M2-count": ("SELECT COUNT(*) FROM RequestRecord WHERE tenantId=? AND source='arm'", [TENANT]),
    "M1-full-catalog": (f"SELECT {M1_COLS} FROM PropertyRecord WHERE tenantId=? ORDER BY createdAt DESC, id ASC LIMIT 29397", [TENANT]),
    "M2-full-catalog": (f"SELECT {M2_COLS} FROM RequestRecord WHERE tenantId=? AND source='arm' ORDER BY createdAt DESC, id ASC LIMIT 26510", [TENANT]),
    # تجمعی‌ها (KPI/بینش)
    "M1-status-groupby": ("SELECT status, COUNT(*) FROM PropertyRecord WHERE tenantId=? GROUP BY status", [TENANT]),
    "M2-status-groupby": ("SELECT status, COUNT(*) FROM RequestRecord WHERE source='arm' GROUP BY status", []),
    "M1-enrichment-pending": ("SELECT COUNT(*) FROM PropertyRecord WHERE tenantId=? AND extractionBatchId IS NULL", [TENANT]),
    "M2-enrichment-pending": ("SELECT COUNT(*) FROM RequestRecord WHERE source='arm' AND extractionBatchId IS NULL", []),
    # فیلترهای پرمصرف (ایندکس‌دار از PN-082)
    "M1-filter-trade": ("SELECT propertyCode FROM PropertyRecord WHERE tenantId=? AND tradeTypeName=? LIMIT 25", [TENANT, "فروش"]),
    "M1-filter-area": ("SELECT propertyCode FROM PropertyRecord WHERE tenantId=? AND areaName=? LIMIT 25", [TENANT, "آبش‌آهنگ"]),
    "M2-filter-building": ("SELECT requestCode FROM RequestRecord WHERE source='arm' AND buildingTypeName=? LIMIT 25", ["آپارتمان"]),
    # کاشی تغییرات/CRM
    "custlog-agg": ("SELECT requestId, COUNT(*), MAX(createdAt) FROM RequestEventRecord GROUP BY requestId", []),
    "M3-transactions": ("SELECT COUNT(*) FROM TransactionRecord WHERE tenantId=?", [TENANT]),
    "M4-experts": ("SELECT COUNT(*) FROM ExpertProfile WHERE tenantId=?", [TENANT]),
}

# EXPLAIN برای ردیابی SCAN/TEMP-B-TREE
EXPLAIN_KEYS = {
    "M1-full-catalog": QUERIES["M1-full-catalog"],
    "M2-full-catalog": QUERIES["M2-full-catalog"],
    "M1-count": QUERIES["M1-count"],
    "M2-count": QUERIES["M2-count"],
    "M1-status-groupby": QUERIES["M1-status-groupby"],
    "custlog-agg": QUERIES["custlog-agg"],
    "M1-filter-trade": QUERIES["M1-filter-trade"],
    "M2-filter-building": QUERIES["M2-filter-building"],
}

REGIMES = {
    "before": {"cache_size": -20000, "mmap_size": 268435456, "temp_store": 1},
    "after": {"cache_size": -64000, "mmap_size": 268435456, "temp_store": 2},
}


def regime_cursor(pragmas):
    con = sqlite3.connect(DB)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=FULL")
    con.execute(f"PRAGMA cache_size={pragmas['cache_size']}")
    con.execute(f"PRAGMA mmap_size={pragmas['mmap_size']}")
    con.execute(f"PRAGMA temp_store={pragmas['temp_store']}")
    return con


def bench(con, sql, params, runs=5):
    cur = con.cursor()
    # گرم — نخستین اجرا کش/مسیر را گرم می‌کند
    cur.execute(sql, params)
    cur.fetchall()
    times = []
    for _ in range(runs):
        t0 = time.perf_counter()
        cur.execute(sql, params)
        cur.fetchall()
        times.append((time.perf_counter() - t0) * 1000)
    return {"min_ms": round(min(times), 2), "median_ms": round(statistics.median(times), 2),
            "max_ms": round(max(times), 2)}


def explain(con, sql, params):
    cur = con.cursor()
    cur.execute("EXPLAIN QUERY PLAN " + sql, params)
    rows = [r[3] for r in cur.fetchall()]
    return rows


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    out = {"db": DB, "dbBytes": os.path.getsize(DB),
           "pageCount": None, "regimes": {}, "explain": {}, "improvement": {}}

    # شمار صفحات
    con0 = sqlite3.connect(DB)
    out["pageCount"] = con0.execute("PRAGMA page_count").fetchone()[0]
    counts = {}
    for t in ["PropertyRecord", "RequestRecord", "TransactionRecord", "ExpertRecord", "ExpertProfile", "RequestEventRecord"]:
        try:
            counts[t] = con0.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        except Exception:
            counts[t] = "ERR"
    out["tableCounts"] = counts
    con0.close()

    for name, pragmas in REGIMES.items():
        con = regime_cursor(pragmas)
        res = {}
        for qname, (sql, params) in QUERIES.items():
            res[qname] = bench(con, sql, params)
        out["regimes"][name] = res
        con.close()

    # EXPLAIN در رژیم after
    con = regime_cursor(REGIMES["after"])
    for qname, (sql, params) in EXPLAIN_KEYS.items():
        out["explain"][qname] = explain(con, sql, params)
    con.close()

    # بهبود (میانه)
    for qname in QUERIES:
        b = out["regimes"]["before"][qname]["median_ms"]
        a = out["regimes"]["after"][qname]["median_ms"]
        out["improvement"][qname] = {"before_ms": b, "after_ms": a,
                                     "pct": round((b - a) / b * 100, 1) if b else None}

    path = os.path.join(OUT_DIR, "baseline-db-timings.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    # خلاصه کنسولی
    print(f"== DB {out['dbBytes']/1e6:.0f}MB · pages={out['pageCount']} · counts={counts}")
    for qname, im in out["improvement"].items():
        flag = "✓" if (im["pct"] or 0) >= 40 else ("~" if (im["pct"] or 0) > 0 else "✗")
        print(f"  [{flag}] {qname}: {im['before_ms']}ms → {im['after_ms']}ms ({im['pct']}%)")
    print("== EXPLAIN (SCAN/TEMP-B-TREE watch) ==")
    for qname, plan in out["explain"].items():
        for step in plan:
            if "SCAN" in step or "TEMP B-TREE" in step:
                print(f"  ⚠ {qname}: {step}")
    print(f"\nJSON → {path}")


if __name__ == "__main__":
    sys.exit(main())
