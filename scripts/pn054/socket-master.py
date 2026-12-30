#!/usr/bin/env python3
"""
socket-master.py — PN-054 (دستور ۱): نگهدار سوکت + ری‌استارت بدون قطعی
------------------------------------------------------------------------
معماری (همان تکنیک PM2-cluster، بدون وابستگی):
  prod-watchdog.sh (bash، گیت‌ها/رازها/قفل‌ها)
      └── socket-master.py  ← این فایل (foreground فرزند واچ‌داگ)
            ├── سوکت اصلی 0.0.0.0:3000 — یک‌بار bind، برای همیشه
            └── فرزند سرور (node --max-old-space-size=384 + listen-patch.cjs)
                  └── listen روی fd ارث‌برده

چرا بدون قطعی است؟
  • کرش سرور → ری‌اسپاون با همان fd؛ طی وقفهٔ ۱ ثانیه‌ای، هستهٔ لینوکس
    اتصال‌های تازه را در صف accept (backlog=511) نگه می‌دارد — مشتری
    فقط تأخیر می‌بیند، نه خطا.
  • دیپلوی (Blue/Green) → فرزند تازه «کنار» فرزند فعلی روی همان fd بالا
    می‌آید، health چک می‌شود، بعد SIGTERM به فرزند قدیم → درخواست‌های
    در حال پرواز drain می‌شوند (مدیریت بومی Next) و قدیمی خاموش می‌شود.

دستورها (فایل upload/.runtime/pn054-cmd):
  {"cmd":"deploy"}   → چرخهٔ Blue/Green کامل
  {"cmd":"restart"}  → همان دیپلوی اما بدون انتظار برای بیلد تازه

مانیتور حافظه (دستور ۳): هر ساعت یک خط وضعیت در لاگ + هشدار اگر
RSS سرور از ۵۰۰MB گذشت. (cron در این محیط نیست — مانیتور در همین
فرایند پایدار زندگی می‌کند.)
"""

import http.client
import json
import os
import signal
import socket
import subprocess
import sys
import time

REPO = os.environ.get("MELKA_REPO_DIR", "/home/z/my-project")
MASTER_PORT = int(os.environ.get("MELKA_MASTER_PORT", "3000"))  # برای تست: پورت موقت
LOG = os.path.join(REPO, "server.log")
RUNTIME_DIR = os.path.join(REPO, "upload", ".runtime")
CMD_FILE = os.path.join(RUNTIME_DIR, "pn054-cmd")
STOP_FLAG = os.path.join(REPO, ".prod-stop")
HEALTH_PORTS = (3100, 3101)          # ping-pong بین دیپلوی‌ها
HEALTH_STATE_FILE = os.path.join(RUNTIME_DIR, "pn054-health-port")
RAM_WARN_MB = 500                    # دستور ۳: آستانهٔ هشدار
RAM_CHECK_INTERVAL = 300             # هر ۵ دقیقه چک؛ هر ۱۲ چک = گزارش ساعتی
RESPAWN_DELAY_S = 1.0                # دستور ۱: خواب واچ‌داگ = ۱ ثانیه
DRAIN_TIMEOUT_S = 15                 # حداکثر منتظر drain فرزند قدیم
GREEN_HEALTH_TIMEOUT_S = 30          # حداکثر منتظر سلامت فرزند سبز

NODE_BIN = "/usr/bin/node"
PRELOAD = os.path.join(REPO, "scripts", "pn054", "listen-patch.cjs")

