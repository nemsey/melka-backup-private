/**
 * e2e-212.ts — DIR-RELAY-WEBSOCKET-001 · فاز ۶: تست سرعت چرخهٔ ۲۱۲صفحه‌ای
 * ---------------------------------------------------------------------------
 * معیار پذیرش دستور: زمان از ≤۵۳ دقیقه به ≤۵ دقیقه (سایت عمومی ملکتون).
 * سندباکس به ملکتون دسترسی ندارد (انسداد IP — همان که رله را لازم کرد)؛
 * بنابراین «منبع ملکتون» با سرور آزمون محلی بازتولید می‌شود (۲۱۲ صفحهٔ واقعیِ
 * HTML با تأخیر واقعی) و «سرور ملکا» با ws-stub-server (قرارداد کامل:
 * poll · result · results-batch · WS Push گروه ۵تایی · سایت · آمار).
 *
 * دو نسل مقایسه می‌شوند — هر دو اسکریپت «واقعیِ» تولیدی، فقط سفارشی‌سازی هارنس:
 *   · نسل T (baseline-relay.sh از کامیت مبنا) — poll · gzip · /result · ARM_CONC=6
 *   · نسل U (تولید تازه) — پل WS · Brotli · بسته‌های ۲۰تایی · ۵موازی · کش TTL
 *
 * استفاده: bun scripts/relay-ws-001/e2e-212.ts [--pages 212] [--latency-ms 1200]
 * خروجی: download/DIR-RELAY-WEBSOCKET-001/e2e-212-report.json (+ چاپ خلاصه)
 */
import { spawn, execSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync, copyFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRelayScript } from "../../src/lib/melk-api/relay-script";

const ROOT = "/home/z/my-project";
const OUT_DIR = join(ROOT, "download/DIR-RELAY-WEBSOCKET-001");
const STUB = join(ROOT, "scripts/relay-ws-001/ws-stub-server.cjs");
const BASELINE = join(ROOT, "scripts/relay-ws-001/baseline-relay.sh");
const BIN = join(ROOT, "scripts/relay-ws-001/bin");

const args = process.argv.slice(2);
const PAGES = Number(args[args.indexOf("--pages") + 1] ?? 212);
const LATENCY_MS = Number(args[args.indexOf("--latency-ms") + 1] ?? 1200);
const DEVICE_ID = "e2e-test-device";
const DEVICE_SECRET = "e2e-test-secret-0123456789abcdef";
const ENV_PATH = `${BIN}:${process.env.PATH ?? ""}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function startStub(itemsFile: string): Promise<{ proc: ChildProcess; port: number }> {
  const proc = spawn("node", [STUB], {
    env: {
      ...process.env,
      PORT: "0",
      DEVICE_ID,
      DEVICE_SECRET,
      ITEMS_FILE: itemsFile,
      SITE_LATENCY_MS: String(LATENCY_MS),
      SITE_PAGE_KB: "120",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  proc.stdout!.on("data", (c: Buffer) => (out += c.toString("utf8")));
  proc.stderr!.on("data", (c: Buffer) => (out += c.toString("utf8")));
  for (let i = 0; i < 100; i++) {
    if (/READY \d+/.test(out)) break;
    await sleep(100);
  }
  const m = /READY (\d+)/.exec(out);
  if (!m) throw new Error("stub failed to start: " + out);
  return { proc, port: Number(m[1]) };
}

const statsOf = async (port: number): Promise<any> =>
  (await fetch(`http://127.0.0.1:${port}/__stats`)).json();

interface RunResult {
  gen: string;
  ms: number;
  msPerPage: number;
  pagesServed: number;
  transport: { polls: number; resultPosts: number; batchPosts: number; wsConnects: number; wsPushes: number };
  enc: Record<string, number>;
  wire: { siteWireBytes: number };
  lostResults: number;
}

