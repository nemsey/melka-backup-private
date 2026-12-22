#!/usr/bin/env python3
# استخراج راز دستگاه تست برای آزمون‌های WS
import json
import sqlite3

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()
row = cur.execute(
    "SELECT deviceId, secret FROM RelayDevice WHERE deviceId='diag-ws-probe-01'"
).fetchone()
with open("/tmp/wsbridge-test/device.json", "w") as f:
    json.dump({"deviceId": row[0], "secret": row[1]}, f)
print("written /tmp/wsbridge-test/device.json")
