#!/usr/bin/env node
/**
 * ws-stub-server.cjs — سرور آزمون مستقل رلهٔ ملکا (DIR-RELAY-WEBSOCKET-001 · فاز ۶)
 * ---------------------------------------------------------------------------
 * برای تست انتها-به-انتها و بنچمارک — قرارداد کامل سرور رله:
 *   · POST /api/mobile-relay/poll {wait, batch} — HMAC سه‌هدری + آیتم امضاشده
 *   · POST /api/mobile-relay/result + /results-batch — سیم br/gzip/خام + ACK ردیفی
 *   · WS /relay/ws — Push گروه ۵تایی با کنترل اعتبار (عین relay-ws.ts سرور)
 *   · GET /page/N — سایت آزمون ملکتون (تأخیر/حجم قابل تنظیم · gzip سیم)
 *   · GET /__stats — آمار کامل برای بنچمارک
 * اجرا: node ws-stub-server.cjs (env: PORT · DEVICE_SECRET · ITEMS_FILE · SITE_LATENCY_MS ...)
 * خروجی آماده‌باش: «READY <port>» روی stdout
 */
'use strict';
const http = require('http');
const crypto = require('crypto');
const zlib = require('zlib');
const fs = require('fs');

const PORT = Number(process.env.PORT || 0);
const DEVICE_ID = process.env.DEVICE_ID || 'e2e-test-device';
const DEVICE_SECRET = process.env.DEVICE_SECRET || 'e2e-test-secret-0123456789abcdef';
const ITEMS_FILE = process.env.ITEMS_FILE || '';
const SITE_LATENCY_MS = Number(process.env.SITE_LATENCY_MS || 1200);
const SITE_PAGE_KB = Number(process.env.SITE_PAGE_KB || 120);
const WS_GROUP = 5;
const WS_INITIAL_CREDIT = 10;

// ── آیتم‌ها ──
let ITEMS = [];
if (ITEMS_FILE && fs.existsSync(ITEMS_FILE)) {
  ITEMS = JSON.parse(fs.readFileSync(ITEMS_FILE, 'utf8'));
}
function itemSig(item, ts) {
  const body = item.body || '';
  const digest = crypto.createHash('sha256').update(body, 'utf8').digest('hex');
  const msg = ['RELAY', item.id, item.method, item.url, digest, String(ts)].join('\n');
  return crypto.createHmac('sha256', DEVICE_SECRET).update(msg, 'utf8').digest('hex');
}
function makeItem(raw, enqueuedAt) {
  // __PORT__ → پورت واقعی سرور آزمون (هارنس پیش از بالا آمدن stub پورت را نمی‌داند)
  const url = String(raw.url || '').replace(/__PORT__/g, String(server.address() ? server.address().port : 0));
  const it = { id: raw.id, method: raw.method || 'GET', url, body: raw.body || '' };
  return { ...it, headers: raw.headers || {}, sig: itemSig(it, enqueuedAt), ts: enqueuedAt };
}

// ── وضعیت/آمار ──
const stats = {
  startedAt: Date.now(),
  polls: 0,
  auth403: 0,
  wsCuts: 0,
  resultPosts: 0,
  batchPosts: 0,
  heartbeats: 0,
  wsConnects: 0,
  wsPushes: 0,
  wsReadyMsgs: 0,
  wsHbMsgs: 0,
  lastHb: null,
  siteHits: 0,
  siteWireBytes: 0,
  encBreakdown: { br: 0, gzip: 0, identity: 0 },
  resultsSeen: [],
  resultIds: new Set(),
};
function enqueue(items) {
  for (const raw of items) {
    queue.push({ ...raw, enqueuedAt: Date.now() });
  }
}
const queue = [];
const claimed = new Set();

function sha256Hex(s) {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}
function hmacHex(msg) {
  return crypto.createHmac('sha256', DEVICE_SECRET).update(msg, 'utf8').digest('hex');
}
function verifyAuth(req, path, rawBytes) {
  const dev = String(req.headers['x-melka-relay-device'] ?? '');
  const ts = Number(req.headers['x-melka-timestamp'] ?? 0);
  const sig = String(req.headers['x-melka-signature'] ?? '').toLowerCase();
  if (dev !== DEVICE_ID) return false;
  if (Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const digest = crypto.createHash('sha256').update(rawBytes).digest('hex');
  const expected = hmacHex(['POST', path, digest, String(ts)].join('\n'));
  return sig === expected;
}

/* ── RFC6455 سرور (فریم بدون ماسک) ── */
function wsEncode(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, payload]);
}
function wsDecode(buf) {
  if (buf.length < 2) return null;
  const opcode = buf[0] & 0x0f;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(buf.readBigUInt64BE(2));
    off = 10;
  }
  const maskLen = buf[1] & 0x80 ? 4 : 0;
  if (buf.length < off + maskLen + len) return null;
  let payload = buf.subarray(off + maskLen, off + maskLen + len);
  if (maskLen) {
    const mask = buf.subarray(off, off + 4);
    const out = Buffer.alloc(len);
    for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
    payload = out;
  }
  return { opcode, payload, rest: buf.subarray(off + maskLen + len) };
}

