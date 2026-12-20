#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-MKT-PUBLIC-004 — نگهبان ازدواج خزش (crawl-resume-watcher)
----------------------------------------------------------------
هر ۳ دقیقه وضعیت رله را می‌آزماید؛ به‌محض برخط شدن هر دستگاه رله، دیمن خزش
را با نرخ نرم (۵ث وقفهٔ فراخواننده + خواب ۲ث سمت رله) از آخرین صفحهٔ ناتمام
ادامه می‌دهد. توقف دیمن عمدی است اگر خزش کامل شد (crawl-status.json → finished).

اجرای دیمن (خودکارسازی): nohup python3 scripts/mkt-public-004/crawl-resume-watcher.py &
"""
import json
import os
import sqlite3
import subprocess
import time

REPO = "/home/z/my-project"
STATUS = f"{REPO}/download/mkt-public-004/crawl-status.json"
LOG = f"{REPO}/download/mkt-public-004/crawl-daemon.log"
DB = f"{REPO}/db/custom.db"
CHECK_INTERVAL_S = 180
RELAY_FRESH_MS = 3 * 60 * 1000  # برخط = دیده‌شدن در ۳ دقیقهٔ اخیر


def relay_online() -> str | None:
    try:
        c = sqlite3.connect(DB)
        row = c.execute(
            "SELECT deviceId FROM RelayDevice WHERE revokedAt IS NULL AND lastSeenAt > ? ORDER BY lastSeenAt DESC LIMIT 1",
            (int(time.time() * 1000) - RELAY_FRESH_MS,),
        ).fetchone()
        c.close()
        return row[0] if row else None
    except Exception:
        return None


def crawl_done() -> bool:
    """خزش کامل = وجود صفحهٔ موفق ≥ ۲۱۳ (آخرین صفحهٔ کشفی سایت) در پرونده — نه پرچم finished (که در توقف زودهنگام هم true می‌شود)"""
    try:
        best = 0
        with open(f"{REPO}/download/mkt-public-004/crawl-progress.jsonl") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    j = json.loads(line)
                    if j.get("ok") and j.get("page", 0) > best:
                        best = j["page"]
                except Exception:
                    continue
        return best >= 213
    except Exception:
        return False


def daemon_alive() -> bool:
    return subprocess.run(["pgrep", "-f", "crawl-public-daemon.ts"], capture_output=True).stdout.strip() != b""


def launch_daemon() -> int:
    env = dict(os.environ)
    env["LIST_DELAY_MS"] = "5000"  # نرخ نرم — احترام به قانون ۱۳ پس از خفگی موقت
    with open(LOG, "a") as lf:
        p = subprocess.Popen(
            ["bun", "scripts/mkt-public-004/crawl-public-daemon.ts"],
            cwd=REPO, stdout=lf, stderr=subprocess.STDOUT, env=env,
            start_new_session=True,
        )
    return p.pid


def main() -> None:
    print(f"[watcher] {time.strftime('%H:%M:%S')} نگهبان ازدواج خزش آغاز شد")
    launched_pid = 0
    while True:
        done = crawl_done()
        online = relay_online()
        alive = daemon_alive()
        if done:
            print(f"[watcher] {time.strftime('%H:%M:%S')} خزش کامل است — خروج")
            break
        if online and not alive:
            launched_pid = launch_daemon()
            print(f"[watcher] {time.strftime('%H:%M:%S')} رله برخط ({online}) — دیمن ازدواج شد (pid={launched_pid})")
        elif not online and alive:
            # دیمن منتظر پاسخ رله است — طبیعی است؛ فقط گزارش
            pass
        time.sleep(CHECK_INTERVAL_S)


if __name__ == "__main__":
    main()
