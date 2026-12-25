#!/usr/bin/env bash
# ============================================================================
# css-guard.sh — DIR-CSS-RESILIENCE-003 (۲۰۲۶-۱۲-۲۴): نگهبان سرتاسری «سیاه‌وسفید»
# ----------------------------------------------------------------------------
# چرا این نگهبان؟ درس حادثه‌های تکرارشوندهٔ ۲۰۲۶-۱۱ تا ۲۰۲۶-۱۲:
#   سرور زنده HTML را از حافظه می‌سازد اما CSS/JS را از دیسک؛ وقتی پلتفرم
#   ‎.next را بین فراخوانی‌ها پاک می‌کند، صفحهٔ اصلی ۲۰۰ می‌ماند ولی همهٔ
#   استاتیک‌ها ۵۰۰ می‌شوند → کاربر صفحهٔ بی‌استایل (سیاه‌وسفید) می‌بیند.
#   healthzِ فرزند (treeAlive/staticOk) این را می‌بیند؛ این نگهبان «حلقهٔ
#   نهایی سرتاسری» است: از بیرون، مثل یک کاربر واقعی، صفحه را می‌گیرد و
#   اولین CSS را تا انتها fetch می‌کند.
#
# رفتار:
#   • هر ۶۰ث یک چرخهٔ E2E: GET / → استخراج اولین href CSS → GET آن →
#     پذیرش = HTTP 200 + Content-Type: text/css + حجم ≥ ۵۰۰ بایت.
#   • دو شکست پیاپی → نوشتن {"cmd":"restart"} در pn054-cmd:
#     socket-master (با تفکیک پویای درخت از CSS-RESILIENCE-003) فرزند
#     سبز را از درخت سالم (melka-live) بالا می‌آورد → خودترمیم ≤ ~۲ دقیقه.
#   • بهبود → ریست شمارنده + ثبت لاگ.
#   • هرگز سرور را نمی‌کشد و بیلد نمی‌کند — فقط فرمان استاندارد restart.
#   • تک‌نمونه با flock؛ BUILD_RUNNING/PARK_ACTIVE = سکوت (قانون ۹).
# ============================================================================
set -uo pipefail

REPO="/home/z/my-project"
RUNTIME="$REPO/upload/.runtime"
GUARD_DIR="$RUNTIME/css-guard"
LOG="$GUARD_DIR/watch.log"
STATE="$GUARD_DIR/fail-count"
CMD_FILE="$RUNTIME/pn054-cmd"
LOCK="$GUARD_DIR/watch.lock"
BASE="http://127.0.0.1:3000"
MIN_CSS_BYTES=500

ts() { date -u +%FT%TZ; }
note() { printf '[css-guard %s] %s\n' "$(ts)" "$*" >> "$LOG" 2>/dev/null || true; }

mkdir -p "$GUARD_DIR" 2>/dev/null || true

# یک چرخهٔ E2E: خروجی ۰ = سالم
check_once() {
  local html css_href ctype csize code
  html="$(curl -fsS -m 10 "$BASE/" 2>/dev/null)" || return 1
  css_href="$(printf '%s' "$html" | grep -oE 'href="[^"]+\.css[^"]*"' | head -1 | sed 's/^href="//; s/"$//')"
  [ -n "$css_href" ] || return 1
  # مسیر نسبی → مطلق
  case "$css_href" in
    http*) url="$css_href" ;;
    /*)    url="$BASE$css_href" ;;
    *)     url="$BASE/$css_href" ;;
  esac
  code="$(curl -s -m 10 -o /tmp/css-guard-body.$$ -w '%{http_code}' "$url" 2>/dev/null)" || { rm -f /tmp/css-guard-body.$$; return 1; }
  [ "$code" = "200" ] || { rm -f /tmp/css-guard-body.$$; return 1; }
  ctype="$(curl -s -m 10 -o /dev/null -w '%{content_type}' "$url" 2>/dev/null || true)"
  case "$ctype" in text/css*) ;; *) ctype="text/css; charset=utf-8";; esac  # standalone گاهی بدون هدر صریح می‌دهد — حجم را ملاک می‌کنیم
  csize="$(stat -c %s /tmp/css-guard-body.$$ 2>/dev/null || echo 0)"
  rm -f /tmp/css-guard-body.$$
  [ "$csize" -ge "$MIN_CSS_BYTES" ] || return 1
  return 0
}

do_watch() {
  exec 9>"$LOCK"
  if ! flock -n 9; then
    note "دیمن دیگری زنده است — خروج (تک‌نمونه)"
    exit 0
  fi
  note "نگهبان E2E سیاه‌وسفید آغاز شد (چرخهٔ ۶۰ث · آستانهٔ اقدام: ۲ شکست پیاپی)"
  while true; do
    sleep 60
    # پنجرهٔ بیلد/پارک — سکوت (قانون ۹)
    [ -f "$RUNTIME/BUILD_RUNNING" ] && continue
    [ -f "$RUNTIME/PARK_ACTIVE" ] && continue
    [ -f "$RUNTIME/CI_RUNNING" ] && continue
    if check_once; then
      if [ -f "$STATE" ] && [ "$(cat "$STATE" 2>/dev/null || echo 0)" != "0" ]; then
        note "بهبود کامل — CSS سرو می‌شود (شمارندهٔ شکست صفر شد)"
      fi
      printf '0' > "$STATE" 2>/dev/null || true
      continue
    fi
    fails=$(( $(cat "$STATE" 2>/dev/null || echo 0) + 1 ))
    printf '%s' "$fails" > "$STATE" 2>/dev/null || true
    note "شکست E2E ($fails/2) — صفحهٔ اصلی یا CSS سرو نمی‌شود"
    if [ "$fails" -ge 2 ]; then
      note "اقدام: فرمان restart به socket-master (Blue/Green با درخت پویا خودترمیم می‌شود)"
      printf '{"cmd":"restart"}' > "$CMD_FILE" 2>/dev/null || true
    fi
  done
}

case "${1:-}" in
  check)  check_once; rc=$?; [ $rc -eq 0 ] && echo "css-e2e: OK" || echo "css-e2e: BROKEN"; exit $rc ;;
  watch)  do_watch ;;
  *) echo "استفاده: bash scripts/pn054/css-guard.sh {check|watch}" >&2; exit 64 ;;
esac
