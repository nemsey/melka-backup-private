#!/usr/bin/env node
// آزمون حیاتی: آیا فریم BINARY (opcode 0x2) از لبهٔ پلتفرم عبور می‌کند؟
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

function trial(label, opcode, holdMs, frameEveryMs) {
  return new Promise((resolve) => {
    const ts = Date.now();
    const sig = crypto.createHmac('sha256', secret).update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8').digest('hex');
    const key = crypto.randomBytes(16).toString('base64');
    const t0 = Date.now();
    const el = () => `+${Date.now() - t0}ms`;
    const req = https.request(
      {
        hostname: HOST, path: '/relay/ws',
        headers: {
          Host: HOST, Connection: 'Upgrade', Upgrade: 'websocket',
          'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13',
          'X-Melka-Relay-Device': deviceId, 'X-Melka-Timestamp': String(ts), 'X-Melka-Signature': sig,
        },
      },
      (res) => { res.resume(); res.on('end', () => { console.log(`${el()} [${label}] HTTP ${res.statusCode}`); resolve(false); }); }
    );
    req.on('upgrade', (res, sock) => {
      let frames = 0;
      sock.on('data', (c) => {
        frames++;
        const h = c.toString('hex').slice(0, 16);
        const asText = c.length > 8 ? c.toString('utf8').replace(/[^\x20-\x7e]/g, '·').slice(0, 90) : h;
        console.log(`${el()} [${label}] 📨 (${c.length}B) ${asText}`);
      });
      sock.on('close', () => { console.log(`${el()} [${label}] ✂ قطع (frames=${frames})`); resolve(false); });
      sock.on('error', (e) => { console.log(`${el()} [${label}] ⚠ ${e.message}`); resolve(false); });
      const msg = JSON.stringify({ type: 'ready', credit: 10 });
      sock.write(encodeFrame(opcode, Buffer.from(msg)));
      const rd = setInterval(() => { try { sock.write(encodeFrame(opcode, Buffer.from(msg))); } catch {} }, frameEveryMs);
      const pg = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 9))); } catch {} }, 4000);
      setTimeout(() => { clearInterval(rd); clearInterval(pg); sock.destroy(); console.log(`${el()} [${label}] پایان ${holdMs}ms ✓ (frames=${frames})`); resolve(true); }, holdMs);
    });
    req.on('error', (e) => { console.log(`${el()} [${label}] خطا: ${e.message}`); resolve(false); });
    req.end();
  });
}

(async () => {
  // باینری: فریم اول + تکرار هر ۳۰۰ms (عین رفتاری که TEXT را کشت)
  await trial('BINARY ready/300ms', 0x2, 15000, 300);
  // باینری: تکرار هر ۵ث
  await trial('BINARY ready/5s', 0x2, 15000, 5000);
})();
