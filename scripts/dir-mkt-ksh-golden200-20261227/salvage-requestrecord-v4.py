#!/usr/bin/env python3
"""
DIR-MKT-KSH-GOLDEN200 · نجات RequestRecord v4 — پیمایش rowidهای ایندکسی
rowidها از tenantId_idx سالم (۳۲٬۳۷۲) → خواندن تک‌به‌تک → فایل تازه
"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
FRESH = "/home/z/my-project/db/custom-rebuild.db"

def main():
    with open("/tmp/req-rowids.txt") as f:
        rowids = [int(x) for x in f.read().split() if x.strip()]
    print(f"rowids to try: {len(rowids)}")

    con = sqlite3.connect(DB, timeout=30)
    cur = con.cursor()
    fresh = sqlite3.connect(FRESH)
    fc = fresh.cursor()

    cols = [r[1] for r in cur.execute('PRAGMA table_info("RequestRecord")').fetchall()]
    collist = ",".join(f'"{c}"' for c in cols)
    ph = ",".join("?" * len(cols))

    saved, failed = 0, 0
    fail_ids = []
    for i, rid in enumerate(rowids):
        try:
            row = cur.execute(f'SELECT {collist} FROM RequestRecord WHERE rowid = ?', (rid,)).fetchone()
            if row is None:
                failed += 1; fail_ids.append(str(rid)); continue
            fc.execute(f'INSERT OR IGNORE INTO "RequestRecord" ({collist}) VALUES ({ph})', row)
            saved += 1
        except sqlite3.DatabaseError:
            failed += 1; fail_ids.append(str(rid))
        if i % 5000 == 0 and i > 0:
            print(f"  progress {i}/{len(rowids)} saved={saved} failed={failed}")
    fresh.commit()
    print(f"saved: {saved} · failed (corrupt pages): {failed}")

    total = fc.execute("SELECT count(*) FROM RequestRecord").fetchone()[0]
    mkt = fc.execute("SELECT count(*), sum(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END), sum(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) FROM RequestRecord WHERE source IN ('melketun','melketun-website-public')").fetchone()
    ksh = fc.execute("SELECT count(*), sum(CASE WHEN customerName IS NOT NULL AND customerName != '' THEN 1 ELSE 0 END), sum(CASE WHEN customerMobile IS NOT NULL AND customerMobile != '' THEN 1 ELSE 0 END) FROM RequestRecord WHERE source='kalanshahr'").fetchone()
    print(f"fresh total RequestRecord: {total}")
    print(f"MKT M2: total={mkt[0]} named={mkt[1]} mobiled={mkt[2]}")
    print(f"KSH M2: total={ksh[0]} named={ksh[1]} mobiled={ksh[2]}")
    ok = fc.execute("PRAGMA integrity_check").fetchone()[0]
    print(f"fresh integrity: {ok}")
    if fail_ids:
        with open("/home/z/my-project/scripts/dir-mkt-ksh-golden200-20261227/requestrecord-lost-ids.txt", "w") as f:
            f.write("\n".join(fail_ids))
        print(f"lost → scripts/.../requestrecord-lost-ids.txt ({len(fail_ids)})")
    fresh.close()
    con.close()

if __name__ == "__main__":
    main()
