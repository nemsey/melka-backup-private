#!/usr/bin/env bash
# ============================================================================
# build-with-parking.sh — PN-070-د/هـ : بیلد رسمی با پارکِ فهرست‌های سنگین (v2)
# ============================================================================
# ریشه‌ها (تجربهٔ ۲۰۲۶-۱۱-۰۷ صبح):
#   ۱) ENOSPC ×۴: تراسر standalone فهرست‌های ارجاع‌شده (backups · db ·
#      upload/.data قلعه/چرخشی · upload/.survival …) را داخل .next/standalone
#      کپی و سپس build-script rm می‌کند — کپی گذرا = هم‌اندازهٔ داده.
#      درمان: پارک (mv اتمیک به .build-parking — بدون ارجاع ⇒ تراسر کپی نمی‌کند).
#   ۲) باگ v1: mv -f روی مقصدِ موجود = کپیِ آرام + تودرتو (حذف ناقص node_modules
#      و پرشدن دیسک) — v2: پیش از mv همیشه rm -rf مقصدِ پارک + بازگشت با
#      پاک‌سازی مقصد (نویسنده‌ها حین بیلد متوقف‌اند ⇒ امن).
#   ۳) OOM-kill کرنل وسط فاز generate (کپ ۳GB روی جعبهٔ ۴GB) = کشتن ناگهانی
#      = خرابی‌های زنجیره‌ای (DB صبح + node_modules دو بار) — v2: کپ حافظهٔ
#      ۲۰۴۸MB تا V8 خودش جمع کند، نه کرنل.
#   ۴) «bun install: no changes» بازنصبِ node_modulesِ نصفه‌حذف‌شده را تضمین
#      نمی‌کند — v2: خوددرمانی — اگر next غایب بود، نصب تازه.
# ============================================================================
set -uo pipefail
cd /home/z/my-project

# ─── DIR-STATIC-500-001: گارد بیلد مخرب درجا (پیش از هر اقدام) ───
# در توپولوژی فروشگاه، .next سیم‌لینک melka-store/next است و سرور زنده از
# همان درخت سرو می‌کند؛ بیلد درجا از مسیر سیم‌لینک درخت را تخریب می‌کند
# (حادثهٔ ۰۹:۴۷ ۲۰۲۶-۱۱-۲۰: همهٔ چانک‌ها ۵۰۰ → client-side exception).
# مسیر رسمی: python3 scripts/ws-build-daemon.py (بیلد در WS + جابه‌جایی اتمیک).
# REPO_ROOT از محل اسکریپت محاسبه می‌شود (نه رشتهٔ ثابت) تا وصلهٔ cd در
# ws-build-daemon.py معنای گارد را در فضای کاری بیرونی تغییر ندهد.
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ "$PWD" = "$REPO_ROOT" ] && [ -L "$PWD/.next" ] && [ "${MELKA_ALLOW_INPLACE_BUILD:-0}" != "1" ]; then
  echo "[inplace-guard] بیلد درجا ممنوع: .next سیم‌لینک فروشگاه است و سرور زنده از آن سرو می‌کند."
  echo "[inplace-guard] مسیر رسمی: python3 scripts/ws-build-daemon.py — فرار اضطراری مالک: MELKA_ALLOW_INPLACE_BUILD=1"
  exit 1
fi

export PATH="$PWD/node_modules/.bin:$PATH"
PARK=".build-parking"