# ─── DIR-CUST-LIST-002: درخت زندهٔ پایدار بیرون از .next ───
# مشاهدهٔ زندهٔ این سندباکس: پلتفرم بین فراخوانی‌های ابزار، .next و node_modules
# پروژه را می‌پاکد (سند-بازی) — سرورِ فرزندِ آینده بدون server.js می‌میرد.
# درمان: درخت بیلد کامل به /home/z/melka-live (بیرون از پروژه — پایدار بین
# فراخوانی‌ها) کپی می‌شود و socket-master ترجیحاً همان‌جا را اسپاون می‌کند؛
# .next پروژه همچنان مسیر رسمی بیلد رسمی می‌ماند (فقط «جای پذیرش» تازه است).
# ─── DIR-STATIC-404-RACE (2026-12-30): گیت آمادگی درخت زنده ───
# ریشه: سرور میانِ rsync همگام‌سازِ melka-live اسپاون شد و Next فهرست
# استاتیک را از درختِ نیمه‌کاره در حافظه سنجاق کرد (چانک روی دیسک = ۴۰۴
# از دید سرور تا ابد). دو گارد: (۱) پرچم SYNC_RUNNING تازه = همگام‌سازی
# در جریان؛ (۲) مهر .melka-live-complete (bid|count) — bid مهر باید با
# BUILD_ID درخت یکی باشد. غیبِ هر دو = وضعیت قدیمی/پایدار (پذیرفته — سازگار
# با محیط‌های بدون خزانه) — فقط «در جریان» یا «ناهمگام» رد می‌شود.
LIVE_SYNC_FLAG = "/home/z/melka-live/.melka-sync-running"
LIVE_STAMP_PATH = "/home/z/melka-live/.melka-live-complete"


def _live_tree_ready() -> bool:
    """درخت زنده اسپاون‌پذیر است؟ (فقط گیت‌های قطعی رد می‌کنند)"""
    import time as _t
    try:
        age = _t.time() - os.stat(LIVE_SYNC_FLAG).st_mtime
        if age < 900:  # پرچم تازه = rsync در جریان
            return False
    except OSError:
        pass
    try:
        with open(LIVE_STAMP_PATH) as f:
            stamp_bid = f.read().strip().split("|", 1)[0]
        if stamp_bid:
            with open(LIVE_BID_PATH) as f:
                live_bid = f.read().strip()
            return stamp_bid == live_bid  # مهر کهنه = درخت نیمه‌سواپ‌شده
    except (OSError, ValueError, IndexError):
        pass
    return True  # بدون مهر و بدون پرچم = وضعیت پایدار/قدیمی — مجاز


def _live_sync_fresh() -> bool:
    """پرچم rsync خزانه تازه است؟ (پنجرهٔ همگام‌سازی درخت زنده)"""
    import time as _t
    try:
        age = _t.time() - os.stat(LIVE_SYNC_FLAG).st_mtime
        return 0 <= age < 900
    except OSError:
        return False


def _resolve_server_js() -> str | None:
    """درخت اسپاون را «در لحظهٔ فراخوانی» تعیین می‌کند.

    DIR-CSS-RESILIENCE-003 (2026-12-24 · ریشهٔ تکرارِ سیاه‌وسفید):
    نسخه‌های قبل این مقدار را «یک‌بار در import» سنجاق می‌کردند. اگر در
    لحظهٔ بوتِ socket-master درخت زندهٔ پایدار غایب بود (رِیس بوت: دیمن
    خزانه هنوز restore نکرده)، مسیر برای همیشه به ‎.next/standalone
    زودگذر سنجاق می‌شد؛ پلتفرم بین فراخوانی‌ها ‎.next را پاک می‌کند →
    هر اسپاون سبز MODULE_NOT_FOUND → آبیِ شکسته (استاتیک ۵۰۰ =
    سیاه‌وسفید) تا ابد سرو می‌ماند. درمان: تفکیک پویا در هر اسپاون +
    بازگشت None وقتی هیچ درختی حاضر نیست (فراخواننده صبر می‌کند، نه
    خروجِ پُرشتاب).
    DIR-STATIC-404-RACE: درخت زنده فقط با گیت آمادگی پذیرفته می‌شود."""
    live = "/home/z/melka-live/server.js"
    if os.path.exists(live) and _live_tree_ready():
        return live
    if os.path.exists(live) and not _live_tree_ready():
        log("⏳ درخت زنده در حال همگام‌سازی/ناهمگام است — اسپاون از آن به تعویق (dir-static-404-race)")
    proj = os.path.join(REPO, ".next", "standalone", "server.js")
    if os.path.exists(proj):
        return proj
    return None


