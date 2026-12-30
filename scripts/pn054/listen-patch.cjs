/**
 * listen-patch.cjs — PN-054 (دستور ۱): گوش‌دادن روی fd ارث‌برده + Health Port
 * ---------------------------------------------------------------------------
 * preload رسمی Node برای سرور standalone:
 *   node --max-old-space-size=384 --require scripts/pn054/listen-patch.cjs \
 *        .next/standalone/server.js
 *
 * کارها:
 *  ۱) اگر MELKA_LISTEN_FD ست باشد، اولین server.listen() به آن fd هدایت
 *     می‌شود (سوکتِ مشترک با socket-master → Blue/Green بدون قطعی؛ همان
 *     تکنیک PM2-cluster). فراخوان‌های بعدی (سلامت/داخلی) دست‌نخورده می‌مانند.
 *  ۲) اگر MELKA_HEALTH_PORT ست باشد، یک health-listener سبک روی 127.0.0.1
 *     باز می‌کند: {pid, rssMB, heapMB, uptimeSec} — سنجهٔ مانیتور حافظه (دستور ۳).
 *
 * سیگنال‌ها: مدیریت SIGTERM بومیِ Next (start-server) حفظ می‌شود —
 * drain درخواست‌های در حال پرواز بر عهدهٔ همان است؛ این فایل دخالت نمی‌کند.
 */
'use strict';

const http = require('http');

const LISTEN_FD = Number(process.env.MELKA_LISTEN_FD || 0);
const HEALTH_PORT = Number(process.env.MELKA_HEALTH_PORT || 0);

// ─── DIR-RELAY-WEBSOCKET-001 (فاز ۱) — رد گیری سرور اصلی برای گیت‌وی WS ───
// گیت‌وی WebSocket (src/lib/melk-api/relay-ws.ts · از instrumentation) به
// «همان» سرور اصلی (پورت ۳۰۰۰ · همان fd) نیاز دارد تا ws(s)://…/relay/ws
// روی همان دامنهٔ عمومی کار کند. این preload اولین سرور HTTP اصلی را روی
// globalThis می‌نشانَد + قلاب __melkaOnMainServer می‌دهد (اگر instrumentation
// زودتر اجرا شده باشد، بدون از دست دادن رویداد).
// شناسایی: نخستین listen() بدون نشان __melka_health (سرور سلامت خود این فایل
// است و هرگز اشتباه گرفته نمی‌شود).
const g = typeof globalThis === 'object' ? globalThis : null;
const onMainServerCbs = g && Array.isArray(g.__melkaMainServerCbs) ? g.__melkaMainServerCbs : [];
if (g) {
  g.__melkaMainServerCbs = onMainServerCbs;
  g.__melkaOnMainServer = function (cb) {
    if (g.__melkaMainServer) { try { cb(g.__melkaMainServer); } catch (e) { console.warn('[pn054] main-server callback failed:', String(e && e.message)); } return; }
    g.__melkaMainServerCbs.push(cb);
  };
}
function noteMainServer(server) {
  if (!g || g.__melkaMainServer) return;
  g.__melkaMainServer = server;
  for (const cb of g.__melkaMainServerCbs) {
    try { cb(server); } catch (e) { console.warn('[pn054] main-server callback failed:', String(e && e.message)); }
  }
}

// ─── ۱) هدایت listen اصلی به fd ارث‌برده ───
if (LISTEN_FD > 0) {
  const origListen = http.Server.prototype.listen;
  let mainRedirected = false;

  http.Server.prototype.listen = function (...args) {
    // سرور سلامت (خود این فایل) و فراخوان‌های بعدی → دست‌نخورده
    if (this.__melka_health || mainRedirected) {
      return origListen.apply(this, args);
    }
    let cb = null;
    for (const a of args) {
      if (typeof a === 'function') { cb = a; break; }
    }
    mainRedirected = true;
    noteMainServer(this); // DIR-RELAY-WEBSOCKET-001 — سرور اصلی برای قلاب upgrade
    console.log(`[pn054] listen → fd=${LISTEN_FD} (سوکت مشترک socket-master — بدون قطعی)`);
    return origListen.call(this, { fd: LISTEN_FD }, cb);
  };
} else {
  // بدون fd (اجرای مستقیم/آزمون) — فقط رد گیری سرور اصلی؛ رفتار listen دست‌نخورده
  const origListen = http.Server.prototype.listen;
  let noted = false;
  http.Server.prototype.listen = function (...args) {
    if (!noted && !this.__melka_health) {
      noted = true;
      noteMainServer(this);
    }
    return origListen.apply(this, args);
  };
}

