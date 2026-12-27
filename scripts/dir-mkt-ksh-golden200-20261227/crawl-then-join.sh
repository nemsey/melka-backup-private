#!/usr/bin/env bash
# DIR-MKT-KSH-GOLDEN200-20261227 — دیده‌بان پایان خزش: پس از خروج فرایند خزش،
# پیوند طلایی مالک MKT و مثلث‌بندی‌ها را با تازگی دستی (manual) اجرا می‌کند.
set -u
cd /home/z/my-project
LOG=scripts/dir-mkt-ksh-golden200-20261227/crawl-then-join.log
echo "$(date '+%H:%M:%S') watcher: waiting for crawl process 4646..." >> "$LOG"
while pgrep -f "run-masterpiece.ts crawl force" >/dev/null 2>&1; do
  sleep 30
done
echo "$(date '+%H:%M:%S') watcher: crawl done — running join + triangulation" >> "$LOG"
timeout 600 bun run scripts/dir-mkt-ksh-golden200-20261227/run-masterpiece.ts join >> "$LOG" 2>&1
timeout 300 bun run scripts/dir-mkt-ksh-golden200-20261227/run-masterpiece.ts tri >> "$LOG" 2>&1
echo "$(date '+%H:%M:%S') watcher: complete" >> "$LOG"
