#!/usr/bin/env python3
"""
DIR-MKT-KSH-GOLDEN200 · بازسازی قطعی DB — نجات قطعه‌قطعه همهٔ جداول
----------------------------------------------------------------------------
آسیب: Tree 138 (RequestRecord · ۱۰۰ خطا) + Tree 162 (RelayQueue قرنطینه‌شده).
راهکار: کپی همهٔ جداول به فایل تازه با خوانش قطعه‌قطعهٔ rowid — تکهٔ خراب فقط
خودش رد می‌شود؛ بقیهٔ ردیف‌ها نجات می‌یابند. سپس جایگزینی فایل (از بیرون:
توقف سرور → سواپ → ری‌استارت).
"""
import sqlite3
import os
import sys
import time

DB = "/home/z/my-project/db/custom.db"
FRESH = "/home/z/my-project/db/custom-rebuild.db"
CHUNK = 500
SKIP_TABLES = {"RelayQueue_corrupt_q"}  # قرنطینهٔ خراب — هرگز کپی نمی‌شود

def with_retry(fn, tries=8, base=1.0):
    last = None
    for i in range(tries):
        try:
            return fn()
        except sqlite3.OperationalError as e:
            last = e
            if "locked" not in str(e) and "busy" not in str(e):
                raise
            time.sleep(base * (i + 1))
    raise last

def main():
    con = sqlite3.connect(DB, timeout=30)
    cur = con.cursor()
    cur.execute("PRAGMA busy_timeout=30000")

    if os.path.exists(FRESH):
        os.remove(FRESH)
    fresh = sqlite3.connect(FRESH)
    fc = fresh.cursor()

    tables = with_retry(lambda: cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).fetchall())
    total = 0
    lost = 0
    for (t,) in tables:
        if t in SKIP_TABLES:
            print(f"  SKIP {t} (quarantine)")
            continue
        sql = with_retry(lambda: cur.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (t,)
        ).fetchone()[0])
        fc.execute(sql)
        cols = [r[1] for r in with_retry(lambda: cur.execute(f'PRAGMA table_info("{t}")').fetchall())]
        collist = ",".join(f'"{c}"' for c in cols)
        ph = ",".join("?" * len(cols))

        maxrow = with_retry(lambda: cur.execute(
            f'SELECT COALESCE(MAX(rowid), 0) FROM "{t}"'
        ).fetchone()[0])
        got = 0
        bad = 0
        for base in range(0, maxrow + CHUNK, CHUNK):
            def read():
                cur.execute("BEGIN")
                rows = cur.execute(
                    f'SELECT {collist} FROM "{t}" WHERE rowid >= {base} AND rowid < {base + CHUNK}'
                ).fetchall()
                cur.execute("COMMIT")
                return rows
            try:
                rows = with_retry(read, tries=3)
            except Exception:
                bad += 1
                try:
                    cur.execute("ROLLBACK")
                except Exception:
                    pass
                continue
            if rows:
                def write():
                    fc.executemany(f'INSERT INTO "{t}" ({collist}) VALUES ({ph})', rows)
                with_retry(write, tries=3)
                got += len(rows)
        total += got
        lost += bad
        print(f"  {t}: {got} rows" + (f" · {bad} corrupt chunks skipped" if bad else ""))

    objs = with_retry(lambda: cur.execute(
        "SELECT type, name, sql, tbl_name FROM sqlite_master WHERE sql IS NOT NULL "
        "AND type IN ('index','view','trigger') AND name NOT LIKE 'sqlite_%' "
        "AND tbl_name NOT IN ('RelayQueue_corrupt_q')"
    ).fetchall())
    made = 0
    for typ, name, sql, tbl in objs:
        try:
            fc.execute(sql)
            made += 1
        except Exception as e:
            print(f"  WARN {typ} {name}: {str(e)[:80]}")

    fresh.commit()
    fc.execute("PRAGMA journal_mode=WAL")
    fresh.commit()
    ok = fc.execute("PRAGMA integrity_check").fetchone()[0]
    size = os.path.getsize(FRESH) // (1024 * 1024)
    print(f"fresh file: {FRESH} · {size}MB · integrity: {ok} · rows: {total} · corrupt chunks skipped: {lost}")
    fresh.close()
    con.close()
    if ok != "ok":
        print("FRESH FILE NOT CLEAN — ABORT")
        sys.exit(1)
    print("DONE — اکنون: توقف سرور → جایگزینی فایل → ری‌استارت")

if __name__ == "__main__":
    main()
