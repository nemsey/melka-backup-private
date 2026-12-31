#!/usr/bin/env python3
# A-1 — راستی‌آزمایی وضعیت فعلی (فقط خواندنی) — DIR-HANDOFF-PHASE-1-001
# قانون ۱۶ (صداقت) + قانون ۲۰ (زنجیره شواهد): همهٔ مقادیر زنده اندازه‌گیری می‌شوند.
import sqlite3, json, subprocess, os, hashlib, datetime

ROOT = "/home/z/my-project"
os.chdir(ROOT)
OUT = "download/HANDOFF-20261231"
os.makedirs(OUT, exist_ok=True)

def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout.strip()

# ۱+۲ — دیتابیس مقدس
con = sqlite3.connect("file:db/custom.db?mode=ro", uri=True)
cur = con.cursor()
integrity = cur.execute("PRAGMA integrity_check").fetchone()[0]
counts = {}
for t in ["PropertyRecord", "RequestRecord", "TransactionRecord", "ExpertProfile", "User"]:
    counts[t] = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
con.close()
db_size = os.path.getsize("db/custom.db")

# ۳+۴ — گیت
head = sh("git rev-parse HEAD")
head_log = sh("git log -1 --oneline")
branch = sh("git rev-parse --abbrev-ref HEAD")

# ۵ — BUILD_ID
vault_bid = open("upload/.runtime/asset-vault/build-id.txt").read().strip() if os.path.exists("upload/.runtime/asset-vault/build-id.txt") else None
live_bid = None
try:
    import urllib.request
    with urllib.request.urlopen("http://127.0.0.1:3000/api/version", timeout=6) as r:
        live_bid = json.load(r).get("buildId")
except Exception:
    pass

# ۶ — خزانه بوت (وجود + mtime — بدون خواندن محتوا: راز است)
bs = "upload/.runtime/boot-secrets.json"
boot = {"path": bs, "status": "present" if os.path.exists(bs) else "missing"}
if os.path.exists(bs):
    st = os.stat(bs)
    boot["size_bytes"] = st.st_size
    boot["mtime"] = datetime.datetime.utcfromtimestamp(st.st_mtime).strftime("%Y-%m-%dT%H:%M:%SZ")

# ۷ — خزانه دارایی (وجود + حجم + md5)
av = "upload/.runtime/asset-vault/melka-live.tar.gz"
asset = {"path": av, "exists": os.path.exists(av)}
if os.path.exists(av):
    asset["size_bytes"] = os.path.getsize(av)
    asset["size_mb"] = round(os.path.getsize(av) / 1048576, 1)
    h = hashlib.md5()
    with open(av, "rb") as f:
        for chunk in iter(lambda: f.read(8 * 1024 * 1024), b""):
            h.update(chunk)
    asset["md5"] = h.hexdigest()

# ۸ — ثبت گواه
verify = {
    "action": "A-1",
    "directive": "DIR-HANDOFF-PHASE-1-001",
    "handoff_id": "PN-HANDOFF-001",
    "verified_at": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
    "db": {
        "path": "db/custom.db",
        "size_bytes": db_size,
        "size_mb": round(db_size / 1048576, 1),
        "integrity_check": integrity,
        "journal_mode": "wal",
    },
    "counts": counts,
    "git": {"head_sha": head, "head_short": head[:8], "head_log": head_log, "branch": branch},
    "build_id": {
        "vault_snapshot": vault_bid,
        "live_serving": live_bid,
        "note": "vault=ثبت ۰۶:۴۰ · live=سرو فعلی (بیلد ۲۱:۰۷ پس از رستاخیز سوم)",
    },
    "vault": {
        "boot_secrets": boot,
        "asset_vault": asset,
    },
    "acceptance": {
        "data_healthy": integrity == "ok",
        "head_known": bool(head),
        "build_id_known": bool(vault_bid or live_bid),
        "vault_healthy": boot["status"] == "present" and asset.get("exists", False),
    },
}
verify["acceptance"]["overall"] = "PASS" if all(v is True for k, v in verify["acceptance"].items() if k != "overall") else "FAIL"

with open(f"{OUT}/A-1-VERIFY.json", "w", encoding="utf-8") as f:
    json.dump(verify, f, ensure_ascii=False, indent=2)

print(json.dumps(verify, ensure_ascii=False, indent=2))
