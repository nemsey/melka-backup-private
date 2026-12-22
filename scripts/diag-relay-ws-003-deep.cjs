#!/usr/bin/env node
// آزمون عمیق WS عمومی: upgrade + فریم فوری کلاینت + نگه‌داری ۲۰ث + مهر زمانی همه رویدادها
'use strict';
const https = require('https');
const crypto = require('crypto');
const { execSync } = require('child_process');

const HOST = process.argv[2] || 'preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai';
const PATH_ = process.argv[3] || '/relay/ws';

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

const ts = Date.now();
const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const sig = crypto
  .createHmac('sha256', secret)
  .update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8')
  .digest('hex');
const key = crypto.randomBytes(16).toString('base64');
const t0 = Date.now();
const el = () => `+${Date.now() - t0}ms`;

function encodeFrame(opcode, payload) {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let header;
  if (len < 126) { header = Buffer.alloc(2); header[1] = 0x80 | len; }
  else { header = Buffer.alloc(4); header[1] = 0x80 | 126; header.writeUInt16BE(len, 2); }
  header[0] = 0x80 | opcode;
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i & 3];
  return Buffer.concat([header, mask, masked]);
}

console.log(`host=${HOST} path=${PATH_} device=${deviceId}`);

const req = https.request(
  {
    hostname: HOST,
    path: PATH_,
    headers: {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Version': '13',
      'X-Melka-Relay-Device': deviceId,
      'X-Melka-Timestamp': String(ts),
      'X-Melka-Signature': sig,
    },
    timeout: 25000,
  },
  (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => console.log(`${el()} HTTP ${res.statusCode}: ${body.slice(0, 150)}`));
  }
);
req.on('upgrade', (res, sock) => {
  console.log(`${el()} ✓ 101 upgrade — بلافاصله فریم ready می‌فرستم`);
  // فریم متن ماسک‌شده — عین کاری که پل گوشی می‌کند
  sock.write(encodeFrame(0x1, Buffer.from(JSON.stringify({ type: 'ready', credit: 10 }), 'utf8')));
  sock.on('data', (c) => {
    const s = c.toString('utf8').replace(/[^\x20-\x7e]/g, '·');
    console.log(`${el()} 📨 فریم دریافتی (${c.length}B): ${s.slice(0, 140)}`);
  });
  sock.on('close', () => console.log(`${el()} ✂ سوکت بسته شد (سمت مقابل)`));
  sock.on('error', (e) => console.log(`${el()} ⚠ خطای سوکت: ${e.message}`));
  // ضربان: هر ۴ث یک پینگ بفرست تا نیمه‌باز بودن معلوم شود
  const hb = setInterval(() => {
    try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 1))); console.log(`${el()} → پینگ فرستادم`); } catch {}
  }, 4000);
  setTimeout(() => {
    console.log(`${el()} پایان آزمون ۲۰ثانیه‌ای — می‌بندم`);
    clearInterval(hb);
    sock.destroy();
    process.exit(0);
  }, 20000);
});
req.on('error', (e) => { console.log(`${el()} خطا:`, e.message); process.exit(1); });
req.on('timeout', () => { console.log(`${el()} تایم‌اوت ۲۵ث`); req.destroy(); process.exit(2); });
req.end();
