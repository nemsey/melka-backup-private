#!/usr/bin/env bash
# ============================================================================
# asset-vault.sh — DIR-CSS-RESILIENCE-002 · DIR-ASSET-VAULT-001 (۲۰۲۶-۱۲-۲۴)
# ----------------------------------------------------------------------------
# ریشهٔ «سیاه و سفید + به‌هم‌ریختگی نوشتار و تصاویر» برای همیشه:
#   پلتفرمِ این سندباکس، بین فراخوانی‌های ابزار، مسیرهای ephemeral پروژه
#   (‎.next و node_modules — هر دو gitignored) را پاک می‌کند؛ سرورِ زنده از
#   حافظه HTML می‌سازد اما فایل‌های استاتیک (CSS/JS/فونت/تصویر) از دیسک
#   سرو می‌شوند → ‎/_next/static/* پاسخ ۵۰۰/۴۰۴ می‌دهد → صفحهٔ بی‌استایل
#   (سیاه‌وسفید) با نوشتار و تصاویر به‌هم‌ریخته. (شاهد زندهٔ ۲۰۲۶-۱۲-۲۳
#   ۲۱:۴۶: chunk CSS با HTTP 500)
#
# درمان سه‌لایه (لایهٔ پوسته — قانون تثبیت PN-056: صفر تغییر اپ):
#   ۱) درخت زندهٔ پایدار: کپی کامل ‎.next/standalone → ‎/home/z/melka-live
#      (بیرون از پروژه — پایدار). socket-master از قبل (DIR-CUST-LIST-002)
#      همین مسیر را برای اسپاون ترجیح می‌دهد؛ اکنون کسی که آن را «می‌سازد»
#      و «تازه نگه می‌دارد» وجود دارد.
#   ۲) خزانهٔ بیمه روی مانت پایدار: tar از melka-live در
#      upload/.runtime/asset-vault/ (اگر کل /home/z پاک شود).
#   ۳) دیمن watch: هر ۱۰ ثانیه — بیلد تازه فرود آمد؟ (BUILD_ID تغییر کرد)
#      → snapshot؛ درخت زنده غایب؟ → restore از خزانه.
#      در هر دو حالت بدون ری‌استارت سرور، استاتیک‌ها سالم می‌مانند (Next
#      استاتیک را per-request از دیسک می‌خواند).
#
# حالت‌ها:
#   snapshot — ساخت/تازه‌سازی melka-live + خزانهٔ tar (ایدمپوتنت)
#   check    — خروجی ۰ = سالم · ۲ = درخت زنده غایب
#   restore  — بازیابی melka-live از خزانهٔ tar (فقط وقتی غایب است)
#   watch    — دیمن ۱۰ثانیه‌ای (snapshot/restore خودکار + ضربان لاگ)
# ============================================================================
set -uo pipefail

REPO="/home/z/my-project"
LIVE="/home/z/melka-live"
SRC_STANDALONE="$REPO/.next/standalone"
SRC_BID="$REPO/.next/BUILD_ID"
VAULT="$REPO/upload/.runtime/asset-vault"
VAULT_TAR="$VAULT/melka-live.tar.gz"
VAULT_TAR_PREV="$VAULT/melka-live.prev.tar.gz"
VAULT_DELIVER="$VAULT/deliver-store"  # بیمهٔ APK/QR (مسیر قانون فایل نسخهٔ ۳)
LOG="$VAULT/watch.log"
BUILD_FLAG="$REPO/upload/.runtime/BUILD_RUNNING"

ts() { date -u +%FT%TZ; }
note() { printf '[asset-vault %s] %s\n' "$(ts)" "$*" | tee -a "$LOG" 2>/dev/null || true; }

mkdir -p "$VAULT" 2>/dev/null || true

