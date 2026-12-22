#!/usr/bin/env python3
# شمارش دقیق AuditLog با نرمال‌سازی createdAt (ms یا ISO)
import sqlite3
from datetime import datetime, timezone

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()


def to_ms(v):
    if v is None:
        return 0
    if isinstance(v, (int, float)):
        return int(v)
    s = str(v)
    try:
        if s.strip().isdigit():
            return int(s)
        return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000)
    except Exception:
        return 0


rows = cur.execute("SELECT action, detail, createdAt FROM AuditLog").fetchall()
print(f"total={len(rows)}")
from collections import Counter

c = Counter()
ws_events = []
recent = []
now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
for action, detail, ts in rows:
    ms = to_ms(ts)
    if ms > now_ms - 3600_000:  # یک ساعت اخیر
        c[action] += 1
        recent.append((ms, action, str(detail)[:80]))
    if "websocket" in str(detail).lower() or "RELAY_WS" in action:
        ws_events.append((ms, action, str(detail)[:80]))

print("\n--- یک ساعت اخیر به تفکیک اکشن ---")
for a, n in c.most_common():
    print(f"{n:>5}  {a}")

print("\n--- آخرین ۱۲ رویداد (مرتب) ---")
for ms, a, d in sorted(recent)[-12:]:
    t = datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%H:%M:%S")
    print(f"{t}  {a:<24} {d}")

print("\n--- همه رویدادهای websocket ---")
for ms, a, d in sorted(ws_events):
    t = datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%H:%M:%S")
    print(f"{t}  {a:<24} {d}")
