#!/bin/bash
# DIR-GOLDEN-DISCOVERIES-2026-12-26 — بیلد+دیپلوی مقاوم در برابر پاک‌کنندهٔ node_modules
# الگوی run-resilient: بازیابی وابستگی‌ها + بیلد + snapshot در یک زنجیرهٔ retry
set -u
cd /home/z/my-project
LOG=/tmp/resilient-deploy.log
say() { echo "[rdep $(date '+%F %T')] $*" | tee -a "$LOG"; }

for i in $(seq 1 6); do
  say "── تلاش $i ──"
  # ۱) بازیابی وابستگی‌ها اگر پاک شده
  if [ ! -f node_modules/next/package.json ] || [ ! -f node_modules/@prisma/client/package.json ]; then
    say "node_modules ناقص — نصب تازه از قفل‌فایل…"
    rm -rf node_modules
    bun install --frozen-lockfile >> "$LOG" 2>&1 || { say "نصب شکست خورد"; sleep 20; continue; }
  fi
  [ -d node_modules/.prisma/client ] || bunx prisma generate >> "$LOG" 2>&1 || true
  # ۲) بیلد تازه (پاک‌سازی پسماند نیمه‌کاره)
  rm -rf .next
  mkdir -p upload/.runtime && touch upload/.runtime/BUILD_RUNNING
  say "بیلد آغاز…"
  if bun run build >> "$LOG" 2>&1; then
    rm -f upload/.runtime/BUILD_RUNNING
    if [ -f .next/BUILD_ID ] && [ -f .next/standalone/server.js ]; then
      say "بیلد موفق: $(cat .next/BUILD_ID)"
      # ۳) snapshot → درخت زندهٔ پایدار (socket-master خودش Blue/Green می‌کند)
      bash scripts/pn054/asset-vault.sh snapshot >> "$LOG" 2>&1 || bash scripts/pn054/asset-vault.sh --snapshot >> "$LOG" 2>&1 || say "خطای snapshot — دستی بررسی شود"
      say "پایان موفق — درفت‌چکر socket-master تا ~۴۰ث سواپ می‌کند"
      exit 0
    fi
    say "بیلد پایان یافت ولی خروجی ناقص است"
  else
    say "بیلد شکست خورد (پاک‌کنندهٔ وسط بیلد؟) — تلاش بعدی"
  fi
  rm -f upload/.runtime/BUILD_RUNNING
  sleep 25
done
say "شکست پس از ۶ تلاش"
exit 1