# بیلد رسمی در جریان است؟ (پنجرهٔ سواپ — مداخله ممنوع)
build_running() { [ -f "$BUILD_FLAG" ]; }
# پارک اتمی/CI فعال است؟ (قانون ۹ — rebuild قفل)
parked() { [ -f "$REPO/upload/.runtime/PARK_ACTIVE" ] || [ -f "$REPO/upload/.runtime/CI_RUNNING" ]; }

read_bid() { # $1 = مسیر BUILD_ID
  [ -f "$1" ] && tr -d ' \n\r' < "$1" 2>/dev/null || true
}

# ─── snapshot: درخت زنده + خزانهٔ tar ───
# DIR-STATIC-404-RACE (۲۰۲۶-۱۲-۳۰): مهر کامل بودن + پرچم همگام‌سازی.
# ریشهٔ حادثهٔ «یک خطای غیرمنتظره رخ داد» ساعت ۰۵:۲۷: سرور (spawn 05:18:41)
# میانِ rsync (05:16→05:21:55) از درختِ نیمه‌همگام بالا آمد؛ Next در بوت
# فهرست استاتیک را یک‌بار در حافظه می‌سازد (router-utils/filesystem.js:
# recursiveReadDir در nextStaticFolderItems) ⇒ دو چانکِ روی دیسک موجود،
# از دید سرور ۴۰۴ ⇒ dynamic import جزیره شکست ⇒ error boundary.
# درمان: (۱) پرچم SYNC_RUNNING پیش از rsync — socket-master درختِ علامت‌خورده
# را اسپاون نمی‌کند؛ (۲) وارسی شمار پروندهٔ استاتیک پس از rsync — مهر
# ‎.melka-live-complete فقط با پایداری کامل نوشته می‌شود (bid|count).
SYNC_FLAG="$LIVE/.melka-sync-running"
STAMP="$LIVE/.melka-live-complete"

sync_flag_set()   { printf '%s\n' "$(date +%s)" > "$SYNC_FLAG" 2>/dev/null || true; }
sync_flag_clear() { rm -f "$SYNC_FLAG" 2>/dev/null || true; }
sync_flag_fresh() { # پرچمِ تازه = همگام‌سازی واقعاً در جریان است
  [ -f "$SYNC_FLAG" ] || return 1
  local age=$(( $(date +%s) - $(cat "$SYNC_FLAG" 2>/dev/null || echo 0) ))
  [ "$age" -lt 900 ]
}

count_static_files() { # شمار پرونده‌های استاتیکِ درخت $1
  ( cd "$1" 2>/dev/null && find .next/static -type f 2>/dev/null | wc -l ) || echo 0
}

write_readiness_stamp() { # $1=bid $2=شمار انتظار
  local live_n; live_n="$(count_static_files "$LIVE")"
  if [ "$2" -gt 0 ] && [ "$live_n" = "$2" ]; then
    printf '%s|%s\n' "$1" "$live_n" > "$STAMP" 2>/dev/null || true
    note "مهر کامل بودن نوشته شد: static=$live_n (buildId=$1)"
    return 0
  fi
  rm -f "$STAMP" 2>/dev/null || true
  note "وارسی کامل بودن ناموفق: src=$2 live=$live_n — مهر نوشته نشد"
  return 1
}

