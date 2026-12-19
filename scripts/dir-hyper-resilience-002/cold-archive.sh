#!/usr/bin/env bash
# DIR-HYPER-RESILIENCE-002 (ارتقای ۵) — پوشش bash برای Worker (runShell)
# خروجی JSON شاهد در upload/.runtime/cold-archive-last.json نوشته می‌شود
# (الگوی vacuum-sub-last.json) و stdout/stderr به همان فایل می‌ریزد.
set -euo pipefail
WITNESS="/home/z/my-project/upload/.runtime/cold-archive-last.json"
cd /home/z/my-project
python3 scripts/dir-hyper-resilience-002/cold-archive.py "$@" > "$WITNESS" 2>>"$WITNESS" || {
  code=$?
  echo "{\"ok\": false, \"exitCode\": $code}" >> "$WITNESS"
  exit $code
}
