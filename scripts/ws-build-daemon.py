#!/usr/bin/env python3
"""ws-build-daemon.py — DIR-DB-RECOVERY-001
بیلد بیرون از منطقهٔ پاک‌شدن (فرا-پروژه) + جابه‌جایی اتمی به فروشگاه.
دیمن double-fork (PPID=1) — از پاک‌سازی فرایندهای هم‌نشستِ ابزار زنده می‌ماند.

شورا · گام اول · بند ۲ (۲۰۲۶-۱۲-۳۰) — گارد «توقف دیپلوی در زمان پاک‌سازی پلتفرم»:
  پلتفرم گاهی /home/z را وسط کار پاک می‌کند (رفتار پلتفرم، نه باگ). پیش از هر
  مرحلهٔ حساس، پایداری پیش‌نیازها وارسی می‌شود؛ اگر پاک‌سازی در جریان باشد،
  دیمن «می‌ایستد و منتظر می‌ماند» (هرگز وسط پاک‌سازی سواپ نمی‌زند) و هر گذار
  در رخدادنگار دیرپا (deploy-events.jsonl دو-مقصدی) ثبت می‌شود.

شورا · گام اول · بند ۱ — ریشه‌یابی پنجرهٔ «چانک ۴۰۴»: سواپ پیش از ری‌استارت،
  چانک‌های بیلد کهنه را از مسیر سرو‌دهی حذف می‌کرد. درمان ریشه‌ای: ادغام
  چانک‌های استاتیک نسل قبل در بیلد تازه (content-hash ⇒ additive امن) تا در
  طول پنجرهٔ سواپ→ری‌استارت، هر دو نسل سرو شوند + پروب چانک پس از ری‌استارت.
"""
import os, shutil, signal, subprocess, sys, time, json

WS = "/home/z/melka-build-ws"
STORE = "/home/z/melka-store"
LOG = f"{STORE}/ws-build-daemon.log"
REPO = "/home/z/my-project"
BUILD_FLAG = f"{REPO}/upload/.runtime/BUILD_RUNNING"
FORTRESS = f"{REPO}/upload/.data"


def log(m):
    # DIR-step2-GOLDEN300 (پایداری فراژرف): پلتفرم /home/z/melka-store را بین
    # فراخوانی‌ها پاک می‌کند — دایرکتوری لاگ پیش از نوشتن ساخته می‌شود
    # (درس زندهٔ ۲۰۲۶-۱۲-۲۹: دیمن با FileNotFoundError می‌مُرد چون STORE غایب بود).
    os.makedirs(STORE, exist_ok=True)
    with open(LOG, "a") as f:
        f.write(f"{time.strftime('%H:%M:%S')} {m}\n")


def ev(event, **fields):
    """شورا · گام اول — رخدادنگار دیرپای دیپلوی (JSONL دو-مقصدی + fsync).
    مقصد ۱: فروشگاه (همان دیسکی که ws-build.log روی آن است — بیرون از ریست‌ها).
    مقصد ۲: قلعهٔ بقا upload/.data/ (بهترین-تلاش — دکترین PN-041-R برای FUSE).
    شکست هیچ مقصدی دیمن را نمی‌اندازد — رصد هرگز دیپلوی را نبندد."""
    line = json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "epoch": int(time.time()),
                      "event": event, **fields}, ensure_ascii=False) + "\n"
    for path in (f"{STORE}/deploy-events.jsonl", f"{FORTRESS}/deploy-events.jsonl"):
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "a") as f:
                f.write(line)
                f.flush()
                os.fsync(f.fileno())
        except OSError:
            pass


def platform_unstable_reason():
    """اگر پلتفرم در حال پاک‌سازی است، علت را بگو — وگرنه None."""
    if not os.path.exists(f"{REPO}/package.json"):
        return "repo_wiped_package_json_missing"
    if not os.path.exists(f"{REPO}/prisma/schema.prisma"):
        return "repo_wiped_schema_missing"
    if not os.path.exists(f"{REPO}/node_modules/.bin/next"):
        return "node_modules_wiped"
    r = subprocess.run(["git", "-C", REPO, "rev-parse", "HEAD"],
                        capture_output=True, text=True, timeout=10)
    if r.returncode != 0:
        return "git_head_unreadable"
    return None


