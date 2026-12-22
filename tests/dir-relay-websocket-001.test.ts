/**
 * tests/dir-relay-websocket-001.test.ts — سوئیت تخصصی دستور شورا DIR-RELAY-WEBSOCKET-001
 * (P0 · 72 ساعت · طبقه فوق‌محرمانه · ۲۰۲۶-۱۲-۲۲)
 * ---------------------------------------------------------------------------
 * «مسئله کندی رله را با بازطراحی پروتکل حل کن — نه با جست‌وجوی سرویس جدید.
 *  هدف: کاهش ۱۰ تا ۵۰ برابری زمان انتقال.»
 *
 * سه لایه:
 *   ۱) پیمان‌های ساختاری روی اسکریپت تولیدی (عین الگوی نسل‌های قبل)
 *   ۲) رفتاری — اجرای واقعی: کش TTL با sqlite واقعی (شیم قرارداد CLI) ·
 *      بسته‌بندی ۲۰تایی روی سیم Brotli · نشانگرهای پرواز · پل WS زنده
 *      (سرور آزمون Node مستقل + پل node واقعی)
 *   ۳) واحدهای سرور — قاب‌بندی RFC6455 (relay-ws.ts) · گروه ۵تایی
 */

import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  existsSync,
  readFileSync,
  readdirSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import { createHash, createHmac } from "node:crypto";
import { buildRelayScript, buildInstallCommand } from "../src/lib/melk-api/relay-script";
import { wsEncodeFrame, wsDecodeFrame, RELAY_WS_GROUP, RELAY_WS_PATHS } from "../src/lib/melk-api/relay-ws";

const URL_BASE = "http://127.0.0.1:8901";
const install = buildInstallCommand(URL_BASE, "deadbeefcafe0123456789abcdef0123");
const core = buildRelayScript({
  serverUrl: URL_BASE,
  deviceId: "e2e-test-device",
  deviceSecret: "e2e-test-secret-0123456789abcdef",
  altServerUrl: "",
});

const T = mkdtempSync(join(tmpdir(), "relay-ws-001-"));
const corePath = join(T, "core-relay.sh");
writeFileSync(corePath, core, "utf8");

/** کد خالص bash — بدون خطوط کامنت (سوزن‌های اثباتِ ک باید کد باشند نه متن) */
function bashCodeOf(s: string): string {
  return s
    .split("\n")
    .filter((l) => !/^\s*#/.test(l))
    .join("\n");
}
const coreCode = bashCodeOf(core);
const installCode = bashCodeOf(install);

const BIN = join(import.meta.dir, "..", "scripts", "relay-ws-001", "bin");
const ENV = { ...process.env, PATH: `${BIN}:${process.env.PATH ?? ""}` };

/** اجرای غیرهمگام bash — سرورهای درون-تست (همان فرایند) هرگز بلوکه نمی‌شوند */
function runBash(scriptPath: string, env: NodeJS.ProcessEnv, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("bash", [scriptPath], { env });
    let out = "";
    p.stdout.on("data", (c: Buffer) => (out += c.toString("utf8")));
    p.stderr.on("data", (c: Buffer) => (out += c.toString("utf8")));
    const timer = setTimeout(() => {
      p.kill("SIGKILL");
      reject(new Error(`timeout after ${timeoutMs}ms: ${out.slice(0, 300)}`));
    }, timeoutMs);
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`rc=${code}: ${out.slice(0, 400)}`));
    });
  });
}

beforeAll(() => {
  execSync(`bash -n ${corePath}`, { stdio: "pipe" });
});

