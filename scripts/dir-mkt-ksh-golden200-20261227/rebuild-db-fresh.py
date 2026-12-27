#!/usr/bin/env python3
"""
DIR-MKT-KSH-GOLDEN200 · ترمیم نهایی — قرنطینه کاتالوگ + بازسازی کامل DB
----------------------------------------------------------------------------
۱) جدول خراب RelayQueue را فقط در کاتالوگ به قرنطینه تغییر نام می‌دهد
   (rename = عمل کاتالوگ، بدون پیمایش صفحات خراب)
۲) RelayQueue_new (۲۴٬۳۹۴ ردیف سالم نجات‌یافته) → RelayQueue
۳) همهٔ جداول سالم را به فایل تازهٔ custom-rebuild.db کپی می‌کند
   (کاتالوگ + داده + ایندکس‌ها — قرنطینه کپی نمی‌شود)
۴) شواهد آماری چاپ می‌کند — جابه‌جایی فایل و ری‌استارت سرور از بیرون
"""
import sqlite3
import os
import sys

DB = "/home/z/my-project/db/custom.db"
FRESH = "/home/z/my-project/db/custom-rebuild.db"

def main():
    con = sqlite3.connect(DB, timeout=60)
    cur = con.cursor()
    cur.execute("PRAGMA busy_timeout=30000")

    # ۱+۲) قرنطینه + جایگزینی کاتالوگ
    names = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE name LIKE 'RelayQueue%'").fetchall()]
    print("current tables:", names)
    if "RelayQueue_new" in names:
        try:
            cur.execute("BEGIN IMMEDIATE")
            if "RelayQueue" in names:
                cur.execute("ALTER TABLE \"RelayQueue\" RENAME TO \"RelayQueue_corrupt_q\"")
            cur.execute("ALTER TABLE \"RelayQueue_new\" RENAME TO \"RelayQueue\"")
            con.commit()
            print("catalog swap OK (corrupt quarantined)")
        except Exception as e:
            print("catalog swap FAIL:", e)
            con.rollback()
            sys.exit(1)
    con.commit()

    # ۳) بازسازی فایل تازه — همهٔ جداول به جز قرنطینه
    if os.path.exists(FRESH):
        os.remove(FRESH)
    fresh = sqlite3.connect(FRESH)
    fc = fresh.cursor()
    cur.execute("ATTACH DATABASE ? AS r", (FRESH,))

    tables = cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'RelayQueue_corrupt_q'"
    ).fetchall()
    total_rows = 0
    for (t,) in tables:
        sql = cur.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (t,)).fetchone()[0]
        fc.execute(sql)
        cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")').fetchall()]
        collist = ",".join(f'"{c}"' for c in cols)
        cur.execute("BEGIN")  # خوانش سازگار WAL
        rows = cur.execute(f'SELECT {collist} FROM "{t}"').fetchall()
        cur.execute("COMMIT")
        if rows:
            ph = ",".join("?" * len(cols))
            fc.executemany(f'INSERT INTO "{t}" ({collist}) VALUES ({ph})', rows)
        total_rows += len(rows)
        print(f"  copied {t}: {len(rows)} rows")

    # ایندکس‌ها + ویوها + تریگرها (به‌جز قرنطینه)
    objs = cur.execute(
        "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND type IN ('index','view','trigger') "
        "AND tbl_name != 'RelayQueue_corrupt_q' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%RelayQueue_corrupt%'"
    ).fetchall()
    created = 0
    for typ, name, sql in objs:
        try:
            fc.execute(sql)
            created += 1
        except Exception as e:
            print(f"  WARN obj {name}: {e}")
    print(f"  objects recreated: {created}")

    fresh.commit()
    fresh.execute("PRAGMA journal_mode=WAL")
    fresh.commit()
    ok = fresh.execute("PRAGMA integrity_check").fetchone()[0]
    print(f"fresh integrity: {ok} · total rows copied: {total_rows}")

    cur.execute("DETACH DATABASE r")
    fresh.close()
    con.close()
    print("DONE — فایل تازه: db/custom-rebuild.db — اکنون: توقف سرور → جایگزینی فایل → ری‌استارت")

if __name__ == "__main__":
    main()