def ensure_platform_stable(max_wait_s: int = 1800, poll_s: int = 20) -> bool:
    """شورا · گام اول · بند ۲ — گارد توقف دیپلوی هنگام پاک‌سازی پلتفرم.
    اگر پیش‌نیازها غایب‌اند (پاک‌سازی در جریان)، دیمن می‌ایستد و تا بازگشت
    پایداری (حداکثر ۳۰ دقیقه) صبر می‌کند؛ سپس کار را از سر می‌گیرد. هر گذار
    در رخدادنگار ثبت می‌شود — «توقف» یعنی توقفِ امن، نه شکست."""
    reason = platform_unstable_reason()
    if reason is None:
        return True
    ev("platform_unstable", reason=reason, action="halt_and_wait")
    log(f"PLATFORM-UNSTABLE: {reason} — دیپلوی متوقف، انتظار برای پاک‌سازی پلتفرم…")
    t0 = time.time()
    while time.time() - t0 < max_wait_s:
        time.sleep(poll_s)
        if platform_unstable_reason() is None:
            ev("stability_restored", waited_s=int(time.time() - t0), reason=reason)
            log(f"STABILITY-RESTORED پس از {int(time.time() - t0)}s — ادامهٔ دیپلوی")
            return True
    ev("abort_platform_unstable", reason=reason, waited_s=int(time.time() - t0))
    log("ABORT: پاک‌سازی پلتفرم بیش از ۳۰ دقیقه ادامه داشت — چرخهٔ بعد تلاش می‌کند")
    return False


def kill_mirror_threats():
    """هر فرایند آینهٔ داغ / کپیِ آن را بکش — دیسک را در حین بیلد آزاد نگه می‌دارد."""
    try:
        out = subprocess.run(["pgrep", "-f", "hot-mirror"],
                             capture_output=True, text=True, timeout=5).stdout.split()
        for p in out:
            try:
                os.kill(int(p), signal.SIGKILL)
                log(f"killed hot-mirror pid {p}")
            except (ProcessLookupError, ValueError):
                pass
    except Exception:
        pass


