#!/usr/bin/env bash
# run-resilient.sh — بازسازی سریع node_modules با هاردلینک فروشگاه + اجرای اسکریپت
# (الگوی مقاوم مستند: عامل پلتفرمی node_modules پروژه را می‌پاکد؛ فروشگاه melka-store پایدار است)
set -uo pipefail
cd /home/z/my-project

if [ ! -d node_modules ] || [ ! -d node_modules/@prisma/client ] || [ ! -d node_modules/.prisma ]; then
  echo "[run-resilient] rebuilding node_modules via hardlink store..." >&2
  rm -rf node_modules
  cp -al /home/z/melka-store/node_modules node_modules 2>/dev/null || cp -a /home/z/melka-store/node_modules node_modules
  # اطمینان از prisma client
  if [ ! -d node_modules/.prisma ]; then
    ./node_modules/.bin/prisma generate >/dev/null 2>&1 || bunx prisma generate >/dev/null 2>&1
  fi
fi

exec bun --smol run "$@"