do_snapshot() {
  if ! [ -f "$SRC_STANDALONE/server.js" ] || ! [ -f "$SRC_BID" ]; then
    note "snapshot رد شد — بیلد پروژه کامل نیست (server.js/BUILD_ID غایب)"
    return 1
  fi
  local bid git_sha
  bid="$(read_bid "$SRC_BID")"
  git_sha="$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo '?')"
  mkdir -p "$LIVE"
  sync_flag_set
  if ! rsync -a --delete --exclude='.melka-sync-running' "$SRC_STANDALONE/" "$LIVE/" 2>>"$LOG"; then
    note "خطای rsync در snapshot"
    sync_flag_clear
    return 1
  fi
  # DIR-STATIC-404-RACE: وارسی کامل بودن — یک تلاش دوم خوددرمان
  local expect_n live_n
  expect_n="$(count_static_files "$SRC_STANDALONE")"
  live_n="$(count_static_files "$LIVE")"
  if [ "$live_n" != "$expect_n" ]; then
    note "snapshot ناقص بود (src=$expect_n live=$live_n) — تلاش دوم rsync (خوددرمانی)"
    rsync -a --delete --exclude='.melka-sync-running' "$SRC_STANDALONE/" "$LIVE/" 2>>"$LOG" || true
    live_n="$(count_static_files "$LIVE")"
  fi
  printf '{"buildId":"%s","gitSha":"%s","snappedAt":"%s"}\n' "$bid" "$git_sha" "$(ts)" > "$LIVE/asset-vault-manifest.json"
  sync_flag_clear
  write_readiness_stamp "$bid" "$expect_n" || true
  if [ "$live_n" != "$expect_n" ]; then
    note "snapshot ناقص ماند (src=$expect_n live=$live_n) — پرچم آمادگی صادر نشد"
    return 1
  fi
  # بیمهٔ deliver-store (APK ملکا + QR + رله — DIR-APK-MELKA-001): کپی کوچک روی مانت پایدار
  if [ -d "$REPO/deliver-store" ]; then
    mkdir -p "$VAULT_DELIVER"
    rsync -a "$REPO/deliver-store/" "$VAULT_DELIVER/" 2>>"$LOG" || true
  fi
  # خزانهٔ بیمه (فقط وقتی BUILD_ID عوض شد — نوشتن tar روی ossfs گران است)
  local vault_bid=""
  [ -f "$VAULT/build-id.txt" ] && vault_bid="$(tr -d ' \n\r' < "$VAULT/build-id.txt")"
  if [ "$bid" != "$vault_bid" ] || [ ! -f "$VAULT_TAR" ]; then
    if [ -f "$VAULT_TAR" ]; then mv -f "$VAULT_TAR" "$VAULT_TAR_PREV" 2>/dev/null || true; fi
    if tar -I 'gzip -1' -cf "$VAULT_TAR.tmp" --exclude='melka-live/.melka-sync-running' -C /home/z melka-live 2>>"$LOG"; then
      mv -f "$VAULT_TAR.tmp" "$VAULT_TAR"
      printf '%s' "$bid" > "$VAULT/build-id.txt"
      sha256sum "$VAULT_TAR" | awk '{print $1}' > "$VAULT/melka-live.tar.gz.sha256" 2>/dev/null || true
      note "خزانهٔ بیمه تازه شد (buildId=$bid · gitSha=$git_sha)"
    else
      rm -f "$VAULT_TAR.tmp" 2>/dev/null || true
      note "هشدار: نوشتن خزانهٔ tar ناموفق (درخت زنده محلی سالم است)"
    fi
  fi
  note "snapshot کامل — melka-live @ buildId=$bid (gitSha=$git_sha)"
  return 0
}

# ─── check: سلامت درخت زنده ───
do_check() {
  if [ -f "$LIVE/server.js" ] && [ -f "$LIVE/.next/BUILD_ID" ]; then
    local stamp="(بدون مهر کامل بودن)"
    [ -f "$STAMP" ] && stamp="(مهر: $(cat "$STAMP" 2>/dev/null))"
    echo "healthy buildId=$(read_bid "$LIVE/.next/BUILD_ID") $stamp"
    return 0
  fi
  echo "live-tree-missing"
  return 2
}

