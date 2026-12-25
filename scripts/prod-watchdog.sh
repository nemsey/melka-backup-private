#!/usr/bin/env bash
# نگهبان سرور production — داشبورد هوشمند ملک تبریز
# سرور standalone را روی پورت ۳۰۰۰ اجرا می‌کند و در صورت کرش، بلافاصله دوباره بالا می‌آورد.
# فاصله حداقل بین ری‌استارت‌ها: ۵ ثانیه؛ توقف فقط با کشتن این پروسه یا فایل فلگ.
#
# رازهای اجرایی (MASTER_ACCESS_CODE / MELK_TOKEN_KEY) از .env.local خوانده می‌شوند
# (gitignored) — هرگز در سورس یا این اسکریپت قرار نمی‌گیرند (SEC-1/SEC-2).
#
# ═══ PN-011 اولاً + PN-012-B: خوددرمانی رازها در لایهٔ پوسته (سه‌مکانی) ═══
# مصوبهٔ مالک پس از پنجمین بازنشانی محیط (رفع 500 برای همیشه) + ارتقای PN-012
# پس از ششمین بازنشانی (escrow یتیم — کد PN-011 از درخت گیت پاک شده بود):
#   ۱) escrow بادوام «سه‌مکانی»: db/.runtime (پایدارترین — زنده در هر ۶ بحران)
#      → upload/.runtime (زنده در همهٔ بحران‌ها) → env.escrow.enc (رمزنگاری‌شده در
#      گیت/آینه — رمزگشایی با escrow-manager برای بوت‌های دارای bun)
#   ۲) MELK_TOKEN_KEY در فقدان کامل → تولید تازه (openssl) + ثبت در هر دو escrow
#      (هزینهٔ صادقانه: نشست‌های ARM قبلی نامعتبر — یک ورود مجدد مالک)
#   ۳) MASTER_ACCESS_CODE / OWNER_PERSONNEL_CODES فقط بازیابی (تولید تصادفی ممنوع)
#   ۴) .env.local در «هر» دور حلقه» دوباره source می‌شود (پوشش بازیابی‌های میانی)
# این لایه حتی روی بیلدهای قدیمیِ فاقد گارد درونی (instrumentation) کار می‌کند.

cd /home/z/my-project
STOP_FLAG="/home/z/my-project/.prod-stop"
LOG="/home/z/my-project/server.log"

ESCROW_DB="/home/z/my-project/db/.runtime/boot-secrets.json"
ESCROW_UPLOAD="/home/z/my-project/upload/.runtime/boot-secrets.json"

# بارگذاری رازها از .env.local (در صورت نبود، خالی می‌ماند — خوددرمانی پایین جانشین می‌شود)
set -a
[ -f .env.local ] && . ./.env.local
set +a

escrow_path_for() {
  if [ -f "$ESCROW_DB" ]; then echo "$ESCROW_DB"; else echo "$ESCROW_UPLOAD"; fi
}

escrow_get() {
  python3 - "$(escrow_path_for)" "$1" <<'PYEOF' 2>/dev/null || true
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    v = d.get(sys.argv[2], "")
    print(v if isinstance(v, str) else "")
except Exception:
    pass
PYEOF
}

# خواندن از یک مسیر مشخص (برای پیمایش زنجیره)
escrow_get_from() {
  python3 - "$1" "$2" <<'PYEOF' 2>/dev/null || true
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    v = d.get(sys.argv[2], "")
    print(v if isinstance(v, str) else "")
except Exception:
    pass
PYEOF
}

