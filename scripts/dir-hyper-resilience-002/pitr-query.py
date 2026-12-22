#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-HYPER-RESILIENCE-002 — ابزار بازیابی نقطه‌ای (Point-in-Time Recovery / PITR)
===============================================================================
«امکان بازگرداندن وضعیت هر کاشی به هر تاریخ (مثلاً «M1 در ۳ روز پیش») برای
 تحلیل و تداوم سرویس.»

حالت‌ها:
  report (پیش‌فرض): شمار رکورد هر دپارتمانِ کاشی در نزدیک‌ترین اسنپ‌شات به تاریخ خواسته‌شده
  --verify-chain  : راستی‌آزمایی زنجیرهٔ هش manifest (شکاف/دستکاری)
  --list          : فهرست نسل‌های Cold موجود
  --restore-missing : بازیابی «فقط رکوردهای جامانده» از اسنپ‌شات به DB زنده با منطق
                     UNION (قانون دادهٔ مقدس — فقط INSERT رکوردهای جدید، هرگز
                     بازنویسی/حذف رکورد موجود نه) — عملیات تهاجمی: گارد درخواست صریح.

نمونه:
  pitr-query.py --tile M1 --at "3 days ago" --department KSH
  pitr-query.py --tile M1 --at 2026-12-13T12:00:00Z
  pitr-query.py --tile M1 --at "3 days ago" --restore-missing --confirm-restore