// ─── ۲) Health listener سبک روی loopback ───
// DIR-STATIC-500-002: /healthz علاوه بر سنجه‌های حافظه، هویت درخت سرو‌شده را
// هم گزارش می‌کند (هر بار از دیسک خوانده می‌شود، نه کش بوت):
//   buildId  — BUILD_ID درختی که این فرزند از آن سرو می‌کند (cwd پس از
//              process.chdir(__dirname) در standalone است)
//   treeAlive— آیا درختِ CWD هنوز روی دیسک زنده است؟ (حادثهٔ ۱۴:۰۰: سواپ
//              درختِ زنده را next.old+rmtree کرد — سرور تا مرگ بعدی از حافظه
//              جواب می‌داد؛ این سنجه آن حالت را در لحظه آشکار می‌کند)
// DIR-CSS-RESILIENCE-003 (2026-12-24): staticOk — آیا حداقل یک فایل CSS
// در ‎.next/static/chunks روی دیسک هست؟ پاک‌شدن «جزئی» (درخت زنده اما
// استاتیک غایب → همهٔ چانک‌ها ۵۰۰ → سیاه‌وسفید) با این سنجه در
// healthz آشکار و توسط drift پایش socket-master خودترمیم می‌شود.
// DIR-STATIC-404-RACE (2026-12-30): staticOk v3 — سنجهٔ قوی‌تر. حادثهٔ
// ۰۵:۲۷: درخت زنده ۳۵ چانک کم داشت و سرورِ بوت‌شده در میانِ rsync دو
// چانکِ روی‌دیسک را هم در فهرست حافظه نداشت (۴۰۴) — نسخهٔ CSS-فقط و
// buildId-فقط هر دو «سالم» گزارش می‌دادند. اکنون: اگر مهر کامل بودنِ
// خزانه (‎.melka-live-complete = bid|count) حاضر باشد، staticOk تنها
// وقتی درست است که شمار واقعی پرونده‌های استاتیک ‎≥ شمار مهر باشد؛
// اختلاف ⇒ staticOk=false ⇒ drift خودکار Blue/Green ⇒ همگرایی.
const { readFileSync, readdirSync, statSync } = require('fs');
const { join } = require('path');

function readTreeIdentity() {
  try {
    const p = join(process.cwd(), '.next', 'BUILD_ID');
    const bid = readFileSync(p, 'utf8').trim();
    let staticOk = false;
    let staticCount = -1;
    let stampCount = -1;
    try {
      const chunksDir = join(process.cwd(), '.next', 'static', 'chunks');
      staticOk = readdirSync(chunksDir).some((n) => n.endsWith('.css'));
    } catch (_) { /* static غایب = staticOk false */ }
    // شمار واقعی پرونده‌های استاتیک (walk بازگشتی سبک)
    let realCount = -1;
    try {
      realCount = countStaticFiles(join(process.cwd(), '.next', 'static'));
      if (realCount > 0) staticCount = realCount;
    } catch (_) { /* نگه‌داشتن مقدار قبلی */ }
    // مهر کامل بودن خزانه (bid|count) — فقط وقتی مال همین bid است معتبر
    try {
      const stamp = readFileSync(join(process.cwd(), '.melka-live-complete'), 'utf8').trim();
      const [stampBid, cnt] = stamp.split('|');
      if (stampBid && stampBid === bid) {
        stampCount = Number(cnt) || -1;
        if (stampCount > 0) {
          staticOk = realCount >= stampCount;
        }
      }
    } catch (_) { /* بدون مهر = سنجهٔ قدیمی CSS-فقط (سازگاری) */ }
    return { buildId: bid || null, treeAlive: true, staticOk, staticCount, stampCount };
  } catch {
    return { buildId: null, treeAlive: false, staticOk: false, staticCount: -1, stampCount: -1 };
  }
}

function countStaticFiles(root) {
  let n = 0;
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of entries) {
      if (e.isDirectory()) stack.push(join(dir, e.name));
      else if (e.isFile()) n += 1;
    }
  }
  return n;
}

if (HEALTH_PORT > 0) {
  try {
    const hs = http.createServer((req, res) => {
      if (req.url && req.url.includes('/healthz')) {
        const mu = process.memoryUsage();
        const tree = readTreeIdentity();
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          pid: process.pid,
          role: process.env.MELK_ROLE || 'web',
          rssMB: Math.round(mu.rss / 1048576),
          heapUsedMB: Math.round(mu.heapUsed / 1048576),
          heapCapMB: Number(process.env.MELKA_HEAP_CAP_MB || 0),
          uptimeSec: Math.round(process.uptime()),
          buildId: tree.buildId,
          treeAlive: tree.treeAlive,
          staticOk: tree.staticOk,
          staticCount: tree.staticCount,
          stampCount: tree.stampCount,
          ts: new Date().toISOString(),
        }));
        return;
      }
      res.writeHead(404); res.end();
    });
    hs.__melka_health = true;
    hs.listen(HEALTH_PORT, '127.0.0.1');
  } catch (e) {
    console.warn('[pn054] health listener ناتوان:', String(e && e.message));
  }
}
