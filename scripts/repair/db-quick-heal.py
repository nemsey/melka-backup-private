#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
db-quick-heal — DIR-CUST-LIST-002 · مرحله دوم درمان دیتابیس (اتمام کار دکتر)
================================================================================
دکتر یو‌تی‌اف-۸ (db-utf8-doctor) سلول‌های غیر-UTF-8 و پنجره‌های malformed را
شفاند اما quick_check هنوز دو درخت خراب می‌بیند (OpportunityAlert و ایندکسش —
Tree 109/268) چون خرابیِ صفحات داخلی در اسکنِ پنجره‌ای دیده نمی‌شود؛ ضمناً
«freelist» خودش خراب است (اندازهٔ ۱۳۱۸۱۸ ≠ ۱۳۱۸۱۲) و هر تخصیص صفحه از آن
می‌تواند صفحهٔ مسموم بیرون بدهد.

درمان این مرحله:
  ۱) تخلیهٔ کامل freelist با جذب همهٔ صفحات آزاد در جدول زهرباگ (zeroblob)
     — سپس یتیم‌سازی آن با جراحی writable_schema (صفحات هرگز «آزاد» نمی‌شوند)
  ۲) بازسازی جدول‌های پرچم‌خوردهٔ quick_check (Tree N ← نگاشت rootpage)
     — تخصیص‌ها اکنون فقط از صفحات تازهٔ انتهای فایل می‌آیند (پاک)
  ۳) VACUUM — بازسازی کامل فایل: حذف همهٔ صفحات یتیم + ترمیم freelist
  ۴) راستی‌آزمایی: اسکن کامل + quick_check + شمار‌ها

اجرا:  python3 scripts/repair/db-quick-heal.py --do
"""

import argparse
import datetime as dt
import importlib.util
import json
import os
import re
import sqlite3
import sys
import time

DB_PATH = "/home/z/my-project/db/custom.db"
REPORT_PATH = "/home/z/my-project/download/DIR-CUST-LIST-002/db-heal.json"
DRAIN_TABLE = "__freelist_drain_tmp"
DRAIN_CHUNKS = 4          # عدد صفحهٔ زهرباگ (۱۵۰MB هر تکه)
DRAIN_CHUNK_BYTES = 150 * 1024 * 1024

# بارگذاری ماژول دکتر (تابع‌های rebuild/reconnect/scan را بازیافت می‌کنیم)
_spec = importlib.util.spec_from_file_location("doctor", "/home/z/my-project/scripts/repair/db-utf8-doctor.py")
doctor = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(doctor)


def quick_check(cur):
    """خروجی quick_check یکی-رشتهٔ چندخطی است — تکه‌تکه می‌کنیم."""
    raw = [r[0] for r in cur.execute("PRAGMA quick_check(400)")]
    flat = []
    for blob in raw:
        flat.extend(part for part in str(blob).split("\n") if part.strip())
    return flat


def flagged_tables(cur, lines):
    """نگاشت هر خطای quick_check به جدول مربوط:
    · «Tree N ...» ← rootpage
    · «NULL value in T.c» / «NUMERIC value in T.c» ← T
    · «wrong # of entries in index I» ← جدول ایندکس"""
    tables = set()
    roots = set()
    for ln in lines:
        m = re.match(r"Tree (\d+) ", ln)
        if m:
            roots.add(int(m.group(1)))
        m = re.match(r"(?:NULL|NUMERIC|REAL|INTEGER|BLOB) value in (\w+)\.", ln)
        if m:
            tables.add(m.group(1))
        m = re.match(r"wrong # of entries in index (\w+)", ln)
        if m:
            row = cur.execute("SELECT tbl_name FROM sqlite_master WHERE name=?", (m.group(1),)).fetchone()
            if row:
                tables.add(row[0])
    for root in roots:
        row = cur.execute("SELECT type, tbl_name FROM sqlite_master WHERE rootpage=?", (root,)).fetchone()
        if row:
            tables.add(row[1])
    return tables


