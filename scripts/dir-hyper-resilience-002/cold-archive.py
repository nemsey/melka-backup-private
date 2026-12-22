#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-HYPER-RESILIENCE-002 — ارتقای ۵: آرشیو چندلایه و بازیابی نقطه‌ای (Cold Tier + PITR)
======================================================================================
لایه‌بندی (عین حکم):
  1. Hot  : SQLite زنده (custom.db, WAL)
  2. Warm : آینهٔ محلی (db/.mirror/custom-hot.db) + بکاپ مقدس ۱۵ دقیقه‌ای (sacred)
  3. Cold : اسنپ‌شات فشردهٔ دوره‌ای چهار کاشی (M1..M4) در upload/.data/archive
            با SHA256 + زنجیره هش (manifest.jsonl) — نگه‌داری ۷ نسل

خروجی هر نسل: cold-tiles-<ts>.json.gz — تمام ردیف‌های چهار کاشی به تفکیک دپارتمان.
زنجیره: هر ردیف manifest با prevHash رکورد قبل گره می‌خورد (قانون ۲۰ — شواهد تغییرناپذیر).
صفر حذف داده — این اسکریپت فقط «می‌سازد»؛ هرس فقط فایل‌های Cold خودش (نه sacred/نه hot).
"""
import gzip
import hashlib
import json
import os
import sqlite3
import sys
from datetime import datetime, timezone

REPO = "/home/z/my-project"
DB_PATH = os.path.join(REPO, "db", "custom.db")
ARCHIVE_DIR = os.path.join(REPO, "upload", ".data", "archive")
MANIFEST = os.path.join(ARCHIVE_DIR, "manifest.jsonl")
KEEP_GENERATIONS = 7
TILES = [
    ("M1", "PropertyRecord"),
    ("M2", "RequestRecord"),
    ("M3", "TransactionRecord"),
    ("M4", "ExpertProfile"),
]
TENANT_LABELS = {"melk-tabriz": "MTB", "kalanshahr": "KSH", "royalmelk": "RLM", "azarmelk": "AZM"}


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    os.makedirs(ARCHIVE_DIR, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%S")
    out_path = os.path.join(ARCHIVE_DIR, f"cold-tiles-{ts}.json.gz")
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=60)
    conn.row_factory = sqlite3.Row
    snapshot = {
        "format": "cold-tiles/v1",
        "directive": "DIR-HYPER-RESILIENCE-002",
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "tiles": {},
    }
    for tile, table in TILES:
        cols = [r["name"] for r in conn.execute(f"PRAGMA table_info({table})")]
        select_cols = [c for c in cols if c not in ("rawRegistryJson", "propsJson")]
        rows_by_dept = {}
        total = 0
        for row in conn.execute(f"SELECT {', '.join(select_cols)} FROM {table}"):
            d = dict(row)
            # تبدیل تاریخ‌های عددی به ISO (خوانایی PITR)
            for k, v in list(d.items()):
                if isinstance(v, (int, float)) and ("At" in k or "at" == k[-2:].lower()):
                    if v > 1e12:
                        try:
                            d[k] = datetime.fromtimestamp(v / 1000.0, timezone.utc).isoformat()
                        except (OverflowError, ValueError, OSError):
                            pass
            dept = TENANT_LABELS.get(d.get("tenantId") or "", "OTHER")
            rows_by_dept.setdefault(dept, []).append(d)
            total += 1
        snapshot["tiles"][tile] = {"table": table, "total": total, "departments": rows_by_dept}
    conn.close()

    payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(out_path, "wb", compresslevel=6) as f:
        f.write(payload)

    digest = sha256_file(out_path)
    size_mb = round(os.path.getsize(out_path) / 1e6, 1)

    # زنجیرهٔ هش manifest — append-only
    prev_hash = "GENESIS"
    if os.path.exists(MANIFEST):
        with open(MANIFEST, encoding="utf-8") as f:
            lines = [ln for ln in f.read().splitlines() if ln.strip()]
        if lines:
            try:
                prev_hash = json.loads(lines[-1]).get("entryHash", "GENESIS")
            except json.JSONDecodeError:
                prev_hash = "GENESIS"
    entry = {
        "file": os.path.basename(out_path),
        "sha256": digest,
        "sizeBytes": os.path.getsize(out_path),
        "createdAt": snapshot["createdAt"],
        "counts": {tile: snapshot["tiles"][tile]["total"] for tile, _ in TILES},
        "prevHash": prev_hash,
    }
    entry["entryHash"] = hashlib.sha256(
        "|".join([entry["file"], entry["sha256"], str(entry["sizeBytes"]), entry["createdAt"], prev_hash]).encode("utf-8")
    ).hexdigest()
    with open(MANIFEST, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # هرس — فقط نسل‌های Cold خودمان (قانون: sacred/hot دست‌نخورده)
    gens = sorted(
        [f for f in os.listdir(ARCHIVE_DIR) if f.startswith("cold-tiles-") and f.endswith(".json.gz")],
        reverse=True,
    )
    pruned = []
    for old in gens[KEEP_GENERATIONS:]:
        os.remove(os.path.join(ARCHIVE_DIR, old))
        pruned.append(old)

    print(json.dumps({
        "ok": True,
        "created": os.path.basename(out_path),
        "sizeMb": size_mb,
        "sha256": digest[:16] + "…",
        "counts": entry["counts"],
        "chainHead": entry["entryHash"][:16] + "…",
        "pruned": len(pruned),
        "generations": min(len(gens), KEEP_GENERATIONS),
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
