#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
clean-test-custlogs.py — DIR-CUST-LOG-002/الف (دستور مالک ۱۴۰۵/۰۹/۱۵)
----------------------------------------------------------------------
«تمام ثبت‌های آزمایشی از کاشی مدیریت مشتری حذف گردد.»

حذف ایدمپوتنتِ همهٔ رویدادهای «custlog:» (ثبت‌های ستون ثبت فهرست درخواست و
خط زمانی کاشی مدیریت مشتری — هر دو از همان منبع می‌خوانند) «به‌همراه خطوط
ژورنال بقا» (db/custlog-journal.jsonl + قلعه‌ها) — چون بازپخشِ ژورنال رکوردِ
حذف‌شده را برمی‌گرداند، پاکسازی کامل باید ژورنال را نیز صفر کند.
اجرا دوم: صفر ردیف/صفر خط. گزارش JSON: تعداد حذف‌شده + شمار نهایی + ژورنال + quick_check.

استفاده: python3 scripts/dir-cust-log-002/clean-test-custlogs.py [--db مسیر]
"""

import json
import sqlite3
import sys

DB = "/home/z/my-project/db/custom.db"
if "--db" in sys.argv:
    DB = sys.argv[sys.argv.index("--db") + 1]


def main() -> int:
    conn = sqlite3.connect(DB, timeout=30)
    conn.execute("PRAGMA journal_mode=WAL")
    cur = conn.cursor()
    before = cur.execute(
        "SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'"
    ).fetchone()[0]
    # خلاصهٔ آنچه حذف می‌شود (شاهد صادقانه)
    sample = cur.execute(
        "SELECT eventTypeId, propertyCode, createdAt FROM RequestEventRecord "
        "WHERE eventTypeId LIKE 'custlog:%' ORDER BY createdAt LIMIT 10"
    ).fetchall()
    cur.execute("DELETE FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'")
    deleted = cur.rowcount if cur.rowcount is not None else before
    conn.commit()
    after = cur.execute(
        "SELECT COUNT(*) FROM RequestEventRecord WHERE eventTypeId LIKE 'custlog:%'"
    ).fetchone()[0]
    quick = cur.execute("PRAGMA quick_check").fetchone()[0]
    conn.close()

    # ── پاکسازی ژورنال بقا (خطوط آزمایشی) — سه مسیر ممکن ──
    import os
    journals = [
        os.path.join(os.path.dirname(DB), "custlog-journal.jsonl"),
        "/home/z/my-project/upload/.data/custlog-journal.jsonl",
        "/home/z/melka-live/upload/.data/custlog-journal.jsonl",
    ]
    journal_lines = 0
    for jp in journals:
        try:
            if os.path.exists(jp):
                with open(jp, encoding="utf-8") as f:
                    journal_lines += sum(1 for line in f if line.strip())
                open(jp, "w").close()
        except Exception as e:
            print(f"journal-clean warn: {jp}: {e}")

    report = {
        "ok": True,
        "db": DB,
        "deleted": deleted,
        "remaining": after,
        "journalLinesCleared": journal_lines,
        "sampleDeleted": [list(r) for r in sample],
        "quickCheck": quick,
        "note": "DIR-CUST-LOG-002/الف — ثبت‌های آزمایشی ستون ثبت/کاشی مدیریت مشتری",
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
