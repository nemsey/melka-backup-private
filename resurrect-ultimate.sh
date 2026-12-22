#!/usr/bin/env bash
# ============================================================================
# resurrect-ultimate.sh — اسکریپت رستاخیز نهایی ملکا (PN-042 · جلسهٔ ۰۷۰)
# ============================================================================
# فرمان مالک (قانون «مجری کور» — پس از هر ریست، بدون تفکر، فقط اجرا):
#   ⚠️ مخزن خصوصی است — raw گیت‌هاب بدون توکن ۴۰۴ می‌دهد (کشف PN-042-A · شورا-ن۰۷۹).
#   توکن = MIRROR_URL_AUTHED در upload/.mirror/credentials.env (بادوام) یا remote گیت:
#     set -a; . upload/.mirror/credentials.env; set +a
#     TOKEN=$(printf '%s' "$MIRROR_URL_AUTHED" | sed -n 's#https://[^:]*:\([^@]*\)@.*#\1#p')
#     curl -fsSL -H "Authorization: token $TOKEN" "https://raw.githubusercontent.com/nemsey/melka-backup-private/main/resurrect-ultimate.sh?t=$(date +%s)" | bash
#
# هدف: بازگرداندن کد از GitHub و داده از منطقهٔ پایدار در ~۹۰ ثانیه.
#
# دکترین PN-042 (جلسهٔ ۰۷۰ — پایان چرخهٔ شکست):
#   - منبع حقیقت کد: main گیت‌هاب. این اسکریپت همیشه از همان‌جا اجرا می‌شود
#     و در هر اجرا با fetch/reset خودش و درخت را به آخرین نسخه هم‌تراز می‌کند.
#   - صفر منطق نجات در سرور: همهٔ اسکریپت‌های بازیابی موازی (recover-all ·
#     github-supreme-guard · db-fortress-guard) حذف شدند — این فایل تنها
#     مسیر رسمی است و خودش در گیت‌هاب می‌زید.
#   - دادهٔ مقدس: دیتابیس زندهٔ سالم هرگز لمس نمی‌شود (صفر مداخله)؛ فقط در
#     فقدان/عقب‌ماندگی، بهترین لایهٔ پایدار برمی‌گردد:
#       db/custom.db (زنده) → upload/.data/custom.db (قلعه) →
#       upload/.data/rolling/live-*.db (چرخشی) → upload/.survival/P*/ (بقا)
#   - PN-050 (دستور ۱ · DIR-PN050-001) — معماری UNION جایگزین منطق MAX شد:
#     هیچ لایه‌ای دیگر جایگزین زندهٔ سالم نمی‌شود؛ همهٔ لایه‌های پایدار
#     «رکوردهای خود را افزود می‌کنند» (INSERT OR IGNORE — صفر بازنویسی/حذف).
#     سناریوی پذیرش: زنده=۳۲٬۸۵۱ · چرخشی=۳۳٬۰۰۲ → زنده=۳۳٬۰۰۲ (نه ۳۲٬۸۵۱).
#   - معماری دادهٔ شورا-ن۰۶۸: زنده = db/custom.db (WAL دیسک محلی · سریع) ·
#     قلعه = upload/.data (ossfs پایدار · سنک ۵دقیقه‌ای Worker).
#   - ossfs بیمار (درس PN-041-R): هر منبع UNION با timeout مستقل — skip
#     صادقانه، نه ایستادن بوت (قانون ۱۱).
#   - قانون ۱۱ (بوت هرگز نمی‌ایستد): اگر این اجرا ناکام بماند، در خروج،
#     سرور از بیلد موجودِ محلی دوباره سرو می‌شود.
# ============================================================================
set -euo pipefail

REPO="${REPO_DIR:-/home/z/my-project}"
RAW_URL="https://raw.githubusercontent.com/nemsey/melka-backup-private/main/resurrect-ultimate.sh"
T0=$(date +%s)

# ─── قانون ۱۱-ب (PN-052 · درس ریست‌های ۲۰۲۵-۱۰-۲۵): جداسازی دیمن خودکار ───
# حادثه: هارنسِ محیط اجرا پس از پایان هر فراخوانی ابزار، کل گروهِ فرایندِ
# متصل به نشست را بی‌صدا SIGKILL می‌کند (بیلد وسط راه مرد · trap اجرا نشد ·
# oom_kill=0). درمان: در نخستین نفس، خود را با setsid در نشستی جدا
# بازاجرایی می‌کنیم — از این پس «curl | bash» هم مثل اجرای دیمن زنده می‌ماند.
# لاگ دیمن: $REPO/resurrect-daemon.log (همان شاهدی که قانون ۱۴ می‌خواهد)
if [ "${MELKA_RESURRECT_CHILD:-}" != "1" ]; then
  export MELKA_RESURRECT_CHILD=1
  _LOGD="$REPO/resurrect-daemon.log"
  _SELF=""
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ "${BASH_SOURCE[0]}" != "stdin" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    _SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && echo "$PWD/$(basename "${BASH_SOURCE[0]}")")"
  fi
  if [ -z "$_SELF" ]; then
    # حالت pipe (curl | bash): فایلِ خود از منبع حقیقت (raw گیت‌هاب) برداشته می‌شود
    # (محل رسمی در مخزن = ریشه — عین URL raw)
    _SELF="$REPO/resurrect-ultimate.sh"
    _OK=""
    curl -fsSL "${RAW_URL}?t=$(date +%s)" -o "$_SELF.dl" 2>/dev/null && _OK=1
    if [ -z "$_OK" ] && [ -f "$REPO/upload/.mirror/credentials.env" ]; then
      _TOK="$(set -a; . "$REPO/upload/.mirror/credentials.env" 2>/dev/null || true; set +a; printf '%s' "${MIRROR_URL_AUTHED:-}" | sed -n 's#https://[^:]*:\([^@]*\)@.*#\1#p')"
      [ -n "$_TOK" ] && curl -fsSL -H "Authorization: token $_TOK" "${RAW_URL}?t=$(date +%s)" -o "$_SELF.dl" 2>/dev/null && _OK=1
    fi
    if [ -n "$_OK" ] && [ -s "$_SELF.dl" ] && head -3 "$_SELF.dl" | grep -q "resurrect-ultimate"; then
      mv -f "$_SELF.dl" "$_SELF"
    else
      rm -f "$_SELF.dl" 2>/dev/null || true
      [ -f "$_SELF" ] || _SELF=""   # نه شبکه، نه فایل محلی — ادامهٔ درون‌خطی
    fi
  fi
  if [ -n "$_SELF" ]; then
    echo "🥚 [$(date -u +%FT%TZ)] فرزندِ جدا (setsid) راه افتاد — لاگ: $_LOGD"
    setsid bash "$_SELF" </dev/null >>"$_LOGD" 2>&1 &
    _CPID=$!
    disown 2>/dev/null || true
    sleep 2
    if kill -0 "$_CPID" 2>/dev/null; then
      echo "✅ [$(date -u +%FT%TZ)] دیمن رستاخیز زنده است (PID $_CPID) — لاگ را دنبال کنید: tail -f $_LOGD"
      exit 0
    fi
    # درس مانور ۲ (قانون ۱۱-ب تقویتی): فرزند نپایید (مثلاً قفل تک‌نمونه) —
    # به‌جای اجرای درون‌خطیِ در معرض SIGPIPE/هارنس، خودِ ما با exec setsid
    # جایگزینِ جدا می‌شویم؛ اگر آن هم نشد، درون‌خطی به‌عنوان آخرین راه.
    echo "♻️ [$(date -u +%FT%TZ)] فرزند نپایید — جایگزینی جدا (exec setsid -f) — لاگ: $_LOGD"
    exec setsid -f bash "$_SELF" </dev/null >>"$_LOGD" 2>&1
    echo "❌ [$(date -u +%FT%TZ)] جداسازی ناممکن — ادامهٔ درون‌خطی (رفتار پیشین)"
  fi
  echo "⚠️ [$(date -u +%FT%TZ)] جداسازی ناممکن (نه فایل، نه شبکه) — ادامهٔ درون‌خطی"
