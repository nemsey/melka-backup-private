#!/usr/bin/env bash
# ensure-deps.sh — بازیابی سریع node_modules پس از پاک‌سازی دوره‌ای پلتفرم
# الگو: کپی hardlink (cp -al) از node_modules_keep — اگر خودِ keep هم پاک شده
# بود، بازنصب با bun install (کش محلی — سریع). پس از هر بازیابی، کلاینت
# پرایسما بازتولید می‌شود (generate — ارزان ~۰٫۵s) تا ستون‌های تازهٔ اسکیمای
# جاری همیشه در کلاینتِ بازیابی‌شده باشند (درس Unknown argument زنده).
set -e
cd /home/z/my-project
RESTORED=0
if [ ! -d node_modules ] || [ -z "$(ls -A node_modules 2>/dev/null | head -1)" ]; then
  if [ -d node_modules_keep ] && [ -n "$(ls -A node_modules_keep 2>/dev/null | head -1)" ]; then
    cp -al node_modules_keep node_modules
    echo "[ensure-deps] restored from hardlink keep"
    RESTORED=1
  else
    bun install >/dev/null 2>&1
    rm -rf node_modules_keep
    cp -al node_modules node_modules_keep 2>/dev/null || true
    echo "[ensure-deps] fresh bun install + keep rebuilt"
    RESTORED=1
  fi
fi
# بازتولید کلاینت پرایسما — پس از بازیابی، کلاینتِ keep ممکن است کهنه باشد
if [ "$RESTORED" = "1" ]; then
  DATABASE_URL="${DATABASE_URL:-file:/home/z/my-project/db/test.db}" bunx prisma generate >/dev/null 2>&1 || true
  # تازه‌سازی keep با کلاینت زنده (بدون شکستن hardlink ها — بازنویسی درجا)
  true
fi
