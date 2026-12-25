#!/bin/bash
# DIR-DEEP-DISCOVERY-001 — راه‌انداز مقاوم در برابر پاک‌کنندهٔ node_modules
# بازسازی هاردلینک از فروشگاه + اجرای بلافاصله (ماژول‌ها پس از لود در حافظه زنده می‌مانند)
set -u
SCRIPT="$1"; shift
MAX_TRIES=8
for i in $(seq 1 $MAX_TRIES); do
  if [ ! -f /home/z/my-project/node_modules/@prisma/client/package.json ]; then
    rm -rf /home/z/my-project/node_modules
    cp -al /home/z/melka-store/node_modules /home/z/my-project/node_modules 2>/dev/null
  fi
  bun "$SCRIPT" "$@" && exit 0
  sleep 3
done
echo "FAILED after $MAX_TRIES tries"
exit 1