/* ═══════════════ فاز ۱ — جایگزینی Polling با WebSocket (P0) ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۱ — پل WebSocket جایگزین Polling", () => {
  test("سرور: گیت‌وی روی مسیر عین دستور ws://…/relay/ws + گروه ۵تایی (فاز ۴)", () => {
    expect((RELAY_WS_PATHS as readonly string[]).includes("/relay/ws")).toBe(true);
    expect(RELAY_WS_GROUP).toBe(5);
  });

  test("سرور: قاب‌بندی RFC6455 — رفت‌وبرگشت encode/decode (فریم ماسک‌شده کلاینت)", () => {
    const payload = Buffer.from('{"type":"ready","credit":10}', "utf8");
    const srvFrame = wsEncodeFrame(0x1, payload);
    const d1 = wsDecodeFrame(srvFrame);
    expect(d1).not.toBeNull();
    expect(d1!.payload.toString("utf8")).toBe('{"type":"ready","credit":10}');
    const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i & 3];
    const header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = 0x80 | payload.length;
    const cliFrame = Buffer.concat([header, mask, masked]);
    const d2 = wsDecodeFrame(cliFrame);
    expect(d2).not.toBeNull();
    expect(d2!.payload.toString("utf8")).toBe('{"type":"ready","credit":10}');
  });

  test("سرور: AuditLog عین متن دستور — relay:websocket:{state} · relay:cache:hit/miss", () => {
    const wsSrc = readFileSync(join(import.meta.dir, "..", "src/lib/melk-api/relay-ws.ts"), "utf8");
    expect(wsSrc).toContain("relay:websocket:");
    expect(wsSrc).toContain("relay:cache:hit");
    expect(wsSrc).toContain("relay:cache:miss");
  });

  test("اسکریپت: پل صفر-وابستگی ws-bridge.js تولید می‌شود (هرداک + مسیر /relay/ws)", () => {
    expect(core).toContain('cat > "$MELKA_HOME/ws-bridge.js" <<\'WSB_EOF\'');
    expect(core).toContain("'/relay/ws'");
    expect(core).toContain("wss://");
  });

  test("اسکریپت: احراز پل — همان قرارداد سه‌هدری PN-030/031 با بدنهٔ خالی", () => {
    expect(core).toContain("X-Melka-Relay-Device");
    expect(core).toContain("X-Melka-Timestamp");
    expect(core).toContain("X-Melka-Signature");
    expect(core).toContain("sha256Hex('')");
  });

  test("اسکریپت: ماسک اجباری فریم کلاینت RFC6455 + اتصال‌مجدد با backoff", () => {
    const js = extractBridge(core);
    expect(js).toContain("mask[i & 3]");
    expect(js).toContain("BACKOFF_MAX_MS");
    expect(js).toContain("reconnectCount");
  });

  test("اسکریپت: hb پل شمارنده‌های کش و شمار اتصال‌مجدد را می‌برد", () => {
    const js = extractBridge(core);
    expect(js).toContain("{ type: 'hb', reconnectCount:");
    expect(js).toContain("cacheHit");
    expect(js).toContain("cacheMiss");
  });

  test("اسکریپت: کنترل جریان اعتباری — ready/credit + برداشت اتمی ws-jobs", () => {
    const js = extractBridge(core);
    expect(js).toContain("{ type: 'ready', credit:");
    expect(coreCode).toContain("ws_collect_jobs()");
    expect(coreCode).toContain("ws_alive()");
  });

  test("اسکریپت: Fallback — قطع پل = بازگشت به مسیر poll نسل‌های قبل (پایداری حفظ)", () => {
    expect(coreCode).toContain('"/api/mobile-relay/poll"');
    expect(core).toContain("عقبهٔ پایدار فاز ۱");
    expect(coreCode).toContain("MELKA_WS:-enabled");
    expect(coreCode).toContain("WS_HB_FRESH_S=35");
  });

  test("اسکریپت: نگهداشت سبک حین پل (پرچم‌های boost/manifest/stealth + شکار فرصت‌طلبانه)", () => {
    expect(coreCode).toContain("light_poll()");
    expect(coreCode).toContain("WS_MAINT_POLL_S=25");
    expect(coreCode).toContain('apply_poll_flags "$RESP"');
  });
});

/* ═══════════════ فاز ۲ — فشرده‌سازی Brotli (P0) ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۲ — فشرده‌سازی Brotli/Gzip", () => {
  test("سطح Brotli در بازهٔ ۵..۸ عین دستور (پیش‌فرض ۶)", () => {
    expect(coreCode).toContain("BROTLI_Q=6");
  });

  test("زنجیرهٔ فشرده‌سازی سیم: br → gzip → خام (عقبهٔ صادقانه)", () => {
    expect(coreCode).toContain('brotli -q "$BROTLI_Q" -c');
    expect(coreCode).toContain('post_result_body "$f" "br"');
    expect(coreCode).toContain('post_result_body "$f" "gzip"');
    expect(coreCode).toContain("فشرده‌سازی Brotli ناموفق");
  });

  test("سرور: بازکردن خودکار br/gzip در هر دو اندپوینت نتیجه", () => {
    const batchSrc = readFileSync(
      join(import.meta.dir, "..", "src/app/api/mobile-relay/results-batch/route.ts"),
      "utf8"
    );
    const resultSrc = readFileSync(
      join(import.meta.dir, "..", "src/app/api/mobile-relay/result/route.ts"),
      "utf8"
    );
    expect(batchSrc).toContain("brotliDecompressSync");
    expect(resultSrc).toContain("brotliDecompressSync");
    expect(batchSrc).toContain('enc === "br"');
  });

  test("رفتاری: Brotli سطح ۵..۸ واقعاً حجم را می‌کاهد (شیم CLI قرارداد ترموکس)", () => {
    const page = (
      '<div class="advert-card"><h3>آپارتمان ۸۵ متری، سعادت‌آباد</h3><span>۲.۸ میلیارد تومان</span></div>\n'
    ).repeat(300);
    writeFileSync(join(T, "page.html"), page, "utf8");
    const out = execSync(`cat ${join(T, "page.html")} | ${BIN}/brotli -q 6 -c | wc -c`, {
      env: ENV,
      stdio: ["ignore", "pipe", "pipe"],
    })
      .toString()
      .trim();
    const raw = Buffer.byteLength(page);
    const compressed = Number(out);
    expect(compressed).toBeGreaterThan(100);
    expect(compressed / raw).toBeLessThan(0.3); // کاهش ≥۷۰٪ (۵۰۰KB ← ۱۰۰KB عین دستور)
  });
});

/* ═══════════════ فاز ۳ — Batching (P0) ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۳ — بسته‌های ۲۰تایی", () => {
  test("اندازهٔ بسته عین دستور: RESULTS_BATCH_MAX=20", () => {
    expect(coreCode).toContain("RESULTS_BATCH_MAX=20");
    expect(coreCode).toContain("FLUSH_MIN=20");
  });

  test("کشف اندپوینت بسته‌ای + عقبهٔ /result سرورهای نسل ≤T", () => {
    expect(coreCode).toContain('"/api/mobile-relay/results-batch"');
    expect(coreCode).toContain('"/api/mobile-relay/result"');
    expect(coreCode).toContain("batch_endpoint_mode()");
    expect(core).toContain("404");
  });

  test("سرور: اندپوینت POST /api/mobile-relay/results-batch آرایه می‌پذیرد", () => {
    const batchSrc = readFileSync(
      join(import.meta.dir, "..", "src/app/api/mobile-relay/results-batch/route.ts"),
      "utf8"
    );
    expect(batchSrc).toContain("Array.isArray(parsed)");
    expect(batchSrc).toContain("RELAY_RESULTS_BATCH");
  });

  test("رفتاری: بسته‌بندی ۲۰تایی در drain_spool — بیست فایل = یک POST (سیم Brotli واقعی)", async () => {
    const sdir = mkdtempSync(join(tmpdir(), "spool-"));
    const srv = mkdtempSync(join(tmpdir(), "srvbatch-"));
    for (let i = 0; i < 23; i++) {
      writeFileSync(
        join(sdir, `${1000 + i}.json`),
        JSON.stringify({ id: `job-${i}`, httpStatus: 200, bodyB64: "" }),
        "utf8"
      );
    }
    const posts: string[] = [];
    const encs: string[] = [];
    const zlib = require("node:zlib") as typeof import("node:zlib");
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        const raw = Buffer.concat(chunks);
        const enc = String(req.headers["content-encoding"] ?? "").toLowerCase();
        encs.push(enc);
        let body: string;
        if (enc === "br") body = zlib.brotliDecompressSync(raw).toString("utf8");
        else if (enc === "gzip") body = zlib.gunzipSync(raw).toString("utf8");
        else body = raw.toString("utf8");
        posts.push(body);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            ok: true,
            results: JSON.parse(body).map((r: { id: string }) => ({ id: r.id, ok: true, status: 200 })),
          })
        );
      });
    });
    await new Promise<void>((ready) => {
      server.listen(0, "127.0.0.1", () => ready());
    });
    const port = (server.address() as { port: number }).port;
    const harness = [
      "set -u",
      `MELKA_HOME="${srv}"`,
      `SERVER_URL="http://127.0.0.1:${port}"`,
      'DEVICE_ID="e2e-test-device"; DEVICE_SECRET="e2e-test-secret-0123456789abcdef"',
      `UA="test-ua"; RELAY_DEBUG="${join(T, "dbg.log")}"; DEBUG_MAX=524288`,
      "CLOCK_OFFSET=0; REQ_TIMES=(); RATE_MAX=2000; GZIP_THRESHOLD=1",
      "RESULT_ATTEMPTS=3; RESULT_BACKOFF=(2 6)",
      `BATCH_MODE_FILE="${join(srv, "mode")}"`,
      `CACHE_EVENTS="${join(srv, "ce")}"; CACHE_COUNTERS="${join(srv, "cc")}"; CACHE_HIT=0; CACHE_MISS=0`,
      "BROTLI_Q=6; RESULTS_BATCH_MAX=20; LAST_FLUSH=0",
      "FLUSH_MIN=20; FLUSH_BYTES=6000000; FLUSH_AGE_S=4",
      "MSG_RECV=0; MSG_SENT=0; SERVED=0; ERRORS=0; BATCHES=0; LOOPS=0",
      "ARM_RATE_CURRENT=60; ARM_CONC=5; ARM_WAF_STREAK=0; ARM_HEALTHY_STREAK=0",
      "STEALTH=0; BOOST_MODE=0; URL_IDX=0",
      "log() { :; }",
      "sha256hex() { openssl dgst -sha256 -hex | sed 's/^.*= //'; }",
      'hmac_hex() { openssl dgst -sha256 -hmac "$DEVICE_SECRET" -hex | sed "s/^.*= //"; }',
      "debug_rotate() { :; }",
      'cur_url() { printf \'%s\' "$SERVER_URL"; }',
      "rate_gate() { :; }",
      "arm_healthy() { :; }",
      'need_cmd() { command -v "$1" >/dev/null 2>&1; }',
      "cache_flush_counters() { :; }",
      "curl_err_desc() { echo \"code $1\"; }",
      "offline_store() { return 1; }",
      "store_failed() { :; }",
      `sed -n '/^signed_curl()/,/^}/p; /^signed_curl_file()/,/^}/p; /^batch_endpoint_mode()/,/^}/p; /^post_result_body()/,/^}/p; /^post_result_json()/,/^}/p; /^submit_batch_raw()/,/^}/p; /^post_results()/,/^}/p; /^drain_spool()/,/^}/p' ${corePath} > ${join(srv, "extract.sh")}`,
      `. ${join(srv, "extract.sh")}`,
      `drain_spool "${sdir}" "force"`,
      `echo "FILES_LEFT=$(ls ${sdir}/*.json 2>/dev/null | wc -l)"`,
    ].join("\n");
    const hPath = join(T, "drain-harness.sh");
    writeFileSync(hPath, harness + "\n", "utf8");
    await runBash(hPath, ENV, 25000);
    expect(posts.length).toBe(2); // ۲۳ فایل → ۲۰ + ۳ = دو بسته (نه ۲۳ تماس)
    expect(JSON.parse(posts[0]).length).toBe(20);
    expect(JSON.parse(posts[1]).length).toBe(3);
    expect(encs.every((e) => e === "br")).toBe(true); // سیم Brotli واقعی
    server.close();
  }, 40000);
});

/* ═══════════════ فاز ۴ — موازی‌سازی داخل رله (P0) ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۴ — ۵ درخواست هم‌زمان + تأخیر توزیع‌شده", () => {
  test("خط پایهٔ همزمانی = ۵ عین دستور (ARM_CONC · MKT_PARALLEL)", () => {
    expect(coreCode).toContain("ARM_CONC=5");
    expect(coreCode).toContain("MKT_PARALLEL=5");
  });

  test("تأخیر توزیع‌شدهٔ راه‌اندازی کارگرها (~۳۰۰ms پلکان)", () => {
    expect(coreCode).toContain("sleep 0.3");
    expect(core).toContain("تأخیر توزیع‌شده");
  });

  test("سقف هم‌زمانی ملکتون با نشانگرهای پرواز (با جاروی نشانگر مرده)", () => {
    expect(coreCode).toContain("mkt_inflight()");
    expect(coreCode).toContain(".mkt.");
  });

  test("سرور: گروه‌بندی ۵تایی صف در گیت‌وی WS (RELAY_WS_GROUP)", () => {
    expect(RELAY_WS_GROUP).toBe(5);
    const wsSrc = readFileSync(join(import.meta.dir, "..", "src/lib/melk-api/relay-ws.ts"), "utf8");
    expect(wsSrc).toContain("Math.min(RELAY_WS_GROUP, conn.credit)");
  });

  test("رفتاری: mkt_inflight — نشانگر زنده شمرده می‌شود، نشانگر مرده جارو", () => {
    const d = mkdtempSync(join(tmpdir(), "mkt-"));
    const sleeper = spawn("sleep", ["5"]);
    writeFileSync(join(d, `.mkt.${sleeper.pid}`), "", "utf8");
    writeFileSync(join(d, ".mkt.999999"), "", "utf8"); // pid مرده
    const harness = [
      "set -u",
      'need_cmd() { command -v "$1" >/dev/null 2>&1; }',
      `sed -n '/^mkt_inflight()/,/^}/p' ${corePath} > ${join(T, "mkt-extract.sh")}`,
      `. ${join(T, "mkt-extract.sh")}`,
      `mkt_inflight "${d}"`,
    ].join("\n");
    const hPath = join(T, "mkt-harness.sh");
    writeFileSync(hPath, harness + "\n", "utf8");
    const out = execSync(`bash ${hPath}`, { env: ENV, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
    expect(out).toBe("1");
    expect(existsSync(join(d, `.mkt.${sleeper.pid}`))).toBe(true);
    expect(existsSync(join(d, ".mkt.999999"))).toBe(false); // جارو شد
    sleeper.kill("SIGKILL");
  });
});

/* ═══════════════ فاز ۵ — کش محلی TTL (P1) ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۵ — کش sqlite پنج‌دقیقه‌ای", () => {
  test("ثابت‌های کش عین دستور: TTL=۳۰۰ث · جدول cache", () => {
    expect(coreCode).toContain("CACHE_TTL_S=300");
    expect(coreCode).toContain("CREATE TABLE IF NOT EXISTS cache");
    expect(coreCode).toContain('CACHE_DB="$MELKA_HOME/relay-cache.db"');
  });

  test("هدر شمارنده‌های کش روی بسته‌ها (X-Melka-Cache-Stats) → AuditLog سرور", () => {
    expect(coreCode).toContain("X-Melka-Cache-Stats");
    const batchSrc = readFileSync(
      join(import.meta.dir, "..", "src/app/api/mobile-relay/results-batch/route.ts"),
      "utf8"
    );
    expect(batchSrc).toContain("x-melka-cache-stats");
    expect(batchSrc).toContain("relay:cache:hit");
    expect(batchSrc).toContain("relay:cache:miss");
  });

  test("کش فقط GET عمومی ملکتون بدون نشست/احراز (نه POST · نه کوکی‌دار)", () => {
    expect(coreCode).toContain('cache_get "$RURL"');
    expect(coreCode).toContain('is_mkt_host "$RURL"');
    expect(coreCode).toContain('[ -z "$CK" ] && [ -z "$AUTH" ]');
  });

  test("رفتاری: hit پس از put · miss پس از انقضای TTL (sqlite واقعی) · شمارنده‌ها · ws_alive", () => {
    const cd = mkdtempSync(join(tmpdir(), "cache-"));
    const harness = [
      "set -u",
      `CACHE_DB="${join(cd, "relay-cache.db")}"`,
      "CACHE_TTL_S=300",
      `CACHE_EVENTS="${join(cd, "events")}"`,
      `CACHE_COUNTERS="${join(cd, "counters.json")}"`,
      "CACHE_HIT=0; CACHE_MISS=0",
      `WS_BRIDGE=1; WS_HB_FILE="${join(cd, "hb")}"; WS_HB_FRESH_S=35`,
      'need_cmd() { command -v "$1" >/dev/null 2>&1; }',
      "log() { :; }",
      `sed -n '/^cache_ready()/,/^ws_collect_jobs()/p' ${corePath} | sed '$d' > ${join(cd, "extract.sh")}`,
      `. ${join(cd, "extract.sh")}`,
      "cache_init",
      'echo "== miss اولیه"',
      'cache_get "https://melketun.com/adverts/Tabriz?page=2" && echo "BAD-HIT-INITIAL" || echo "MISS-OK"',
      'echo "== put"',
      "cache_put \"https://melketun.com/adverts/Tabriz?page=2\" '{\"httpStatus\":200,\"contentType\":\"text/html\",\"bodyB64\":\"QUJD\"}'",
      'echo "== hit"',
      'if cache_get "https://melketun.com/adverts/Tabriz?page=2"; then',
      '  echo "HTTP=$CACHE_VAL_HTTP CT=$CACHE_VAL_CT B64=$CACHE_VAL_B64"',
      "else",
      '  echo "BAD-MISS-AFTER-PUT"',
      "fi",
      'echo "== انقضا (ts را ۳۰۱ث عقب می‌بریم)"',
      'sqlite3 "$CACHE_DB" "UPDATE cache SET ts = ts - 301"',
      'cache_get "https://melketun.com/adverts/Tabriz?page=2" && echo "BAD-HIT-EXPIRED" || echo "EXPIRE-OK"',
      'echo "== شمارنده‌ها: ۲ hit و ۳ miss"',
      'printf \'hit\\nhit\\nmiss\\nmiss\\nmiss\\n\' > "$CACHE_EVENTS"',
      "cache_flush_counters",
      'cat "$CACHE_COUNTERS"',
      'echo "== ws_alive: تازه/کهنه/ناموجود"',
      'date +%s > "$WS_HB_FILE"',
      'ws_alive && echo "WS-ALIVE-OK" || echo "BAD-WS-DEAD"',
      'printf \'%s\' "$(( $(date +%s) - 60 ))" > "$WS_HB_FILE"',
      'ws_alive && echo "BAD-WS-ALIVE-STALE" || echo "WS-STALE-OK"',
      'rm -f "$WS_HB_FILE"',
      'ws_alive && echo "BAD-WS-ALIVE-MISSING" || echo "WS-MISSING-OK"',
    ].join("\n");
    const hPath = join(T, "cache-harness.sh");
    writeFileSync(hPath, harness + "\n", "utf8");
    const out = execSync(`bash ${hPath}`, { env: ENV, stdio: "pipe", timeout: 30000 }).toString();
    expect(out).toContain("MISS-OK");
    expect(out).toContain("HTTP=200 CT=text/html B64=QUJD");
    expect(out).toContain("EXPIRE-OK");
    expect(out).toContain('"hit":2,"miss":3');
    expect(out).toContain("WS-ALIVE-OK");
    expect(out).toContain("WS-STALE-OK");
    expect(out).toContain("WS-MISSING-OK");
  });
});

/* ═══════════════ فاز ۱ (رفتاری) — پل زنده در برابر سرور WS واقعی Node ═══════════════ */

