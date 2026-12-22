#!/usr/bin/env node
// آزمون قطعی گیت‌وی WS رله — DIR-RELAY-WEBSOCKET-001 diagnosis
// با اعتبار یک دستگاه واقعی از DB به /relay/ws وصل می‌شود (بدون نوشتن چیزی)
'use strict';
const http = require('http');
const crypto = require('crypto');
const { execSync } = require('child_process');

// خواندن دستگاه زنده از DB
const row = execSync(
  `python3 -c "
import sqlite3, json
con = sqlite3.connect('/home/z/my-project/db/custom.db')
cur = con.cursor()
rows = cur.execute('SELECT deviceId, secret FROM RelayDevice WHERE lastSeenAt IS NOT NULL ORDER BY lastSeenAt DESC LIMIT 1').fetchall()
print(json.dumps(rows[0] if rows else []))
"`
)
  .toString()
  .trim();
const [deviceId, secret] = JSON.parse(row);
console.log('device:', deviceId);

const ts = Date.now();
const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const sig = crypto
  .createHmac('sha256', secret)
  .update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8')
  .digest('hex');

const key = crypto.randomBytes(16).toString('base64');
const t0 = Date.now();
const req = http.request(
  {
    hostname: '127.0.0.1',
    port: 3000,
    path: '/relay/ws',
    headers: {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Version': '13',
      'X-Melka-Relay-Device': deviceId,
      'X-Melka-Timestamp': String(ts),
      'X-Melka-Signature': sig,
    },
  },
  (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      console.log(`HTTP ${res.statusCode} (${Date.now() - t0}ms):`, body.slice(0, 200));
      process.exit(res.statusCode === 101 ? 0 : 1);
    });
  }
);
req.on('upgrade', (res, sock) => {
  console.log(`✓ UPGRADE 101 موفق (${Date.now() - t0}ms) — گیت‌وی WS سوار است`);
  let got = '';
  sock.on('data', (c) => {
    got += c.toString('hex');
    if (got.length > 20) {
      console.log('فریم دریافتی (hex اول):', got.slice(0, 60));
      sock.destroy();
      process.exit(0);
    }
  });
  setTimeout(() => {
    console.log('پس از 5 ثانیه هیچ فریمی نرسید (ممکن: صف خالی — طبیعی)');
    sock.destroy();
    process.exit(0);
  }, 5000);
});
req.on('error', (e) => {
  console.log('خطای اتصال:', e.message);
  process.exit(1);
});
req.end();
