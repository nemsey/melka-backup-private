#!/usr/bin/env python3
"""chaos_monthly.py — ★ آزمون تخریبی ماهانهٔ موتور بقای پیگیری مشتریان (شورا · گام دوم · قانون ۷)
------------------------------------------------------------------------------------------------
دستور شورا (۲۰۲۶-۱۲-۳۰): «این آزمون به‌صورت ماهانه خودکار روی یک کپی از DB تولیدی
اجرا شود (نه روی خود DB تولیدی) — برای اطمینان از اینکه تغییرات آیندهٔ کد، مقاومت
را نشکسته باشد. این هم یک regression است.»

سناریوی کامل (عین گواه موفق ۲۰۲۶-۱۲-۲۹، اما خودکار + ماهانه + روی کپی):
  ۱. کپی امن DB تولیدی با backup API خود SQLite (همسو با WAL — نه cp خام)
  ۲. کپی هر دو مقصد ژورنال بقا به نامِ ژورنالِ همان کپی (ایزوله‌سازی محیط)
  ۳. اجرای tests/dir-customers-chaos-monthly.test.ts با DATABASE_URL=کپی:
     کاشت از درخواست‌های واقعی → ★ حذف کامل هر دو جدول → بازپخش خوددرمان →
     ایدمپوتنسی → خرابی عمدی زنجیره (پیشوند سالم)
  ۴. گزارش markdown + خط JSONL در chaos-reports/ (میراث ماهانه — الگوها کشف می‌شوند)
  ۵. پاک‌سازی کامل کپی (DB + هر دو ژورنال کپی)

امنیت: DB تولیدی فقط «خوانده» می‌شود. امتناع مطلق از نوشتن روی custom.db —
نام کپی همیشه chaos-copy-* است و تست هم سه‌لایه همین را گار می‌کند.
"""

import json
import os
import shutil
import sqlite3
import subprocess
import sys
import time

REPO = "/home/z/my-project"
PROD_DB = f"{REPO}/db/custom.db"
REPORTS_DIR = f"{REPO}/chaos-reports"
LOG_PATH = f"{REPORTS_DIR}/chaos-log.jsonl"


def log_line(obj: dict) -> None:
    """خط JSONL میراث ماهانه — هر اجرا یک شاهد."""
    os.makedirs(REPORTS_DIR, exist_ok=True)
    with open(LOG_PATH, "a") as f:
        f.write(json.dumps(obj, ensure_ascii=False) + "\n")


def refuse_if_unsafe(source: str) -> None:
    """امتناع: منبع باید DB تولیدی معتبر و موجود باشد؛ این اسکریپت هرگز روی خودش می‌نویسد؟ نه — فقط می‌خواند."""
    if not os.path.exists(source):
        print(f"REFUSE: منبع یافت نشد: {source}")
        sys.exit(2)
    if os.path.basename(source) != "custom.db":
        print("REFUSE: منبع فقط DB تولیدی custom.db است (تولیدی هرگز نوشته نمی‌شود — فقط کپی).")
        sys.exit(2)


