#!/usr/bin/env python3
"""purge_all_customers.py — سادساً شورا (۲۰۲۶-۱۲-۳۰): پاک‌سازی کامل ثبت‌های مشتریان
------------------------------------------------------------------------------------------------
دستور صریح مالک (گام سوم · سادساً): «کلیه ثبت‌های انجام‌شده در فهرست درخواست و
کاشی مشتریان حذف شود تا مالک ثبت‌های خود را آغاز کند.»

این حکمِ مالک است و با معماری «صفر DELETE در API/UI» سازگار است — آن قانون
مسیرهای برنامه را از حذف محروم می‌کند؛ پاک‌سازی کامل فقط با فرمان صریح مالک
از مسیر نگهداشت (همان اسکریپت) انجام می‌شود و گواه آن بایگانی می‌گردد:
  ۱. بکاپ کامل DB پیش از نوشتن (backup API — سازگار با WAL)
  ۲. شمارش و DELETE هر دو جدول (CustomerCaseRecord + CustomerActionRecord)
  ۳. بایگانی و خالی‌کردن «هر دو مقصد» ژورنال بقا (db/ + upload/.data/)
     — ژورنال خالی = بازپخش بعدی هیچ‌چیز برنمی‌گرداند (شروع واقعاً پاک)
  ۴. گواه JSON در download/DIR-CUSTOMERS-TILE-001/ + چاپ شمارش‌ها
"""

import json
import os
import shutil
import sqlite3
import sys
import time

REPO = "/home/z/my-project"
PROD_DB = f"{REPO}/db/custom.db"
BACKUP = f"{REPO}/backups/custom-before-council-purge-001.db"
JOURNALS = [
    f"{REPO}/db/custom.db.customer-follow-journal.jsonl",
    f"{REPO}/upload/.data/custom.db.customer-follow-journal.jsonl",
]
EVIDENCE_DIR = f"{REPO}/download/DIR-CUSTOMERS-TILE-001"


def main() -> int:
    ts = time.strftime("%Y-%m-%dT%H:%M:%S")
    if not os.path.exists(PROD_DB):
        print("REFUSE: DB تولیدی یافت نشد")
        return 2

    # ۱) بکاپ کامل پیش از نوشتن
    if not os.path.exists(BACKUP):
        free = shutil.disk_usage(REPO).free
        if free < 2 * 2**30:
            print(f"REFUSE: فضای دیسک کافی نیست ({free // 2**20}MB)")
            return 2
        print(f"[purge] بکاپ کامل پیش از نوشتن → {BACKUP} ...")
        src = sqlite3.connect(PROD_DB)
        dst = sqlite3.connect(BACKUP)
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        print(f"[purge] بکاپ شد ({os.path.getsize(BACKUP) // 2**20}MB)")
    else:
        print(f"[purge] بکاپ از قبل موجود است: {BACKUP}")

    # ۲) شمارش و حذف ردیف‌ها
    con = sqlite3.connect(PROD_DB)
    try:
        cases_before = con.execute("SELECT COUNT(*) FROM CustomerCaseRecord").fetchone()[0]
        actions_before = con.execute("SELECT COUNT(*) FROM CustomerActionRecord").fetchone()[0]
        print(f"[purge] پیش از حذف: {cases_before} پرونده · {actions_before} اقدام")
        con.execute("DELETE FROM CustomerActionRecord")
        con.execute("DELETE FROM CustomerCaseRecord")
        con.commit()
        cases_after = con.execute("SELECT COUNT(*) FROM CustomerCaseRecord").fetchone()[0]
        actions_after = con.execute("SELECT COUNT(*) FROM CustomerActionRecord").fetchone()[0]
        ok_db = con.execute("PRAGMA integrity_check(1)").fetchone()[0]
    finally:
        con.close()
    print(f"[purge] پس از حذف: {cases_after} پرونده · {actions_after} اقدام · integrity={ok_db}")
    if cases_after != 0 or actions_after != 0:
        print("ABORT: حذف کامل نبود!")
        return 1

    # ۳) بایگانی و خالی‌کردن هر دو مقصد ژورنال — شروع واقعاً پاک
    archived = []
    for j in JOURNALS:
        if os.path.exists(j) and os.path.getsize(j) > 0:
            bak = f"{j}.pre-purge-{ts}.bak"
            shutil.copy2(j, bak)
            lines = 0
            with open(j, "rb") as f:
                lines = sum(1 for _ in f)
            open(j, "w").close()  # خالی — زنجیره از نو آغاز می‌شود
            archived.append({"path": j, "archived_to": bak, "lines": lines})
            print(f"[purge] ژورنال خالی شد: {j} ({lines} خط → {bak})")
        else:
            open(j, "w").close()  # حتی اگر نبود — برای شروع صفر
            print(f"[purge] ژورنال آماده شد (خالی): {j}")

    # ۴) گواه
    evidence = {
        "directive": "سادساً شورا ۲۰۲۶-۱۲-۳۰ — پاک‌سازی کل ثبت‌های مشتریان برای شروع تازهٔ مالک",
        "at": ts,
        "backup": BACKUP,
        "backupBytes": os.path.getsize(BACKUP),
        "deleted": {"cases": cases_before, "actions": actions_before},
        "after": {"cases": cases_after, "actions": actions_after},
        "journalsArchived": archived,
        "integrityCheck": ok_db,
    }
    os.makedirs(EVIDENCE_DIR, exist_ok=True)
    with open(f"{EVIDENCE_DIR}/PURGE-EVIDENCE.json", "w") as f:
        json.dump(evidence, f, ensure_ascii=False, indent=2)
    print(f"[purge] گواه: {EVIDENCE_DIR}/PURGE-EVIDENCE.json")
    print(f"[purge] ✅ شروع پاک — مالک ثبت‌های خود را آغاز می‌کند (حذف {cases_before} پرونده + {actions_before} اقدام)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