def _server_tree_candidates() -> list[str]:
    """هر دو درخت ممکن به‌ترتیب ترجیح — برای تلاش پیاپی در Blue/Green.
    DIR-STATIC-404-RACE: درخت زندهٔ در حال همگام‌سازی/ناهمگام حذف می‌شود."""
    cands = []
    if os.path.exists("/home/z/melka-live/server.js") and _live_tree_ready():
        cands.append("/home/z/melka-live/server.js")
    proj = os.path.join(REPO, ".next", "standalone", "server.js")
    if os.path.exists(proj):
        cands.append(proj)
    return cands

# ─── DIR-STATIC-500-002: پایش drift ساختار (زیرساختِ همگرایی خودکار) ───
# درس حادثهٔ 2026-11-20 14:00: هر سواپ درخت فروشگاه بدون ری‌استارت = مرگ
# سرو‌دهی (چانک حاوی BUILD_ID در هر بیلد هش تازه می‌گیرد چون timestamp
# داخل باندل پخته می‌شود). اسپان‌کنندهٔ جدید از درخت تازه بالا می‌آید اما
# هیچ عاملی ری‌استارت را تضمین نمی‌کرد. اکنون خودِ socket-master هر
# DRIFT_CHECK_S ثانیه هویت درخت فرزند (healthz v2: buildId/treeAlive) را
# با BUILD_ID دیسک می‌سنجد و در اختلاف پایدار، خودکار Blue/Green می‌کند —
# مستقل از کیپر/heal/واچ‌داگ؛ همگرایی تضمینی ≤ ~۴۰ث پس از هر سواپ.
DRIFT_CHECK_S = 15          # هر ۱۵ ثانیه
DRIFT_CONFIRM_N = 2         # دو پروب پیاپی (ضد لرزش سواپ/بوت)
BUILD_FLAG_PATH = os.path.join(REPO, "upload", ".runtime", "BUILD_RUNNING")
BUILD_FLAG_GRACE_S = 1500   # هم‌عمر پرچم بیلد رسمی (هم‌رأی کیپر)
DISK_BID_PATH = os.path.join(REPO, ".next", "BUILD_ID")
# DIR-CUST-LIST-002: اگر .next پاک شده بود، BUILD_ID درخت زندهٔ پایدار را بخوان
LIVE_BID_PATH = "/home/z/melka-live/.next/BUILD_ID"
# PN-054 ترمیم۴ (۲۰۲۶-۱۱-۰۹): ۳۸۴→۷۶۸ — ریشهٔ کرش‌لوپ کاتالوگ درخواست‌ها؛
# پاسخ ۲۶k ردیف غنی‌شده به ~۴۰۵MB هیپ نیاز داشت و هر بار سرور را با
# «Reached heap limit» می‌کشت (اپ: صفر + کاشی ایجنت ناقص).
# PN-079 (۲۰۲۶-۱۱-۰۹): ۷۶۸→۱۰۲۴ — پس از ترمیم آمار، کل کاتالوگ (P=28,668 ·
# R=26,203) به‌طور کامل سرو می‌شود؛ در آزمون فشار (۴ فراخوانی سنگین پیاپی:
# listings+requests+transactions+club) RSS سرور به ۷۶۲MB رسید — فقط ۶MB زیر
# کپ کهن. سنگین‌ترین درخواست واحد ~۴۰۵MB است؛ ۱۰۲۴MB حاشیهٔ ~۲.۵× می‌دهد.
# سقف cgroup=۴GB و ~۲.۷GB آزاد ⇒ ۱۰۲۴MB همچنان منضبط است.
HEAP_CAP_MB = int(os.environ.get("MELKA_HEAP_CAP_MB", "1024"))  # دستور ۳ (بازنگری PN-079)


def log(msg: str) -> None:
    # فقط درج در فایل — خروجی استاندارد همین فایل را از طریق واچ‌داگ دنبال می‌کند
    # (نوشتن همزمان print+file باعث تکرار خطوط در server.log می‌شد)
    line = f"[socket-master] {time.strftime('%F %T')} {msg}"
    try:
        with open(LOG, "a") as f:
            f.write(line + "\n")
    except OSError:
        print(line, flush=True)


