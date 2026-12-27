#!/usr/bin/env python3
"""
DIR-MKT-KSH-GOLDEN200 · نجات RequestRecord — ردیف‌به‌ردیف از مسیر ایندکس سالم
----------------------------------------------------------------------------
درخت جدول RequestRecord (Tree 138) خراب است اما همهٔ ایندکس‌های ثانویه سالم‌اند.
۱) همهٔ rowidها از ایندکس سالم خوانده می‌شوند
۲) هر ردیف تک‌به‌تک از مسیر rowid خوانده می‌شود — ردیف روی صفحهٔ سالم = نجات
۳) درج در فایل تازهٔ custom-rebuild.db (که بقیهٔ جداول از قبل در آن است)
"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
FRESH = "/home/z/my-project/db/custom-rebuild.db"

def main():
    con = sqlite3.connect(DB, timeout=30)
    cur = con.cursor()
    fresh = sqlite3.connect(FRESH)
    fc = fresh.cursor()

    # همهٔ idها از ایندکس ترکیبی سالم (شامل id)
    try:
        idlist = [r[0] for r in cur.execute(
            'SELECT "id" FROM RequestRecord INDEXED BY "RequestRecord_tenantId_source_createdAt_id_idx"'
        ).fetchall()]
        print(f"ids via composite index: {len(idlist)}")
    except Exception as e:
        print(f"composite index scan FAIL: {e} — امتحان ایندکس requestCode")
        idlist = [r[0] for r in cur.execute(
            'SELECT "id" FROM RequestRecord INDEXED BY "RequestRecord_requestCode_key"'
        ).fetchall()]
        print(f"ids via requestCode index: {len(idlist)}")

    cols = [r[1] for r in cur.execute('PRAGMA table_info("RequestRecord")').fetchall()]
    collist = ",".join(f'"{c}"' for c in cols)
    ph = ",".join("?" * len(cols))

    saved, failed = 0, 0
    fail_ids = []
    for rid in idlist:
        try:
            row = cur.execute(f'SELECT {collist} FROM RequestRecord WHERE "id" = ?', (rid,)).fetchone()
            if row is None:
                failed += 1
                fail_ids.append(str(rid))
                continue
            try:
                fc.execute(f'INSERT OR IGNORE INTO "RequestRecord" ({collist}) VALUES ({ph})', row)
                saved += 1
            except sqlite3.DatabaseError:
                failed += 1
                fail_ids.append(str(rid))
        except sqlite3.DatabaseError:
            failed += 1
            fail_ids.append(str(rid))
    fresh.commit()
    print(f"saved: {saved} · failed (corrupt pages): {failed}")

    # پوشش هدف دستور — شمارش ستون متقاضی پس از نجات
    total = fc.execute("SELECT count(*) FROM RequestRecord").fetchone()[0]
    mkt = fc.execute("SELECT count(*), sum(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END), sum(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) FROM RequestRecord WHERE source IN ('melketun','melketun-website-public')").fetchone()
    ksh = fc.execute("SELECT count(*), sum(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END), sum(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) FROM RequestRecord WHERE source='kalanshahr'").fetchone()
    print(f"fresh total RequestRecord: {total}")
    print(f"MKT M2: total={mkt[0]} named={mkt[1]} mobiled={mkt[2]}")
    print(f"KSH M2: total={ksh[0]} named={ksh[1]} mobiled={ksh[2]}")
    ok = fc.execute("PRAGMA integrity_check").fetchone()[0]
    print(f"fresh integrity: {ok}")
    if fail_ids:
        with open("/home/z/my-project/scripts/dir-mkt-ksh-golden200-20261227/requestrecord-lost-rowids.txt", "w") as f:
            f.write("\n".join(map(str, fail_ids)))
        print(f"lost rowids → scripts/dir-mkt-ksh-golden200-20261227/requestrecord-lost-rowids.txt")
    fresh.close()
    con.close()

if __name__ == "__main__":
    main()
