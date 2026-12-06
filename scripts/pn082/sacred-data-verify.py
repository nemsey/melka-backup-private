#!/usr/bin/env python3
"""PN-082 — قانون دادهٔ مقدس: تطبیق شمارش‌های پایه (قبل بهینه‌سازی) با وضعیت نهایی."""
import sqlite3, json, os

DB = "/home/z/my-project/db/custom.db"
baseline = json.load(open("/home/z/my-project/download/PN-082/baseline-counts.json"))["counts"]
conn = sqlite3.connect(DB)
cur = conn.cursor()

tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'").fetchall()]
after = {}
for t in sorted(tables):
    try:
        after[t] = cur.execute(f"SELECT COUNT(*) FROM \"{t}\"").fetchone()[0]
    except Exception as e:
        after[t] = f"ERR:{e}"

sacred = ["PropertyRecord", "RequestRecord", "ExpertRecord", "TransactionRecord", "ExpertProfile", "ContractRecord", "SpecialPropertyRecord", "ListingRecord"]
report = {"law": "1-sacred-data", "checkedAt": os.environ.get("NOW", "")}
diffs = []
for t in sacred:
    b, a = baseline.get(t), after.get(t)
    status = "IDENTICAL" if b == a else ("GROWN-NATURALLY" if isinstance(a, int) and a >= b else "REGRESSION!")
    diffs.append({"table": t, "before": b, "after": a, "status": status, "delta": (a - b) if isinstance(a, int) and isinstance(b, int) else None})
    print(f"{t}: {b} → {a}  [{status} {'+' + str(a-b) if isinstance(a,int) and isinstance(b,int) and a>b else ''}]")

# کل جدول‌ها — هیچ جدولی نباید کوچک‌تر شده باشد (غیر از پاکسازی آزمایشی custlog با بکاپ)
shrunk = []
for t in after:
    b, a = baseline.get(t), after.get(t)
    if isinstance(a, int) and isinstance(b, int) and a < b:
        shrunk.append({"table": t, "before": b, "after": a, "delta": a - b})
report["sacred"] = diffs
report["shrunkTables"] = shrunk
print("\nshrunk tables:", json.dumps(shrunk, ensure_ascii=False))

with open("/home/z/my-project/download/PN-082/sacred-data-verification.json", "w") as f:
    json.dump(report, f, indent=2, ensure_ascii=False)
conn.close()