def load_env_local(env: dict) -> dict:
    """بارگذاری مجدد .env.local در هر اسپاون (حفظ خوددرمانی رازهای واچ‌داگ)."""
    path = os.path.join(REPO, ".env.local")
    try:
        with open(path) as f:
            for raw in f:
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, _, v = line.partition("=")
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in ("DATABASE_URL",):  # DB URL را واچ‌داگ تعیین می‌کند
                    env[k] = v
    except OSError:
        pass
    return env


class SocketMaster:
    def __init__(self) -> None:
        self.master_sock: socket.socket | None = None
        self.child: subprocess.Popen | None = None
        self.child_tree: str | None = None   # ریشهٔ درختی که فرزند از آن سرو می‌کند
        self.child_role_port = HEALTH_PORTS[0]
        self.next_green_port = HEALTH_PORTS[1]
        self.stopping = False
        self.ram_checks = 0
        self._drift_fails = 0
        self._pin_fails = 0                  # DIR-PIN-STALE-CANARY
        self._canary_ticks = 0               # ضربان کاودگر (هر ~۴۰ تیک = ۱۰ دقیقه)
        self._last_drift_check = 0.0

    # ─────────────────────────── سوکت اصلی ───────────────────────────
    def bind_master_socket(self) -> None:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("0.0.0.0", MASTER_PORT))
        s.listen(511)
        # fd ارث‌بری از طریق pass_fds — شمارهٔ واقعی به فرزند اعلام می‌شود
        s.set_inheritable(True)
        self.master_sock = s
        log(f"سوکت اصلی 0.0.0.0:{MASTER_PORT} بسته شد (fd={s.fileno()}, backlog=511)")

    # ─────────────────────────── اسپاون سرور ───────────────────────────
    def spawn_server(self, health_port: int, tree: str | None = None) -> subprocess.Popen | None:
        """DIR-CSS-RESILIENCE-003: درخت در «هر» اسپاون دوباره تعیین می‌شود
        (نه سنجاقِ import). اگر هیچ درختی حاضر نبود None برمی‌گردد تا حلقهٔ
        اصلی پس از مهلت دوباره تلاش کند (درخت زنده توسط دیمن خزانه در
        ≤۱۰ث restore می‌شود)."""
        server_js = tree or _resolve_server_js()
        if not server_js or not os.path.exists(server_js):
            log(f"⏳ درخت اسپاون حاضر نیست (tree={tree or 'auto'}) — اسپاون به تعویق افتاد (css-res-003)")
            return None
        self.child_tree = os.path.dirname(server_js)   # DIR-PIN-STALE-CANARY: ریشهٔ کاود
        assert self.master_sock is not None
        env = dict(os.environ)
        env = load_env_local(env)
        env.update({
            "MELKA_LISTEN_FD": str(self.master_sock.fileno()),  # شمارهٔ fd واقعی در فرزند
            "MELKA_HEALTH_PORT": str(health_port),
            "MELKA_ROLE": "web",
            "MELKA_HEAP_CAP_MB": str(HEAP_CAP_MB),
            "NODE_ENV": "production",
            "PORT": "3000",
            "HOSTNAME": "0.0.0.0",
        })
        argv = [
            NODE_BIN,
            f"--max-old-space-size={HEAP_CAP_MB}",   # دستور ۳: سقف heap
            "--require", PRELOAD,                     # دستور ۱: fd + health
            server_js,
        ]
        logf = open(LOG, "a")
        child = subprocess.Popen(
            argv,
            pass_fds=(self.master_sock.fileno(),),
            env=env,
            stdout=logf,
            stderr=subprocess.STDOUT,
            cwd=REPO,
        )
        logf.close()  # فرزند dup خودش را دارد — نشت fd در والد نه
        try:
            with open(HEALTH_STATE_FILE, "w") as f:
                f.write(str(health_port))
        except OSError:
            pass
        log(f"فرزند سرور spawn شد (pid={child.pid}, health=127.0.0.1:{health_port}, "
            f"heap-cap={HEAP_CAP_MB}MB, tree={server_js})")
        return child

    # ─────────────────────────── سلامت فرزند ───────────────────────────
    @staticmethod
    def child_healthy(port: int) -> dict | None:
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
            conn.request("GET", "/healthz")
            resp = conn.getresponse()
            body = resp.read().decode()
            conn.close()
            if resp.status == 200:
                return json.loads(body)
        except Exception:
            return None
        return None

    def wait_green_healthy(self, port: int, child: subprocess.Popen) -> bool:
        deadline = time.monotonic() + GREEN_HEALTH_TIMEOUT_S
        while time.monotonic() < deadline:
            if child.poll() is not None:
                log(f"❌ فرزند سبز پیش از سلامت مرد (rc={child.returncode})")
                return False
            if self.child_healthy(port):
                return True
            time.sleep(0.4)
        return False

    # ─────────────────────────── توقف drain ───────────────────────────
    def stop_child_graceful(self, child: subprocess.Popen) -> None:
        if child.poll() is not None:
            return
        child.send_signal(signal.SIGTERM)   # → drain بومی Next
        deadline = time.monotonic() + DRAIN_TIMEOUT_S
        while time.monotonic() < deadline and child.poll() is None:
            time.sleep(0.3)
        if child.poll() is None:
            log(f"⚠️ فرزند pid={child.pid} drain نشد — SIGKILL")
            child.kill()
        try:
            child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass

    # ─────────────────────────── Blue/Green ───────────────────────────
    def blue_green(self) -> None:
        green_port = self.next_green_port
        # DIR-CSS-RESILIENCE-003: هر دو درخت به‌ترتیب ترجیح امتحان می‌شوند —
        # مرگ سبز از درخت اول دیگر «آبیِ شکسته را تا ابد سرو‌کننده» نیست؛
        # درخت جایگزین (مثلاً melka-live وقتی .next پاک شده) نجات می‌دهد.
        green: subprocess.Popen | None = None
        for tree in _server_tree_candidates():
            if not os.path.exists(tree):
                continue
            log(f"🔄 Blue/Green آغاز: فرزند سبز روی health:{green_port} از {tree}")
            cand = self.spawn_server(green_port, tree)
            if cand is None:
                continue
            if self.wait_green_healthy(green_port, cand):
                green = cand
                break
            # این درخت مرد — درخت بعدی
        if green is None:
            log("❌ هیچ درختی فرزند سبز سالم نداد — آبی ادامه می‌دهد (css-guard/بیلد رسمی ترمیم می‌کنند)")
            return
        log(f"✅ فرزند سبز سالم است (pid={green.pid}) — SIGTERM به آبی (pid={self.child.pid if self.child else '?'})")
        if self.child is not None:
            blue_pid = self.child.pid
            self.stop_child_graceful(self.child)
            log(f"آبی pid={blue_pid} با موفقیت drain و خاموش شد — صفر قطعی")
        self.child = green
        self.child_role_port = green_port
        self.next_green_port = HEALTH_PORTS[0] if green_port == HEALTH_PORTS[1] else HEALTH_PORTS[1]
        # مارکر پایان دیپلوی
        try:
            with open(os.path.join(RUNTIME_DIR, "pn054-deploy-done"), "w") as f:
                json.dump({"pid": green.pid, "port": green_port,
                           "at": time.strftime("%F %T")}, f)
        except OSError:
            pass

    def spawn_child_with_retry(self) -> None:
        """DIR-CSS-RESILIENCE-003: اسپاون با تحملِ «درخت هنوز حاضر نیست» —
        هر ۵ث تلاش می‌کند تا درخت (melka-live یا .next) ظاهر شود؛ هرگز
        حلقهٔ پُرشتابِ واچ‌داگ نمی‌سازد و پورت را هرگز رها نمی‌کند."""
        child = self.spawn_server(self.child_role_port)
        if child is not None:
            self.child = child

    # ─────────────────────────── مانیتور RAM (دستور ۳) ───────────────────────────
    def ram_monitor_tick(self) -> None:
        if not self.child or self.child.poll() is not None:
            return
        info = None
        # port سلامت فعال ممکن است هر دو باشد (blue/green لحظه‌ای) — آبی اول
        for p in (self.child_role_port,) + HEALTH_PORTS:
            info = self.child_healthy(p)
            if info and info.get("pid") == self.child.pid:
                break
            info = None
        if not info:
            return
        rss = info.get("rssMB", 0)
        self.ram_checks += 1
        hourly = self.ram_checks % (3600 // RAM_CHECK_INTERVAL) == 1
        if rss > RAM_WARN_MB:
            log(f"⚠️ RAM سرور {rss}MB > {RAM_WARN_MB}MB (pid={info.get('pid')}) — هشدار حافظه (دستور ۳)")
        elif hourly:
            log(f"📊 RAM سرور {rss}MB (heap {info.get('heapUsedMB')}MB) — عادی")

    # ─────────────────────────── پایش drift (DIR-STATIC-500-002) ───────────────────────────
    @staticmethod
    def disk_build_id() -> str | None:
        """BUILD_ID دیسک (از مسیر سیم‌لینک my-project/.next → فروشگاه)."""
        for p in (DISK_BID_PATH, LIVE_BID_PATH):
            try:
                with open(p) as f:
                    bid = f.read().strip()
                if bid:
                    return bid
            except OSError:
                continue
        return None

    @staticmethod
    def build_flag_active() -> bool:
        """بیلد رسمی در جریان است؟ (پرچم تازه = پنجرهٔ طبیعی سواپ — ساکت باش)"""
        try:
            age = time.time() - os.stat(BUILD_FLAG_PATH).st_mtime
            return 0 <= age < BUILD_FLAG_GRACE_S
        except OSError:
            return False

    # ───────────── DIR-PIN-STALE-CANARY (2026-12-30): کاودگر سنجاق استاتیک ─────────────
    # شکاف بازمانده از DIR-STATIC-404-RACE: سروری که «میانِ rsync» اسپاون شد فهرست
    # استاتیک را از درخت نیمه‌کاره در حافظه سنجاق می‌کند؛ اگر درخت «بعداً» کامل شود،
    # buildId هم‌خوان و شمار دیسک = شمار مهر می‌شود ⇒ هیچ لایه‌ای خطا نمی‌بیند اما
    # چانکِ روی‌دیسک از دید سرور ۴۰۴ می‌ماند (حادثهٔ ۰۹:۱۴ امروز — ریشهٔ «اپ بالا
    # نمی‌آید» با ChunkLoadError در مرورگر؛ چانک 2dc1647c روی دیسک = ۴۰۴ از سرور).
    # درمان تکمیلی: هر تیک drift همهٔ پرونده‌های استاتیکِ دیسکِ درخت فرزند را با
    # HTTP واقعی می‌کاود — پروندهٔ موجود-روی-دیسک با پاسخ غیر ۲۰۰ = سنجاق کهنه
    # (قطعی) ⇒ شمارش ضدلرزش ⇒ Blue/Green خودکار. کاود حتی چانکهای import پویا
    # را می‌پوشاند که در HTML نیستند (نقطهٔ کور پروبهای HTML-محور).
    def pin_stale_canary_tick(self) -> None:
        if not self.child or self.child.poll() is not None:
            return
        if _live_sync_fresh():
            return  # پنجرهٔ rsync — drift پس از پایان همگام‌سازی می‌پوشاند
        tree_root = self.child_tree or "/home/z/melka-live"
        static_root = os.path.join(tree_root, ".next", "static")
        if not os.path.isdir(static_root):
            return
        disk_files: list[str] = []
        for base, _dirs, names in os.walk(static_root):
            for name in names:
                disk_files.append(
                    os.path.relpath(os.path.join(base, name), static_root).replace(os.sep, "/")
                )
        if not disk_files:
            return
        stale: list[str] = []
        deadline = time.monotonic() + 8.0  # کاود هرگز حلقهٔ اصلی را بیش از ۸ث قفل نکند
        try:
            conn = http.client.HTTPConnection("127.0.0.1", MASTER_PORT, timeout=2)
            for rel in disk_files:
                if time.monotonic() > deadline:
                    break
                conn.request("GET", "/_next/static/" + rel)
                resp = conn.getresponse()
                resp.read()
                if resp.status not in (200, 304):
                    stale.append(f"/_next/static/{rel}")
            conn.close()
        except Exception:
            return  # قطع لحظه‌ای — تیک بعدی
        self._canary_ticks += 1
        if stale:
            self._pin_fails += 1
            log(f"⚠️ pin-stale {self._pin_fails}/{DRIFT_CONFIRM_N}: {len(stale)} پروندهٔ روی‌دیسک"
                f" پاسخ غیر۲۰۰ می‌گیرند (نمونه: {stale[:2]}) — DIR-PIN-STALE-CANARY")
            if self._pin_fails >= DRIFT_CONFIRM_N:
                self._pin_fails = 0
                log("🔄 سنجاق استاتیک کهنه (فهرست در حافظه ≠ دیسک) — Blue/Green خودکار (DIR-PIN-STALE-CANARY)")
                self.blue_green()
        else:
            self._pin_fails = 0
            if self._canary_ticks % 40 == 1:  # ضربان ~۱۰ دقیقه‌ای (شاهد کاری کاودگر)
                log(f"🔍 کاودگر سنجاق استاتیک: {len(disk_files)}/{len(disk_files)} سالم — عادی")

    def drift_monitor_tick(self) -> None:
        """یک پروب drift: هویت فرزند (healthz v2) در برابر دیسک.
        فقط اختلاف «قطعی» (هر دو معلوم و نابرابر، یا درخت فرزند مرده)
        شمرده می‌شود؛ ناشناخته‌ها (healthz قدیمی بدون buildId) نادیده —
        تا با فرزندانِ پریلودِ کهنه حلقهٔ ری‌استارت ساخته نشود."""
        if not self.child or self.child.poll() is not None:
            self._drift_fails = 0
            return
        if self.build_flag_active():
            self._drift_fails = 0
            return
        disk = self.disk_build_id()
        if disk is None:
            return  # دیسک در لحظهٔ سواپ/بوت — تصمیم‌ناپذیر
        info = self.child_healthy(self.child_role_port)
        if info is None or info.get("pid") != self.child.pid:
            return  # healthz در دسترس نیست یا مال فرزند دیگر است
        if "buildId" not in info:
            return  # فرزند با پریلود قدیمی (بدون healthz v2) — رادار خاموش
        live_bid = info.get("buildId")
        tree_alive = info.get("treeAlive", True)
        # DIR-CSS-RESILIENCE-003: فرزندان جدید staticOk هم گزارش می‌کنند —
        # درخت زنده اما استاتیکِ خالی (پاک‌شدن جزئی) هم drift است (سیاه‌وسفید
        # با چهرهٔ treeAlive=True). فرزندان قدیمی این کلید را ندارند → نادیده.
        static_ok = info.get("staticOk", True)
        if (live_bid is not None and live_bid != disk) or tree_alive is False or static_ok is False:
            self._drift_fails += 1
            log(f"⚠️ drift {self._drift_fails}/{DRIFT_CONFIRM_N}: "
                f"live={live_bid} treeAlive={tree_alive} staticOk={static_ok} disk={disk}")
            if self._drift_fails >= DRIFT_CONFIRM_N:
                self._drift_fails = 0
                log("🔄 drift پایدار — Blue/Green خودکار برای همگرایی با دیسک (DIR-STATIC-500-002)")
                self.blue_green()
        else:
            self._drift_fails = 0
            # DIR-PIN-STALE-CANARY: در سلامت ظاهری، فهرست سنجاق‌شده را هم کاو
            self.pin_stale_canary_tick()

    # ─────────────────────────── حلقهٔ اصلی ───────────────────────────
    def read_cmd(self) -> dict | None:
        try:
            with open(CMD_FILE) as f:
                raw = f.read().strip()
            if raw:
                os.remove(CMD_FILE)
                return json.loads(raw)
        except (OSError, ValueError):
            try:
                os.remove(CMD_FILE)
            except OSError:
                pass
        return None

    def run(self) -> int:
        self.bind_master_socket()
        self.child = self.spawn_server(self.child_role_port)
        last_ram_check = 0.0
        last_respawn_notice = 0.0
        last_spawn_wait = 0.0
        while not self.stopping:
            # فلگ توقف تمیز (سازگار با واچ‌داگ/resurrect قبلی)
            if os.path.exists(STOP_FLAG):
                log("فلگ توقف دیده شد — drain فرزند و خروج")
                if self.child:
                    self.stop_child_graceful(self.child)
                try:
                    os.remove(STOP_FLAG)
                except OSError:
                    pass
                return 0

            # دستور دیپلوی
            cmd = self.read_cmd()
            if cmd and cmd.get("cmd") in ("deploy", "restart"):
                self.blue_green()
                continue

            # مرگ فرزند → ری‌اسپاون سریع (سقف خواب = ۱ ثانیه — دستور ۱)
            # DIR-CSS-RESILIENCE-003: درخت غایب → اسپاون None → تلاش هر ۵ث
            # (پورت در دست ماست؛ دیمن خزانه درخت را برمی‌گرداند)
            if self.child is None:
                now = time.monotonic()
                if now - last_spawn_wait >= 5.0:
                    last_spawn_wait = now
                    self.spawn_child_with_retry()
                time.sleep(0.5)
                continue
            if self.child and self.child.poll() is not None:
                now = time.monotonic()
                if now - last_respawn_notice > 60:
                    log(f"فرزند سرور مرد (rc={self.child.returncode}) — ری‌اسپاون")
                    last_respawn_notice = now
                if RESPAWN_DELAY_S > 0:
                    time.sleep(RESPAWN_DELAY_S)
                self.child = self.spawn_server(self.child_role_port)
                continue

            # مانیتور حافظه هر ۵ دقیقه
            if time.monotonic() - last_ram_check > RAM_CHECK_INTERVAL:
                last_ram_check = time.monotonic()
                self.ram_monitor_tick()

            # پایش drift هر ۱۵ ثانیه (DIR-STATIC-500-002 — همگرایی خودکار)
            if time.monotonic() - self._last_drift_check > DRIFT_CHECK_S:
                self._last_drift_check = time.monotonic()
                self.drift_monitor_tick()

            time.sleep(0.5)
        return 0


def main() -> int:
    # DIR-CSS-RESILIENCE-003: گیت «server.js موجود نیست» حذف شد — تفکیک اکنون
    # پویاست؛ اگر در لحظهٔ بوت هیچ درختی حاضر نباشد، سوکت را می‌بندیم و در
    # حلقهٔ اصلی هر ۵ث تلاش می‌کنیم (دیمن خزانه درخت را restore می‌کند).
    sm = SocketMaster()

    def on_term(signum, frame):  # noqa: ARG001 — خاموشی تمیز (resurrect/pkill سازگار)
        log("SIGTERM — drain فرزند و خروج تمیز")
        sm.stopping = True
        if sm.child and sm.child.poll() is None:
            sm.stop_child_graceful(sm.child)
        os._exit(0)

    signal.signal(signal.SIGTERM, on_term)
    try:
        return sm.run()
    except OSError as e:
        # EADDRINUSE → سرور قدیمی هنوز روی ۳۰۰۰ است؛ واچ‌داگ بعد از ۱ ثانیه دوباره امتحان می‌کند
        log(f"خطای سوکت: {e} — خروج برای تلاش مجدد توسط واچ‌داگ")
        return 2
    except Exception as e:  # noqa: BLE001
        log(f"خطای غیرمنتظره: {e!r} — خروج برای تلاش مجدد")
        return 3


if __name__ == "__main__":
    sys.exit(main())
