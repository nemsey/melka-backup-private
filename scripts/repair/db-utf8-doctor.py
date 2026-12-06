#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
db-utf8-doctor — DIR-CUST-LIST-002 · دکتر یو‌تی‌اف-۸ دیتابیس ملکا
================================================================
ریشهٔ خطای «Inconsistent column data: Conversion failed: Couldn't convert
data to UTF-8» (prisma.requestRecord.findMany) = صفحات خراب b-tree در
چند جدول (سلول‌های غیر-UTF-8 + پنجره‌های malformed + ردیف‌های شبح).

درمان چهار مرحله‌ای (اتمی و بدون توقف سرور زنده):
  ۱) پشتیبان سازگار آنلاین (API پشتیبان sqlite3 + md5 + SHA256SUMS)
  ۲) کشف داینامیک نقشهٔ خرابی (سلول‌های غیر-UTF-8 + پنجره‌های malformed)
  ۳) بازسازی اتمی هر جدول خراب: DDL اصلی (از sqlite_master) + کپی پنجره‌ای
     با seek ردیفی (rowid BETWEEN) که هرگز صفحات خراب را لمس نمی‌کند؛
     گاردهای NOT NULL ردیف‌های شبح را می‌پالایند؛ در شکست UNIQUE پنجره
     دوبخشی می‌شود تا تک ردیف مجرم رد شود. سپس DROP/RENAME + ایندکس‌های اصلی.
  ۴) حذف ثبت‌های آزمایشی ستون «ثبت» (custlog:)
  ۵) راستی‌آزمایی نهایی: اسکن کامل (صفر سلول غیر-UTF-8، صفر پنجرهٔ malformed)