# نوشتن همزمان در هر دو مکان (triple سوم = env.escrow.enc رمزنگاری‌شده توسط escrow-manager/بوت درونی)
escrow_set() {
  python3 - "$ESCROW_DB" "$ESCROW_UPLOAD" "$1" "$2" <<'PYEOF' 2>/dev/null || true
import json, os, sys
db_path, up_path, k, v = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
for p in (db_path, up_path):
    try:
        d = json.load(open(p))
    except Exception:
        d = {}
    d[k] = v
    d["_note"] = "PN-011/012 escrow (watchdog سه‌مکانی) — فقط دیسک محلی؛ gitignored؛ هرگز وارد git/بستهٔ بقا نمی‌شود."
    d["updatedAt"] = __import__("datetime").datetime.utcnow().isoformat() + "Z"
    try:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        t = p + ".tmp"
        with open(t, "w") as f:
            json.dump(d, f, indent=2, ensure_ascii=False)
        os.chmod(t, 0o600)
        os.replace(t, p)
    except Exception:
        pass
PYEOF
}

heal_secret() {
  # $1 = نام کلید · $2 = مجاز به تولید تصادفی؟ (yes/no)
  local key="$1" can_generate="$2"
  if [ -n "${!key:-}" ]; then
    escrow_set "$key" "${!key}"  # env سالم ← escrow همیشه همگام
    return 0
  fi
  # زنجیرهٔ بازیابی: db → upload
  local K
  K="$(escrow_get_from "$ESCROW_DB" "$key")"
  [ -z "$K" ] && K="$(escrow_get_from "$ESCROW_UPLOAD" "$key")"
  if [ -n "$K" ]; then
    export "$key=$K"
    echo "[watchdog] $(date '+%F %T') خوددرمانی: $key از escrow سه‌مکانی بازیابی شد" >> "$LOG"
    escrow_set "$key" "$K"  # هر دو مکان تازه شود
    return 0
  fi
  if [ "$can_generate" = "yes" ]; then
    K="$(openssl rand -hex 32)"
    escrow_set "$key" "$K"
    export "$key=$K"
    echo "[watchdog] $(date '+%F %T') خوددرمانی: $key غایب بود — کلید تازه تولید و در escrow ثبت شد (نشست‌های ARM قبلی نامعتبر)" >> "$LOG"
    return 0
  fi
  return 1
}

mkdir -p /home/z/my-project/db/.runtime /home/z/my-project/upload/.runtime
heal_secret MELK_TOKEN_KEY yes      # کلید رمزنگاری — تولید مجدد مجاز (هزینهٔ صادقانه)
heal_secret MASTER_ACCESS_CODE no   # کد مستر — هرگز تصادفی نمی‌شود
heal_secret OWNER_PERSONNEL_CODES no

echo "[watchdog] $(date '+%F %T') نگهبان سرور آغاز به کار کرد (PID $$)" >> "$LOG"