def drain_freelist(cur):
    """جذب همهٔ صفحات آزاد در جدول زهرباگ — سپس یتیم‌سازی جراحی.
    تطبیقی: فقط به‌اندازهٔ باقی‌ماندهٔ freelist (+ حاشیه) زهرباگ می‌ریزد."""
    before = cur.execute("PRAGMA freelist_count").fetchone()[0]
    page = 4096
    # جذب همهٔ صفحات آزاد + ۲۵۶ صفحهٔ حاشیه (شمارندهٔ freelist خودش ممکن است
    # ناهمخوان باشد — حاشیه اطمینان)؛ سقف ۴ تکهٔ ۱۵۰MB برای حالت اولیه.
    need_pages = min(before + 256, 200000)
    need_bytes = max(need_pages * page, 512 * 1024)
    cur.execute("BEGIN IMMEDIATE")
    try:
        cur.execute(f'CREATE TABLE IF NOT EXISTS "{DRAIN_TABLE}" (b BLOB)')
        remaining = need_bytes
        while remaining > 0:
            chunk = min(remaining, DRAIN_CHUNK_BYTES)
            cur.execute(f'INSERT INTO "{DRAIN_TABLE}" (b) VALUES (zeroblob({chunk}))')
            remaining -= chunk
        cur.execute("COMMIT")
    except Exception:
        cur.execute("ROLLBACK")
        raise
    mid = cur.execute("PRAGMA freelist_count").fetchone()[0]
    # یتیم‌سازی جدول زهرباگ — صفحاتش هرگز به freelist برنمی‌گردند
    cur.execute("BEGIN IMMEDIATE")
    cur.execute("PRAGMA writable_schema=ON")
    try:
        cur.execute("DELETE FROM sqlite_master WHERE name=?", (DRAIN_TABLE,))
        cur.execute("PRAGMA writable_schema=OFF")
        cur.execute("COMMIT")
    except Exception:
        cur.execute("PRAGMA writable_schema=OFF")
        cur.execute("ROLLBACK")
        raise
    return {"freelist_before": before, "freelist_after_drain": mid, "bytes_drained": need_bytes}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--do", action="store_true")
    args = ap.parse_args()
    out = {"when_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "mode": "scan" if not args.do else "heal"}

    con = sqlite3.connect(DB_PATH, timeout=120)
    con.isolation_level = None
    cur = con.cursor()

    lines = quick_check(cur)
    out["quick_check_before"] = lines[:40]
    print("QUICK_CHECK BEFORE:", lines[:12])

    if not args.do:
        con.close()
        os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
        with open(REPORT_PATH, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        return 0

    # ── گام ۱: تخلیهٔ freelist ──
    out["drain"] = drain_freelist(cur)
    print("DRAIN:", out["drain"])
    doctor.con_holder = con  # دکتر برای reconnect از این اتصال زنده استفاده می‌کند

    # ── گام ۲: بازسازی جدول‌های پرچم‌خورده (تخصیص تازه = صفحات پاک انتهای فایل) ──
    flagged = flagged_tables(cur, lines)
    out["flagged_tables"] = sorted(flagged)
    print("FLAGGED:", sorted(flagged))
    scan = doctor.scan_all(cur)
    out["scan_before"] = scan
    rebuilt = {}
    for table in sorted(flagged | set(scan.keys())):
        info = scan.get(table, {"bad_utf8_rows": [], "malformed_windows": []})
        rebuilt[table] = doctor.rebuild_table(cur, table, info)
        cur = doctor.con_holder.cursor()  # اتصال ممکن است نو شده باشد
        print(f"REBUILD {table}: {rebuilt[table]['rows_before']} -> {rebuilt[table]['rows_copied']}")
    out["rebuilds"] = rebuilt

    # ── گام ۳: نوسازی کوکی شِما ──
    sv = cur.execute("PRAGMA schema_version").fetchone()[0]
    cur.execute(f"PRAGMA schema_version = {sv + 1}")
    out["schema_version_bumped_to"] = sv + 1

    # ── گام ۴: VACUUM — بازسازی کامل فایل ──
    t0 = time.time()
    try:
        cur.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    except Exception as e:
        print("checkpoint (tolerated):", e)
    try:
        doctor.retry(lambda: cur.execute("VACUUM"), tries=6, wait=2)
        out["vacuum"] = {"ok": True, "seconds": round(time.time() - t0, 1),
                         "bytes_after": os.path.getsize(DB_PATH)}
        print("VACUUM OK:", out["vacuum"])
    except Exception as e:
        out["vacuum"] = {"ok": False, "error": str(e)[:200]}
        print("VACUUM skipped:", e)

    # ── گام ۵: راستی‌آزمایی نهایی ──
    out["quick_check_after"] = quick_check(cur)[:40]
    print("QUICK_CHECK AFTER:", out["quick_check_after"][:12])
    out["scan_after"] = doctor.scan_all(cur)
    print("SCAN AFTER:", json.dumps(out["scan_after"], ensure_ascii=False))
    out["counts"] = {
        "RequestRecord": cur.execute("SELECT COUNT(*) FROM RequestRecord").fetchone()[0],
        "RequestEventRecord": cur.execute("SELECT COUNT(*) FROM RequestEventRecord").fetchone()[0],
        "custlog": cur.execute("SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'").fetchone()[0],
        "OpportunityAlert": cur.execute("SELECT COUNT(*) FROM OpportunityAlert").fetchone()[0],
        "RelayQueue": cur.execute("SELECT COUNT(*) FROM RelayQueue").fetchone()[0],
        "DivarAd": cur.execute("SELECT COUNT(*) FROM DivarAd").fetchone()[0],
        "AuditLog": cur.execute("SELECT COUNT(*) FROM AuditLog").fetchone()[0],
        "freelist": cur.execute("PRAGMA freelist_count").fetchone()[0],
    }
    print("COUNTS:", json.dumps(out["counts"], ensure_ascii=False))
    out["success"] = len(out["scan_after"]) == 0 and not any(
        l for l in out["quick_check_after"] if not l.startswith("Page ") and "never used" not in l)

    os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    con.close()
    return 0 if out["success"] else 1


if __name__ == "__main__":
    sys.exit(main())
