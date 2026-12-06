import sqlite3

con = sqlite3.connect("file:/home/z/my-project/db/custom.db?mode=ro", uri=True, timeout=60)
cur = con.cursor()
tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")]
print("tables:", len(tables))
total_bad = 0
for t in tables:
    cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")') if r[2] == "TEXT"]
    if not cols: continue
    cnt = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    if cnt == 0: continue
    bad = 0
    try:
        for row in cur.execute(f'SELECT {", ".join("CAST(%s AS BLOB)" % c for c in cols)} FROM "{t}"'):
            for i, v in enumerate(row):
                if v is None: continue
                try:
                    v.decode("utf-8")
                except Exception:
                    bad += 1
    except Exception as e:
        print(f"  {t}: scan error {e}")
        continue
    if bad:
        print(f"CORRUPT: {t}: {bad} cells (of {cnt} rows)")
        total_bad += bad
print("TOTAL corrupt cells:", total_bad)
con.close()