function claimItems(limit) {
  // ساخت آیتم امضاشده هنگام claim — پورت واقعی سرور (__PORT__) آن‌وقت معلوم است
  const out = [];
  for (const raw of queue) {
    if (out.length >= limit) break;
    if (claimed.has(raw.id)) continue;
    claimed.add(raw.id);
    out.push(makeItem(raw, raw.enqueuedAt || Date.now()));
  }
  return out;
}

/* ── HTTP سرور اصلی + سایت آزمون ── */
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];

  // سایت آزمون ملکتون — صفحهٔ HTML با تأخیر واقعی
  if (req.method === 'GET' && /^\/(page|soakpage)\/\d+$/.test(url)) {
    const delay = SITE_LATENCY_MS + Math.floor(Math.random() * 150);
    setTimeout(() => {
      const unit = '<div class="advert-card"><h3>آپارتمان ۸۵ متری سعادت‌آباد</h3><span>۲.۸ میلیارد تومان</span><em>۱۳۹۲</em></div>';
      const page = unit.repeat(Math.ceil((SITE_PAGE_KB * 1024) / Buffer.byteLength(unit)));
      const body = Buffer.from(page, 'utf8');
      stats.siteHits += 1;
      const useGzip = String(req.headers['accept-encoding'] ?? '').includes('gzip');
      if (useGzip) {
        const gz = zlib.gzipSync(body);
        stats.siteWireBytes += gz.length;
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'content-length': String(gz.length) });
        res.end(gz);
      } else {
        stats.siteWireBytes += body.length;
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': String(body.length) });
        res.end(body);
      }
    }, delay);
    return;
  }

  if (req.method === 'GET' && url === '/__stats') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ...stats, resultIds: [...stats.resultIds], elapsedMs: Date.now() - stats.startedAt }));
    return;
  }

  if (req.method === 'GET' && (url === '/api/health' || url === '/__health')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, ts: Date.now() }));
    return;
  }
  if (req.method === 'GET' && url === '/api/version') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ buildId: 'e2e-stub', gitSha: 'e2e-stub' }));
    return;
  }

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(chunks);
    const path = url;
    if (req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }
    if (path === '/api/mobile-relay/heartbeat') {
      stats.heartbeats += 1;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    // اندپوینت کنترل هارنس — بدون احراز (فقط آزمون)
    if (path === '/__enqueue') {
      try {
        const list = JSON.parse(raw.toString('utf8'));
        enqueue(list);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, queued: list.length, pending: queue.length - claimed.size }));
      } catch (e) {
        res.writeHead(400).end();
      }
      return;
    }
    if (!verifyAuth(req, path, raw)) {
      stats.auth403 += 1;
      res.writeHead(403, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'forbidden', serverTime: Date.now() }));
      return;
    }
    // بازکردن بدنهٔ فشردهٔ سیم (فاز ۲ — عین سرور)
    const enc = String(req.headers['content-encoding'] ?? '').toLowerCase();
    let bodyText;
    try {
      if (enc === 'br') {
        bodyText = zlib.brotliDecompressSync(raw).toString('utf8');
        stats.encBreakdown.br += 1;
      } else if (enc === 'gzip') {
        bodyText = zlib.gunzipSync(raw).toString('utf8');
        stats.encBreakdown.gzip += 1;
      } else {
        bodyText = raw.toString('utf8');
        stats.encBreakdown.identity += 1;
      }
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'invalid compressed body' }));
      return;
    }

    if (path === '/api/mobile-relay/poll') {
      stats.polls += 1;
      let body = {};
      try {
        body = JSON.parse(bodyText);
      } catch {}
      const want = Math.max(1, Math.min(Number(body.batch) || 1, 200));
      const items = claimItems(want);
      if (!items.length) {
        // قرارداد سرور واقعی: صف خالی = 204 بدون بدنه (نه 200 با items:[])
        res.writeHead(204, { 'content-length': '0' });
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, items, serverTime: Date.now(), boost: false, manifest: { note: '' }, stealth: { enabled: false } }));
      return;
    }

    if (path === '/api/mobile-relay/result' || path === '/api/mobile-relay/results-batch') {
      if (path === '/api/mobile-relay/results-batch') stats.batchPosts += 1;
      else stats.resultPosts += 1;
      let list = [];
      try {
        const parsed = JSON.parse(bodyText);
        list = Array.isArray(parsed) ? parsed : [parsed];
      } catch {}
      const results = [];
      for (const one of list) {
        if (one && typeof one.id === 'string' && one.id) {
          stats.resultIds.add(one.id);
          stats.resultsSeen.push({ id: one.id, at: Date.now(), ok: !(one.error) });
          results.push({ id: one.id, ok: true, status: 200 });
        }
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, accepted: results.length, total: list.length, results }));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'no such endpoint' }));
  });
});