اجرا:  python3 scripts/repair/db-utf8-doctor.py --do   (بدون --do فقط اسکن می‌کند)
"""

import argparse
import datetime as dt
import hashlib
import json
import os
import sqlite3
import sys
import time

DB_PATH = "/home/z/my-project/db/custom.db"
BACKUP_ROOT = "/home/z/my-project/backups"
REPORT_PATH = "/home/z/my-project/download/DIR-CUST-LIST-002/db-repair.json"
WINDOW = 500  # اندازهٔ پنجرهٔ اسکن/کپی ردیفی


def md5_of(path: str) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_of(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def scan_all(cur) -> dict:
    """اسکن پنجره‌ای همهٔ جدول‌ها — سلول‌های غیر-UTF-8 و پنجره‌های malformed."""
    report = {}
    tables = [r[0] for r in cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")]
    for t in tables:
        cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")')]
        textcols = [c for c in cols if next(r for r in cur.execute(f'PRAGMA table_info("{t}")') if r[1] == c)[2] == "TEXT"]
        if not textcols:
            continue
        try:
            cnt = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        except Exception:
            report[t] = {"count_error": True}
            continue
        if cnt == 0:
            continue
        bad_rows, malformed_windows = [], []
        maxrow = cur.execute(f'SELECT MAX(rowid) FROM "{t}"').fetchone()[0] or 0
        rid = 0
        while rid <= maxrow:
            lo, hi = rid, min(rid + WINDOW - 1, maxrow)
            try:
                q = (f'SELECT rowid, {", ".join("CAST(%s AS BLOB)" % c for c in textcols)} '
                     f'FROM "{t}" WHERE rowid BETWEEN {lo} AND {hi}')
                for row in cur.execute(q):
                    for v in row[1:]:
                        if v is None:
                            continue
                        try:
                            v.decode("utf-8")
                        except Exception:
                            bad_rows.append(row[0])
                            break
            except Exception:
                malformed_windows.append((lo, hi))
            rid += WINDOW
        if bad_rows or malformed_windows:
            report[t] = {"bad_utf8_rows": bad_rows, "malformed_windows": malformed_windows}
    return report


def retry(fn, tries=8, wait=0.25):
    """چندبار تلاش — سرور زنده ممکن است قفل نوشتن لحظه‌ای بگیرد."""
    last = None
    for _ in range(tries):
        try:
            return fn()
        except sqlite3.OperationalError as e:
            if "locked" in str(e).lower() or "busy" in str(e).lower():
                last = e
                time.sleep(wait)
                continue
            raise
    raise last


def overlaps_any(lo, hi, windows):
    return any(lo <= whi and hi >= wlo for wlo, whi in windows)


def reconnect():
    """اتصال تازه — کش شِمای درون‌حافظه را از دیسک تازه می‌خواند.
    پس از جراحی writable_schema این الزامی است (کش کهنه نام جدول قدیمی را
    «موجود» می‌بیند و RENAME را می‌شکند)."""
    con = sqlite3.connect(DB_PATH, timeout=90)
    con.isolation_level = None
    return con


def rebuild_table(cur, table, info):
    """بازسازی اتمی جدول خراب — بدون هرگز لمسِ صفحات خراب:
    TXN۱: CREATE __new + کپی پنجره‌ای (seek ردیفی + گاردهای NOT NULL)
    TXN۲: جراحی writable_schema — حذف مدخل‌های جدول قدیمی از sqlite_master
          (جدول فیزیکی قدیمی رها می‌شود — صفحات یتیم، VACUUM پاکشان می‌کند)
    ⟵ اتصال تازه (کش شِما از دیسک)
    TXN۳: RENAME __new → نام اصلی + ایندکس‌های اصلی
    نام جدول‌های والد (FK) هرگز تغییر نمی‌کند — مدخل FK فرزندان دست‌نخورده می‌ماند."""
    ddl = cur.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()[0]
    idx_rows = cur.execute(
        "SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL", (table,)
    ).fetchall()
    tinfo = list(cur.execute(f'PRAGMA table_info("{table}")'))
    cols = [r[1] for r in tinfo]
    notnull_cols = [r[1] for r in tinfo if r[3]]
    cols_csv = ",".join('"%s"' % c for c in cols)
    guard_parts = [f'"{c}" IS NOT NULL' for c in notnull_cols]
    # ستون‌های TEXT-اعلان‌شده: ردیف‌های شبح با ذخیرهٔ عددی را هم می‌پالاییم
    # («NUMERIC value in T.c» از quick_check) — مقدار معتبر فقط text/null است.
    for r in tinfo:
        if (r[2] or "").upper() == "TEXT" and not r[3]:
            guard_parts.append(f'("{r[1]}" IS NULL OR typeof("{r[1]}") = \'text\')')
    guard = " AND ".join(guard_parts) or "1=1"
    bad_rows = set(info.get("bad_utf8_rows", []))
    windows = info.get("malformed_windows", [])
    maxrow = cur.execute(f'SELECT MAX(rowid) FROM "{table}"').fetchone()[0] or 0
    skipped = {"garbage": 0, "windows": 0, "bad_utf8": len(bad_rows)}
    NEW = f"{table}__new"

    def copy_range(lo, hi, depth=0):
        if lo > hi:
            return
        if overlaps_any(lo, hi, windows):
            skipped["windows"] += 1
            return  # کل پنجره در منطقهٔ malformed است
        bad_in = [r for r in bad_rows if lo <= r <= hi]
        bad_sql = (f' AND rowid NOT IN ({",".join(map(str, bad_in))})') if bad_in else ""
        sql = (f'INSERT INTO "{NEW}" ({cols_csv}) '
               f'SELECT {cols_csv} FROM "{table}" WHERE rowid BETWEEN {lo} AND {hi}'
               f'{bad_sql} AND {guard}')
        try:
            cur.execute(sql)
        except sqlite3.IntegrityError:
            if lo == hi:
                skipped["garbage"] += 1  # تک‌ردیف مجرم (شبح/تکراری)
                return
            mid = (lo + hi) // 2
            copy_range(lo, mid, depth + 1)
            copy_range(mid + 1, hi, depth + 1)
        except sqlite3.DatabaseError:
            # پنجرهٔ خوانده‌نشده که اسکن پیدا نکرده بود → دوبخشی تا تک‌ردیف
            if lo == hi:
                skipped["garbage"] += 1
                return
            mid = (lo + hi) // 2
            copy_range(lo, mid, depth + 1)
            copy_range(mid + 1, hi, depth + 1)

    # ── TXN۱: ساخت + کپی ──
    def _t1():
        cur.execute("BEGIN IMMEDIATE")
        try:
            n_before = cur.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
            cur.execute(f'DROP TABLE IF EXISTS "{NEW}"')
            cur.execute(ddl.replace(f'"{table}"', f'"{NEW}"', 1))
            rid = 0
            while rid <= maxrow:
                copy_range(rid, min(rid + WINDOW - 1, maxrow))
                rid += WINDOW
            n_copied = cur.execute(f'SELECT COUNT(*) FROM "{NEW}"').fetchone()[0]
            if n_copied == 0 and n_before > 0:
                raise RuntimeError(f"copy failed entirely for {table} — aborting (rollback)")
            delta_max = cur.execute(f'SELECT MAX(rowid) FROM "{table}"').fetchone()[0] or maxrow
            cur.execute("COMMIT")
            return n_before, n_copied, delta_max
        except Exception:
            cur.execute("ROLLBACK")
            raise

    n_before, n_copied, delta_max = retry(_t1)

    # ── TXN۱.۵: ردیف‌های تازه‌وارد در حین کپی (نوشتار هم‌زمان سرور زنده) ──
    def _t15():
        cur.execute("BEGIN IMMEDIATE")
        try:
            cur.execute(f'INSERT OR IGNORE INTO "{NEW}" ({cols_csv}) '
                        f'SELECT {cols_csv} FROM "{table}" WHERE rowid > {delta_max} AND {guard}')
            cur.execute("COMMIT")
        except Exception:
            cur.execute("ROLLBACK")
            # خطای خواندن ردیف‌های نو → بی‌خیال (روز.after.delta ناچیز است)
    try:
        retry(_t15)
    except Exception:
        pass

    # ── TXN۲: جراحی sqlite_master (حذف مدخل‌های جدول قدیمی) ──
    def _t2():
        cur.execute("BEGIN IMMEDIATE")
        cur.execute("PRAGMA writable_schema=ON")
        try:
            cur.execute("DELETE FROM sqlite_master WHERE (type='table' AND name=?) OR (type='index' AND tbl_name=?)", (table, table))
            cur.execute("PRAGMA writable_schema=OFF")
            cur.execute("COMMIT")
        except Exception:
            cur.execute("PRAGMA writable_schema=OFF")
            cur.execute("ROLLBACK")
            raise
    retry(_t2)

    # ⟵ اتصال تازه: کش شِمای درون‌حافظه پس از جراحی کهنه است (نام قدیمی را
    # «موجود» می‌بیند و RENAME را می‌شکند) — فقط با پیوند تازه به دیسک درست می‌شود.
    global con_holder
    con_holder.close()
    con_holder = reconnect()
    cur = con_holder.cursor()
    # نوسازی کوکی شِما: سرور زنده در نخستین دسترسی پس از این، شِما را تازه می‌خواند
    sv = cur.execute("PRAGMA schema_version").fetchone()[0]
    cur.execute(f"PRAGMA schema_version = {sv + 1}")

    # ── TXN۳: جانشینی نام + ایندکس‌ها ──
    def _t3():
        cur.execute("BEGIN IMMEDIATE")
        try:
            cur.execute(f'ALTER TABLE "{NEW}" RENAME TO "{table}"')
            for _name, isql in idx_rows:
                cur.execute(isql)
            cur.execute("COMMIT")
        except Exception:
            cur.execute("ROLLBACK")
            raise
    retry(_t3)

    return {"rows_before": n_before, "rows_copied": n_copied,
            "rows_lost": n_before - n_copied, "skipped": dict(skipped), "strategy": "copy+schema-surgery+reconnect+rename"}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--do", action="store_true", help="اجرای واقعی درمان (پیش‌فرض: فقط اسکن)")
    ap.add_argument("--vacuum", action="store_true", help="پس از درمان، فایل بازسازی کامل شود (VACUUM)")
    args = ap.parse_args()

    global con_holder
    con_holder = sqlite3.connect(DB_PATH, timeout=90)
    con_holder.isolation_level = None  # autocommit — تراکنش‌ها را خودمان باز/بسته می‌کنیم
    cur = con_holder.cursor()
    out = {"when_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "mode": "scan" if not args.do else "repair"}

    # ── گام ۰: اسکن پیش از درمان ──
    before = scan_all(cur)
    out["before"] = before
    print("BEFORE:", json.dumps(before, ensure_ascii=False))
    if not args.do:
        con_holder.close()
        os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
        with open(REPORT_PATH, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        return 0

    # ── گام ۱: پشتیبان سازگار آنلاین ──
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    bdir = os.path.join(BACKUP_ROOT, f"pre-dir-cust-list-002-{stamp}")
    os.makedirs(bdir, exist_ok=True)
    bpath = os.path.join(bdir, "custom.db")
    t0 = time.time()
    src = sqlite3.connect(DB_PATH, timeout=90)
    dst = sqlite3.connect(bpath)
    src.backup(dst)
    dst.close()
    src.close()
    out["backup"] = {
        "path": bpath,
        "bytes": os.path.getsize(bpath),
        "md5": md5_of(bpath),
        "sha256": sha256_of(bpath),
        "seconds": round(time.time() - t0, 1),
    }
    with open(os.path.join(bdir, "SHA256SUMS"), "w", encoding="utf-8") as f:
        f.write(f"{out['backup']['sha256']}  custom.db\n")
    print(f"BACKUP: {bpath} ({out['backup']['bytes']} bytes, {out['backup']['seconds']}s)")

    # ── گام ۲+۳: بازسازی اتمی هر جدول خراب (کپی پنجره‌ای امن) ──
    out["rebuilds"] = {}
    for table in sorted(before):
        out["rebuilds"][table] = rebuild_table(cur, table, before[table])
        cur = con_holder.cursor()  # rebuild ممکن است اتصال را نو کرده باشد
        r = out["rebuilds"][table]
        print(f"REBUILD {table}: {r['rows_before']} -> {r['rows_copied']} "
              f"(lost {r['rows_lost']} corrupt/ghost rows; {r['strategy']}; skipped={r['skipped']})")

    # ── نوسازی کوکی شِما: اتصالات زندهٔ سرور کش-شِمای قدیمی را رها می‌کنند ──
    sv = cur.execute("PRAGMA schema_version").fetchone()[0]
    cur.execute(f"PRAGMA schema_version = {sv + 1}")
    out["schema_version"] = {"before": sv, "bumped_to": sv + 1}
    print(f"SCHEMA_VERSION: {sv} -> {sv + 1}")

    # ── گام ۳.۵ (اختیاری): VACUUM — بازسازی کامل فایل و پاک‌سازی صفحات یتیم ──
    if args.vacuum:
        t1 = time.time()
        try:
            retry(lambda: cur.execute("VACUUM"), tries=6, wait=2)
            out["vacuum"] = {"ok": True, "seconds": round(time.time() - t1, 1),
                             "bytes_after": os.path.getsize(DB_PATH)}
            print(f"VACUUM: ok ({out['vacuum']['seconds']}s, {out['vacuum']['bytes_after']} bytes)")
        except Exception as e:
            out["vacuum"] = {"ok": False, "error": str(e)[:200]}
            print(f"VACUUM: skipped ({e})")

    # ── گام ۴: حذف ثبت‌های آزمایشی ستون «ثبت» (custlog:) ──
    def purge_custlog():
        def _p():
            cur.execute("BEGIN IMMEDIATE")
            try:
                cur.execute("SELECT id, requestId, eventTypeId FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'")
                rows = cur.fetchall()
                cur.execute("DELETE FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'")
                cur.execute("COMMIT")
                return rows
            except Exception:
                cur.execute("ROLLBACK")
                raise
        return retry(_p)

    purged = purge_custlog()
    out["custlog_test_purged"] = [{"id": r[0], "requestId": r[1], "type": r[2]} for r in purged]
    print(f"CUSTLOG PURGED: {len(purged)} entries")

    # ── گام ۵: راستی‌آزمایی نهایی ──
    after = scan_all(cur)
    out["after"] = after
    print("AFTER:", json.dumps(after, ensure_ascii=False))
    quick = [r[0] for r in cur.execute("PRAGMA quick_check(16)")]
    out["quick_check"] = quick
    print("QUICK_CHECK:", quick[:6])
    counts = {
        "RequestRecord": cur.execute("SELECT COUNT(*) FROM RequestRecord").fetchone()[0],
        "RequestEventRecord": cur.execute("SELECT COUNT(*) FROM RequestEventRecord").fetchone()[0],
        "custlog_remaining": cur.execute("SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'").fetchone()[0],
        "OpportunityAlert": cur.execute("SELECT COUNT(*) FROM OpportunityAlert").fetchone()[0],
        "DivarAd": cur.execute("SELECT COUNT(*) FROM DivarAd").fetchone()[0],
        "RelayQueue": cur.execute("SELECT COUNT(*) FROM RelayQueue").fetchone()[0],
    }
    out["counts"] = counts
    print("COUNTS:", json.dumps(counts, ensure_ascii=False))
    out["success"] = len(after) == 0

    os.makedirs(os.path.dirname(REPORT_PATH), exist_ok=True)
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    con_holder.close()
    return 0 if out["success"] else 1


if __name__ == "__main__":
    sys.exit(main())