# ─── خوددرمانی وابستگی‌ها: اگر next غایب است (حذف ناقص قبلی)، نصب تازه ───
# DIR-BUNHEAL-002 (۲۰۲۶-۱۲-۲۳ · درس بیلد ۰۷:۰۴): تاربال @next/swc گاهی
# خراب/ناقص دانلود می‌شود («Fail extracting tarball for @next/swc-linux-x64-gnu»)
# → fallback به WASM → «turbo.createProject is not supported by the wasm
# bindings» → شکست بیلد. پذیرش وابستگی‌ها فقط وقتی هم next و هم باینری بومی
# SWC حاضر باشند؛ حداکثر ۳ تلاش با پاکسازی کش بین تلاش‌ها.
ensure_deps() {
  local attempt=0 swc_ok next_ok
  while [ $attempt -lt 3 ]; do
    attempt=$((attempt + 1))
    next_ok=0; [ -x node_modules/.bin/next ] && next_ok=1
    swc_ok=0
    [ -e node_modules/@next/swc-linux-x64-gnu/next-swc.linux-x64-gnu.node ] && swc_ok=1
    [ "$next_ok" = 1 ] && [ "$swc_ok" = 1 ] && return 0
    echo "[parking] node_modules ناقص است (next=$next_ok swc=$swc_ok — تلاش $attempt/3) — bun install تازه (با پاکسازی کشِ احتمالاً خراب — DIR-BUNHEAL-001/002)…"
    rm -rf node_modules
    rm -rf "$HOME/.bun/install/cache"
    bun install
  done
  [ -x node_modules/.bin/next ]
}
ensure_deps

mkdir -p "$PARK"

restore_park() {
  [ -f "$PARK/manifest" ] || return 0
  while IFS=$'\t' read -r key orig; do
    [ -n "$key" ] || continue
    if [ -e "$PARK/$key" ]; then
      mkdir -p "$(dirname "$orig")"
      rm -rf "$orig"            # نویسنده‌ها متوقف‌اند — نسخهٔ جامانده/کپیِ تکراری نیست
      # PN-077-الف: اگر حذف مقصد شکست خورد (مثل FUSE «Directory not empty»)،
      # هرگز mv نکن — وگرنه منبع داخل مقصد تودرتو می‌شود (حادثهٔ rolling ساعت ۰۵:۵۵).
      if [ -e "$orig" ]; then
        echo "[parking] هشدار: مقصد حذف‌نشده — $orig (تودرتویی متوقف؛ مانده در پارک)"
        continue
      fi
      mv -f "$PARK/$key" "$orig"
    fi
  done < "$PARK/manifest"
  rm -f "$PARK/manifest"
}

park_one() { # $1 = مسیر (فایل یا پوشه) — همیشه mv=rename، هرگز کپی
  [ -e "$1" ] || return 0
  # PN-077-ب: upload روی ماونت جدا (ossfs) سوار است — mv بین‌دستگاهی = کپیِ آرام
  # که حین بیلد ۱.۷GB+ دیسک ریشه می‌بلعد (ریشهٔ ENOSPC زنجیرهٔ ۲۰۲۶-۱۱-۰۸ ۰۶:۰۹).
  # دادهٔ upload از تراسر مستثناست (next.config: ./upload/.data/** و…) — پارکش زائد است.
  local src_dev park_dev
  src_dev="$(stat -c %d "$1" 2>/dev/null || echo '?')"
  park_dev="$(stat -c %d "$PARK" 2>/dev/null || echo '??')"
  if [ "$src_dev" != "$park_dev" ]; then
    echo "[parking] ردِ بین‌دستگاهی (ماونت جدا — پارک = کپی): $1"
    return 0
  fi
  local key
  key="$(printf '%s' "$1" | sed 's|/|__|g')"
  rm -rf "$PARK/$key"          # باگ v1: مقصد موجود = کپیِ آرام — پاک و rename
  if mv -f "$1" "$PARK/$key" 2>/dev/null; then
    printf '%s\t%s\n' "$key" "$1" >> "$PARK/manifest"
  fi
}

