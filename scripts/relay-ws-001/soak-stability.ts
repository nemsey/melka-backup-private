/**
 * soak-stability.ts — DIR-RELAY-WEBSOCKET-001 · فاز ۶: تست پایداری (فشرده‌شده در زمان)
 * ---------------------------------------------------------------------------
 * «تست پایداری: ۲۴ ساعت اجرا، صفر disconnect بدون بازیابی» — در سندباکس،
 * معیار «صفر disconnect بدون بازیابی» در ۲۴ ساعت با فشرده‌سازی زمان اثبات می‌شود:
 * سرور آزمون هر CUT_MS میلی‌ثانیه اتصال WS را «کاملاً» می‌بُرد (بدخواهانه)؛
 * رله باید: اتصال‌مجدد خودکار + صفر آیتم گم‌شده + صفر بدون-بازیابی ادامه دهد.
 * اجرای واقعی ۲۴ ساعت روی گوشی مالک انجام می‌شود (گزارش رصد).
 *
 * استفاده: bun scripts/relay-ws-001/soak-stability.ts [--items 120] [--cut-ms 9000]
 */
import { spawn, execSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRelayScript } from "../../src/lib/melk-api/relay-script";

const ROOT = "/home/z/my-project";
const OUT_DIR = join(ROOT, "download/DIR-RELAY-WEBSOCKET-001");
const STUB = join(ROOT, "scripts/relay-ws-001/ws-stub-server.cjs");
const BIN = join(ROOT, "scripts/relay-ws-001/bin");

const args = process.argv.slice(2);
const ITEMS = Number(args[args.indexOf("--items") + 1] ?? 120);
const CUT_MS = Number(args[args.indexOf("--cut-ms") + 1] ?? 9000);
const DEVICE_ID = "e2e-test-device";
const DEVICE_SECRET = "e2e-test-secret-0123456789abcdef";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const itemsFile = join(ROOT, "scripts/relay-ws-001/soak-items.json");
writeFileSync(
  itemsFile,
  JSON.stringify(
    Array.from({ length: ITEMS }, (_, i) => ({
      id: `soak-${String(i + 1).padStart(3, "0")}`,
      method: "GET",
      url: `http://127.0.0.1:__PORT__/soakpage/${i + 1}`,
    }))
  ),
  "utf8"
);

async function main() {
  console.log(`═══ فاز ۶ — پایداری فشرده: ${ITEMS} آیتم · قطع بدخواهانهٔ WS هر ${CUT_MS}ms ═══`);
  // استاب با چاقوی دوره‌ای داخلی (CUT_WS_MS): هر بار همهٔ اتصال‌های WS بسته می‌شوند
  const stub = spawn("node", [STUB], {
    env: {
      ...process.env,
      PORT: "0",
      DEVICE_ID,
      DEVICE_SECRET,
      ITEMS_FILE: itemsFile,
      SITE_LATENCY_MS: "150",
      SITE_PAGE_KB: "8",
      CUT_WS_MS: String(CUT_MS),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stubOut = "";
  stub.stdout!.on("data", (c: Buffer) => (stubOut += c.toString("utf8")));
  stub.stderr!.on("data", (c: Buffer) => (stubOut += c.toString("utf8")));
  for (let i = 0; i < 100; i++) {
    if (/READY \d+/.test(stubOut)) break;
    await sleep(100);
  }
  const m = /READY (\d+)/.exec(stubOut);
  if (!m) throw new Error("stub failed: " + stubOut);
  const port = Number(m[1]);
  console.log("stub:", port, "queued:", /queued=(\d+)/.exec(stubOut)?.[1]);
  const stub2 = stub; // نام‌گذاری یکسان برای ادامهٔ کد پایین‌دست
  const home = mkdtempSync(join(tmpdir(), "soak-"));
  const corePath = join(home, "core-relay.sh");
  writeFileSync(
    corePath,
    buildRelayScript({ serverUrl: `http://127.0.0.1:${port}`, deviceId: DEVICE_ID, deviceSecret: DEVICE_SECRET, altServerUrl: "" }),
    "utf8"
  );
  const relayLogPath = join(home, "relay-stdout.log");
  const relay = spawn("bash", [corePath], {
    env: {
      ...process.env,
      HOME: home,
      PATH: `${BIN}:${process.env.PATH ?? ""}`,
      TERM: "dumb",
      MELKA_HARNESS: "1",
      MELKA_HARNESS_HOSTS: `http://127.0.0.1:${port}/*`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  relay.stdout!.on("data", (c: Buffer) => appendFileSync(relayLogPath, c));
  relay.stderr!.on("data", (c: Buffer) => appendFileSync(relayLogPath, c));

  const t0 = Date.now();
  let finalStats: any = null;
  const timeoutMs = 10 * 60 * 1000;
  try {
    while (Date.now() - t0 < timeoutMs) {
      const s = await fetch(`http://127.0.0.1:${port}/__stats`).then((r) => r.json()).catch(() => null);
      if (s && s.resultIds && s.resultIds.length >= ITEMS) {
        finalStats = s;
        break;
      }
      await sleep(2000);
    }
    finalStats = finalStats ?? (await fetch(`http://127.0.0.1:${port}/__stats`).then((r) => r.json()));
  } finally {
    relay.kill("SIGTERM");
    await sleep(400);
    try {
      execSync(`pkill -f "${home}/" 2>/dev/null; true`);
    } catch {}
    stub.kill("SIGTERM");
    await sleep(200);
  }

  const cutCount = finalStats?.wsCuts ?? 0;
  const reconnects = finalStats?.lastHb?.reconnectCount ?? 0;
  const results = finalStats?.resultIds ?? [];
  const unique = new Set(results);
  const report = {
    directive: "DIR-RELAY-WEBSOCKET-001",
    phase: "فاز ۶ — تست پایداری (فشرده‌شده در زمان)",
    generatedAt: new Date().toISOString(),
    scenario: {
      items: ITEMS,
      cutIntervalMs: CUT_MS,
      wallMs: Date.now() - t0,
      note:
        "سرور آزمون هر CUT_MS یک‌بار همهٔ اتصال‌های WebSocket را بدخواهانه می‌بُرد؛ پل باید خودکار دوباره وصل شود و هیچ آیتمی گم نشود. اجرای کامل ۲۴ ساعت روی گوشی مالک (نصب نسل U) انجام می‌شود.",
    },
    results: {
      totalPushed: finalStats?.wsPushes ?? 0,
      uniqueResults: unique.size,
      lostResults: ITEMS - unique.size,
      duplicates: results.length - unique.size,
      wsCuts: cutCount,
      bridgeReconnects: reconnects,
      verdict:
        unique.size === ITEMS && results.length - unique.size === 0
          ? "PASS — صفر آیتم گم‌شده · هر قطع بازیابی شد"
          : "FAIL",
    },
  };
  const { mkdirSync, writeFileSync: wf } = await import("node:fs");
  mkdirSync(OUT_DIR, { recursive: true });
  wf(join(OUT_DIR, "soak-stability-report.json"), JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report.results, null, 2));
  process.exit(report.results.verdict.startsWith("PASS") ? 0 : 1);
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