# ─── restore: بازیابی از خزانهٔ tar ───
do_restore() {
  if [ -f "$LIVE/server.js" ] && [ -f "$LIVE/.next/BUILD_ID" ]; then
    note "restore رد شد — درخت زنده از قبل سالم است"
    return 0
  fi
  if [ ! -f "$VAULT_TAR" ]; then
    note "restore ناموفق — خزانهٔ tar هم غایب است (بیلد رسمی لازم: ws-build-daemon)"
    return 1
  fi
  local expect="" got=""
  [ -f "$VAULT/melka-live.tar.gz.sha256" ] && expect="$(tr -d ' \n' < "$VAULT/melka-live.tar.gz.sha256")"
  got="$(sha256sum "$VAULT_TAR" 2>/dev/null | awk '{print $1}')"
  if [ -n "$expect" ] && [ "$expect" != "$got" ]; then
    note "restore رد شد — checksum خزانه ناهمخوان (امنیت)"
    return 1
  fi
  rm -rf "$LIVE"
  if tar -I 'gzip -d' -xf "$VAULT_TAR" -C /home/z 2>>"$LOG"; then
    note "restore کامل — melka-live از خزانهٔ بیمه بازگشت (buildId=$(read_bid "$LIVE/.next/BUILD_ID"))"
    return 0
  fi
  note "restore ناموفق — خطای استخراج tar"
  return 1
}

# ─── watch: دیمن خودترمیم (تک‌نمونه با flock — مسابقهٔ اسپاون را رد می‌کند) ───
do_watch() {
  mkdir -p "$VAULT" 2>/dev/null || true
  exec 9>"$VAULT/watch.lock"
  if ! flock -n 9; then
    echo "[asset-vault $(ts)] دیمن watch دیگری زنده است — خروج (تک‌نمونه)" >> "$LOG" 2>/dev/null || true
    exit 0
  fi
  note "دیمن watch آغاز شد (چرخهٔ ۱۰ ثانیه · تک‌نمونهٔ قفل‌دار)"
  local beat=0
  while true; do
    sleep 10
    beat=$((beat + 10))
    if build_running || parked; then
      continue # پنجرهٔ بیلد/پارک — سکوت (قانون ۹)
    fi
    local proj_bid live_bid
    proj_bid="$(read_bid "$SRC_BID")"
    live_bid="$(read_bid "$LIVE/.next/BUILD_ID")"
    if [ -n "$proj_bid" ] && [ -f "$SRC_STANDALONE/server.js" ] && [ "$proj_bid" != "$live_bid" ]; then
      # بیلد تازه فرود آمده — درخت زنده همگام شود
      do_snapshot
    elif [ -z "$live_bid" ] || [ ! -f "$LIVE/server.js" ]; then
      # درخت زنده پاک شده — بازیابی از خزانه
      do_restore
    fi
    # بیمهٔ deliver-store — APK ملکا هرگز گم نشود (DIR-APK-MELKA-001)
    if [ ! -f "$REPO/deliver-store/melka-app.apk" ] && [ -f "$VAULT_DELIVER/melka-app.apk" ]; then
      mkdir -p "$REPO/deliver-store"
      cp -a "$VAULT_DELIVER/." "$REPO/deliver-store/" 2>>"$LOG" || true
      note "deliver-store بازیابی شد از خزانهٔ بیمه (APK/QR)"
    fi
    # ضربان هر ~۱۰ دقیقه (اکتشافپذیری در لاگ)
    if [ $((beat % 600)) -eq 0 ]; then
      note "ضربان: $(do_check 2>/dev/null || echo unhealthy)"
    fi
  done
}

case "${1:-}" in
  snapshot) do_snapshot ;;
  check) do_check ;;
  restore) do_restore ;;
  watch) do_watch ;;
  *)
    echo "استفاده: bash scripts/pn054/asset-vault.sh {snapshot|check|restore|watch}" >&2
    echo "  snapshot — کپی .next/standalone → /home/z/melka-live + خزانهٔ tar" >&2
    echo "  check    — سلامت درخت زنده (خروجی ۰/۲)" >&2
    echo "  restore  — بازیابی melka-live از خزانه" >&2
    echo "  watch    — دیمن خودترمیم ۱۰ثانیه‌ای" >&2
    exit 64
    ;;
esac
