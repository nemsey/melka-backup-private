import sqlite3

con = sqlite3.connect("file:/home/z/my-project/db/custom.db?mode=ro", uri=True, timeout=30)
cur = con.cursor()

cols = [r[1] for r in cur.execute("PRAGMA table_info(RequestRecord)") if r[2] == "TEXT"]
bad = []
n = 0
for row in cur.execute(f"SELECT id, {', '.join('CAST(%s AS BLOB)' % c for c in cols)} FROM RequestRecord"):
    n += 1
    for i, c in enumerate(cols, start=1):
        v = row[i]
        if v is None: continue
        try:
            v.decode("utf-8")
        except Exception:
            bad.append((row[0], c, v))

print(f"rows scanned: {n}, corrupt cells: {len(bad)}")
for rid, c, v in bad[:10]:
    print("BAD:", rid, c, len(v), "bytes")
    print("  hex head:", v[:60].hex())
    # try decodings
    for enc in ("utf-8", "cp1256", "latin1", "cp1252", "utf-16le", "utf-16be"):
        try:
            s = v.decode(enc)
            print(f"  as {enc}: {s[:90]!r}")
        except Exception as e:
            print(f"  as {enc}: FAIL ({type(e).__name__})")
con.close()
