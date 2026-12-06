import sqlite3, sys

DB = "file:/home/z/my-project/db/custom.db?mode=ro"
con = sqlite3.connect(DB, uri=True, timeout=60)
cur = con.cursor()

tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")]
report = {}
for t in tables:
    try:
        cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")')]
        textcols = [c for c in cols if [r for r in cur.execute(f'PRAGMA table_info("{t}")') if r[1]==c][0][2] == "TEXT"]
        if not textcols:
            continue
        cnt = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        if cnt == 0: continue
    except Exception as e:
        report[t] = f"meta-error: {e}"
        continue
    bad_utf = []
    malformed_hits = []
    # scan in rowid windows to survive malformed pages
    maxrow = cur.execute(f'SELECT MAX(rowid) FROM "{t}"').fetchone()[0] or 0
    W = 500
    rid = 0
    while rid <= maxrow:
        lo, hi = rid, rid + W - 1
        try:
            q = f'SELECT rowid, {", ".join("CAST(%s AS BLOB)" % c for c in textcols)} FROM "{t}" WHERE rowid BETWEEN {lo} AND {hi}'
            for row in cur.execute(q):
                for v in row[1:]:
                    if v is None: continue
                    try: v.decode("utf-8")
                    except Exception:
                        bad_utf.append(row[0]); break
        except Exception as e:
            malformed_hits.append((lo, hi, str(e)[:60]))
        rid += W
    notes = []
    if bad_utf: notes.append(f"badUTF rows={len(bad_utf)} rowids={bad_utf[:8]}")
    if malformed_hits: notes.append(f"malformed windows={len(malformed_hits)} e.g. {malformed_hits[:3]}")
    if notes:
        report[t] = "; ".join(notes)
        print(f"{t}: {report[t]}", flush=True)
print("\n== tables scanned:", len([t for t in tables if t not in report]), "clean;",
      len(report), "corrupt ==")
con.close()
