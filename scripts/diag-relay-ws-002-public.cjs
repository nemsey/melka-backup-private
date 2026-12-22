#!/usr/bin/env node
// آزمون WS از مسیر عمومی (پروکسی) — همان مسیری که گوشی می‌رود
'use strict';
const https = require('https');
const crypto = require('crypto');
const { execSync } = require('child_process');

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

const req = https.request(
  {
    hostname: 'preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai',
    path: '/relay/ws',
    headers: {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Version': '13',
      'X-Melka-Relay-Device': deviceId,
      'X-Melka-Timestamp': String(ts),
      'X-Melka-Signature': sig,
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Poco F3) AppleWebKit/537.36',
    },
    timeout: 15000,
  },
  (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      console.log(`HTTP ${res.statusCode} (${Date.now() - t0}ms)`);
      console.log('headers:', JSON.stringify(res.headers).slice(0, 300));
      console.log('body:', body.slice(0, 300));
      process.exit(res.statusCode === 101 ? 0 : 1);
    });
  }
);
req.on('upgrade', (res, sock) => {
  console.log(`✓ UPGRADE 101 از مسیر عمومی (${Date.now() - t0}ms) — پروکسی WS را عبور می‌دهد`);
  sock.on('data', (c) => {
    console.log('فریم دریافتی:', c.toString('utf8').slice(0, 120));
    sock.destroy();
    process.exit(0);
  });
  setTimeout(() => {
    console.log('5ث هیچ فریمی نرسید — می‌بندم (صف خالی طبیعی است)');
    sock.destroy();
    process.exit(0);
  }, 5000);
});
req.on('error', (e) => {
  console.log('خطا:', e.message, e.code || '');
  process.exit(1);
});
req.on('timeout', () => {
  console.log(`⏱ تایم‌اوت ۱۵ثانیه‌ای — سرور/proxy upgrade را پاسخ نداد (${Date.now() - t0}ms)`);
  req.destroy();
  process.exit(2);
});
req.end();