# ─── DIR-RESURRECT-BUILD-001 (۲۰۲-۱۲-۳۰): پارک هم‌دستگاههٔ ossfs ───
# درس رستاخیز ۱۶:۴۵ ۲۰۲۶-۱۲-۳۰: تراسر Next پوشهٔ upload/.data/sacred را
# (ارجاعِ کد در src/core/runtime/jobs.ts) در بیلدِ داخل‌جا می‌بیند؛
# outputFileTracingExcludes فایل‌ها را می‌پوشاند اما «ورودیِ پوشه» را نه
# → mkdir غیربازگشتی standalone → ENOENT → مرگ بیلد داخل‌جا (رستاخیز ناکام).
# پارکِ عادی بین‌دستگاهی است (ossfs ≠ ریشه) و رد می‌شود؛ rename درون‌ماونت
# آنی است (متادیتا) — تراسر پوشه را اصلاً نمی‌بیند.
XPARKS=()
xpark() { [ -e "$1" ] || return 0; if mv -f "$1" "$1.__xpark" 2>/dev/null; then XPARKS+=("$1"); fi; }
xrestore() {
  local p f
  for p in "${XPARKS[@]:-}"; do
    [ -e "$p.__xpark" ] || continue
    if [ ! -e "$p" ]; then
      mv -f "$p.__xpark" "$p" 2>/dev/null
    else
      # مقصد در حین بیلد توسط دیمن‌ها (آینهٔ داغ و…) بازسازی شده — ادغام:
      # محتوای پارک‌شده برندهٔ تعارض نام است؛ دیمن در چرخهٔ بعد دوباره سنک می‌کند.
      ( shopt -s dotglob nullglob
        for f in "$p.__xpark"/*; do mv -f "$f" "$p/" 2>/dev/null; done )
      rmdir "$p.__xpark" 2>/dev/null || true
    fi
  done
}

restore_park   # پارکِ جاماندهٔ بیلدِ کشته‌شدهٔ قبل
xrestore       # پارکِ جاماندهٔ هم‌دستگاههٔ بیلدِ کشته‌شدهٔ قبل

# ─── فهرست پارک‌شونده‌ها (سنگین + ارجاع‌شده از تراسر + بی‌نیاز حین بیلد) ───
# هرگز پارک نمی‌شوند: db/custom.db (زنده) · download/ (سرو /deliver)
PARK_PATHS=(
  "upload/.data/rolling"
  "upload/.data/custom.db"
  "upload/.data/custom.db-wal"
  "upload/.data/custom.db-shm"
  "upload/.survival"
  "upload/.mirror"
  "upload/dataset-backups"
  "backups"
  "download"
  "upload/.data/corruption-incident-pn070"
  "upload/.data/corruption-incident-pn069"
)
for p in "${PARK_PATHS[@]}"; do park_one "$p"; done
for f in db/custom.db.broken-* ; do [ -f "$f" ] && park_one "$f"; done
# DIR-RESURRECT-BUILD-001: کل upload/.data + .survival/.mirror/dataset-backups.
# نکتهٔ حیاتی (درس بیلد ۳): تراسر محتوای upload/.data را با readdirSyncِ
# کد اسکن می‌کند — پارکِ «زیرپوشه‌ها» خودشانِ همان زیرپوشه‌ها را trace
# می‌کند (rolling.__xpark). تنها پارک کاملِ دایرهٔ ریشه نادیده‌اش می‌کند
# (مسیر غایب → صفر وابستگی). فایل‌های زیر .data همگی exclude می‌شوند؛
# خودِ ورودی دایرکتوری ریشه بی‌خطر است (والد upload توسط کپی .runtime
# ساخته می‌شود). دیمن‌های همزمان (آینهٔ داغ) ممکن است .data را در حین
# بیلد بازسازی کنند — xrestore ادغام می‌کند (پایین).
xpark "upload/.data"
xpark "upload/.survival"
xpark "upload/.mirror"
xpark "upload/dataset-backups"
echo "[parking] $( [ -f "$PARK/manifest" ] && wc -l < "$PARK/manifest" || echo 0 ) مورد پارک شد · xpark: ${#XPARKS[@]} مورد"

trap 'rc=$?; restore_park; xrestore; exit $rc' EXIT

# ═══ عین توالی بیلد قبلی (کپ حافظه: ۳۰۰۰ → ۲۰۴۸ = پایان OOM-kill کرنل) ═══
mkdir -p upload/.runtime
if [ -f upload/.runtime/BUILD_RUNNING ]; then
  BT=$(cat upload/.runtime/BUILD_RUNNING 2>/dev/null || echo 0)
  AGE=$(($(date +%s) - BT))
  if [ "$AGE" -lt 1200 ]; then
    echo "[build-lock] build in progress (age=${AGE}s) - waiting"
    W=0
    while [ -f upload/.runtime/BUILD_RUNNING ] && [ "$W" -lt 1200 ]; do sleep 10; W=$((W+10)); done
  else
    echo "[build-lock] stale lock (age=${AGE}s) - broken"
  fi
fi
date +%s > upload/.runtime/BUILD_RUNNING
{
  NODE_OPTIONS=--max-old-space-size=2048 RAYON_NUM_THREADS=1 next build --experimental-build-mode compile &&
  NODE_OPTIONS=--max-old-space-size=2048 RAYON_NUM_THREADS=1 next build --experimental-build-mode generate &&
  cp -r .next/static .next/standalone/.next/ &&
  cp -r public .next/standalone/ &&
  # DIR-STATIC-404-RACE (2026-12-30): وارسی پایداری استاتیک standalone.
  # ریشه: cp -r با نوشتن دیرهنگام استاتیک مسابقه می‌داد و مبدأِ درخت زندهٔ
  # melka-live همین standalone است ⇒ هر فایلِ جا‌مانده = ۴۰۴ ابدی برای
  # مرورگر ⇒ error boundary. درمان: خوددرمانیِ پرونده‌های غایب + گاردِ
  # «هنوز ناقص؟ زنجیره بشکند (سواپ نکن — پرچم بیلد توسط فراخواننده پاک می‌شود)».
  { _miss_list="$(find .next/static -type f | sed 's|^\.next/static/||' | while IFS= read -r _f; do
      [ -n "$_f" ] && [ ! -f ".next/standalone/.next/static/$_f" ] && echo "$_f"
    done)";
    if [ -n "$_miss_list" ]; then
      echo "[parking] standalone static ناقص ($(printf '%s\n' "$_miss_list" | wc -l) فایل) — خوددرمانی…"
      while IFS= read -r _miss_f; do
        [ -n "$_miss_f" ] || continue
        mkdir -p ".next/standalone/.next/static/$(dirname "$_miss_f")"
        cp -a ".next/static/$_miss_f" ".next/standalone/.next/static/$_miss_f"
      done <<< "$_miss_list"
    fi;
    _miss_n="$(find .next/static -type f | sed 's|^\.next/static/||' | while IFS= read -r _f; do
      [ -f ".next/standalone/.next/static/$_f" ] || echo x; done | wc -l)";
    [ "$_miss_n" -eq 0 ] || { echo "[parking] standalone static پس از خوددرمانی هنوز ناقص است ($_miss_n فایل) — سواپ نمی‌شود (dir-static-404-race)"; false; }
  } &&
  (cp env.platform.json .next/standalone/ 2>/dev/null || true) &&
  rm -rf .next/standalone/backups .next/standalone/db .next/standalone/prisma/db \
        .next/standalone/download .next/standalone/skills .next/standalone/scripts \
        .next/standalone/tool-results .next/standalone/docs .next/standalone/examples \
        .next/standalone/tests .next/standalone/bun.lock .next/standalone/dev.log \
        .next/standalone/server.log .next/standalone/worklog.md \
        .next/standalone/upload/dataset-backups .next/standalone/upload/*.tar.gz \
        .next/standalone/upload/*.md .next/standalone/upload/.data \
        .next/standalone/upload/.survival .next/standalone/upload/.mirror \
        .next/standalone/intelligence-data .next/standalone/deliver-store
}
__rc=$?
rm -f upload/.runtime/BUILD_RUNNING
exit $__rc
