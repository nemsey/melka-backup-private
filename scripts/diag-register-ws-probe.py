#!/usr/bin/env python3
# ثبت دستگاه تست رله برای دیاگ WS (بدون دست‌زدن به دستگاه واقعی گوشی)
import sqlite3
import hmac
import hashlib
import secrets
from datetime import datetime, timezone

DB = "/home/z/my-project/db/custom.db"
device_id = "diag-ws-probe-01"
secret = secrets.token_hex(20)

con = sqlite3.connect(DB)
cur = con.cursor()
cur.execute("DELETE FROM RelayDevice WHERE deviceId = ?", (device_id,))
cur.execute(
    """INSERT INTO RelayDevice (id, deviceId, secret, label, enrollCode, enrollExpires,
       attemptCount, maxAttempts, enrolledBy, enrolledAt, servedCount, errorCount, lastRoundtripMs)
       VALUES (?, ?, ?, ?, '', NULL, 1, 99, 'DIAG', ?, 0, 0, NULL)""",
    (
        "diagws0001" + secrets.token_hex(6),
        device_id,
        secret,
        "WS Probe (diag)",
        datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    ),
)
con.commit()
print(f"OK device={device_id}")
print(f"SECRET={secret}")
