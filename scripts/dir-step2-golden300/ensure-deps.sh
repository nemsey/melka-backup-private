#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════
# ensure-deps.sh — DIR-step2-GOLDEN300 (درمان ریشه‌ای پاک‌شدن node_modules)
# ---------------------------------------------------------------------------
# عامل پلتفرم به‌طور مکرر node_modules را می‌پاکد (۱۱+ بار مستند در worklog).
# این نگهبان: ۱) فروشگاه hardlink می‌سازد (یک بار) ۲) در هر فراخوانی اگر
# node_modules ناقص/غایب است در <۱۰ ثانیه از فروشگاه بازمی‌سازد — بدون شبکه.
# اجرا: bash scripts/dir-step2-golden300/ensure-deps.sh [--store]
# ═══════════════════════════════════════════════════════════════════════
set -u
cd /home/z/my-project
STORE=/home/z/.melka-node-store

need_restore() {
  # ناقص = بدون @prisma/client یا با کمتر از ۴۰۰ بسته
  [ ! -d node_modules ] && return 0
  [ ! -d node_modules/@prisma/client ] && return 0
  N=$(ls node_modules 2>/dev/null | wc -l)
  [ "$N" -lt 400 ] && return 0
  return 1
}

if [ "${1:-}" = "--store" ] || [ ! -d "$STORE/node_modules" ] || [ ! -d "$STORE/node_modules/@prisma/client" ]; then
  echo "[ensure-deps] ساخت/تازه‌سازی فروشگاه hardlink ($STORE)…"
  mkdir -p "$STORE"
  rm -rf "$STORE/node_modules"
  bun install --frozen-lockfile >/dev/null 2>&1 || bun install >/dev/null 2>&1
  bunx prisma generate >/dev/null 2>&1 || npx prisma generate >/dev/null 2>&1
  rm -rf "$STORE/node_modules"
  cp -al node_modules "$STORE/node_modules" 2>/dev/null || cp -a node_modules "$STORE/node_modules"
  echo "[ensure-deps] فروشگاه آماده: $(ls "$STORE/node_modules" | wc -l) بسته"
  exit 0
fi

if need_restore; then
  echo "[ensure-deps] node_modules غایب/ناقص — بازسازی از فروشگاه…"
  rm -rf node_modules
  cp -al "$STORE/node_modules" node_modules 2>/dev/null || cp -a "$STORE/node_modules" node_modules
  N=$(ls node_modules | wc -l)
  if [ -d node_modules/@prisma/client ] && [ "$N" -ge 400 ]; then
    echo "[ensure-deps] ✓ بازسازی شد: $N بسته (سریع — بدون شبکه)"
  else
    echo "[ensure-deps] ⚠ فروشگاه ناکافی — نصب رسمی…"
    bun install --frozen-lockfile >/dev/null 2>&1
    bunx prisma generate >/dev/null 2>&1
  fi
else
  echo "[ensure-deps] ✓ node_modules سالم ($(ls node_modules | wc -l) بسته)"
fi