def main() -> int:
    ts = time.strftime("%Y-%m-%d_%H-%M-%S")
    source = sys.argv[1] if len(sys.argv) > 1 else PROD_DB
    keep = "--keep" in sys.argv
    refuse_if_unsafe(source)

    chaos_base = f"chaos-copy-{ts}.db"
    chaos_db = f"{REPO}/db/{chaos_base}"
    print(f"[chaos] منبع (فقط خواندنی): {source}")
    print(f"[chaos] کپی: {chaos_db}")

    # ۱) کپی امن با backup API (همسو با WAL فعال تولیدی)
    t0 = time.time()
    src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    try:
        dst = sqlite3.connect(chaos_db)
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    # چک سلامت کپی
    chk = sqlite3.connect(chaos_db)
    try:
        ok = chk.execute("PRAGMA integrity_check(1)").fetchone()[0]
        total_req = chk.execute("SELECT COUNT(*) FROM RequestRecord").fetchone()[0]
    finally:
        chk.close()
    if ok != "ok":
        print("REFUSE: کپی سالم نیست (integrity_check)")
        os.remove(chaos_db)
        return 2
    print(f"[chaos] کپی سالم شد ({os.path.getsize(chaos_db) // 2**20}MB · {total_req} درخواست · {time.time() - t0:.0f}s)")

    # ۲) کپی هر دو مقصد ژورنال بقا به نام ژورنالِ همان کپی
    prod_journal_base = "custom.db.customer-follow-journal.jsonl"
    chaos_journal_base = f"{chaos_base}.customer-follow-journal.jsonl"
    copied_journal_lines = 0
    for src_j in (f"{REPO}/db/{prod_journal_base}", f"{REPO}/upload/.data/{prod_journal_base}"):
        if os.path.exists(src_j):
            dst_j = src_j.replace(prod_journal_base, chaos_journal_base)
            shutil.copy2(src_j, dst_j)
            with open(dst_j, "rb") as f:
                copied_journal_lines += sum(1 for _ in f)
    print(f"[chaos] ژورنال‌های بقا کپی شدند ({copied_journal_lines} خط میراث)")

    # ۳) اجرای تست تخریبی روی کپی
    env = {
        **os.environ,
        "NODE_ENV": "test",
        "DATABASE_URL": f"file:{chaos_db}",
        "MELKA_CHAOS_DB": chaos_db,
        "MELK_TOKEN_KEY": "test-only-key-not-a-real-secret",
        "MELK_API_TIMEOUT_MS": "300",
        "GLM_PROBE_TIMEOUT_MS": "300",
    }
    t1 = time.time()
    r = subprocess.run(
        # DIR-CHAOS-COLD-001 (2027-01-01 · درس ریست ماهانه): محیط سرد (نصب تازهٔ deps +
        # کش سرد پس از تعویض کانتینر) بازپخش را تا ~8s کند می‌کند؛ timeout پیش‌فرض 5s بن
        # آزمون C را قطع و با D مسابقه می‌داد → FAIL کاذب.timeout صریح در خود تست‌ها +
        # گارد ارکستراتور — دفاع دو لایه.
        ["bun", "test", "--timeout", "30000", "tests/dir-customers-chaos-monthly.test.ts"],
        cwd=REPO, env=env, capture_output=True, text=True, timeout=900,
    )
    duration = int(time.time() - t1)
    passed = r.returncode == 0
    print(r.stdout[-4000:])
    if r.stderr.strip():
        print("[stderr]", r.stderr[-1500:])

    # ۴) گزارش ماهانه
    os.makedirs(REPORTS_DIR, exist_ok=True)
    report = {
        "run": ts, "result": "PASS" if passed else "FAIL", "duration_s": duration,
        "source_db": source, "chaos_db": chaos_base,
        "prod_requests": total_req, "copied_journal_lines": copied_journal_lines,
        "scenario": "seed-from-real-requests → wipe-both-tables → replay(idempotent) → forged-chain-prefix",
    }
    log_line(report)
    md = f"""# آزمون تخریبی ماهانهٔ موتور بقای پیگیری مشتریان — {ts}

- **نتیجه:** {'سبز — مقاومت در برابر ریست سالم است' if passed else '❌ شکست — قانون ۷: ریشه‌یابی و ترمیم فوری الزامی است'}
- **منبع (فقط خواندنی):** `{source}` ({os.path.getsize(source) // 2**20}MB · {total_req:,} درخواست)
- **کپی آزمون:** `db/{chaos_base}` + دو ژورنال کپی ({copied_journal_lines} خط میراث)
- **سناریو:** کاشت از درخواست‌های واقعی → ★ حذف کامل هر دو جدول → بازپخش خوددرمان (همان شناسه‌ها) → ایدمپوتنسی → زنجیرهٔ جعلی (فقط پیشوند سالم)
- **مدت:** {duration} ثانیه

## خروجی خام bun test
```
{r.stdout[-3000:]}
```
"""
    with open(f"{REPORTS_DIR}/{ts}-report.md", "w") as f:
        f.write(md)

    # ۵) پاک‌سازی کامل کپی — هیچ ردی روی DB/ژورنال تولیدی نمی‌ماند (تولیدی دست‌نخورده بود و هست)
    if not keep:
        for p in (chaos_db, f"{chaos_db}-wal", f"{chaos_db}-shm",
                  f"{REPO}/db/{chaos_journal_base}", f"{REPO}/upload/.data/{chaos_journal_base}"):
            try:
                os.remove(p)
            except OSError:
                pass
        print("[chaos] کپی و ژورنال‌های کپی پاک شدند — DB تولیدی دست‌نخورده ماند")
    else:
        print(f"[chaos] --keep: کپی نگه داشته شد ({chaos_db})")

    print(f"[chaos] RESULT={'PASS' if passed else 'FAIL'} · گزارش: {REPORTS_DIR}/{ts}-report.md")
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
