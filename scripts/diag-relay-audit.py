#!/usr/bin/env python3
# دیاگ RELAY AuditLog — نیم‌ساعت اخیر
import sqlite3
from datetime import datetime, timedelta, timezone

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()
cutoff = (datetime.now(timezone.utc) - timedelta(minutes=45)).strftime("%Y-%m-%dT%H:%M:%S")

rows = cur.execute(
    """SELECT action, actor, detail, createdAt FROM AuditLog
       WHERE action LIKE '%RELAY%' AND createdAt > ? ORDER BY createdAt DESC LIMIT 40""",
    (cutoff,),
).fetchall()
print(f"--- {len(rows)} ردیف RELAY در ۴۵ دقیقه اخیر ---")
for action, actor, detail, ts in rows:
    t = str(ts)[11:19] if ts else "?"
    print(f"{t} | {action:<22} | {str(actor):<26} | {str(detail)[:100]}")
