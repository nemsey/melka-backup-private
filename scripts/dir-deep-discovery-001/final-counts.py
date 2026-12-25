#!/usr/bin/env python3
"""DIR-DEEP-DISCOVERY-001 — شمارش نهایی قبل/بعد (شاهد زنده برای گزارش نهایی)"""
import sqlite3, json

con = sqlite3.connect('/home/z/my-project/db/custom.db')
con.row_factory = sqlite3.Row

print('═══ M1 (آگهی) ═══')
for r in con.execute("""SELECT tenantId t, COUNT(*) n,
  SUM(CASE WHEN address IS NOT NULL AND address!='' THEN 1 ELSE 0 END) addr,
  SUM(CASE WHEN detailsJson LIKE '%"lat"%' THEN 1 ELSE 0 END) lat
  FROM PropertyRecord GROUP BY tenantId"""):
    print(f"  {r['t']:14s} n={r['n']:6d} addr={r['addr']:6d} lat={r['lat']:5d}")

print('═══ M2 (درخواست) ═══')
for r in con.execute("""SELECT tenantId t, COUNT(*) n,
  SUM(CASE WHEN customerName IS NOT NULL AND customerName!='' THEN 1 ELSE 0 END) nm,
  SUM(CASE WHEN customerMobile IS NOT NULL AND customerMobile!='' THEN 1 ELSE 0 END) mob
  FROM RequestRecord GROUP BY tenantId"""):
    print(f"  {r['t']:14s} n={r['n']:6d} names={r['nm']:5d} mobiles={r['mob']:5d}")

print('═══ M4 (کارشناس) ═══')
for r in con.execute('SELECT tenantId t, COUNT(*) n FROM ExpertProfile GROUP BY tenantId'):
    print(f"  {r['t']:14s} n={r['n']}")

print('═══ M3 (معامله) ═══')
for r in con.execute('SELECT tenantId t, COUNT(*) n FROM TransactionRecord GROUP BY tenantId'):
    print(f"  {r['t']:14s} n={r['n']}")

print()
print('KSH ownerships (authed) merged:', con.execute(
    "SELECT COUNT(*) FROM PropertyRecord WHERE tenantId='kalanshahr' AND detailsJson LIKE '%ownerships (authed)%'"
).fetchone()[0])

try:
    p = json.load(open('/home/z/my-project/download/DIR-DEEP-DISCOVERY-001/mkt-enrich-progress.json'))
    print('MKT enrich progress:', json.dumps(p, ensure_ascii=False))
except Exception:
    print('MKT enrich progress: (در حال نوشتن)')

try:
    p2 = json.load(open('/home/z/my-project/download/DIR-DEEP-DISCOVERY-001/MKT-discovery-report.json'))
    print('MKT crawl:', json.dumps(p2.get('publicCrawl', {}), ensure_ascii=False)[:300])
except Exception:
    print('MKT-discovery-report: (خزش هنوز در جریان — خودکار نوشته می‌شود)')
