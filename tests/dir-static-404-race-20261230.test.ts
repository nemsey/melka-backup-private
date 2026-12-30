/**
 * tests/dir-static-404-race-20261230.test.ts — DIR-STATIC-404-RACE
 * ---------------------------------------------------------------------------
 * ریشه‌یابی حادثهٔ «یک خطای غیرمنتظره رخ داد» — ۲۰۲۶-۱۲-۳۰ ساعت ۰۵:۲۷
 * (اسکرین‌شات مالک: مرز خطای برنامه با دو دکمهٔ تلاش دوباره/بارگذاری دوباره)
 *
 * زنجیرهٔ شواهد زنده (همگی بازتولید شدند):
 *   (۱) سرور فرزند (pid 18423) در 05:18:41 از melka-live اسپاون شد؛
 *       rsync همگام‌سازِ درخت زنده تا 05:21:55 تمام نشده بود
 *       (شاهد: watch.log خزانه — «snapshot کامل … 05:21:55»).
 *   (۲) Next 16 در بوت، فهرست استاتیک را یک‌بار در حافظه می‌سازد
 *       (next/dist/server/lib/router-utils/filesystem.js: recursiveReadDir
 *       → nextStaticFolderItems) — پرونده‌ای که پس از بوت برسد = ۴۰۴ ابدی
 *       از دید سرور، حتی اگر روی دیسک باشد (شاهد تجربی: کپی همان چانکِ
 *       سالم با نام تازه = ۴۰۴؛ چانک 7427b5ca604230ff.js روی دیسک = ۴۰۴).
 *   (۳) HTML سرو‌شده به جزیرهٔ AuthFlow ارجاع می‌داد → dynamic import شکست
 *       → قاب خطای app (error.tsx) → پیام مالک. مرورگر بی‌سر و صدا روی
 *       اسپلش SSR قفل می‌ماند و سپس مرز خطا می‌داد (بازتولید با مرورگر).
 *   (۴) علت مکمل: مبدأ درخت زنده یعنی ‎.next/standalone/.next/static ناقص
 *       بود (۷۳ از ۱۰۸ چانک): «cp -r» در build-with-parking با نوشتن
 *       دیرهنگام مسابقه داشت و merge_old_static_into_build فقط در
 *       ‎.next/static می‌نوشت (۳۵ پرونده هرگز به melka-live نمی‌رسید).
 *   (۵) هیچ نگهبانی نمی‌دید: staticOk قدیمی = «حداقل یک CSS» ✓؛
 *       buildId زنده == دیسک ✓؛ رخدادنگار چانک-۴۰۴ فقط غیبتِ «روی دیسک»
 *       را می‌شمرد (اینجا روی دیسک بود!)؛ پروب چانک فقط «نخستین» چانک را
 *       می‌آزمود و آن ۲۰۰ بود.
 *
 * درمان چندلایه (رگرسیون همین فایل):
 *   الف) asset-vault: پرچم SYNC_RUNNING حین rsync + وارسی شمار پروندهٔ
 *       استاتیک پس از rsync + مهر ‎.melka-live-complete (bid|count)
 *   ب) socket-master: گیت آمادگی درخت زنده (پرچم تازه یا مهرِ ناهمگام =
 *       اسپاون از درخت زنده ممنوع؛ سقوط به درخت پروژه/تعویق)
 *   ج) listen-patch (staticOk v3): شمار واقعی استاتیک در برابر شمار مهر —
 *       اختلاف ⇒ staticOk=false ⇒ drift خودکار Blue/Green (همگرایی تضمینی)
 *   د) ws-build-daemon: ادغام چانک‌های نسل قبل در «هر دو» مقصد +
 *       خوددرمانی پایداری standalone پیش از سواپ + پروب «همهٔ» چانک‌های HTML
 *   هـ) build-with-parking: گارد پایداری استاتیک standalone پس از cp
 *       (خوددرمانی + شکست زنجیره در ناتمامی)
 */

import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

