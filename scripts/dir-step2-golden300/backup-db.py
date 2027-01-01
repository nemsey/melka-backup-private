#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DIR-step2-GOLDEN300 — پشتیبان سازگار (snapshot) از DB پیش از هر نوشتنی
از backup API اسکویلایت استفاده می‌کند (هم‌زمان-امن با اپ زنده)."""
import sqlite3, os, sys, time, datetime

SRC = "/home/z/my-project/db/custom.db"
STAMP = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
DST = f"/home/z/my-project/backups/custom-before-golden300-{STAMP}.db"

os.makedirs(os.path.dirname(DST), exist_ok=True)
t0 = time.time()
src = sqlite3.connect(f"file:{SRC}?mode=ro", uri=True)
dst = sqlite3.connect(DST)
with dst:
    src.backup(dst)
src.close(); dst.close()
size = os.path.getsize(DST)
print(f"✓ پشتیبان: {DST} ({size/1024/1024:.1f} MB · {time.time()-t0:.1f}s)")
# صحت: شمارش چند جدول
chk = sqlite3.connect(DST)
for tb in ("PropertyRecord", "RequestRecord", "TransactionRecord", "ExpertRecord"):
    n = chk.execute(f"SELECT COUNT(*) FROM {tb}").fetchone()[0]
    print(f"  {tb}: {n:,}")
chk.close()