# ═══ PN-055 — آینهٔ داغ صفر-اتلاف: باب‌سیت دیمن + فرودِ تمیز ═══
# دیمن هر ۳۰ث اسنپ‌شات سازگار (backup API) می‌سازد؛ هر ~۶۰ث به منطقهٔ پایدار
# می‌رود (upload/.data/mirror/) — پنجرهٔ اتلاف در پاک‌شدن ریشه ≤ ۶۰ث، در مرگِ
# فرایندها = ۰ (WAL + نجات نفسِ آخر در رستاخیز). فرودِ تمیز: در توقفِ TERM،
# یک چرخهٔ نهایی همگام (تا ۶۰ث) — SIGKILL را پوشش نمی‌دهد (صادقانه؛ چرخهٔ
# ۳۰ثانیه‌ای پوشش‌دهندهٔ اصلی است — همان دکترینِ لایه‌ای PN-050).
ensure_hot_mirror() {
  pgrep -f "pn055/hot-mirror.sh" >/dev/null 2>&1 && return 0
  [ -f /home/z/my-project/scripts/pn055/hot-mirror.sh ] || return 0
  [ "${MELKA_MIRROR_DISABLED:-0}" = "1" ] && return 0
  mkdir -p /home/z/my-project/db/.mirror
  setsid nohup bash /home/z/my-project/scripts/pn055/hot-mirror.sh \
    </dev/null >>/home/z/my-project/db/.mirror/hot-mirror.log 2>&1 &
  echo "[hot-mirror] $(date '+%F %T') دیمن آینهٔ داغ spawn شد" >> "$LOG"
}
# ═══ DIR-CSS-RESILIENCE-002 · DIR-ASSET-VAULT-001: دیمن خزانهٔ دارایی‌ها ═══
# ریشهٔ «سیاه‌وسفید»: پلتفرم بین فراخوانی‌های ابزار ‎.next پروژه را پاک می‌کند
# و سرورِ زنده از حافظه HTML می‌سازد اما استاتیک‌ها را از دیسک سرو می‌کند →
# ۵۰۰/۴۰۴ → صفحهٔ بی‌استایل (نوشتار/تصاویر به‌هم‌ریخته). درمان: درخت زندهٔ
# پایدار /home/z/melka-live (مسیر ترجیحی اسپاون socket-master از
# DIR-CUST-LIST-002) + خزانهٔ بیمه tar روی مانت پایدار + دیمن watch ۱۰ثانیه‌ای
# (snapshot در فرود بیلد تازه · restore در پاک‌شدن — بدون ری‌استارت سرور).
ensure_asset_vault() {
  pgrep -f "pn054/asset-vault.sh" >/dev/null 2>&1 && return 0
  [ -f /home/z/my-project/scripts/pn054/asset-vault.sh ] || return 0
  setsid nohup bash /home/z/my-project/scripts/pn054/asset-vault.sh watch \
    </dev/null >>/home/z/my-project/upload/.runtime/asset-vault/watch.log 2>&1 &
  echo "[asset-vault] $(date '+%F %T') دیمن خزانهٔ دارایی‌ها spawn شد" >> "$LOG"
}
# ═══ DIR-CSS-RESILIENCE-003: نگهبان E2E سیاه‌وسفید ═══
# حلقهٔ نهایی: هر ۶۰ث مثل کاربر واقعی صفحهٔ اصلی + اولین CSS را fetch می‌کند؛
# دو شکست پیاپی → فرمان restart به socket-master (که با تفکیک پویای درخت
# از همین اصلاح، فرزند سبز را از melka-live سالم بالا می‌آورد). این لایه
# مستقل از healthzِ فرزند است — حتی اگر سرور دروغ بگوید، مرورگرِ واقعی را
# راستی‌آزمایی می‌کند.
ensure_css_guard() {
  pgrep -f "pn054/css-guard.sh" >/dev/null 2>&1 && return 0
  [ -f /home/z/my-project/scripts/pn054/css-guard.sh ] || return 0
  setsid nohup bash /home/z/my-project/scripts/pn054/css-guard.sh watch \
    </dev/null >>/home/z/my-project/upload/.runtime/css-guard/watch.log 2>&1 &
  echo "[css-guard] $(date '+%F %T') نگهبان E2E سیاه‌وسفید spawn شد" >> "$LOG"
}
final_hot_mirror() {
  # فرود تمیز — بهترین-تلاش: یک چرخهٔ نهایی همگام (قفل مشترک با دیمن)
  if [ -f /home/z/my-project/scripts/pn055/hot-mirror.sh ]; then
    timeout 60 bash /home/z/my-project/scripts/pn055/hot-mirror.sh --once \
      >>/home/z/my-project/db/.mirror/hot-mirror.log 2>&1 || true
  fi
}
trap 'final_hot_mirror' EXIT
ensure_hot_mirror
ensure_asset_vault

# ═══ PN-011 اولاً — لنگر تعیینی ریشهٔ مخزن ═══
# درس زندهٔ دو-مرحله‌ای: خروجی file-tracing خودِ Next کل مخزن (package.json،
# src/، .git، start.sh و…) را داخل .next/standalone کپی می‌کند؛ تشخیص ریشه از
# روی نشانه‌های فایلی فریب‌پذیر است. نگهبان، ریشهٔ قطعی را صریح صادر می‌کند.
export MELKA_REPO_DIR="/home/z/my-project"