/* ── گیت‌وی WebSocket — Push گروه ۵تایی با اعتبار (عین relay-ws.ts) ── */
const conns = new Map();
server.on('upgrade', (req, socket) => {
  const url = req.url.split('?')[0];
  if (url !== '/relay/ws' && url !== '/api/mobile-relay/ws') {
    socket.destroy();
    return;
  }
  // احراز — امضا روی بدنهٔ خالی (عین verifyWsUpgrade سرور)
  const dev = String(req.headers['x-melka-relay-device'] ?? '');
  const ts = Number(req.headers['x-melka-timestamp'] ?? 0);
  const sig = String(req.headers['x-melka-signature'] ?? '').toLowerCase();
  if (dev !== DEVICE_ID || Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const expected = hmacHex(['POST', '/relay/ws', sha256Hex(''), String(ts)].join('\n'));
  if (sig !== expected) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const key = String(req.headers['sec-websocket-key'] ?? '');
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  stats.wsConnects += 1;
  console.log('[stub] WS CONNECT #' + stats.wsConnects + ' from ' + req.socket.remoteAddress + ' ts-delta=' + (Date.now() - ts));
  const conn = { socket, credit: WS_INITIAL_CREDIT, reconnectCount: 0, buffer: Buffer.alloc(0) };
  conns.set(dev, conn);
  socket.setNoDelay(true);
  socket.on('data', (chunk) => {
    conn.buffer = Buffer.concat([conn.buffer, chunk]);
    for (;;) {
      const f = wsDecode(conn.buffer);
      if (!f) break;
      conn.buffer = f.rest;
      if (f.opcode === 0x9) {
        try { socket.write(wsEncode(0xa, f.payload)); } catch {}
        continue;
      }
      if (f.opcode === 0x8) {
        try { socket.end(); } catch {}
        conns.delete(dev);
        return;
      }
      if (f.opcode === 0x1) {
        let msg;
        try { msg = JSON.parse(f.payload.toString('utf8')); } catch { continue; }
        if (msg.type === 'ready') {
          stats.wsReadyMsgs += 1;
          conn.credit = Math.max(0, Math.min(Number(msg.credit) || WS_GROUP, WS_INITIAL_CREDIT));
          pushOnce(conn);
        } else if (msg.type === 'hb') {
          stats.wsHbMsgs += 1;
          if (typeof msg.reconnectCount === 'number') conn.reconnectCount = msg.reconnectCount;
          stats.lastHb = { reconnectCount: msg.reconnectCount ?? null, cacheHit: msg.cacheHit ?? null, cacheMiss: msg.cacheMiss ?? null };
        }
      }
    }
  });
  socket.on('close', () => conns.delete(dev));
  socket.on('error', () => conns.delete(dev));
  // خوش‌آمد + نخستین گروه
  try {
    socket.write(wsEncode(0x1, Buffer.from(JSON.stringify({ type: 'hello', proto: 1, group: WS_GROUP, credit: WS_INITIAL_CREDIT, push: true }))));
  } catch {}
  pushOnce(conn);
});

function pushOnce(conn) {
  if (conn.credit < 1) { console.log('[stub] pushOnce: no credit'); return; }
  const take = Math.min(WS_GROUP, conn.credit);
  const items = claimItems(take);
  if (!items.length) { console.log('[stub] pushOnce: empty queue'); return; }
  console.log('[stub] pushOnce: pushing ' + items.length + ' items');
  conn.credit -= items.length;
  stats.wsPushes += items.length;
  try {
    conn.socket.write(wsEncode(0x1, Buffer.from(JSON.stringify({ type: 'jobs', items }))));
  } catch {
    /* بهترین-تلاش */
  }
}

server.listen(PORT, '127.0.0.1', () => {
  const p = server.address().port;
  if (ITEMS.length) enqueue(ITEMS);
  console.log('READY ' + p + ' queued=' + queue.length);
});

// ── چاقوی بدخواه هارنس پایداری (فاز ۶): هر CUT_WS_MS همهٔ اتصال‌های WS بسته می‌شوند ──
const CUT_WS_MS = Number(process.env.CUT_WS_MS || 0);
if (CUT_WS_MS > 0) {
  setInterval(() => {
    let n = 0;
    for (const conn of conns.values()) {
      try { conn.socket.destroy(); n++; } catch {}
    }
    if (n) stats.wsCuts += n;
  }, CUT_WS_MS);
}

// خروج تمیز برای هارنس
process.on('SIGTERM', () => {
  try { server.close(); } catch {}
  process.exit(0);
});