const DEVICE = "ws-e2e-device";
const SECRET = "e2e-ws-secret-0123456789abcdef0123456789abcdef";

function extractBridge(script: string): string {
  const parts = script.split("<<'WSB_EOF'");
  expect(parts.length).toBe(2);
  return parts[1].split("WSB_EOF")[0].replace(/^\n/, "");
}

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۱ (رفتاری) — پل WS زنده", () => {
  test(
    "اتصال · Push → فایل آیتم · ready پس از مصرف · hb با شمارنده‌ها · اتصال‌مجدد پس از قطع",
    async () => {
      const jobsDir = mkdtempSync(join(tmpdir(), "wsjobs-"));
      const auxDir = mkdtempSync(join(tmpdir(), "wsaux-")); // عین production: ضربان/شمارنده بیرون از صف
      const hbFile = join(auxDir, "ws-heartbeat");
      const countersFile = join(auxDir, "cache-counters.json");
      const offsetFile = join(auxDir, "clock-offset");
      writeFileSync(countersFile, '{"hit":3,"miss":4}', "utf8");
      writeFileSync(offsetFile, "0", "utf8");

      const stubPath = join(import.meta.dir, "..", "scripts", "relay-ws-001", "ws-stub-server.cjs");

      const bridgeErrStubLog = { value: "" };
      const startStub = async (port?: number): Promise<{ proc: ChildProcess; port: number }> => {
        const proc = spawn("node", [stubPath], {
          env: { ...ENV, PORT: port ? String(port) : "0", DEVICE_ID: DEVICE, DEVICE_SECRET: SECRET },
          stdio: ["ignore", "pipe", "pipe"],
        });
        let out = "";
        proc.stdout!.on("data", (c: Buffer) => {
          out += c.toString("utf8");
          if (/stub\]/.test(out)) bridgeErrStubLog.value += c.toString("utf8");
        });
        await new Promise<void>((resolve, reject) => {
          const t0 = Date.now();
          const timer = setInterval(() => {
            if (/READY \d+/.test(out)) {
              clearInterval(timer);
              resolve();
            } else if (Date.now() - t0 > 8000) {
              clearInterval(timer);
              reject(new Error("stub start timeout: " + out));
            }
          }, 50);
        });
        return { proc, port: Number(/READY (\d+)/.exec(out)![1]) };
      };
      const statsOf = async (port: number): Promise<any> =>
        (await fetch(`http://127.0.0.1:${port}/__stats`)).json();

      // سرور آزمون فرایندی است (upgrade واقعی روی سیم) — پورت را خودش انتخاب می‌کند
      const stub = await startStub();
      const port = stub.port;

      const bridgePath = join(T, "ws-bridge-test.js");
      const bridgeJs = extractBridge(core);
      writeFileSync(bridgePath, bridgeJs, "utf8");
      let bridgeErr = "";
      // گرامری — اگر استخراج خراب باشد همان‌جا معلوم می‌شود
      execSync(`node --check ${bridgePath}`, { env: ENV, stdio: "pipe" });
      bridgeErr += `[jslen ${bridgeJs.length}]`;
      const bridge: ChildProcess = spawn("node", [bridgePath], {
        env: {
          ...ENV,
          MELKA_WS_URL: `ws://127.0.0.1:${port}/relay/ws`,
          MELKA_WS_DEVICE: DEVICE,
          MELKA_WS_SECRET: SECRET,
          MELKA_WS_JOBS: jobsDir,
          MELKA_WS_HB: hbFile,
          MELKA_WS_COUNTERS: countersFile,
          MELKA_WS_OFFSET: offsetFile,
          MELKA_WS_HB_MSG_S: "1",
          MELKA_WS_HB_TOUCH_S: "1",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      bridge.stdout?.on("data", (c: Buffer) => (bridgeErr += "[out] " + c.toString("utf8")));
      bridge.stderr?.on("data", (c: Buffer) => (bridgeErr += "[err] " + c.toString("utf8")));
      bridge.on("exit", (code, sig) => (bridgeErr += `[exit code=${code} sig=${sig}]`));

      const waitFor = async (cond: () => Promise<boolean>, ms: number, what: string): Promise<void> => {
        const t0 = Date.now();
        while (!(await cond())) {
          if (Date.now() - t0 > ms) throw new Error(`timeout: ${what} · bridgeErr=${bridgeErr.slice(0, 700)} · stubLog=${bridgeErrStubLog.value.slice(-300)}`);
          await new Promise((r) => setTimeout(r, 100));
        }
      };

      try {
        // ۰) اتصال پل + احراز سه‌هدری عین قرارداد سرور
        await waitFor(async () => (await statsOf(port)).wsConnects >= 1, 8000, "ws connected");
        // ۱) صف‌گذاری دو آیتم → Push همان کانال → دو فایل اتمی در ws-jobs (فاز ۱+۴)
        const enqResp = await fetch(`http://127.0.0.1:${port}/__enqueue`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify([
            { id: "job-1", method: "GET", url: "https://melketun.com/adverts/Tabriz?page=1" },
            { id: "job-2", method: "GET", url: "https://melketun.com/adverts/Tabriz?page=2" },
          ]),
        });
        const enqBody = await enqResp.text();
        if (!enqResp.ok) throw new Error(`enqueue failed: ${enqResp.status} ${enqBody}`);
        bridgeErr += `[enq] ${enqBody}`;
        await waitFor(
          () => Promise.resolve(readdirSync(jobsDir).filter((f) => f.endsWith(".json")).length === 2),
          8000,
          "jobs pushed"
        );
        // ۲) هسته فایل‌ها را مصرف می‌کند → پل ready تازه می‌فرستد (کنترل جریان اعتباری)
        for (const f of readdirSync(jobsDir)) unlinkSync(join(jobsDir, f));
        await waitFor(async () => (await statsOf(port)).wsReadyMsgs >= 2, 8000, "ready re-armed");
        // ۳) hb با شمارنده‌های کش (فاز ۵ — AuditLog relay:cache:hit/miss سمت سرور)
        await waitFor(async () => {
          const s = await statsOf(port);
          return !!s.lastHb && s.lastHb.cacheHit === 3 && s.lastHb.cacheMiss === 4;
        }, 8000, "hb with cache counters");
        const s1 = await statsOf(port);
        expect(s1.lastHb.reconnectCount).toBe(0);
        // ۴) فایل ضربان — هسته با تازگی ≤۳۵ث قضاوت می‌کند (fallback poll)
        expect(existsSync(hbFile)).toBe(true);
        const hbTs = Number(readFileSync(hbFile, "utf8"));
        expect(Math.abs(Date.now() / 1000 - hbTs)).toBeLessThan(35);
        // ۵) قطع کامل سرور → اتصال‌مجدد خودکار با backoff (صفر disconnect بدون بازیابی)
        stub.proc.kill("SIGTERM");
        await new Promise((r) => setTimeout(r, 300));
        const stub2 = await startStub(port);
        await waitFor(async () => (await statsOf(stub2.port)).wsConnects >= 1, 15000, "reconnected after full server loss");
        await waitFor(async () => {
          const s = await statsOf(stub2.port);
          return !!s.lastHb && typeof s.lastHb.reconnectCount === "number" && s.lastHb.reconnectCount >= 1;
        }, 12000, "hb with reconnectCount >= 1");
        stub2.proc.kill("SIGTERM");
      } finally {
        bridge.kill("SIGTERM");
        try {
          stub.proc.kill("SIGTERM");
        } catch {
          /* بهترین-تلاش */
        }
        await new Promise((r) => setTimeout(r, 200));
        try {
          rmSync(jobsDir, { recursive: true, force: true });
        } catch {
          /* بهترین-تلاش */
        }
      }
    },
    60000
  );
});

