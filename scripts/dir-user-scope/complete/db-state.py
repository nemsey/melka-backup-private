#!/usr/bin/env python3
# DIR-USER-SCOPE-EXTRACTION completion — live DB state witness (read-only)
# Qanun 20 (evidence chain): prints vault rows + M1/M2 coverage, no secrets.
import sqlite3, json, sys

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

def cols(table):
    cur.execute("PRAGMA table_info(%s)" % table)
    return [r[1] for r in cur.fetchall()]

print("=== DepartmentSession columns ===")
print(cols("DepartmentSession"))

print("\n=== DepartmentSession rows (no secrets) ===")
try:
    cur.execute("SELECT * FROM DepartmentSession")
    for r in cur.fetchall():
        d = dict(r)
        for k in list(d.keys()):
            if k.lower() in ("token","accesstoken","refreshtoken","valuejson","value","payload","payloadjson","secret"):
                v = d[k]
                if v is not None:
                    try:
                        j = json.loads(v)
                        d[k] = "<redacted-json keys=%s>" % sorted(j.keys())
                    except Exception:
                        d[k] = "<redacted len=%d>" % len(str(v))
        print(json.dumps(d, ensure_ascii=False, default=str))
except Exception as e:
    print("ERR", e)

print("\n=== M1/M2 coverage per department ===")
pc = cols("PropertyRecord")
rc = cols("RequestRecord")
print("PropertyRecord cols:", pc)
print("RequestRecord cols:", rc)

owner_cols = [c for c in pc if "owner" in c.lower()]
print("owner-ish property cols:", owner_cols)
req_customer_cols = [c for c in rc if "customer" in c.lower() or "applicant" in c.lower() or "requester" in c.lower()]
print("customer-ish request cols:", req_customer_cols)

try:
    cur.execute("SELECT department, COUNT(*) as total, SUM(CASE WHEN ownerPhone IS NOT NULL AND ownerPhone != '' THEN 1 ELSE 0 END) as with_owner FROM PropertyRecord GROUP BY department")
    print("\nM1 (PropertyRecord) owner coverage:")
    for r in cur.fetchall():
        print(dict(r))
except Exception as e:
    print("M1 ERR", e)

try:
    cur.execute("SELECT department, COUNT(*) as total, SUM(CASE WHEN customerPhone IS NOT NULL AND customerPhone != '' THEN 1 ELSE 0 END) as with_customer FROM RequestRecord GROUP BY department")
    print("\nM2 (RequestRecord) customer coverage:")
    for r in cur.fetchall():
        print(dict(r))
except Exception as e:
    print("M2 ERR", e)

print("\n=== AuditLog columns ===")
ac = cols("AuditLog")
print(ac)
con.close()