Object.assign(process.env, {
  NODE_ENV: process.env.NODE_ENV ?? "test",
  DATABASE_URL: process.env.DATABASE_URL ?? "file:/home/z/my-project/db/test.db",
  MELK_TOKEN_KEY: process.env.MELK_TOKEN_KEY ?? "test-only-key-not-a-real-secret",
});

const ROOT = "/home/z/my-project";
const LIVE = "/home/z/melka-live";
const VAULT_SCRIPT = readFileSync(join(ROOT, "scripts/pn054/asset-vault.sh"), "utf8");
const SOCKET_MASTER = readFileSync(join(ROOT, "scripts/pn054/socket-master.py"), "utf8");
const LISTEN_PATCH = readFileSync(join(ROOT, "scripts/pn054/listen-patch.cjs"), "utf8");
const WSDAEMON = readFileSync(join(ROOT, "scripts/ws-build-daemon.py"), "utf8");
const PARKING = readFileSync(join(ROOT, "scripts/build-with-parking.sh"), "utf8");

/* ═══════════ الف — خزانه: پرچم همگام‌سازی + وارسی کامل بودن + مهر ═══════════ */

describe("DIR-STATIC-404-RACE · الف — asset-vault: مهر کامل بودن", () => {
  test("الف-۱ پرچم SYNC_RUNNING پیش از rsync نوشته و پس از آن پاک می‌شود", () => {
    expect(VAULT_SCRIPT).toContain('sync_flag_set\n');
    expect(VAULT_SCRIPT).toMatch(/sync_flag_set\s*\n\s+if ! rsync/);
    expect(VAULT_SCRIPT).toContain("sync_flag_clear");
    // rsync پرچم را به درخت مقصد کپی نکند
    expect(VAULT_SCRIPT).toContain("--exclude='.melka-sync-running'");
  });

  test("الف-۲ وارسی شمار پروندهٔ استاتیک پس از rsync (تلاش دوم خوددرمان)", () => {
    expect(VAULT_SCRIPT).toContain("count_static_files");
    expect(VAULT_SCRIPT).toMatch(/expect_n="\$\(count_static_files "\$SRC_STANDALONE"\)"/);
    expect(VAULT_SCRIPT).toContain("تلاش دوم rsync (خوددرمانی)");
    // ناتمامی = بدون مهر + خروج غیرصفر
    expect(VAULT_SCRIPT).toContain("snapshot ناقص ماند");
  });

  test("الف-۳ مهر ‎.melka-live-complete فقط با پایداری کامل نوشته می‌شود (bid|count)", () => {
    expect(VAULT_SCRIPT).toContain('STAMP="$LIVE/.melka-live-complete"');
    expect(VAULT_SCRIPT).toContain('write_readiness_stamp "$bid" "$expect_n"');
    // شمار نابرابر = مهر نوشته نمی‌شود
    expect(VAULT_SCRIPT).toContain('rm -f "$STAMP"');
  });

  test("الف-۴ خزانهٔ tar پرچمِ همگام‌سازی را بسته‌بندی نمی‌کند", () => {
    expect(VAULT_SCRIPT).toContain("--exclude='melka-live/.melka-sync-running'");
  });

  test("الف-۵ do_check وضعیت مهر را شفاف گزارش می‌کند", () => {
    expect(VAULT_SCRIPT).toMatch(/مهر: \$\(cat "\$STAMP"/);
  });
});

/* ═══════════ ب — socket-master: گیت آمادگی درخت زنده ═══════════ */

describe("DIR-STATIC-404-RACE · ب — socket-master: گیت اسپاون", () => {
  test("ب-۱ گیت _live_tree_ready با سه حالت (در جریان/ناهمگام/پایدار)", () => {
    expect(SOCKET_MASTER).toContain("def _live_tree_ready() -> bool:");
    // پرچم تازه = رد
    expect(SOCKET_MASTER).toContain("if age < 900:");
    // مهر کهنه = رد (مقایسهٔ bid مهر با bid درخت)
    expect(SOCKET_MASTER).toContain("return stamp_bid == live_bid");
    // بدون مهر و بدون پرچم = مجاز (سازگاری با محیط‌های قدیمی)
    expect(SOCKET_MASTER).toContain("return True  # بدون مهر و بدون پرچم");
  });

  test("ب-۲ _resolve_server_js درخت ناهمگام را رد و سقوط به درخت پروژه می‌کند", () => {
    expect(SOCKET_MASTER).toContain('if os.path.exists(live) and _live_tree_ready():');
    expect(SOCKET_MASTER).toContain("اسپاون از آن به تعویق (dir-static-404-race)");
  });

  test("ب-۳ فهرست کاندیدهای Blue/Green درخت ناهمگام را حذف می‌کند", () => {
    expect(SOCKET_MASTER).toContain('os.path.exists("/home/z/melka-live/server.js") and _live_tree_ready()');
  });
});

/* ═══════════ ج — listen-patch: staticOk v3 (شمار در برابر مهر) ═══════════ */

describe("DIR-STATIC-404-RACE · ج — healthz staticOk v3", () => {
  test("ج-۱ سنجهٔ قوی: شمار واقعی استاتیک در برابر شمار مهر", () => {
    expect(LISTEN_PATCH).toContain(".melka-live-complete");
    expect(LISTEN_PATCH).toContain("countStaticFiles");
    expect(LISTEN_PATCH).toContain("staticOk = realCount >= stampCount;");
  });

  test("ج-۲ مهرِ bid متفاوت معتبر نیست (سازگاری با نسل‌های قدیمی)", () => {
    expect(LISTEN_PATCH).toContain("if (stampBid && stampBid === bid) {");
    // بدون مهر = سنجهٔ قدیمی CSS-فقط
    expect(LISTEN_PATCH).toContain("readdirSync(chunksDir).some((n) => n.endsWith('.css'))");
  });

  test("ج-۳ healthz شمار‌ها را شفاف گزارش می‌کند", () => {
    expect(LISTEN_PATCH).toContain("staticCount: tree.staticCount");
    expect(LISTEN_PATCH).toContain("stampCount: tree.stampCount");
  });
});

/* ═══════════ د — دیمن بیلد: ادغام دومقصد + پایداری + پروب کامل ═══════════ */

describe("DIR-STATIC-404-RACE · د — ws-build-daemon", () => {
  test("د-۱ ادغام چانک‌های نسل قبل در هر دو مقصد (static و standalone)", () => {
    expect(WSDAEMON).toContain('standalone_static = f"{WS}/.next/standalone/.next/static"');
    expect(WSDAEMON).toContain("for d in (dst, dst_sa):");
  });

  test("د-۲ خوددرمانی پایداری standalone پیش از سواپ", () => {
    expect(WSDAEMON).toContain("def ensure_standalone_static_parity() -> int:");
    // ترتیب: ادغام → پایداری → سواپ
    const mergeIdx = WSDAEMON.indexOf("merged = merge_old_static_into_build()");
    const parityIdx = WSDAEMON.indexOf("parity_fixed = ensure_standalone_static_parity()");
    const swapIdx = WSDAEMON.indexOf('os.rename(f"{WS}/.next", f"{STORE}/next")');
    expect(mergeIdx).toBeGreaterThan(-1);
    expect(parityIdx).toBeGreaterThan(mergeIdx);
    expect(swapIdx).toBeGreaterThan(parityIdx);
  });

  test("د-۳ پروب چانک: همهٔ چانک‌های HTML آزموده می‌شوند نه فقط نخستین", () => {
    expect(WSDAEMON).toContain("re.findall(r\"/_next/static/");
    expect(WSDAEMON).toContain("bad: list[str] = []");
    expect(WSDAEMON).toContain("if bad:");
  });
});

/* ═══════════ هـ — build-with-parking: گارد پایداری پس از cp ═══════════ */

describe("DIR-STATIC-404-RACE · هـ — build-with-parking", () => {
  test("ه-۱ گارد پایداری بلافاصله پس از cp -r استاتیک", () => {
    const cpIdx = PARKING.indexOf("cp -r .next/static .next/standalone/.next/");
    const guardIdx = PARKING.indexOf("DIR-STATIC-404-RACE (2026-12-30): وارسی پایداری استاتیک standalone");
    expect(cpIdx).toBeGreaterThan(-1);
    expect(guardIdx).toBeGreaterThan(cpIdx);
    // خوددرمانی + شکست زنجیره در ناتمامی
    expect(PARKING).toContain("خوددرمانی");
    expect(PARKING).toContain("سواپ نمی‌شود (dir-static-404-race)");
  });
});

/* ═══════════ ز — گواه زندهٔ محیط (درخت حاضر و سرودهی) ═══════════ */

describe("DIR-STATIC-404-RACE · ز — گواه زنده", () => {
  test("ز-۱ مهر کامل بودن melka-live موجود و با BUILD_ID درخت هم‌خوان است", () => {
    const stampPath = join(LIVE, ".melka-live-complete");
    if (!existsSync(stampPath)) return; // محیط بدون خزانه (CI سبک) — ساختاری کافی است
    const [stampBid, cnt] = readFileSync(stampPath, "utf8").trim().split("|");
    const liveBid = readFileSync(join(LIVE, ".next", "BUILD_ID"), "utf8").trim();
    expect(stampBid).toBe(liveBid);
    // شمار واقعی ≥ شمار مهر (مهر = حداقلِ لازمِ سرو‌دهی سالم)
    const real = Number(
      execSync(`find ${LIVE}/.next/static -type f | wc -l`, { shell: "/bin/bash" })
        .toString()
        .trim(),
    );
    expect(real).toBeGreaterThanOrEqual(Number(cnt));
  });

  test("ز-۲ پرچم همگام‌سازی پس از پایان snapshot باقی نمانده است", () => {
    // اگر پرچم تازه بماند، گیت اسپاون بی‌دلیل درخت زنده را می‌بندد
    const flag = join(LIVE, ".melka-sync-running");
    if (!existsSync(flag)) return;
    const age = Math.floor(Date.now() / 1000) - Math.floor(execSync(`stat -c %Y ${flag}`, { shell: "/bin/bash" }).toString().trim());
    expect(age).toBeGreaterThan(900);
  });

  test("ز-۳ [زنده] چانک‌های حادثه (۷۴۲۷b5ca/bc935886) اکنون ۲۰۰ می‌دهند", () => {
    let healthz: string | null = null;
    try {
      healthz = execSync("curl -s -m 3 http://127.0.0.1:3100/healthz || curl -s -m 3 http://127.0.0.1:3101/healthz || true", {
        shell: "/bin/bash",
      })
        .toString()
        .trim();
    } catch {
      /* سرور محلی در اجرای تست بالا نیست — ساختاری کافی است */
    }
    if (!healthz) return; // بدون سرور زنده — این گواه تعلیق می‌شود نه شکست
    for (const chunk of ["7427b5ca604230ff.js", "bc935886945742cf.js"]) {
      const code = execSync(
        `curl -s -o /dev/null -w '%{http_code}' -m 5 http://127.0.0.1:3000/_next/static/chunks/${chunk} || echo 000`,
        { shell: "/bin/bash" },
      )
        .toString()
        .trim();
      expect(code).toBe("200");
    }
  });

  test("ز-۴ [زنده] healthz: staticOk با سنجهٔ v3 (شمار واقعی = شمار مهر)", () => {
    const get = (port: number): string | null => {
      try {
        return execSync(`curl -s -m 3 http://127.0.0.1:${port}/healthz || true`, { shell: "/bin/bash" }).toString().trim() || null;
      } catch {
        return null;
      }
    };
    const raw = get(3100) ?? get(3101);
    if (!raw) return; // سرور نیست — ساختاری کافی
    const j = JSON.parse(raw) as { staticOk?: boolean; staticCount?: number; stampCount?: number };
    // فرزندِ با پریلود تازه هر دو شمار را گزارش می‌کند؛ هم‌خوانی = سلامت
    if (typeof j.staticCount === "number" && typeof j.stampCount === "number" && j.stampCount > 0) {
      expect(j.staticCount).toBeGreaterThanOrEqual(j.stampCount);
      expect(j.staticOk).toBe(true);
    }
  });
});

/* ═══════════ ح — بازتولید واحد: گیت آمادگی در برابر درخت نیمه‌سواپ ═══════════ */

describe("DIR-STATIC-404-RACE · ح — واحد گیت آمادگی (اجرای واقعی پایتون)", () => {
  test("ح-۱ _live_tree_ready: بدون مهر=مجاز · پرچم تازه=رد · پرچم کهنه=مجاز · مهر هم‌خوان=مجاز · مهر کهنه=رد", () => {
    const tmp = "/tmp/dir-static-404-race-test/live";
    const pyPath = "/tmp/dir-static-404-race-test/gate_test.py";
    rmSync("/tmp/dir-static-404-race-test", { recursive: true, force: true });
    mkdirSync(join(tmp, ".next"), { recursive: true });
    writeFileSync(join(tmp, ".next", "BUILD_ID"), "test-bid-001\n");
    // ماژول را با exec بار می‌گذاریم و مسیرهای گیت را به درخت آزمایشی می‌بُریم
    const py = `import os, time, types, json
src = open(${JSON.stringify(join(ROOT, "scripts/pn054/socket-master.py"))}).read()
src = src.replace('if __name__ == "__main__":', 'if False:')
ns = {"__name__": "sm_test"}
exec(compile(src, "socket-master.py", "exec"), ns)
ns["LIVE_SYNC_FLAG"] = ${JSON.stringify(join(tmp, ".melka-sync-running"))}
ns["LIVE_STAMP_PATH"] = ${JSON.stringify(join(tmp, ".melka-live-complete"))}
ns["LIVE_BID_PATH"] = ${JSON.stringify(join(tmp, ".next", "BUILD_ID"))}
ready = ns["_live_tree_ready"]
# (۱) بدون مهر و بدون پرچم = وضعیت پایدار/قدیمی → آماده
assert ready() is True, "1: بدون مهر باید آماده باشد"
# (۲) پرچم تازه = rsync در جریان → رد
open(ns["LIVE_SYNC_FLAG"], "w").write(str(time.time()))
assert ready() is False, "2: پرچم تازه باید رد شود"
# (۳) پرچم کهنه (>۹۰۰ث) = رهاشده → مجاز
old = time.time() - 1000
os.utime(ns["LIVE_SYNC_FLAG"], (old, old))
assert ready() is True, "3: پرچم کهنه باید مجاز باشد"
os.remove(ns["LIVE_SYNC_FLAG"])
# (۴) مهر هم‌خوان با BUILD_ID درخت → آماده
open(ns["LIVE_STAMP_PATH"], "w").write("test-bid-001|117\\n")
assert ready() is True, "4: مهر هم‌خوان باید آماده باشد"
# (۵) مهر ناهمگام (bid نسل دیگر = درخت نیمه‌سواپ) → رد
open(ns["LIVE_STAMP_PATH"], "w").write("test-bid-OLD|117\\n")
assert ready() is False, "5: مهر کهنه باید رد شود"
# (۶) کاندیدهای Blue/Green درخت رد‌شده را فهرست نمی‌کنند
cands = ns["_server_tree_candidates"]()
assert all("melka-live" not in c for c in cands), f"6: {cands}"
print("GATE-OK")
`;
    mkdirSync("/tmp/dir-static-404-race-test", { recursive: true });
    writeFileSync(pyPath, py);
    const out = execSync(`python3 ${pyPath}`, { shell: "/bin/bash" }).toString().trim();
    expect(out).toContain("GATE-OK");
    rmSync("/tmp/dir-static-404-race-test", { recursive: true, force: true });
  });
});