/* ═══════════════ فاز ۶ — هارنس · قلاب‌های خاموش · کدنصب ═══════════════ */

describe("DIR-RELAY-WEBSOCKET-001 · فاز ۶ — تثبیت و هارنس", () => {
  test("قلاب‌های هارنس پیش‌فرض خاموش‌اند (تولیدِ production دست‌نخورده)", () => {
    expect(coreCode).toContain('MELKA_HARNESS="${MELKA_HARNESS:-0}"');
    expect(coreCode).toContain('MELKA_HARNESS_HOSTS="${MELKA_HARNESS_HOSTS:-}"');
    expect(coreCode).toContain("https://*.melketabriz.ir/*) ALLOWED=1");
  });

  test("کدنصب: نصب بهترین‌تلاش nodejs-lts + brotli با پیام عقبهٔ صادقانه", () => {
    expect(installCode).toContain("pkg install -y nodejs-lts");
    expect(installCode).toContain("pkg install -y brotli");
    expect(install).toContain("نسل U");
  });

  test("آمار زنده: کش و بستر (پل-WS/poll) در خط 📊 و stats.json", () => {
    expect(coreCode).toContain("کش $CACHE_HIT/$CACHE_MISS");
    expect(coreCode).toContain('"ws":%s,"cacheHit":%s,"cacheMiss":%s');
    expect(core).toContain("پل-WS");
  });

  test("حلقهٔ اصلی: شاخهٔ WS + سقوط شفاف به poll (fallback)", () => {
    expect(core).toContain("مسیر پل WebSocket");
    expect(core).toContain("عقبهٔ پایدار فاز ۱");
  });
});

afterAll(() => {
  try {
    rmSync(T, { recursive: true, force: true });
  } catch {
    /* بهترین-تلاش */
  }
});