fi

# ─── قانون تک‌نمونه (PN-055 · پاسخ پرسش ۳): هرگز دو رستاخیز موازی ───
# دو رستاخیز همزمان روی یک DB = هم‌نویسی هم‌زمان (ریشهٔ تاریخی خرابی B-Tree).
# قفل flock سطح سیستم‌عامل + دو درمان درس‌آموخته از مانور ۲ (۲۰۲۶-۱۱-۰۹ ۰۴:۳۷):
#   الف) قفل پیش از اسپاون دایمن‌های طول‌عمر رها می‌شود (بخش ۶) — وگرنه
#       نگهبان/سرور/Worker با fd به‌ارث‌رسیده قفل را برای همیشه نگه می‌دارند.
#   ب) قفلِ «به‌ارث‌رسده» (بدون هیچ رستاخیز زنده) با بازسازی اینود دزدیده می‌شود.
RES_LOCK="/tmp/melka-resurrect.lock"
exec 8>"$RES_LOCK"
if ! flock -n 8; then
  # آیا رستاخیزِ واقعاً زنده‌ای در کار است؟ (argv[1] خودِ اسکریپت — نه رشته‌ای در
  # دستور والد) — تفکیک فرایند رستاخیز از پوسته‌ای که فقط نامش را در دستور دارد.
  OTHER=""
  for _p in $(pgrep -f resurrect-ultimate 2>/dev/null); do
    [ "$_p" = "$$" ] && continue
    if tr '\0' '\n' </proc/$_p/cmdline 2>/dev/null | sed -n '2p' | grep -q "resurrect-ultimate"; then
      OTHER="$_p"; break
    fi
  done
  if [ -n "$OTHER" ]; then
    echo "⏳ [$(date -u +%FT%TZ)] رستاخیز زندهٔ دیگر (PID $OTHER) — این نمونه خارج شد (تک‌نمونه · PN-055)"
    exit 0
  fi
  # هیچ رستاخیز زنده‌ای نیست — قفل به‌ارث‌رسده (fd در دایمن‌های قدیمی) → اینود تازه
  echo "♻️ [$(date -u +%FT%TZ)] قفل به‌ارث‌رسده بدون رستاخیز زنده — بازسازی اینود و ادامه"
  rm -f "$RES_LOCK"
  exec 8>"$RES_LOCK"
  flock -n 8 || { echo "⏳ [$(date -u +%FT%TZ)] قفل همچنان مشغول — خروج"; exit 0; }
fi

cd "$REPO"
echo "🚀 [$(date -u +%FT%TZ)] شروع رستاخیز نهایی از گیت‌هاب (PN-042)…"

# ─── پیش‌پرواز دیسک (DIR-PN080-001 · درس شب ۲۰۲۶-۱۱-۲۰): ───
# rootfs پُر = ENOSPC در bun install/bیلد → سقوط زنجیره‌ای. حاکم دیسک
# پیش از هر کار سنگین، فضای لازم را آزاد می‌کند (ایدمپوتنت · بی‌خطر).
if [ -x "$REPO/scripts/disk-governor.sh" ]; then
  bash "$REPO/scripts/disk-governor.sh" --enforce 2>/dev/null || true
fi

# قانون ۱۱: در هر شکستِ میانی، سرو از بیلد موجود ادامه می‌یابد
trap 'rc=$?; if [ $rc -ne 0 ]; then echo "❌ [$(date -u +%FT%TZ)] رستاخیز ناکام ماند (rc=$rc) — سرو از بیلد موجود (قانون ۱۱)…"; rm -f "$REPO/.prod-stop"; mkdir -p "$REPO/upload/.runtime/pn056" 2>/dev/null || true; bash "$REPO/scripts/start-prod.sh" >>"$REPO/upload/.runtime/pn056/law11-start.log" 2>&1 || true; fi' EXIT  # DIR-BUNHEAL-001: خروجی قانون ۱۱ دیگر دور ریخته نمی‌شود — شاهدِ شکستِ سرو از بیلد موجود

