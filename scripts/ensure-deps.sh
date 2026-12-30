#!/usr/bin/env bash
# ensure-deps.sh — بازیابی سریع node_modules پس از پاک‌سازی دوره‌ای پلتفرم
# الگو: کپی hardlink (cp -al) از node_modules_keep — اگر خودِ keep هم پاک شده
# بود، بازنصب با bun install (کش محلی — سریع).
set -e
cd /home/z/my-project
if [ ! -d node_modules ] || [ -z "$(ls -A node_modules 2>/dev/null | head -1)" ]; then
  if [ -d node_modules_keep ] && [ -n "$(ls -A node_modules_keep 2>/dev/null | head -1)" ]; then
    cp -al node_modules_keep node_modules
    echo "[ensure-deps] restored from hardlink keep"
  else
    bun install >/dev/null 2>&1
    rm -rf node_modules_keep
    cp -al node_modules node_modules_keep 2>/dev/null || true
    echo "[ensure-deps] fresh bun install + keep rebuilt"
  fi
fi
