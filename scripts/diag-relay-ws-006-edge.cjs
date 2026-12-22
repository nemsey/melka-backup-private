#!/usr/bin/env node
// آزمون رفتار لبهٔ پلتفرم روی WS — واریانت‌های هدر و مسیر
'use strict';
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const { deviceId, secret } = JSON.parse(fs.readFileSync('/tmp/wsbridge-test/device.json', 'utf8'));
const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const HOST = 'preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai';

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

function probe(label, path, extraHeaders, holdMs) {
  return new Promise((resolve) => {
    const ts = Date.now();
    const sig = crypto.createHmac('sha256', secret).update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8').digest('hex');
    const key = crypto.randomBytes(16).toString('base64');
    const t0 = Date.now();
    const el = () => `+${Date.now() - t0}ms`;
    const req = https.request(
      {
        hostname: HOST, path,
        headers: {
          Host: HOST, Connection: 'Upgrade', Upgrade: 'websocket',
          'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13',
          ...(extraHeaders.auth ? { 'X-Melka-Relay-Device': deviceId, 'X-Melka-Timestamp': String(ts), 'X-Melka-Signature': sig } : {}),
          ...(extraHeaders.origin ? { Origin: `https://${HOST}` } : {}),
          ...(extraHeaders.ua ? { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) Chrome/128 Mobile' } : {}),
        },
      },
      (res) => {
        let b = '';
        res.on('data', (c) => (b += c));
        res.on('end', () => { console.log(`${el()} [${label}] HTTP ${res.statusCode} body=${b.slice(0, 80)}`); resolve(false); });
      }
    );
    req.on('upgrade', (res, sock) => {
      let frames = 0;
      sock.on('data', (c) => { frames++; if (frames <= 1) console.log(`${el()} [${label}] 101 ✓ 📨فریم اول (${c.length}B)`); });
      sock.on('close', () => { console.log(`${el()} [${label}] ✂ بسته شد (frames=${frames})`); resolve(frames); });
      sock.on('error', (e) => console.log(`${el()} [${label}] ⚠ ${e.message}`));
      if (extraHeaders.ping) {
        const hb = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 3))); } catch {} }, 3000);
        setTimeout(() => { clearInterval(hb); sock.destroy(); console.log(`${el()} [${label}] پایان (frames=${frames})`); resolve(frames); }, holdMs);
      } else {
        setTimeout(() => { sock.destroy(); console.log(`${el()} [${label}] پایان ${holdMs}ms (frames=${frames})`); resolve(frames); }, holdMs);
      }
    });
    req.on('error', (e) => { console.log(`${el()} [${label}] خطا: ${e.message}`); resolve(false); });
    req.end();
  });
}

(async () => {
  await probe('بدون احراز+بدون پینگ 10s', '/relay/ws', { auth: false }, 10000);
  await probe('با احراز+بدون پینگ 10s', '/relay/ws', { auth: true }, 10000);
  await probe('با احراز+پینگ 3s ×12s', '/relay/ws', { auth: true, ping: true }, 12000);
  await probe('مسیر جایگزین ws/api 8s', '/api/mobile-relay/ws', { auth: true, ping: true }, 8000);
  await probe('با Origin+UA 8s', '/relay/ws', { auth: true, ping: true, origin: true, ua: true }, 8000);
})();