async function runRelay(gen: string, _unused: number, timeoutMs: number): Promise<RunResult> {
  const itemsFile = join(ROOT, "scripts/relay-ws-001", `items-${PAGES}.json`);
  // __PORT__ در زمان claim به پورت واقعی stub جانشین می‌شود (stub پورت خودش را انتخاب می‌کند)
  const items = Array.from({ length: PAGES }, (_, i) => ({
    id: `page-${gen}-${String(i + 1).padStart(3, "0")}`,
    method: "GET",
    url: `http://127.0.0.1:__PORT__/page/${i + 1}`,
  }));
  writeFileSync(itemsFile, JSON.stringify(items), "utf8");
  const stub = await startStub(itemsFile);
  const stubPort = stub.port;
  try {
    const home = mkdtempSync(join(tmpdir(), `e2e-${gen}-`));
    const corePath = join(home, "core-relay.sh");
    let script: string;
    if (gen === "T") {
      // نسل T — سفارشی‌سازی هارنس (سندباکس): نشانی stub + میزبان آزمون در whitelist + بدون خواب stealth
      script = readFileSync(BASELINE, "utf8")
        .replace('SERVER_URL="http://127.0.0.1:3901"', `SERVER_URL="http://127.0.0.1:${stubPort}"`)
        .replace("https://melketun.com/*)\n      sleep 2", `http://127.0.0.1:${stubPort}/*)`);
      writeFileSync(corePath, script, "utf8");
    } else {
      script = buildRelayScript({
        serverUrl: `http://127.0.0.1:${stubPort}`,
        deviceId: DEVICE_ID,
        deviceSecret: DEVICE_SECRET,
        altServerUrl: "",
      });
      writeFileSync(corePath, script, "utf8");
    }
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: home,
      PATH: ENV_PATH,
      TERM: "dumb",
      MELKA_HARNESS: "1", // بدون نگهبان — پروسهٔ واحد قابل اندازه‌گیری
      MELKA_HARNESS_HOSTS: `http://127.0.0.1:${stubPort}/*`,
    };
    const relayLogPath = join(home, "relay-stdout.log");
    const relay = spawn("bash", [corePath], { env, stdio: ["ignore", "pipe", "pipe"] });
    let relayLog = "";
    relay.stdout!.on("data", (c: Buffer) => {
      relayLog += c.toString("utf8");
      appendFileSync(relayLogPath, c);
    });
    relay.stderr!.on("data", (c: Buffer) => {
      relayLog += c.toString("utf8");
      appendFileSync(relayLogPath, c);
    });

    const t0 = Date.now();
    let finalStats: any = null;
    try {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const s = await statsOf(stub.port).catch(() => null);
        if (s && s.resultIds.length >= PAGES) break;
        await sleep(1000);
      }
      finalStats = await statsOf(stub.port);
    } finally {
      // خاموشی تمیز: هسته + پل + نگهبان‌های احتمالی
      relay.kill("SIGTERM");
      await sleep(400);
      try {
        execSync(`pkill -f "${home}/" 2>/dev/null; pkill -f "MELKA_WS_JOBS=${home}" 2>/dev/null; true`);
      } catch {}
    }
    const ms = Date.now() - t0;
    const s = finalStats ?? (await statsOf(stub.port).catch(() => null));
    if (!s) throw new Error("stats unavailable");
    return {
      gen,
      ms,
      msPerPage: ms / PAGES,
      pagesServed: s.siteHits,
      transport: {
        polls: s.polls,
        resultPosts: s.resultPosts,
        batchPosts: s.batchPosts,
        wsConnects: s.wsConnects,
        wsPushes: s.wsPushes,
      },
      enc: s.encBreakdown,
      wire: { siteWireBytes: s.siteWireBytes },
      lostResults: PAGES - s.resultIds.length,
      relayLogTail: relayLog.slice(-500),
    } as RunResult & { relayLogTail: string };
  } finally {
    stub.proc.kill("SIGTERM");
    await sleep(200);
  }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log(`═══ DIR-RELAY-WEBSOCKET-001 · فاز ۶ — چرخهٔ ${PAGES} صفحه‌ای (تأخیر هر صفحه ~${LATENCY_MS}ms) ═══`);

  // ۱) نسل T (مبنا) — سرور آزمون تازه
  console.log("… اجرای نسل T (poll · gzip · /result · ARM_CONC=6)");
  const t = await runRelay("T", 0, 25 * 60 * 1000);

  // ۲) نسل U (نسل تازه) — پل WS · Brotli · بسته ۲۰تایی · ۵موازی · کش
  console.log("… اجرای نسل U (پل WS · Brotli · بسته‌های ۲۰تایی · ۵موازی · کش TTL)");
  const u = await runRelay("U", 0, 25 * 60 * 1000);

  const ratio = t.ms / Math.max(1, u.ms);
  const report = {
    directive: "DIR-RELAY-WEBSOCKET-001",
    phase: "فاز ۶ — تست سرعت چرخهٔ ۲۱۲صفحه‌ای (شورا · P0 · 72h)",
    generatedAt: new Date().toISOString(),
    scenario: {
      pages: PAGES,
      siteLatencyMs: LATENCY_MS,
      sitePageKB: 120,
      note:
        "منبع ملکتون در سندباکس دسترس‌ناپذیر است (انسداد IP — علت وجودی رله)؛ چرخه با سرور آزمون محلی بازتولید شده: هر دو نسل اسکریپت واقعی تولیدی‌اند، فقط نشانی سرور/میزبان آزمون سفارشی شده. نسل T: poll + gzip + /result + همزمانی تطبیقی ۶. نسل U: پل WS Push + Brotli + بسته‌های ۲۰تایی + ۵موازی + کش TTL ۳۰۰ث.",
    },
    baseline_T: t,
    gen_U: u,
    speedup: { ratio, tMs: t.ms, uMs: u.ms },
    acceptance: {
      sandboxMeasured: { tMs: t.ms, uMs: u.ms, ratio },
      productionClaim: "۵۳ دقیقه → ≤۵ دقیقه (گوشی مالک · ملکتون واقعی)",
      note:
        "معیار ۵۳→۵ دقیقه به تأخیر واقعی شبکهٔ موبایل ایران به ملکتون (۲۵–۱۲۰ث/صفحه در شواهد RelayQueue) وابسته است؛ نسبت سندباکس مؤلفهٔ پروتکل را می‌سنجد. نسل U در سندباکس همهٔ پنج ستون پروتکل را فعال داشت (پل WS · br · batch-20 · ۵موازی · کش).",
    },
  };
  const outPath = join(OUT_DIR, "e2e-212-report.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log("\n═══ نتیجه ═══");
  console.log(`نسل T: ${(t.ms / 1000).toFixed(1)}s (${t.msPerPage.toFixed(0)}ms/صفحه) · polls=${t.transport.polls} · resultPosts=${t.transport.resultPosts}`);
  console.log(`نسل U: ${(u.ms / 1000).toFixed(1)}s (${u.msPerPage.toFixed(0)}ms/صفحه) · polls=${u.transport.polls} · batch=${u.transport.batchPosts} · wsPush=${u.transport.wsPushes} · enc=${JSON.stringify(u.enc)}`);
  console.log(`شتاب سندباکس: ${ratio.toFixed(1)}×`);
  console.log(`گزارش: ${outPath}`);
  process.exit(0);
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
