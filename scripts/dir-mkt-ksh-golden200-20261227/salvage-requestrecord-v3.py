#!/usr/bin/env python3
"""
DIR-MKT-KSH-GOLDEN200 · نجات RequestRecord v3 — کلید-صفحه‌بندی روی ایندکس ترکیبی
----------------------------------------------------------------------------=
درخت جدول خراب است و اسکن کامل، صفحه ۹۳۹ قطع می‌شود؛ اما ایندکس ترکیبی
(tenantId, source, createdAt, id) سالم است و id را در خود دارد.
۱) کلید-صفحه‌بندی روی ایندکس = همهٔ ۳۲٬۳۷۳ شناسه بدون لمس جدول
۲) خواندن تک‌به‌تک هر ردیف از مسیر id (ردیف روی صفحهٔ سالم = نجات)
۳) درج در فایل تازه
"""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
FRESH = "/home/z/my-project/db/custom-rebuild.db"

def main():
    con = sqlite3.connect(DB, timeout=30)
    cur = con.cursor()
    fresh = sqlite3.connect(FRESH)
    fc = fresh.cursor()

    # ۱) کلید-صفحه‌بندی روی ایندکس ترکیبی
    ids = []
    key = (None, None, None, None)  # tenantId, source, createdAt, id
    while True:
        q = (
            'SELECT "tenantId", "source", "createdAt", "id" FROM RequestRecord '
            'INDEXED BY "RequestRecord_tenantId_source_createdAt_id_idx" '
            'WHERE ("tenantId" IS NOT NULL AND "tenantId" > ?) OR ("tenantId" = ? AND ('
            '  ("source" IS NOT NULL AND "source" > ?) OR ("source" = ? AND ('
            '    ("createdAt" IS NOT NULL AND "createdAt" > ?) OR ("createdAt" = ? AND "id" > ?))))) '
            'ORDER BY "tenantId", "source", "createdAt", "id" LIMIT 1000'
        )
        rows = cur.execute(q, (key[0], key[0], key[1], key[1], key[2], key[2], key[3])).fetchall()
        if not rows:
            break
        # ردیف‌های NULL-کلید (ابتدای ایندکس) — یک‌بار جدا جمع شوند
        if key == (None, None, None, None):
            nullrows = cur.execute(
                'SELECT "id" FROM RequestRecord INDEXED BY "RequestRecord_tenantId_source_createdAt_id_idx" '
                'WHERE "tenantId" IS NULL ORDER BY "id" LIMIT 5000'
            ).fetchall()
            ids.extend(r[0] for r in nullrows)
        ids.extend(r[3] for r in rows)
        key = rows[-1]
        if len(rows) < 1000:
            break
    ids = list(dict.fromkeys(ids))  # ددوپ حفظ ترتیب
    print(f"ids collected via keyset pagination: {len(ids)}")

    # ۲) خواندن تک‌به‌تک
    cols = [r[1] for r in cur.execute('PRAGMA table_info("RequestRecord")').fetchall()]
    collist = ",".join(f'"{c}"' for c in cols)
    ph = ",".join("?" * len(cols))
    saved, failed = 0, 0
    fail_ids = []
    for i, rid in enumerate(ids):
        try:
            row = cur.execute(f'SELECT {collist} FROM RequestRecord WHERE "id" = ?', (rid,)).fetchone()
            if row is None:
                failed += 1; fail_ids.append(str(rid)); continue
            fc.execute(f'INSERT OR IGNORE INTO "RequestRecord" ({collist}) VALUES ({ph})', row)
            saved += 1
        except sqlite3.DatabaseError:
            failed += 1; fail_ids.append(str(rid))
        if i % 5000 == 0 and i > 0:
            print(f"  progress {i}/{len(ids)} saved={saved} failed={failed}")
    fresh.commit()
    print(f"saved: {saved} · failed (corrupt pages): {failed}")

    # ۳) شمارش هدف دستور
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
        print(f"lost → scripts/dir-mkt-ksh-golden200-20261227/requestrecord-lost-ids.txt")
    fresh.close()
    con.close()

if __name__ == "__main__":
    main()