while true; do
  ensure_hot_mirror   # PN-055: دیمن آینه زنده بماند (باب‌سیت در هر دور)
  ensure_asset_vault  # DIR-ASSET-VAULT-001: دیمن خزانهٔ استاتیک زنده بماند
  ensure_css_guard    # DIR-CSS-RESILIENCE-003: نگهبان E2E سیاه‌وسفید زنده بماند
  if [ -f "$STOP_FLAG" ]; then
    echo "[watchdog] $(date '+%F %T') فلگ توقف دیده شد — خروج" >> "$LOG"
    rm -f "$STOP_FLAG"
    exit 0
  fi

  # ─── PN-012-B: بازیابی راز پیش از هر اسپاون + بارگذاری دوبارهٔ .env.local ───
  # (پوشش ریست‌های میانی: کلید ممکن است در وقفهٔ بین اسپاون‌ها پاک/بازیابی شده باشد)
  heal_secret MELK_TOKEN_KEY yes
  heal_secret MASTER_ACCESS_CODE no
  heal_secret OWNER_PERSONNEL_CODES no

  # لایهٔ سوم (رمزنگاری‌شدهٔ گیت) — در صورت نبود هر دو escrow متنی
  if [ -z "${MELK_TOKEN_KEY:-}" ] && [ -f /home/z/my-project/scripts/pn012/escrow-manager.ts ]; then
    ESCROW_OUT="$(bun /home/z/my-project/scripts/pn012/escrow-manager.ts restore 2>&1)" || true
    echo "[escrow] $(date '+%F %T') $ESCROW_OUT" >> "$LOG"
    set -a
    [ -f .env.local ] && . ./.env.local
    set +a
  fi

  # ─── PN-024 · J1: قفل rebuild حین پارک اتمی (درس دهم — قانون ۹) ───
  # اگر park-deliver فعال است (PARK_ACTIVE) یا CI در حال اجراست (CI_RUNNING)،
  # هر rebuild/spawn صبر می‌کند: پارک ⇒ standalone حذف ⇒ این‌جا rebuild
  # ⇒ tracing ۲٫۲GB ⇒ ENOSPC ⇒ حلقهٔ مرگ. قفل: ۳۰ دقیقه صبر + دور تازه.
  if [ -f /home/z/my-project/upload/.runtime/PARK_ACTIVE ] || [ -f /home/z/my-project/upload/.runtime/CI_RUNNING ]; then
    WHICH="PARK_ACTIVE"
    [ -f /home/z/my-project/upload/.runtime/CI_RUNNING ] && WHICH="CI_RUNNING"
    echo "[park-lock] $(date '+%F %T') $WHICH فعال — rebuild قفل است؛ ۳۰ دقیقه صبر (قانون ۹ پارک اتمی)" >> "$LOG"
    sleep 1800
    continue
  fi

  # ─── PN-015/مرحلهٔ ۶: گارد یکپارچگی chunk پیش از هر اسپاون ───
  # درس شب chunk-404 (PN-014): سرور هرگز با بیلد ناقص بالا نمی‌آید.
  # اگر ارجاعی مفقود بود → بیلد مجدد (خروجی به لاگ — هرگز head-pipe نمی‌شود)
  # → وارسی دوباره → اگر باز هم ناقص بود، هشدار ثبت و ادامهٔ بهترین-تلاش.
  if [ -x /home/z/my-project/scripts/audit-chunk-integrity.sh ]; then
    if ! bash /home/z/my-project/scripts/audit-chunk-integrity.sh \
        --root /home/z/my-project \
        --witness /home/z/my-project/upload/.runtime/chunk-audit.json --quiet >> "$LOG" 2>&1; then
      echo "[chunk-guard] $(date '+%F %T') بیلد ناقص (خطر chunk 404) — بازسازی می‌کنم" >> "$LOG"
      # PN-053: nice — rebuild هرگز با سرویس‌دهی سرور رقابت CPU نکند
      # DIR-STATIC-500-001: بیلد درجا ممنوع (گارد next.config/ts هم هست) —
      # مسیر رسمی: بیلد در فضای کاری بیرونی + جابه‌جایی اتمیک (سواپ خودش
      # سیم‌لینک my-project/.next را تازه می‌کند؛ اسپاونِ همین حلقه از درخت
      # تازه بالا می‌آید)
      nice -n 19 python3 /home/z/my-project/scripts/ws-build-daemon.py --foreground >> "$LOG" 2>&1
      if ! bash /home/z/my-project/scripts/audit-chunk-integrity.sh \
          --root /home/z/my-project \
          --witness /home/z/my-project/upload/.runtime/chunk-audit.json >> "$LOG" 2>&1; then
        echo "[chunk-guard] $(date '+%F %T') هشدار: بازسازی هم ناقص — سرور بالا می‌آید اما ناقص است (پیگیری فوری لازم)" >> "$LOG"
      else
        echo "[chunk-guard] $(date '+%F %T') بازسازی موفق — یکپارچگی برقرار" >> "$LOG"
      fi
    fi
  fi

  # ─── G3 (DIR-PN048-007 · موج صفر): دروازهٔ بیلد=HEAD پیش از هر اسپاون ───
  # درس رویداد ریست ۱۰:۲۱ ۲۰۲۶-۱۰-۲۱: درخت کهنه + بیلد کهنه بدون هیچ سنجه‌ای
  # سرو می‌شد. اکنون: fingerprint بیلد باید = HEAD باشد؛ در غیر این صورت یک‌بار
  # بازسازی (خوددرمانی — همان الگوی chunk-guard) و اگر باز هم ناهمخوان بود،
  # سرو با هشدار CRITICAL ادامه می‌یابد (قانون ۱۱: بوت هرگز نمی‌ایستد) اما
  # درخواست دادهٔ sync/Worker قدیمی هرگز روی دادهٔ مقدس اجرا نمی‌شود (G1 در بوت Worker).
  if [ -x /home/z/my-project/scripts/pn048/build-head-gate.sh ]; then
    if ! bash /home/z/my-project/scripts/pn048/build-head-gate.sh --watchdog >> "$LOG" 2>&1; then
      echo "[G3-gate] $(date '+%F %T') بیلد ≠ HEAD — بازسازی خوددرمانی آغاز" >> "$LOG"
      # PN-053: nice — rebuild پس‌زمینه با اولویت پایین CPU
      # DIR-STATIC-500-001: بیلد درجا ممنوع (گارد next.config/ts هم هست) —
      # مسیر رسمی: بیلد در فضای کاری بیرونی + جابه‌جایی اتمیک (سواپ خودش
      # سیم‌لینک my-project/.next را تازه می‌کند؛ اسپاونِ همین حلقه از درخت
      # تازه بالا می‌آید)
      nice -n 19 python3 /home/z/my-project/scripts/ws-build-daemon.py --foreground >> "$LOG" 2>&1
      if ! bash /home/z/my-project/scripts/pn048/build-head-gate.sh --watchdog >> "$LOG" 2>&1; then
        echo "[G3-gate] $(date '+%F %T') CRITICAL: بازسازی هم ناهمخوان — سرور بالا می‌آید اما کد کهنه است (رستاخیز رسمی لازم)" >> "$LOG"
      else
        echo "[G3-gate] $(date '+%F %T') بازسازی موفق — بیلد = HEAD برقرار" >> "$LOG"
      fi
    fi
  fi

  # ═══ PN-041-R (شورا-ن۰۶۸): دیتابیس زنده روی دیسک محلی (WAL) ═══
  # معماری موردعلاقهٔ شورا: WAL local + سنک ۵دقیقه‌ای به upload/ (بکاپ چرخشی).
  # شاهد ابطال FUSE-DELETE (۱۱:۴۳): ۵۱۲×P1008 + دو ژورنال داغ روی ossfs.
  # FALLBACK: اگر محلی غایب بود → قلعهٔ ossfs (تا گارد قلعه در بوت احیا کند).
  # پراگماهای اتصال: connection_limit=1 (پراگماهای بوت چسبیده می‌مانند) +
  # socket_timeout=30s (صفر P1008 بر اثر عملیات سنگین).
  LOCAL_DB="/home/z/my-project/db/custom.db"
  FORTRESS_DB="/home/z/my-project/upload/.data/custom.db"
  LEGACY_DB="/home/z/my-project/db/custom.db"
  LIVE_DB_URL="file:$LOCAL_DB?connection_limit=1&socket_timeout=30"
  if [ ! -s "$LOCAL_DB" ] || [ "$(head -c 15 "$LOCAL_DB" 2>/dev/null)" != "SQLite format 3" ]; then
    if [ -s "$FORTRESS_DB" ] && [ "$(head -c 15 "$FORTRESS_DB" 2>/dev/null)" = "SQLite format 3" ]; then
      LIVE_DB_URL="file:$FORTRESS_DB?connection_limit=1&socket_timeout=30"
      echo "[watchdog] $(date '+%F %T') دیسک محلی غایب — سرو موقت از قلعهٔ ossfs (گارد بوت احیا می‌کند)" >> "$LOG"
    else
      echo "[watchdog] $(date '+%F %T') هیچ DB موجود نیست — بوت تازه از schema" >> "$LOG"
    fi
  fi
  # PN-008/PN-041: حالت ژورنال مناسبِ مسیر پیش از اسپاون — ایدمپوتنت
  # (قلعه روی fuse/ossfs → DELETE · دیسک محلی → WAL — درس شکست WAL روی FUSE ۰۹:۰۱)
  DATABASE_URL="$LIVE_DB_URL" bun /home/z/my-project/scripts/pn008/ensure-wal.ts >/dev/null 2>&1 || true

  # ═══ PN-054 (دستور ۱): ری‌استارت بدون قطعی — معماری socket-master ═══
  # سوکت ۳۰۰۰ یک‌بار bind می‌شود و در socket-master می‌ماند؛ فرزندان سرور
  # (node) روی fd ارث‌برده گوش می‌دهند (همان تکنیک PM2-cluster):
  #   • کرش سرور → ری‌اسپاون با همان fd پس از ۱ ثانیه (خواب ۵→۱ ثانیه؛
  #     صف backlog=511 هسته در وقفه اتصال‌های تازه را نگه می‌دارد → مشتری
  #     فقط تأخیر می‌بیند، نه خطا).
  #   • دیپلوی → scripts/pn054/deploy-zero-dt.sh (Blue/Green: سبز کنار آبی
  #     بالا می‌آید → health → SIGTERM آبی → drain درخواست‌های در حال پرواز).
  #   • دستور ۳ (ترمیم۴): سقف heap سرور = --max-old-space-size=768 (داخل socket-master؛
  #     ۳۸۴→۷۶۸ پس از کرش‌لوپ OOM کاتالوگ درخواست‌ها ۲۰۲۶-۱۱-۰۹)
  #     + مانیتور RAM هر ۵ دقیقه با هشدار در ۵۰۰MB.
  # خروج socket-master (مثلاً EADDRINUSE گذرا) → همین حلقه پس از ۱ ثانیه
  # دوباره تلاش می‌کند (گیت‌های بالا دوباره اجرا می‌شوند).
  export DATABASE_URL="$LIVE_DB_URL"
  export MELKA_REPO_DIR="/home/z/my-project"
  python3 /home/z/my-project/scripts/pn054/socket-master.py >> "$LOG" 2>&1
  CODE=$?
  echo "[watchdog] $(date '+%F %T') socket-master با کد $CODE متوقف شد — تلاش مجدد پس از ۱ ثانیه" >> "$LOG"
  sleep 1
done