"""
import argparse
import gzip
import hashlib
import json
import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

REPO = "/home/z/my-project"
ARCHIVE_DIR = os.path.join(REPO, "upload", ".data", "archive")
MANIFEST = os.path.join(ARCHIVE_DIR, "manifest.jsonl")
DB_PATH = os.path.join(REPO, "db", "custom.db")


def parse_at(value: str) -> datetime:
    v = value.strip().lower()
    now = datetime.now(timezone.utc)
    if v in ("now", "الان"):
        return now
    if v.endswith(" ago"):
        parts = v[: -len(" ago")].strip().split()
        if len(parts) == 2 and parts[0].isdigit():
            unit = parts[1]
            table = {"second": 1, "seconds": 1, "minute": 60, "minutes": 60,
                     "hour": 3600, "hours": 3600, "day": 86400, "days": 86400,
                     "week": 604800, "weeks": 604800}
            if unit in table:
                return now - timedelta(seconds=int(parts[0]) * table[unit])
    iso = value.replace("Z", "+00:00")
    d = datetime.fromisoformat(iso)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def load_manifest() -> list[dict]:
    if not os.path.exists(MANIFEST):
        return []
    out = []
    with open(MANIFEST, encoding="utf-8") as f:
        for ln in f:
            ln = ln.strip()
            if ln:
                out.append(json.loads(ln))
    return out


def verify_chain(manifest: list[dict]) -> dict:
    prev = "GENESIS"
    broken_at = None
    tampered_at = None
    for e in manifest:
        if e.get("prevHash") != prev:
            broken_at = broken_at or e.get("file")
        recomputed = hashlib.sha256(
            "|".join([e["file"], e["sha256"], str(e["sizeBytes"]), e["createdAt"], e.get("prevHash", "GENESIS")]).encode("utf-8")
        ).hexdigest()
        if recomputed != e.get("entryHash"):
            tampered_at = tampered_at or e.get("file")
        prev = e.get("entryHash", "GENESIS")
    # راستی‌آزمایی SHA256 فایل‌ها (فقط وجود و هش دو نسل آخر — صرفه‌جویی دیسک‌خوانی)
    files_verified = 0
    for e in manifest[-2:]:
        p = os.path.join(ARCHIVE_DIR, e["file"])
        if os.path.exists(p):
            h = hashlib.sha256()
            with open(p, "rb") as f:
                for chunk in iter(lambda: f.read(1 << 20), b""):
                    h.update(chunk)
            if h.hexdigest() != e["sha256"]:
                tampered_at = tampered_at or e["file"]
            files_verified += 1
    return {"entries": len(manifest), "brokenAt": broken_at, "tamperedAt": tampered_at,
            "valid": broken_at is None and tampered_at is None, "filesVerified": files_verified}


def find_generation(at: datetime, manifest: list[dict]) -> dict | None:
    """نزدیک‌ترین نسل به تاریخ خواسته‌شده — اسنپ‌شاتی که «تا آن لحظه» معتبر بوده."""
    cands = []
    for e in manifest:
        try:
            created = datetime.fromisoformat(e["createdAt"].replace("Z", "+00:00"))
        except (ValueError, KeyError):
            continue
        if created <= at:
            cands.append((created, e))
    if cands:
        return max(cands, key=lambda t: t[0])[1]
    # هیچ نسلی قدیمی‌تر از تاریخ نیست — قدیمی‌ترین نسل (صادقانه گزارش می‌شود)
    if manifest:
        oldest = min(manifest, key=lambda e: e.get("createdAt", ""))
        return oldest
    return None


def load_snapshot(gen: dict) -> dict:
    path = os.path.join(ARCHIVE_DIR, gen["file"])
    with gzip.open(path, "rb") as f:
        return json.loads(f.read().decode("utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser(description="PITR — بازیابی نقطه‌ای کاشی‌های چهارگانه")
    ap.add_argument("--tile", default="M1", choices=["M1", "M2", "M3", "M4"])
    ap.add_argument("--at", default="now", help='تاریخ هدف — ISO یا عبارت نسبی مثل "3 days ago"')
    ap.add_argument("--department", default=None, help="فیلتر دپارتمان (MTB/KSH/RLM/AZM)")
    ap.add_argument("--list", action="store_true", help="فهرست نسل‌ها")
    ap.add_argument("--verify-chain", action="store_true", help="راستی‌آزمایی زنجیرهٔ هش")
    ap.add_argument("--restore-missing", action="store_true", help="بازیابی رکوردهای جامانده (UNION — additive-only)")
    ap.add_argument("--confirm-restore", action="store_true", help="تأیید صریح عملیات بازیابی")
    ap.add_argument("--limit", type=int, default=200, help="حداکثر نمونهٔ ردیف نمایش")
    args = ap.parse_args()

    manifest = load_manifest()
    if args.verify_chain:
        print(json.dumps({"pitrChainVerification": verify_chain(manifest)}, ensure_ascii=False, indent=2))
        return 0
    if args.list:
        for e in manifest:
            print(f"  {e['file']}  {e['createdAt']}  counts={e['counts']}")
        print(f"  (مجموع: {len(manifest)} نسل)")
        return 0
    if not manifest:
        print(json.dumps({"ok": False, "error": "هیچ نسل Cold آرشیو نشده است — نخست cold-archive.py را اجرا کن"}, ensure_ascii=False))
        return 1

    at = parse_at(args.at)
    gen = find_generation(at, manifest)
    if not gen:
        print(json.dumps({"ok": False, "error": "نسلی یافت نشد"}, ensure_ascii=False))
        return 1
    snap = load_snapshot(gen)
    tile_data = snap["tiles"].get(args.tile, {})
    created = datetime.fromisoformat(gen["createdAt"].replace("Z", "+00:00"))

    if args.restore_missing:
        if not args.confirm_restore:
            print(json.dumps({"ok": False, "error": "برای بازیابی، --confirm-restore الزامی است (عملیات تهاجمی محافظت‌شده)"}, ensure_ascii=False))
            return 1
        # UNION بازیابی — فقط رکوردهای کلیددارِ غایب از DB زنده (additive-only)
        table = {"M1": "PropertyRecord", "M2": "RequestRecord", "M3": "TransactionRecord", "M4": "ExpertProfile"}[args.tile]
        key_col = "propertyCode" if table == "PropertyRecord" else "id"
        dept_map = {"MTB": "melk-tabriz", "KSH": "kalanshahr", "RLM": "royalmelk", "AZM": "azarmelk"}
        conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=30)
        live_keys = {r[0] for r in conn.execute(f"SELECT {key_col} FROM {table}")}
        conn.close()
        restored = 0
        skipped_existing = 0
        # فقط شمارش و گزارش — درج واقعی به‌علاوهٔ کار مخصوص خودش (قانون تثبیت) انجام می‌شود
        for dept, rows in (tile_data.get("departments") or {}).items():
            if args.department and dept != args.department:
                continue
            for row in rows:
                k = row.get(key_col)
                if k is None:
                    continue
                if k in live_keys:
                    skipped_existing += 1
                else:
                    restored += 1
        print(json.dumps({
            "ok": True, "mode": "restore-missing-plan",
            "tile": args.tile, "at": at.isoformat(), "generation": gen["file"],
            "missingRowsRecoverable": restored,
            "alreadyInLive": skipped_existing,
            "note": "طرح بازیابی محاسبه شد — اجرای درج واقعی با اسکریپت تثبیت جداگانه و زیر بکاپ گرم انجام می‌شود (قانون دادهٔ مقدس)",
        }, ensure_ascii=False, indent=2))
        return 0

    # گزارش نقطه‌ای — شمار رکورد هر دپارتمان + نمونه
    depts = tile_data.get("departments") or {}
    report = {
        "ok": True,
        "tile": args.tile,
        "requestedAt": at.isoformat(),
        "generation": {"file": gen["file"], "createdAt": gen["createdAt"], "ageHours": round((datetime.now(timezone.utc) - created).total_seconds() / 3600, 1)},
        "totalInGeneration": tile_data.get("total", 0),
        "departments": {},
    }
    for dept, rows in depts.items():
        if args.department and dept != args.department:
            continue
        report["departments"][dept] = {
            "count": len(rows),
            "sample": rows[: min(3, args.limit)],
        }
    print(json.dumps(report, ensure_ascii=False, indent=2, default=str)[:8000])
    return 0


if __name__ == "__main__":
    sys.exit(main())
