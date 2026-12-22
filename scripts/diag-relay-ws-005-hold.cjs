#!/usr/bin/env node
// آزمون نگه‌داشتن طولانی WS: 30s با پینگ — روی :3000 و :81 — بررسی بقا و AuditLog
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

const { deviceId, secret } = JSON.parse(fs.readFileSync('/tmp/wsbridge-test/device.json', 'utf8'));
const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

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

function holdTest(label, port, hostHeader) {
  return new Promise((resolve) => {
    const ts = Date.now();
    const sig = crypto.createHmac('sha256', secret).update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8').digest('hex');
    const key = crypto.randomBytes(16).toString('base64');
    const t0 = Date.now();
    const el = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
    const req = http.request(
      {
        hostname: '127.0.0.1', port, path: '/relay/ws',
        headers: {
          Host: hostHeader, Connection: 'Upgrade', Upgrade: 'websocket',
          'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13',
          'X-Melka-Relay-Device': deviceId, 'X-Melka-Timestamp': String(ts), 'X-Melka-Signature': sig,
        },
      },
      (res) => { res.resume(); res.on('end', () => { console.log(`${el()} ${label}: HTTP ${res.statusCode}`); resolve(false); }); }
    );
    req.on('upgrade', (res, sock) => {
      console.log(`${el()} ${label}: 101 ✓`);
      let frames = 0;
      sock.on('data', (c) => { frames++; if (frames <= 2) console.log(`${el()} ${label}: 📨 فریم (${c.length}B)`); });
      sock.on('close', () => { console.log(`${el()} ${label}: ✂ بسته شد (frames=${frames})`); resolve(false); });
      sock.on('error', (e) => { console.log(`${el()} ${label}: ⚠ ${e.message}`); });
      const hb = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 2))); } catch {} }, 4000);
      setTimeout(() => { clearInterval(hb); sock.destroy(); console.log(`${el()} ${label}: پایان ۳۰ث (frames=${frames}) ✓ زنده ماند`); resolve(true); }, 30000);
    });
    req.on('error', (e) => { console.log(`${label}: خطا ${e.message}`); resolve(false); });
    req.end();
  });
}

(async () => {
  const host = 'preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai';
  await holdTest('مستقیم:3000', 3000, '127.0.0.1:3000');
  await holdTest('Caddy:81', 81, host);
  console.log('--- بررسی AuditLog پس از هر دو ---');
})();