def prepare_ws():
    """منبع تازه از HEAD + وصلهٔ مسیر + env + گیتِ حداقلی.
    (درس 20:50: git archive تازه وصلهٔ cd را بازمی‌گرداند → هر بار دوباره وصله می‌زنیم)
    (درس DIR-STATIC-500-002 14:00: فضای کاری هرگز «تمیز فرض» نمی‌شود — هر
     پسماندی از اجراهای قبلی (به‌ویژه سیم‌لینک/دایرکتوری WS/.next که گارد پوسته
     بیلد رسمی را برای همیشه می‌بندد) پیش از بیلد پاک می‌شود.)
    (درس DIR-CSS-RESILIENCE-003 15:44: پلتفرم ‎/home/z را بین فراخوانی‌ها پاک
     می‌کند → WS غایب = tar فوراً می‌میرد (BrokenPipe روی stdin.write) و دیمن
     بی‌صدا می‌مُرد. درمان: makedirs پیش از tar + منبع node_modules = REPO.)"""
    import os as _os
    _os.makedirs(WS, exist_ok=True)  # DIR-CSS-RESILIENCE-003 — پاک‌شدن فرا-پروژه
    # ── پاکسازی پسماند فرا-مهم: WS/.next از هر نوعی (سیم‌لینک/دایرکتوری/فایل) ──
    # حادثهٔ 2026-11-20 14:03-14:40: سیم‌لینک یتیم WS/.next → store/next باعث شد
    # گارد پوسته build-with-parking.sh هر بیلد رسمی را در همان ۲ ثانیهٔ اول
    # ببندد («بیلد درجا ممنوع») → کیپر ۱۰ بار ترمیم → ۱۰ شکست → اپ مرده ماند.
    try:
        if os.path.islink(f"{WS}/.next"):
            os.unlink(f"{WS}/.next")
            log("sanitized WS: removed stale .next symlink (DIR-STATIC-500-002)")
        elif os.path.exists(f"{WS}/.next"):
            shutil.rmtree(f"{WS}/.next", ignore_errors=True)
            log("sanitized WS: removed stale .next tree (DIR-STATIC-500-002)")
    except OSError as e:
        log(f"ERR sanitize WS/.next: {e}")
    # پسماند پارک بیلدهای کشته‌شده
    shutil.rmtree(f"{WS}/.build-parking", ignore_errors=True)
    archive = subprocess.run(["git", "archive", "HEAD"], cwd=REPO,
                             stdout=subprocess.PIPE, check=True).stdout
    with subprocess.Popen(["tar", "-x", "-C", WS],
                          stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL) as tar:
        tar.stdin.write(archive)
        tar.stdin.close()
        tar.wait()
    # وصلهٔ مسیر — بیلد همیشه در ws (نه my-project)
    bp = f"{WS}/scripts/build-with-parking.sh"
    try:
        src = open(bp).read()
        patched = src.replace("cd /home/z/my-project", f"cd {WS}")
        if patched != src:
            open(bp, "w").write(patched)
            log("patched build-with-parking cd → ws")
    except OSError as e:
        log(f"WARN patch: {e}")
    # env و پلتفرم
    for f in (".env", ".env.local", "env.platform.json"):
        try:
            shutil.copy2(f"{REPO}/{f}", f"{WS}/{f}")
        except FileNotFoundError:
            pass
    # گیت حداقلی برای fingerprint (rev-parse بدون آبجکت)
    sha = subprocess.run(["git", "-C", REPO, "rev-parse", "HEAD"],
                         capture_output=True, text=True, check=True).stdout.strip()
    os.makedirs(f"{WS}/.git/objects", exist_ok=True)
    os.makedirs(f"{WS}/.git/refs/heads", exist_ok=True)
    open(f"{WS}/.git/HEAD", "w").write("ref: refs/heads/main\n")
    open(f"{WS}/.git/refs/heads/main", "w").write(sha + "\n")
    if not os.path.exists(f"{WS}/.git/config"):
        open(f"{WS}/.git/config", "w").write(
            "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n")
    # node_modules: هاردلینک از فروشگاه اگر غایب/ناقص است
    # DIR-CSS-RESILIENCE-003: فروشگاه هم پاک شده؟ → از ریشهٔ پروژه (هرگز پاک نمی‌شود)
    for nm_src in (f"{STORE}/node_modules", f"{REPO}/node_modules"):
        if not _os.path.exists(f"{WS}/node_modules/.bin/next") and _os.path.exists(f"{nm_src}/.bin/next"):
            shutil.rmtree(f"{WS}/node_modules", ignore_errors=True)
            subprocess.run(["cp", "-al", nm_src, f"{WS}/node_modules"],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            log(f"ws node_modules restored from {nm_src}")
            break
    # ── شورا · گام اول (ترمیم ریشه‌ای ۲۰۲۶-۱۲-۳۰ ۱۹:۲۰): کلاینت پرایسما «همیشه» بازتولید ──
    # درس زندهٔ همین شب: node_modules پایدارِ WS از چرخهٔ قبل ماند، کلاینت کهنه داشت؛
    # schema تازه از git archive رسید اما prisma generate فقط در postinstall اجرا می‌شود
    # و installی رخ نداد ⇒ بیلد standalone با کلاینت کهنه پخته شد ⇒ «Unknown argument
    # priceLabel» در تولید ⇒ شکست تراکنش DB ثبت مشتری (ژورنال-اول نجات داد — داده
    # در ژورنال زنده ماند و بازپخش پس از ترمیم برمی‌گرداندش). درمان: generate همیشه.
    try:
        r_gen = subprocess.run(["bunx", "prisma", "generate"], cwd=WS,
                               capture_output=True, text=True, timeout=240)
        if r_gen.returncode != 0:
            log(f"WARN prisma generate: {(r_gen.stderr or r_gen.stdout)[-200:]}")
        else:
            log("ws prisma client regenerated — همیشه همگام با schema تازهٔ archive (شورا)")
    except Exception as e:
        log(f"WARN prisma generate exec: {e}")
    return sha


def run():
    log("=== ws build daemon start ===")
    t0 = time.time()
    # DIR-STATIC-500-001: پرچم BUILD_RUNNING — کیپر و سایر نگهبانان حین بیلد
    # رسمی پروب/ترمیم را متوقف می‌کنند (پنجرهٔ جابه‌جایی طبیعی است، نه حادثه)
    os.makedirs(os.path.dirname(BUILD_FLAG), exist_ok=True)
    # DIR-STATIC-500-002: محتوای پرچم = timestamp (نه PID) — هم‌پروتکل با
    # build-with-parking.sh (خط ۱۱۵: age = now - محتوا) و کیپر (mtime).
    # با PID، قفل درون‌بیلد همیشه «stale» تشخیص داده می‌شد → بیلدهای موازی
    # (همان مسابقهٔ ۱۵:۲۷ که دو بیلد پشت‌سرهم ساخت).
    open(BUILD_FLAG, "w").write(str(int(time.time())))
    try:
        return _run_inner(t0)
    finally:
        try:
            os.remove(BUILD_FLAG)
        except OSError:
            pass


def _run_inner(t0):
    # شورا · گام اول · بند ۲ — گارد توقف: اگر پلتفرم در حال پاک‌سازی است،
    # بیلد آغاز نمی‌شود (git archive از HEAD نصفه می‌مُرد و بیلد سالم بی‌خروجی می‌بُرد)
    if not ensure_platform_stable():
        return 1
    sha_at_start = subprocess.run(["git", "-C", REPO, "rev-parse", "HEAD"],
                                   capture_output=True, text=True, check=True).stdout.strip()
    prepare_ws()
    ev("build_start", head=sha_at_start[:9])
    # بیلد در فضای کاری (امن از پاک‌شدن‌ها)
    r = subprocess.run(
        ["bun", "run", "build"],
        cwd=WS,
        stdout=open(f"{STORE}/ws-build.log", "w"),
        stderr=subprocess.STDOUT,
        env={**os.environ, "NODE_OPTIONS": "--max-old-space-size=2048",
             "RAYON_NUM_THREADS": "1"},
    )
    log(f"build exit={r.returncode} in {time.time()-t0:.0f}s")
    ev("build_exit", code=r.returncode, seconds=int(time.time() - t0))
    if r.returncode != 0:
        log("BUILD FAILED — no swap")
        return 1

    # وارسی محصول
    bid = open(f"{WS}/.next/BUILD_ID").read().strip()
    fp = os.path.exists(f"{WS}/.next/fingerprint.json")
    srv = os.path.exists(f"{WS}/.next/standalone/server.js")
    log(f"BUILD_ID={bid} fingerprint={fp} standalone={srv}")
    if not (fp and srv):
        log("BUILD INCOMPLETE — no swap")
        return 1

    # ── شورا · گام اول · بند ۱ — ریشه‌یابی چانک ۴۰۴ ──
    # پیش از سواپ: (الف) پایداری همچنان برقرار است؟ (ب) HEAD همان باشد که بیلد شد
    if not ensure_platform_stable():
        return 1
    sha_now = subprocess.run(["git", "-C", REPO, "rev-parse", "HEAD"],
                              capture_output=True, text=True).stdout.strip()
    if sha_now != sha_at_start:
        ev("head_changed_midbuild", was=sha_at_start[:9], now=sha_now[:9], action="abort_no_swap")
        log(f"ABORT: HEAD حین بیلد عوض شد ({sha_at_start[:9]} → {sha_now[:9]}) — سواپ نمی‌زنیم؛ چرخهٔ بعد از HEAD تازه می‌سازد")
        return 1
    # (ج) درمان ریشه‌ای پنجرهٔ ۴۰۴: چانک‌های استاتیک نسل قبل در بیلد تازه ادغام
    # می‌شوند (content-hash ⇒ additive امن) تا فرزند کهنه در طول پنجرهٔ سواپ→
    # ری‌استارت هم چانک‌هایش را روی دیسک داشته باشد و ۴۰۴ رخ ندهد.
    merged = merge_old_static_into_build()
    if merged > 0:
        ev("chunk_merge_done", merged_files=merged)
        log(f"chunk-merge: {merged} چانک استاتیک نسل قبل در بیلد تازه ادغام شد (درمان ریشه‌ای پنجرهٔ ۴۰۴)")
    # DIR-STATIC-404-RACE: پیش از سواپ — پایداری استاتیک standalone (خوددرمانی)
    parity_fixed = ensure_standalone_static_parity()
    if parity_fixed > 0:
        ev("standalone_static_parity_fixed", files=parity_fixed)

    # جابه‌جایی به فروشگاه (mv هم‌فایل‌سیستم = آنی)
    # DIR-STATIC-500-002: next.old دیگر بلافاصله حذف نمی‌شود — درختِ کهنه ممکن
    # است هنوز CWD سرورِ زنده باشد (سواپ پیش از ری‌استارت). حذف فقط پس از
    # راستی‌آزمایی ری‌استارت موفق (پایین). اگر ترمیم ناتمام بمیرد، دور بعدی
    # همین ابتدای سواپ پسماند را می‌پاکد.
    shutil.rmtree(f"{STORE}/next.older", ignore_errors=True)
    if os.path.exists(f"{STORE}/next.old"):
        os.rename(f"{STORE}/next.old", f"{STORE}/next.older")
    if os.path.exists(f"{STORE}/next"):
        os.rename(f"{STORE}/next", f"{STORE}/next.old")
    os.rename(f"{WS}/.next", f"{STORE}/next")

    # سیم‌لینک my-project/.next (اگر کیپر زنده باشد خودش هم می‌سازد)
    try:
        if os.path.islink(f"{REPO}/.next"):
            os.unlink(f"{REPO}/.next")
        elif os.path.isdir(f"{REPO}/.next"):
            shutil.rmtree(f"{REPO}/.next")
        os.symlink(f"{STORE}/next", f"{REPO}/.next")
        log("symlink my-project/.next → store/next")
    except OSError as e:
        log(f"ERR symlink: {e}")

    # همگام‌سازی node_modules فروشگاه (پرisma client و…) با هاردلینک تازه
    try:
        shutil.rmtree(f"{STORE}/node_modules.new", ignore_errors=True)
        subprocess.run(["cp", "-al", f"{WS}/node_modules", f"{STORE}/node_modules.new"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(f"{STORE}/node_modules.old", ignore_errors=True)
        if os.path.exists(f"{STORE}/node_modules"):
            os.rename(f"{STORE}/node_modules", f"{STORE}/node_modules.old")
        os.rename(f"{STORE}/node_modules.new", f"{STORE}/node_modules")
        shutil.rmtree(f"{STORE}/node_modules.old", ignore_errors=True)
        log("store node_modules synced")
    except Exception as e:
        log(f"WARN nm sync: {e}")

    log(f"=== SWAP DONE buildId={bid} (next.old محفوظ تا راستی‌آزمایی) ===")
    ev("swap_done", buildId=bid)
    verified = restart_and_verify(bid)
    # DIR-PN080-001 (درس شب ۲۰۲۶-۱۱-۲۰): نتیجهٔ راستی‌آزمایی محترم شمرده می‌شود —
    # اگر همگرا نشد، next.old (آخرین بیلد سالمِ سرو‌شده) برای بازگشت سریع
    # محفوظ می‌ماند؛ چرخهٔ بعدی دیمن دوباره می‌سازد و تلاش می‌کند.
    if verified:
        # شورا · گام اول · بند ۱ — پروب چانک استاتیک: نخستین چانک صفحهٔ هوم باید ۲۰۰
        # بدهد؛ اگر ۴۰۴ بود، رویداد ثبت و فرزند یک‌بار ری‌استارت می‌شود (درمان خودکار
        # همان رخدادی که پیش‌تر دستی ترمیم شده بود).
        probe_ok = probe_static_chunk()
        if probe_ok is False:
            ev("chunk_404_detected_after_restart", action="auto_restart_child")
            log("WARN: پروب چانک ۴۰۴ داد — ری‌استارت فرزند (درمان خودکار) و پروب دوباره…")
            revive_stack_if_dead()
            probe_ok = probe_static_chunk()
            ev("chunk_probe_after_heal", ok=probe_ok)
        shutil.rmtree(f"{STORE}/next.old", ignore_errors=True)
        shutil.rmtree(f"{STORE}/next.older", ignore_errors=True)
        log(f"=== HEARTBEAT-VERIFIED buildId={bid} — next.old/older پاک شد ===")
        ev("verified", buildId=bid, chunk_probe=probe_ok)
    else:
        log(f"=== VERIFY-FAILED buildId={bid} — next.old محفوظ ماند (چرخهٔ بعد دوباره تلاش می‌کند) ===")
        ev("verify_failed", buildId=bid)
    return 0 if verified else 1


def merge_old_static_into_build() -> int:
    """شورا · گام اول · بند ۱ — درمان ریشه‌ای پنجرهٔ «چانک ۴۰۴».
    چانک‌های استاتیک نسل قبل (STORE/next.old/static) که در بیلد تازه نیستند،
    در WS/.next/static کپی می‌شوند (بدون بازنویسی — content-hash ⇒ تداخلی
    ندارند). نتیجه: در طول پنجرهٔ سواپ→ری‌استارت، فرزند کهنه چانک‌هایش را
    روی دیسک دارد و مرورگرهای باز هیچ‌گاه ۴۰۴ نمی‌گیرند. فقط یک نسل عقب
    (next.old) ادغام می‌شود تا رشد خطی نکند.

    DIR-STATIC-404-RACE (۲۰۲۶-۱۲-۳۰): ادغام اکنون در «هر دو» مقصد نوشته
    می‌شود — ‎.next/static و ‎.next/standalone/.next/static — چون منبعِ
    درخت زندهٔ melka-live همان standalone است؛ نادیده‌گرفتن مقصد دوم یعنی
    چانک‌های ادغام‌شده هرگز به سرورِ واقعی نمی‌رسیدند (ریشهٔ مکمل حادثهٔ
    ۰۵:۲۷: ۳۵ چانک غایب از melka-live)."""
    old_static = f"{STORE}/next.old/static"
    new_static = f"{WS}/.next/static"
    standalone_static = f"{WS}/.next/standalone/.next/static"
    if not os.path.isdir(old_static):
        return 0
    copied = 0
    for root, _dirs, files in os.walk(old_static):
        rel = os.path.relpath(root, old_static)
        for name in files:
            src = os.path.join(root, name)
            dst = os.path.join(new_static, rel, name)
            dst_sa = os.path.join(standalone_static, rel, name)
            for d in (dst, dst_sa):
                if os.path.exists(d):
                    continue
                try:
                    os.makedirs(os.path.dirname(d), exist_ok=True)
                    shutil.copy2(src, d)
                    if d == dst:
                        copied += 1
                except OSError:
                    pass  # بهترین-تلاش — نبود یک چانک قدیمی، دیپلوی را نمی‌بندد
    return copied


def ensure_standalone_static_parity() -> int:
    """DIR-STATIC-404-RACE — خوددرمانی پایداری استاتیک standalone.
    هر پروندهٔ ‎WS/.next/static که در ‎WS/.next/standalone/.next/static
    نیست، همان‌جا کپی می‌شود (content-hash ⇒ افزودهٔ امن). ریشه: cp -r
    در build-with-parking با نوشتن دیرهنگام استاتیک مسابقه می‌داد
    (۴ چانک نسل تازه در حادثهٔ ۰۵:۲۷ جا ماند) و مبدأ درخت زنده فقط
    standalone است ⇒ هر غیبتی = ۴۰۴ ابدی برای مرورگر. خروجی: شمار
    پرونده‌های ترمیم‌شده."""
    src_root = f"{WS}/.next/static"
    dst_root = f"{WS}/.next/standalone/.next/static"
    if not os.path.isdir(src_root):
        return 0
    fixed = 0
    for root, _dirs, files in os.walk(src_root):
        rel = os.path.relpath(root, src_root)
        for name in files:
            src = os.path.join(root, name)
            dst = os.path.join(dst_root, rel, name)
            if os.path.exists(dst):
                continue
            try:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(src, dst)
                fixed += 1
            except OSError:
                pass
    if fixed:
        log(f"standalone-static-parity: {fixed} فایل غایب ترمیم شد (dir-static-404-race)")
    return fixed


def probe_static_chunk() -> bool | None:
    """شورا · گام اول · بند ۱ — پروب زندهٔ چانک استاتیک.
    DIR-STATIC-404-RACE: همهٔ چانک‌های ارجاع‌شده در HTML صفحهٔ هوم پروب
    می‌شوند (نه فقط نخستین) — در حادثهٔ ۰۵:۲۷ نخستین چانک ۲۰۰ بود و
    چانکِ شکسته (۷۴۲۷b5ca… — جزیرهٔ AuthFlow) فقط با ناوبری ظاهر
    می‌شد. True=همه ۲۰۰ · False=حداقل یک ۴۰۴ · None=نامشخص."""
    import re
    import urllib.request
    paths: list[str] = []
    try:
        with urllib.request.urlopen("http://127.0.0.1:3000/", timeout=10) as r:
            html = r.read().decode("utf-8", "replace")
        paths = list(dict.fromkeys(re.findall(r"/_next/static/[A-Za-z0-9_./-]+?\.(?:js|css|woff2?)", html)))[:20]
        if not paths:
            return None
        bad: list[str] = []
        for url in paths:
            try:
                req = urllib.request.Request(f"http://127.0.0.1:3000{url}")
                with urllib.request.urlopen(req, timeout=10) as r2:
                    if r2.status != 200:
                        bad.append(url)
            except Exception as e:
                code = getattr(e, "code", None)
                if code == 404:
                    bad.append(url)
                else:
                    ev("chunk_probe", path=url, status=code if code is not None else "error", error=str(e)[:120])
                    return None
        if bad:
            ev("chunk_probe", bad=bad, probed=len(paths))
            return False
        ev("chunk_probe", probed=len(paths), status=200)
        return True
    except Exception as e:
        code = getattr(e, "code", None)
        ev("chunk_probe", path=paths[0] if paths else "unknown", status=code if code is not None else "error", error=str(e)[:120])
        return False if code == 404 else None


def revive_stack_if_dead():
    """DIR-PN080-001 (درس شب ۲۰۲۶-۱۱-۲۰): اگر deploy-done نیامد، ریشه معمولاً
    socket-master/watchdog مرده یا سرور تغییرعنوان‌یافتهٔ کهنه است که پورت
    ۳۰۰۰ را گروگان گرفته. درمان: کشتن سرور کهنه (الگوی تغییرعنوان‌آگاه) +
    زنده‌سازی زنجیرهٔ نگهبان → socket-master → سرور تازه از درخت تازه."""
    import subprocess as _sp
    try:
        # ۱) سرورهای کهنهٔ تغییرعنوان‌یافته (cmdline = "next-server (v16.1.3)") —
    #    pkill -f "standalone/server.js" آن‌ها را نمی‌بیند (ریشهٔ drift امشب)
        _sp.run(["pkill", "-f", "next-server \\(v"], capture_output=True, timeout=10)
        _sp.run(["pkill", "-f", "standalone/server.js"], capture_output=True, timeout=10)
        # ۲) نگهبان زنده است؟ (خودش socket-master را در حلقه‌اش احیا می‌کند)
        r = _sp.run(["pgrep", "-f", "scripts/prod-watchdog.sh"], capture_output=True, text=True, timeout=10)
        watchdog_alive = bool(r.stdout.strip())
        if not watchdog_alive:
            log("revive: نگهبان production مرده — استارت دوباره (start-prod-daemon)")
            _sp.Popen(["setsid", "python3", f"{REPO}/scripts/start-prod-daemon.py"],
                      stdout=_sp.DEVNULL, stderr=_sp.DEVNULL, start_new_session=True, cwd="/")
        else:
            log("revive: نگهبان زنده است — کشتن سرور کهنه کافی است (socket-master دوباره اسپاون می‌کند)")
        # ۳) socket-master مرده اما نگهبان زنده؟ حلقهٔ نگهبان تا ۱ث بعد تلاش می‌کند — کافی است.
        return True
    except Exception as e:
        log(f"revive ERR: {e}")
        return False


def restart_and_verify(bid: str, timeout_s: int = 90) -> bool:
    """DIR-STATIC-500-002: سواپ بدون ری‌استارت = مرگ سرو‌دهی (چانک BUILD_ID-hash
    هر بیلد عوض می‌شود چون timestamp داخل باندل پخته می‌شود). این دیمن اکنون
    خودش ری‌استارت Blue/Green را تضمین می‌کند و تا همگرایی live==disk صبر
    می‌کند — وابسته به هیچ عاملی از بیرون نیست."""
    import urllib.request
    RUNTIME = f"{REPO}/upload/.runtime"
    # ─── DIR-RESURRECT-BUILD-001-b (درس سه verify_failed کاذب: ۱۵:۵۴ و ۱۷:۲۸ و
    # ۱۷:۴۰ ۲۰۲۶-۱۲-۳۰): فرزندِ سرور از درخت زندهٔ melka-live اسپاون می‌شود؛ اگر فرمانِ
    # ری‌استارت پیش از پایان سنکِ آن درخت فرستاده شود، فرزندِ تازه از بیلد کهنه
    # بالا می‌آید → live≠disk تا پایان هر دو پنجره → convergence_failed کاذب
    # (امضای یکسان در هر سه حادثه؛ در سومین حادثه درخت زنده ۱۳ ثانیه پس از
    # تسلیم دیمن آماده شد — سنک کامل زیر بار دیسک تا ۸+ دقیقه طول می‌کشد).
    # درمان: پیش‌انتظار تا ۶۰۰ث برای مهر همگامی درخت زنده (bid یکسان) + فرصت
    # آخر پس از پنجرهٔ دوم.
    LIVE_STAMP = "/home/z/melka-live/.melka-live-complete"
    def _live_stamp_bid() -> str:
        try:
            with open(LIVE_STAMP) as _f:
                return _f.read().strip().split("|")[0]
        except OSError:
            return ""
    _t_live = time.time()
    while time.time() - _t_live < 600:
        if _live_stamp_bid() == bid:
            log("live-tree stamp ready (melka-live == bid)")
            break
        time.sleep(2.0)
    else:
        log("WARN: مهر درخت زنده در ۶۰۰ث هم‌راستا نشد — فرمان ری‌استارت با این حال فرستاده می‌شود (چرخهٔ بعدی دیمن پوشش می‌دهد)")
    t0 = time.time()
    try:
        with open(f"{RUNTIME}/pn054-cmd", "w") as f:
            f.write('{"cmd":"restart"}')
        log("restart cmd sent to socket-master (pn054)")
    except OSError as e:
        log(f"ERR send restart cmd: {e}")
        return False
    # انتظار برای deploy-done تازه (mtime > t0) — نه نشانگر کهنه
    deadline = t0 + timeout_s
    deployed = False
    while time.time() < deadline:
        try:
            if os.path.getmtime(f"{RUNTIME}/pn054-deploy-done") > t0:
                deployed = True
                break
        except OSError:
            pass
        time.sleep(1.0)
    if not deployed:
        log(f"WARN: deploy-done تازه در {timeout_s}s نیامد — احیای زنجیرهٔ نگهبان (DIR-PN080)")
        revive_stack_if_dead()
        # پس از احیا، پنجرهٔ دومی برای deploy-done
        deadline2 = time.time() + 60
        while time.time() < deadline2:
            try:
                if os.path.getmtime(f"{RUNTIME}/pn054-deploy-done") > t0:
                    deployed = True
                    break
            except OSError:
                pass
            time.sleep(1.0)
    # راستی‌آزمایی نهایی: buildId زنده == دیسک
    # شورا · گام اول (۲۰۲۶-۱۲-۳۰): صبر دو مرحله‌ای — درس رخداد شفاف دیروز:
    # فرزند گاهی دیرتر از پنجرهٔ ۶۰ثانیه بالا می‌آمد و VERIFY-FAILED کاذب ثبت
    # می‌شد؛ سپس (اگر باز هم همگرا نشد) همان درمانِ تجربه‌شده (ری‌استارت فرزند)
    # خودکار اجرا می‌شود و پنجرهٔ دومی وارسی می‌شود.
    import json as _json

    def wait_convergence(rounds: int) -> bool:
        for _ in range(rounds):
            try:
                with urllib.request.urlopen("http://127.0.0.1:3000/api/version", timeout=5) as r:
                    live = _json.loads(r.read().decode()).get("buildId", "")
                if live == bid:
                    log(f"RESTART-VERIFIED: live buildId == {bid}")
                    return True
                log(f"drift transient: live={live} disk={bid} — انتظار…")
            except Exception:
                pass
            time.sleep(2.0)
        return False

    if wait_convergence(60):  # مرحلهٔ ۱ — ۲ دقیقه صبر
        return True
    log("WARN: همگرایی در پنجرهٔ نخست نیامد — ری‌استارت فرزند (درمان تجربه‌شده) و پنجرهٔ دوم…")
    ev("convergence_slow", action="restart_child_second_window", disk=bid)
    revive_stack_if_dead()
    if wait_convergence(90):  # مرحلهٔ ۲ — پس از ری‌استارت فرزند، ۳ دقیقه صبر
        ev("convergence_after_child_restart", disk=bid)
        return True
    # ─── فرصت آخر (DIR-RESURRECT-BUILD-001-b): درخت زنده ممکن است در همین
    # لحظه آماده شده باشد (حادثهٔ ۱۷:۴۰: دیمن ۱۳ ثانیه زودتر از مهر تسلیم
    # شد) — یک ری‌استارت نهایی و پنجرهٔ کوتاه.
    if _live_stamp_bid() == bid:
        log("last-chance: درخت زنده اکنون آماده است — ری‌استارت نهایی…")
        try:
            with open(f"{RUNTIME}/pn054-cmd", "w") as f:
                f.write('{"cmd":"restart"}')
            if wait_convergence(30):
                ev("convergence_last_chance", disk=bid)
                return True
        except OSError:
            pass
    log(f"FAIL: live buildId پس از ری‌استارت همگرا نشد (disk={bid}) — next.old محفوظ می‌ماند")
    ev("convergence_failed", disk=bid)
    return False


def main():
    # پاک‌سازی تهدیدهای دیسک در پس‌زمینه حین بیلد
    import threading
    stop = threading.Event()

    def guard():
        while not stop.wait(30):
            kill_mirror_threats()
            try:
                for f in os.listdir(f"{REPO}/backups"):
                    if f.startswith("backup-") and f.endswith(".db"):
                        p = f"{REPO}/backups/{f}"
                        sz = os.path.getsize(p)
                        if sz > 100_000_000:
                            os.remove(p)
                            log(f"guard: removed rootfs backup {f} ({sz//2**20}MB)")
            except Exception:
                pass

    t = threading.Thread(target=guard, daemon=True)
    t.start()
    ev("daemon_start")
    rc = run()
    stop.set()
    ev("daemon_exit", rc=rc)
    sys.exit(rc)


def daemonize():
    pid = os.fork()
    if pid > 0:
        os.waitpid(pid, 0)
        print("ws-build daemonized")
        return
    os.setsid()
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    if os.fork() > 0:
        os._exit(0)
    devnull = os.open(os.devnull, os.O_RDWR)
    for fd in (0, 1, 2):
        os.dup2(devnull, fd)
    main()


if __name__ == "__main__":
    # DIR-STATIC-500-001: --foreground برای فراخوانی همگام از نگهبان‌ها
    # (heal-deploy / prod-watchdog) — بدون دوبار fork، خروجی همزمان.
    if len(sys.argv) > 1 and sys.argv[1] == "--foreground":
        sys.exit(main())
    daemonize()