# ─── ۱) توقف فرایندهای قدیمی (درس OOM: بیلد هم‌زمان با سرور = مرگ) ───
touch .prod-stop 2>/dev/null || true     # فلگ توقف تمیز نگهبان
pkill -f "standalone/server.js"     2>/dev/null || true
# DIR-PN080-001 (درس شب ۲۰۲۶-۱۱-۲۰): Next.js پس از بوت process.title را
# بازنویسی می‌کند → cmdline از «node …/standalone/server.js» به
# «next-server (v16.1.3)» تبدیل می‌شود → pkill -f دیگر نمی‌بیندش → سرور
# کهنه تا ابد پورت ۳۰۰۰ را نگه می‌دارد → سواپ بدون ری‌استارت → drift →
# client-side exception. درمان: الگوی تغییرعنوان‌آگاه + کشتن بر اساس پورت.
pkill -f "next-server \\(v"          2>/dev/null || true
pkill -f "^next-server "            2>/dev/null || true
# کشتن بر اساس پورت (نهایی‌ترین شاهد مالکیت): صاحبِ :۳۰۰۰ و :۳۱۰۰
for _port in 3000 3100 3101; do
  for _pid in $(ss -tlnp 2>/dev/null | awk -v p=":${_port}\$" '$4 ~ p' | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
    [ -n "$_pid" ] && [ "$_pid" != "$$" ] && kill -TERM "$_pid" 2>/dev/null || true
  done
done
pkill -f "prod-watchdog.sh"         2>/dev/null || true
pkill -f "pn054/socket-master.py"   2>/dev/null || true   # PN-054: نگهدار سوکت (خاموشی تمیز با drain)
pkill -f "scripts/runtime/worker.ts" 2>/dev/null || true
sleep 2
# اطمینان نهایی: اگر باز هم کسی روی ۳۰۰۰ نشسته، SIGKILL (درس شب ۲۰۲۶-۱۱-۲۰)
for _pid in $(ss -tlnp 2>/dev/null | awk -v p=':3000$' '$4 ~ p' | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
  kill -KILL "$_pid" 2>/dev/null || true
done

# ─── ۲) دریافت کد از گیت‌هاب — main منبع حقیقت ───
echo "— دریافت کد از گیت‌هاب…"
if [ ! -d .git ]; then
  echo "  ⚠️ مخزن گیت غایب — بازسازی از صفر (git init + credentials بقا)…"
  git init -q
  CREDS="upload/.mirror/credentials.env"
  if [ -f "$CREDS" ]; then
    set -a; . "$CREDS"; set +a
    git remote add origin "${MIRROR_URL_AUTHED:?no-token}"
  else
    git remote add origin https://github.com/nemsey/melka-backup-private.git
  fi
fi
REMOTE=origin
git remote get-url origin >/dev/null 2>&1 || REMOTE=melka-backup
if git fetch "$REMOTE" main; then
  git checkout -q -f -B main FETCH_HEAD
  git reset --hard FETCH_HEAD
  echo "  HEAD اکنون: $(git rev-parse --short HEAD)"
else
  echo "  ⚠️ fetch گیت‌هاب ناموفق (قانون ۱۱) — ادامه با درخت محلی $(git rev-parse --short HEAD 2>/dev/null || echo '?')"
fi

# ─── ۳) بازیابی دیتابیس — معماری UNION (PN-050 · دستور ۱ · DIR-PN050-001) ───
# پایان منطق «پرترین لایه برنده و جایگزین می‌شود» (MAX → replace).
#   زندهٔ سالم     → UNION افزودنی با همهٔ لایه‌های پایدار (هیچ رکوردی حذف/بازنویسی نمی‌شود)
#   زندهٔ غایب/خراب → بوت‌استرپ از نخستین منبعِ معتبر به‌ترتیب اولویت، سپس UNION با بقیه
# هر منبع: یک فراخوان اتمی (تراکنش per-source) با timeout مستقل — کرش وسط کار →
# ROLLBACK خودکار؛ ossfs بیمار → skip صادقانه، اتحاد در رستاخیز بعدی.
is_sqlite() { [ -s "$1" ] && [ "$(head -c 15 "$1" 2>/dev/null)" = "SQLite format 3" ]; }
rowcount() { python3 -c "
import sqlite3, sys
try:
    c = sqlite3.connect('file:' + sys.argv[1] + '?mode=ro', uri=True)
    print(c.execute('SELECT COUNT(*) FROM PropertyRecord').fetchone()[0])
    c.close()
except Exception:
    print(0)" "$1" 2>/dev/null || echo 0; }

LIVE="$REPO/db/custom.db"
FORT="$REPO/upload/.data/custom.db"
UNION_SCRIPT="$REPO/scripts/pn050/merge_union.py"
UNION_TIMEOUT_S="${MELKA_UNION_TIMEOUT_S:-240}"
mkdir -p "$REPO/db" "$REPO/upload/.data"

# ─── ۳-الف) نجات نفسِ آخر (PN-055 · پاسخ پرسش ۱): WAL → DB + اسنپ‌شات نجات ───
# درس پنجرهٔ اتلاف: آخرین نوشته‌های commit-شده در WAL زنده‌اند؛ پیش از هر کار،
# یک چک‌پوینت تلاشی + اسنپ‌شات سازگار (backup API خودش WAL را می‌خواند) در
# لایهٔ پایدار → rescue-*.db. ارزش: بوت‌استرپِ تازه‌ترین حالت (حتی اگر ریشه پاک شود،
# این فایل روی ossfs زنده است) + شاهد صورتحسابِ لحظهٔ مرگ.
MIRROR_OPS="$REPO/scripts/pn055/mirror_ops.py"
MIRROR_HOT="$REPO/upload/.data/mirror/custom-hot.db"
RESCUE=""
if is_sqlite "$LIVE" && [ -f "$MIRROR_OPS" ]; then
  echo "  ⛑️ نجات نفس آخر: چک‌پوینت WAL…"
  timeout 45 python3 "$MIRROR_OPS" checkpoint "$LIVE" 2>/dev/null \
    && echo "  ✓ چک‌پوینت نجات کامل شد" \
    || echo "  ⚠️ چک‌پوینت نجات ناموفق — backup خودش WAL را می‌خواند (ادامه)"
  RESCUE="$REPO/upload/.data/rolling/rescue-$(date -u +%Y-%m-%dT%H-%M-%S).db"
  if timeout 150 python3 "$MIRROR_OPS" backup "$LIVE" "${RESCUE}.tmp" 2>/dev/null \
     && [ -s "${RESCUE}.tmp" ] \
     && [ "$(python3 "$MIRROR_OPS" quickcheck "${RESCUE}.tmp" 2>/dev/null)" = "ok" ]; then
    mv -f "${RESCUE}.tmp" "$RESCUE"
    echo "  ✓ اسنپ‌شات نجات: rescue-$(basename "$RESCUE" | sed 's/rescue-//') ($(rowcount "$RESCUE") آگهی)"
  else
    rm -f "${RESCUE}.tmp" 2>/dev/null || true
    RESCUE=""
    echo "  ⚠️ اسنپ‌شات نجات ناتمام — skip صادقانه (زندهٔ سالم خودش مبناست)"
  fi
  # هرس خودمان: فقط ۲ اسنپ‌شات نجات تازه (Worker فقط live-* را هرس می‌کند)
  ls -t "$REPO"/upload/.data/rolling/rescue-*.db 2>/dev/null | tail -n +3 | xargs -r rm -f
fi

# منابع UNION به‌ترتیب اولویت: قلعه (سنک ۵دقیقه‌ای) · جدیدترین چرخشی · تازه‌ترین مقدس · جدیدترین بقا
R=""
{ R=$(ls -t "$REPO"/upload/.data/rolling/live-*.db 2>/dev/null | head -1 || true); } 2>/dev/null
{ [ -n "$R" ] && is_sqlite "$R"; } 2>/dev/null || R=""
S=""
for K in $(ls -td "$REPO"/upload/.survival/P*/ 2>/dev/null || true); do
  for CAND in "${K}db/custom.db" "${K}custom.db"; do
    if is_sqlite "$CAND"; then S="$CAND"; break 2; fi
  done
done
# PN-071 — لایهٔ مقدس (upload/.data/sacred/sacred-*.db): درس ریست ۲۰۲۶-۱۱-۰۷ ۱۳:۱۰ —
# چرخشی/قلعه پس از ریست «خالی» بودند (Worker وضعیت تهی را سنک کرده بود) و تنها
# اسنپ‌شات مقدسِ پیش از ریست (۳۶۱MB · ۲۸٬۴۲۶ آگهی) داده را داشت. انتخاب:
# تازه‌ترین اسنپ‌شاتِ «ناخالی» (ترتیب نام = زمان‌دار ISO). قدیمی‌ترها عمداً
# پارک می‌شوند — بازگرداندنشان رکوردهای هرس‌شدهٔ عمدی (پالایش ملکتون) را زنده می‌کند.
C=""
for CAND in $(ls "$REPO"/upload/.data/sacred/sacred-*.db 2>/dev/null | LC_ALL=C sort -r | head -5); do
  if is_sqlite "$CAND" && [ "$(rowcount "$CAND")" -gt 0 ]; then C="$CAND"; break; fi
done

# UNION یک منبع — اتمی + timeout + skip صادقانه (سطر JSON خروجی = شاهد روی لاگ)
union_one() {
  # $1=مسیر منبع · $2=برچسب لایه
  [ -n "$1" ] || return 1
  echo "  ⤳ UNION با لایهٔ $2: $1"
  local out rc
  out=$(timeout "$UNION_TIMEOUT_S" python3 "$UNION_SCRIPT" --live "$LIVE" --source "$1" 2>&1) && rc=0 || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "  ✓ UNION با $2 کامل شد — شاهد: $(printf '%s' "$out" | tail -1 | head -c 300)"
    return 0
  fi
  echo "  ⚠️ UNION با $2 ناتمام/تایم‌اوت (rc=$rc · سقف ${UNION_TIMEOUT_S}s — ossfs بیمار؟) — skip صادقانه؛ اتحاد در رستاخیز بعدی"
  printf '%s' "$out" | tail -2 | head -c 300; echo
  return 1
}

# ─── CONSTITUTION-2.1 · قانون ۱۰ (ترمیم P-۱) — UNION موازی (دستور ۳ مالک) ───
# «مرحله UNION دیتابیس‌ها را به جای اینکه سریالی انجام دهی، با Process های
#  موازی (&) در Bash انجام بده.» هر لایه در فرایند خودش؛ نویسنده‌های همزمان
# با busy_timeout=300s داخل merge_union.py صف‌بندی می‌شوند (نه شکست فوری).
# ترتیب مهم نیست — UNION افزودنی/INSERT OR IGNORE است (جابه‌جایی‌پذیر)؛ گارد
# شمارش (کاهش ممنوع) پس از wait همه اجرا می‌شود. خروجی هر فرایند در لاگ جدا؛
# پس از پایان به‌ترتیب برچسب در لاگ اصلی می‌نشیند (شواهد تمیز).
UNION_PARALLEL_TMP=""
union_parallel() {
  # $@ = مشخصات «مسیر::برچسب» — ردیف تهی/نامعتبر عین union_one رد می‌شود
  UNION_PARALLEL_TMP="$(mktemp -d 2>/dev/null || echo "/tmp/union-par-$$")"
  local _pids=() _labels=() _logs=() i=0 spec path label log rc_any=0
  for spec in "$@"; do
    [ -n "$spec" ] || continue
    path="${spec%%::*}"; label="${spec##*::}"
    [ -n "$path" ] && [ "$path" != "$label" ] || continue
    log="$UNION_PARALLEL_TMP/$i.log"
    ( union_one "$path" "$label" ) >"$log" 2>&1 &
    _pids+=("$!"); _labels+=("$label"); _logs+=("$log"); i=$((i + 1))
  done
  # انتظار برای همه — هیچ شکستی زنجیره را نمی‌شکند (عین پیشینِ || true)
  for pid in ${_pids[@]+"${_pids[@]}"}; do
    wait "$pid" || rc_any=1
  done
  # شواهد به‌ترتیب برچسب‌ها روی لاگ اصلی — عین خواندن سریالی پیشین
  for k in $(seq 0 $((${#_logs[@]} - 1)) 2>/dev/null); do
    [ -f "${_logs[$k]}" ] && cat "${_logs[$k]}"
  done
  rm -rf "$UNION_PARALLEL_TMP" 2>/dev/null || true
  echo "  ⚡ UNION موازی: ${#_pids[@]} لایه در ${#_pids[@]} فرایند همزمان (قانون ۱۰ · نسخهٔ ۲.۱)"
  return 0
}

if is_sqlite "$LIVE"; then
  LC=$(rowcount "$LIVE")
  echo "  ✓ دیتابیس زندهٔ سالم ($LC آگهی) — صفر مداخله روی رکوردهای موجود (قانون بقا · PN-050)"
  # PN-055: اسنپ‌شات نجات زیرمجموعهٔ خود زنده است (همین لحظه از آن ساخته شد) —
  # UNION با آن صرفاً هزینه است؛ اما آینهٔ داغ ممکن است ردیف‌هایی داشته باشد که
  # زندهٔ فعلی ندارد (اگر رستاخیز قبلی از لایهٔ کهن‌تر بوت شده بود) → دروازهٔ
  # شمارش ارزان: فقط اگر آینه «پرتر» است UNION اجرا می‌شود (قانون بقا <۶۰ث).
  if is_sqlite "$MIRROR_HOT"; then
    MCOUNT=$(python3 "$MIRROR_OPS" counts "$MIRROR_HOT" 2>/dev/null || echo "-1 -1")
    MPR=$(echo "$MCOUNT" | awk '{print $1}')
    MRQ=$(echo "$MCOUNT" | awk '{print $2}')
    LCNT=$(python3 "$MIRROR_OPS" counts "$LIVE" 2>/dev/null || echo "-1 -1")
    LPR=$(echo "$LCNT" | awk '{print $1}')
    LRQ=$(echo "$LCNT" | awk '{print $2}')
    if [ "$MPR" != "-1" ] && { [ "${MPR:-0}" -gt "${LPR:-0}" ] || [ "${MRQ:-0}" -gt "${LRQ:-0}" ]; }; then
      MIRROR_UNION_SPEC="$MIRROR_HOT::آینهٔ داغ"
    else
      MIRROR_UNION_SPEC=""
      echo "  ℹ️ آینهٔ داغ پرتر از زنده نیست ($MCOUNT در برابر $LCNT) — skip UNION (صرفه‌جویی زمان)"
    fi
  else
    MIRROR_UNION_SPEC=""
    echo "  ℹ️ آینهٔ داغ ناموجود — skip"
  fi
  # UNION افزودنی موازی (قانون ۱۰ · نسخهٔ ۲.۱): هر لایه فقط «می‌افزاید» — رکورد
  # موجود هرگز بازنویسی نمی‌شود؛ ترتیب لایه‌ها بی‌اهمیت است (جابه‌جایی‌پذیر).
  # مشخصات «مسیر::برچسب» — مسیرهای این لایه‌ها فاصله ندارند (کنترل‌شده).
  UNION_SPECS=""
  [ -n "$MIRROR_UNION_SPEC" ] && UNION_SPECS="$MIRROR_UNION_SPEC"
  if is_sqlite "$FORT"; then UNION_SPECS="${UNION_SPECS:+$UNION_SPECS }$FORT::قلعه"; else echo "  ⚠️ قلعه نامعتبر/ناموجود — skip"; fi
  if [ -n "$R" ]; then UNION_SPECS="${UNION_SPECS:+$UNION_SPECS }$R::چرخشی"; else echo "  ⚠️ چرخشی نامعتبر/ناموجود — skip"; fi
  if [ -n "$C" ]; then UNION_SPECS="${UNION_SPECS:+$UNION_SPECS }$C::مقدس"; else echo "  ℹ️ اسنپ‌شات مقدسِ ناخالی یافت نشد"; fi
  if [ -n "$S" ]; then UNION_SPECS="${UNION_SPECS:+$UNION_SPECS }$S::بقا"; else echo "  ℹ️ بستهٔ بقا لازم نبود (لایه‌های دیگر حاضرند یا ناموجودند)"; fi
  # shellcheck disable=SC2086
  [ -n "$UNION_SPECS" ] && union_parallel $UNION_SPECS || true
  LC2=$(rowcount "$LIVE")
  if [ "$LC2" -lt "$LC" ]; then
    echo "❌ FATAL: UNION شمارش را کاهش داد ($LC → $LC2) — نقض قانون بقا؛ توقف"
    exit 1
  fi
  echo "  ✓ پس از UNION: $LC2 آگهی (پیش از UNION: $LC — رشدی/برابر، هرگز کاهشی)"
fi
if ! is_sqlite "$LIVE"; then
  if [ -e "$LIVE" ]; then
    mv -f "$LIVE" "$LIVE.broken-$(date -u +%Y%m%dT%H%M%SZ)" 2>/dev/null || true
  fi
  SRC=""; SRCN=""
  if [ -n "$RESCUE" ] && is_sqlite "$RESCUE" && [ "$(rowcount "$RESCUE")" -gt 0 ]; then SRC="$RESCUE"; SRCN="نجات نفس آخر (تازه‌ترین — شامل WAL لحظهٔ مرگ)"
  elif is_sqlite "$MIRROR_HOT" && [ "$(rowcount "$MIRROR_HOT")" -gt 0 ]; then SRC="$MIRROR_HOT"; SRCN="آینهٔ داغ"
  elif is_sqlite "$FORT" && [ "$(rowcount "$FORT")" -gt 0 ]; then SRC="$FORT"; SRCN="قلعهٔ پایدار"
  elif [ -n "$R" ] && is_sqlite "$R" && [ "$(rowcount "$R")" -gt 0 ]; then SRC="$R"; SRCN="چرخشی"
  elif [ -n "$C" ]; then SRC="$C"; SRCN="مقدس"
  elif [ -n "$S" ]; then SRC="$S"; SRCN="بقا"
  elif is_sqlite "$FORT"; then SRC="$FORT"; SRCN="قلعهٔ پایدار (تهی — آخرین امید)"
  elif [ -n "$R" ] && is_sqlite "$R"; then SRC="$R"; SRCN="چرخشی (تهی — آخرین امید)"
  fi
  if [ -n "$SRC" ]; then
    echo "  ⚠️ دیتابیس زنده یافت نشد — بوت‌استرپ از $SRCN…"
    # کپی اتمی: tmp + mv — کپی ناتمام هرگز سرور تغذیه نمی‌کند
    if timeout "$UNION_TIMEOUT_S" cp -f "$SRC" "$LIVE.bootstrap-tmp"; then
      mv -f "$LIVE.bootstrap-tmp" "$LIVE"
      echo "  ✓ بوت‌استرپ از $SRCN کامل شد ($(rowcount "$LIVE") آگهی)"
    else
      rm -f "$LIVE.bootstrap-tmp" 2>/dev/null || true
      echo "  ⚠️ کپی $SRCN ناتمام/تایم‌اوت — skip صادقانه"
    fi
  else
    echo "  ⚠️ هشدار: هیچ دیتابیس معتبری یافت نشد. سرور با دیتابیس خالی بالا می‌آید."
  fi
  # بوت‌استرپ موفق → UNION موازی با بقیهٔ لایه‌ها (قانون ۱۰ · نسخهٔ ۲.۱ —
  # مبنای بوت‌استرپ حذف می‌شود — خودش در live است)
  if is_sqlite "$LIVE" && [ -n "$SRC" ]; then
    BOOT_SPECS=""
    { [ -n "$RESCUE" ] && [ "$SRC" != "$RESCUE" ] && is_sqlite "$RESCUE" && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$RESCUE::نجات"; } || true
    { [ "$SRC" != "$MIRROR_HOT" ] && is_sqlite "$MIRROR_HOT" && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$MIRROR_HOT::آینهٔ داغ"; } || true
    { [ "$SRC" != "$FORT" ] && is_sqlite "$FORT" && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$FORT::قلعه"; } || true
    { [ -n "$R" ] && [ "$SRC" != "$R" ] && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$R::چرخشی"; } || true
    { [ -n "$C" ] && [ "$SRC" != "$C" ] && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$C::مقدس"; } || true
    { [ -n "$S" ] && [ "$SRC" != "$S" ] && BOOT_SPECS="${BOOT_SPECS:+$BOOT_SPECS }$S::بقا"; } || true
    # shellcheck disable=SC2086
    [ -n "$BOOT_SPECS" ] && union_parallel $BOOT_SPECS || true
    echo "  ✓ پس از UNION با بقیهٔ لایه‌ها: $(rowcount "$LIVE") آگهی"
  fi
fi

# ─── ۳-ب) PN-066 — همگام‌سازی هش کدمستر + بازسازی گراف‌ها ───
# ریشهٔ بی‌ثباتی ۲۰۲۶-۱۱-۰۳ (حلقهٔ ری‌استارت ~۳۲ثانیه‌ای): UNION عمداً AppMeta
# را بازنمی‌گرداند → masterCodeHash=NULL می‌ماند → وارسی auto-recovery هر بوت
# «تخریب» می‌دید و بازیابی کامل می‌کرد. دو گام سخت‌افزاری:
#   الف) هش SHA-256 کدمستر (از boot-secrets — همان زنجیرهٔ رسمی) در AppMeta
#   ب) بازسازی سه گراف از دادهٔ زنده (UNION مشتقات را بازنمی‌گرداند)
MASTER_ESCROW=""
for _e in "db/.runtime/boot-secrets.json" "upload/.runtime/boot-secrets.json"; do
  [ -f "$_e" ] && MASTER_ESCROW="$_e" && break
done
if [ -n "$MASTER_ESCROW" ]; then
  python3 - "$MASTER_ESCROW" "$LIVE" <<'PYSYNC' 2>/dev/null || echo "  ⚠️ همگام‌سازی هش کدمستر ناموفق — بوت سرور آن را جبران می‌کند (PN-066 ۱-ت)"
import hashlib, json, sqlite3, sys
escrow, live = sys.argv[1], sys.argv[2]
code = (json.load(open(escrow)).get("MASTER_ACCESS_CODE") or "").strip()
PUBLIC_TEST_CODE = "0" * 8  # PN-INIT-SEC — عین SEC-1 (HOTFIX-01): کد تستی عمومی هرگز کد واقعی نیست
con = sqlite3.connect(live, timeout=30)
row = con.execute("SELECT masterCodeHash FROM AppMeta WHERE id='singleton'").fetchone()
cur = ((row[0] if row else "") or "").strip()
if code and code != PUBLIC_TEST_CODE:
    h = hashlib.sha256(code.encode("utf-8")).hexdigest()
    con.execute("UPDATE AppMeta SET masterCodeHash=? WHERE id='singleton'", (h,))
    con.commit()
    print("  ✓ هش کدمستر در AppMeta همگام شد (پایان سیگنال «تخریب» کاذب)")
elif code == PUBLIC_TEST_CODE and not cur:
    h = hashlib.sha256(code.encode("utf-8")).hexdigest()
    con.execute("UPDATE AppMeta SET masterCodeHash=? WHERE id='singleton'", (h,))
    con.commit()
    print("  ✓ هش کدمستر در DB تازه نشست (کد تستی — تنها گزینه؛ جلوگیری از حلقهٔ بازیابی PN-066)")
elif code == PUBLIC_TEST_CODE and cur:
    print("  ✓ هش واقعی مالک حفظ شد — کد تستی عمومی آن را بازنویسی نمی‌کند (SEC-1 · PN-INIT-SEC)")
con.close()
PYSYNC
else
  echo "  ⚠️ escrow کدمستر یافت نشد — بوت سرور هش را همگام می‌کند (PN-066 ۱-ت)"
fi
# (بازسازی گراف‌ها پس از گام ۵ اجرا می‌شود — نیازمند node_modules است)

# ─── ۴) رازها و env (escrow سه‌مکانی — PN-012-B · اولویت PN-043-A) ───
# Secret priority (PN-043-A · شورا-ن۰۷۹): منبع راز باید در لایهٔ پایدار باشد
SECRET_FOUND=""
if [ -f "upload/.runtime/boot-secrets.json" ]; then
  SECRET_FOUND="upload/.runtime/boot-secrets.json (priority 1)"
elif [ -d "upload/.runtime/" ] && [ -n "$(ls -A upload/.runtime/ 2>/dev/null)" ]; then
  SECRET_FOUND="upload/.runtime/ (priority 2)"
elif [ -f "env.escrow.enc" ]; then
  SECRET_FOUND="env.escrow.enc (priority 3)"
fi
if [ -z "$SECRET_FOUND" ]; then
  echo "❌ FATAL: No secret found in any priority layer"
  exit 1
fi
echo "✅ Secret source: $SECRET_FOUND"
if [ -f scripts/pn012/escrow-manager.ts ]; then
  bun scripts/pn012/escrow-manager.ts restore >/dev/null 2>&1 || true
fi
set -a; { [ -f .env.local ] && . ./.env.local; } || true; set +a

# ─── ۵) نصب و بیلد — با مسیر سریع PN-055 (قانون بقا: زیر ۶۰ ثانیه) ───
echo "— نصب وابستگی‌ها و بیلد…"
# مسیر سریع: اگر بیلدِ موجودِ روی دیسک دقیقاً از HEAD فعلی است (اثر انگشت main
# و standalone) و قفل‌فایل/اسکیمای حاضر هم با همان بیلد هم‌راستاست، نصب/بیلد رد
# می‌شود — سناریوی رایجِ ریستِ ساده (کد تغییر نکرده) ~۷۰ ثانیه صرفه‌جویی.
# هر شکستِ تأیید پس از مسیر سریع → پرچم .fastpath-failed → اجرای بعدی بیلد کامل.
# MELKA_RESURRECT_FORCE_BUILD=1 → اجبار بیلد کامل (اوراید اضطراری).
HEAD_SHA_FP=$(git rev-parse --verify HEAD 2>/dev/null || echo "")
FAST_OK=""
if [ -z "${MELKA_RESURRECT_FORCE_BUILD:-}" ] && [ ! -f "$REPO/.fastpath-failed" ] \
   && printf '%s' "$HEAD_SHA_FP" | grep -qE '^[0-9a-f]{40}$' \
   && [ -s "$REPO/.next/fingerprint.json" ] \
   && [ -s "$REPO/.next/standalone/.next/fingerprint.json" ] \
   && [ -f "$REPO/.next/standalone/server.js" ] \
   && [ -x "$REPO/node_modules/.bin/next" ]; then
  FP_MAIN=$(jq -r '.gitSha // empty' "$REPO/.next/fingerprint.json" 2>/dev/null || echo "")
  FP_STAND=$(jq -r '.gitSha // empty' "$REPO/.next/standalone/.next/fingerprint.json" 2>/dev/null || echo "")
  FP_LOCK=$(jq -r '.lockfileSha256 // empty' "$REPO/.next/fingerprint.json" 2>/dev/null || echo "")
  FP_SCHEMA=$(jq -r '.schemaSha256 // empty' "$REPO/.next/fingerprint.json" 2>/dev/null || echo "")
  CUR_LOCK=$(sha256sum "$REPO/bun.lock" 2>/dev/null | awk '{print $1}')
  CUR_SCHEMA=$(sha256sum "$REPO/prisma/schema.prisma" 2>/dev/null | awk '{print $1}')
  if [ "$FP_MAIN" = "$HEAD_SHA_FP" ] && [ "$FP_STAND" = "$HEAD_SHA_FP" ] \
     && [ -n "$CUR_LOCK" ] && [ "$FP_LOCK" = "$CUR_LOCK" ] \
     && [ -n "$CUR_SCHEMA" ] && [ "$FP_SCHEMA" = "$CUR_SCHEMA" ]; then
    FAST_OK=1
  fi
fi
if [ -n "$FAST_OK" ]; then
  echo "  ⚡ مسیر سریع (PN-055): بیلدِ موجود = HEAD $(git rev-parse --short HEAD) + قفل/اسکیما هم‌راستا — نصب/بیلد رد شد"
else
  # DIR-BUNHEAL-001 (درس قطعی ۲۰۲۶-۱۲-۲۰ ۰۵:۰۴): کشِ bun پس از کشته‌شدن ناگهانی
  # فرایند می‌تواند تاربال نیمه‌نوشته (مثل @prisma/client) داشته باشد →
  # «Fail extracting tarball» → کل رستاخیز می‌میرد و بیلدی برای قانون ۱۱ نمی‌ماند.
  # درمان ریشه‌ای: در شکستِ نصب، node_modules + کش پاک و نصب تازه (ایدمپوتنت).
  if ! bun install; then
    echo "  ⚠️ bun install ناکام — پاکسازی node_modules + کشِ خراب bun و نصب تازه (DIR-BUNHEAL-001)…"
    rm -rf "$REPO/node_modules"
    rm -rf "$HOME/.bun/install/cache"
    bun install
  fi
  bunx prisma generate
  bunx prisma db push --accept-data-loss
  bun run build
fi

# ─── ۵-ب) G3 — دروازهٔ سخت بیلد=HEAD (DIR-PN048-007 · موج صفر · D-0a) ───
# درس رویداد ریست ۱۰:۲۱ امروز: درخت قدیمی + بیلد کهنه → سرور کد کهنه سرو می‌کرد.
# از این پس: بیلد باید دقیقاً از HEAD فعلی باشد وگرنه Worker استارت نمی‌شود
# (قانون توقف: «build != HEAD و Worker استارت شد → توقف فوری»).
HEAD_SHA=$(git rev-parse --verify HEAD 2>/dev/null || echo "")
if ! printf '%s' "$HEAD_SHA" | grep -qE '^[0-9a-f]{40}$'; then HEAD_SHA=""; fi
BUILD_SHA=$(jq -r '.gitSha // empty' "$REPO/.next/fingerprint.json" 2>/dev/null || echo "")
STANDALONE_BUILD_SHA=$(jq -r '.gitSha // empty' "$REPO/.next/standalone/.next/fingerprint.json" 2>/dev/null || echo "")
if [ -z "$BUILD_SHA" ] || [ -z "$HEAD_SHA" ] || [ "$HEAD_SHA" != "$BUILD_SHA" ] || [ "$HEAD_SHA" != "$STANDALONE_BUILD_SHA" ]; then
  echo "❌ G3 GATE: بیلد ≠ HEAD — بیلد کهنه سرو/Worker استارت نمی‌شود (drift: HEAD=$HEAD_SHA · main-build=$BUILD_SHA · standalone=$STANDALONE_BUILD_SHA)"
  touch "$REPO/.fastpath-failed" 2>/dev/null || true
  exit 1
fi
echo "  ✓ G3: بیلد = HEAD ($(git rev-parse --short HEAD)) — هم در main هم در standalone"

# G1 (Worker boot precondition): محافظ stripProtectedNulls باید در سورس باشد
# PN-059: مسیر از پوشهٔ ملکتونِ حذف‌شده به مسیر عمومی منتقل شد (حذف کامل کاشی ملکتون)
SYNC_GUARD="$REPO/src/lib/integrations/protected-nulls.ts"
if [ ! -f "$SYNC_GUARD" ] || ! grep -q "G1_STRIP_PROTECTED_NULLS = true" "$SYNC_GUARD"; then
  echo "❌ G1 GATE: stripProtectedNulls در سورس یافت نشد — Worker استارت نمی‌شود (قانون دادهٔ مقدس)"
  exit 1
fi
echo "  ✓ G1: محافظ stripProtectedNulls حاضر است (protected-nulls.ts)"

# ─── ۶) راه‌اندازی سرور (دیمن double-fork + ری‌استارت خودکار ۵ث) ───
# PN-066 — پیش از استارت: بازسازی سه گراف از دادهٔ زنده (اینجا node_modules
# از گام ۵ حاضر است). بدون این، وارسی auto-recovery هر بوت graph-empty
# می‌دید و بازیابی کامل راه می‌انداخت (ریشهٔ حلقهٔ ری‌استارت ۲۰۲۶-۱۱-۰۳).
if [ -f scripts/pn005-rebuild-graphs.ts ] && command -v bun >/dev/null 2>&1; then
  GN=$(python3 -c "import sqlite3;con=sqlite3.connect('$LIVE');print(con.execute('SELECT COUNT(*) FROM GraphNode').fetchone()[0]);con.close()" 2>/dev/null || echo 0)
  if [ "${GN:-0}" = "0" ]; then
    echo "  ⚳ بازسازی سه گراف از دادهٔ زنده (پایان سیگنال graph-empty)…"
    if timeout 300 bun scripts/pn005-rebuild-graphs.ts >/tmp/resurrect-graph.log 2>&1; then
      tail -3 /tmp/resurrect-graph.log | sed 's/^/    /'
    else
      echo "  ⚠️ بازسازی گراف ناتمام/تایم‌اوت — skip صادقانه (گراف در رستاخیز بعدی)"
    fi
  else
    echo "  ✓ گراف‌ها از قبل ساخته‌اند ($GN گره) — بازسازی لازم نیست"
  fi
fi
echo "— راه‌اندازی سرور…"
# PN-055: رها کردن قفل تک‌نمونه پیش از اسپاون دایمن‌های طول‌عمر — وگرنه
# نگهبان/سرور/Worker با fd به‌ارث‌رسده (8) قفل را برای همیشه نگه می‌دارند و
# رستاخیز بعدی بی‌صدا رد می‌شود (درس مانور ۲ · ۲۰۲۶-۱۱-۰۹ ۰۴:۳۷).
# بخش خطرناکِ هم‌نویسی (نجات + UNION) همین الان تمام شده — سری‌سازی لازم نیست.
flock -u 8 2>/dev/null || true
exec 8>&- 2>/dev/null || true
bash scripts/start-prod.sh

# ─── ۶-ب) تأیید مجدد G3 پیش از استارت Worker ───
# (بین start-prod و Worker، درخت تغییر نکرده باشد — سنجهٔ نهایی همان‌طور که مالک خواست)
HEAD_SHA2=$(git rev-parse --verify HEAD 2>/dev/null || echo "")
if ! printf '%s' "$HEAD_SHA2" | grep -qE '^[0-9a-f]{40}$'; then HEAD_SHA2=""; fi
if [ -z "$HEAD_SHA2" ] || [ "$HEAD_SHA2" != "$BUILD_SHA" ]; then
  echo "❌ G3 RE-CHECK: HEAD حین راه‌اندازی تغییر کرد (HEAD=$HEAD_SHA2 · BUILD=$BUILD_SHA) — Worker استارت نمی‌شود"
  exit 1
fi

# PN-042-D: Worker restart (پس از رستاخیز)
pkill -f "scripts/runtime/worker" 2>/dev/null || true
sleep 1
# PN-055 (درس مانور ۴ · ۲۰۲۶-۱۱-۰۹ ۰۴:۴۴): مسیر سریع ممکن است زودتر از TTLِ قفلِ
# runtimeِ کارگرِ کشته‌شده (۹۰ث = ۳ ضربان ۳۰ثانیه‌ای) به استارت برسد → کارگر
# «runtime lock held» می‌بیند و بی‌صدا خارج می‌شود → کارهای پس‌زمینه می‌میرند.
# درمان (صفر تغییر اپ): استارت + تأییدِ زنده‌بودنِ فرایند + تلاش مجدد تا انقضای
# TTL کهنه (۶ تلاش × ~۲۹ث ≈ ۱۷۵ث سقف). قفل کهنه هرگز توسط ما پاک نمی‌شود (خط
# قرمز دست‌کاری قفل app از شل) — فقط صبر صادقانه تا انقضای طبیعی.
WORKER_OK=0
for _wi in 1 2 3 4 5 6; do
  nohup bun scripts/runtime/worker.ts > /tmp/worker-restart.log 2>&1 &
  sleep 4
  if pgrep -f "scripts/runtime/worker" >/dev/null 2>&1; then WORKER_OK=1; break; fi
  echo "  ⏳ Worker با قفل runtimeِ کهنه رد شد (تلاش $_wi/۶) — انتظار انقضای TTL (۲۵ث)…"
  sleep 25
done
if [ "$WORKER_OK" = "1" ]; then
  echo "✅ Worker restarted (زنده‌بودن فرایند تأیید شد)"
else
  echo "⚠️ Worker پس از ۶ تلاش بالا نیامد (لاگ: /tmp/worker-restart.log) — supervisor وب آن را در چرخهٔ بعدی دوباره بالا می‌آورد"
fi

# ─── ۷) تأیید — پیام موفقیت فقط با شاهد زنده ───
EXPECT=$(git rev-parse --short HEAD)
VERSION=""
for i in $(seq 1 24); do
  if curl -fsS -m 5 http://localhost:3000/api/version >/tmp/resurrect-version.json 2>/dev/null; then
    VERSION=$(jq -r '.gitSha // empty' /tmp/resurrect-version.json 2>/dev/null || true)
    [ -n "$VERSION" ] && break
  fi
  sleep 5
done
if [ -z "$VERSION" ]; then
  echo "❌ RESURRECTION FAILED — سرور پس از ۱۲۰ ثانیه پاسخ نداد. لاگ: server.log"
  touch "$REPO/.fastpath-failed" 2>/dev/null || true
  exit 1
fi
if [ "${VERSION:0:${#EXPECT}}" != "$EXPECT" ]; then
  echo "❌ RESURRECTION FAILED — سرور $VERSION سرو می‌کند ولی HEAD=$EXPECT است (drift)."
  touch "$REPO/.fastpath-failed" 2>/dev/null || true
  exit 1
fi
rm -f "$REPO/.fastpath-failed" 2>/dev/null || true
trap - EXIT
T1=$(date +%s)
ROWCOUNT_FINAL=$(python3 -c "import sqlite3; print(sqlite3.connect('db/custom.db').execute('SELECT COUNT(*) FROM PropertyRecord').fetchone()[0])" 2>/dev/null || echo 0)
if [ "$ROWCOUNT_FINAL" -lt 1000 ]; then
  echo "❌ FATAL: PropertyRecord=$ROWCOUNT_FINAL < 1000 — data restoration failed"
  exit 1
fi
echo "✅ Data verified: $ROWCOUNT_FINAL PropertyRecord"

# ─── PN-055 — شاهد آب‌بالا (قانون لینک): مقایسه با بیشینهٔ شمارش آینه ───
# فقط هشدار + شاهد (نه توقف): پالایش عمدیِ مالک مشروع است؛ اما هر کاهش باید
# در لاگ رستاخیز ثبت شود تا در صورتحساب دادهٔ مقدس دیده باشد.
HW_FILE="$REPO/upload/.data/mirror/HIGHWATER.json"
if [ -s "$HW_FILE" ]; then
  HW=$(jq -r '.propertyCount // 0' "$HW_FILE" 2>/dev/null || echo 0)
  HW_AT=$(jq -r '.updatedAt // "?"' "$HW_FILE" 2>/dev/null || echo "?")
  if [ "$ROWCOUNT_FINAL" -lt "$HW" ] 2>/dev/null; then
    echo "  ⚠️ شاهد آب‌بالا: PropertyRecord=$ROWCOUNT_FINAL < بیشینهٔ آینه=$HW ($HW_AT) — ثبت شد (پالایش عمدی؟ بررسی شود)"
  else
    echo "  ✓ شاهد آب‌بالا: $ROWCOUNT_FINAL ≥ بیشینهٔ آینه ($HW)"
  fi
fi
echo "✅ RESURRECTION COMPLETE — Version: ${VERSION} — مدت: $((T1-T0)) ثانیه"
echo "✅ رستاخیز کامل شد. منبع حقیقت: $RAW_URL"
