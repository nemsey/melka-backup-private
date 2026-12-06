#!/usr/bin/env python3
"""PN-082 baseline + sacred-data counts for db/custom.db."""
import sqlite3, json, sys, os

DB = "/home/z/my-project/db/custom.db"
conn = sqlite3.connect(DB)
cur = conn.cursor()

tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'").fetchall()]

counts = {}
for t in sorted(tables):
    try:
        counts[t] = cur.execute(f"SELECT COUNT(*) FROM \"{t}\"").fetchone()[0]
    except Exception as e:
        counts[t] = f"ERR:{e}"

out = {
    "db": DB,
    "db_size_bytes": os.path.getsize(DB),
    "counts": counts,
}
with open("/home/z/my-project/download/PN-082/baseline-counts.json", "w") as f:
    json.dump(out, f, indent=2, ensure_ascii=False)

for t, c in counts.items():
    print(f"{t}: {c}")
print(f"\nTOTAL TABLES: {len(counts)}")
print(f"TOTAL ROWS (all tables): {sum(c for c in counts.values() if isinstance(c, int))}")
conn.close()
