#!/usr/bin/env node
// شبیه‌سازی الگوی فریم پل واقعی برای یافتن محرک قطع لبه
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

function trial(label, behavior, holdMs) {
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
      (res) => {
        res.resume();
        res.on('end', () => { console.log(`${el()} [${label}] HTTP ${res.statusCode}`); resolve(false); });
      }
    );
    req.on('upgrade', (res, sock) => {
      let frames = 0;
      sock.on('data', (c) => {
        frames++;
        const printable = c.length <= 8 ? c.toString('hex') : c.toString('utf8').replace(/[^\x20-\x7e]/g, '·').slice(0, 80);
        if (frames <= 3) console.log(`${el()} [${label}] 📨 (${c.length}B) ${printable}`);
      });
      sock.on('close', () => { console.log(`${el()} [${label}] ✂ قطع (frames=${frames})`); resolve(false); });
      sock.on('error', (e) => { console.log(`${el()} [${label}] ⚠ ${e.message}`); resolve(false); });
      behavior(sock, () => { sock.destroy(); console.log(`${el()} [${label}] پایان کامل ✓ (frames=${frames})`); resolve(true); });
    });
    req.on('error', (e) => { console.log(`${el()} [${label}] خطا: ${e.message}`); resolve(false); });
    req.end();
  });
}

const READY = JSON.stringify({ type: 'ready', credit: 10 });

(async () => {
  // ۱) عین پل: ready فوری + ready هر ۳۰۰ms + پینگ هر ۲۰ث — ۱۵ث نگه می‌داریم
  await trial('پل-عین‌مصداق (ready/300ms)', (sock, done) => {
    sock.write(encodeFrame(0x1, Buffer.from(READY)));
    const rd = setInterval(() => { try { sock.write(encodeFrame(0x1, Buffer.from(READY))); } catch {} }, 300);
    const pg = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 5))); } catch {} }, 20000);
    setTimeout(() => { clearInterval(rd); clearInterval(pg); done(); }, 15000);
  });

  // ۲) ready فوری + فقط پینگ هر ۴ث (بدون تکرار ready)
  await trial('ready یک‌بار + پینگ/۴ث', (sock, done) => {
    sock.write(encodeFrame(0x1, Buffer.from(READY)));
    const pg = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 6))); } catch {} }, 4000);
    setTimeout(() => { clearInterval(pg); done(); }, 15000);
  });

  // ۳) اصلاح‌شده: ready هر ۵ث + پینگ هر ۴ث
  await trial('ready/۵ث + پینگ/۴ث', (sock, done) => {
    sock.write(encodeFrame(0x1, Buffer.from(READY)));
    const rd = setInterval(() => { try { sock.write(encodeFrame(0x1, Buffer.from(READY))); } catch {} }, 5000);
    const pg = setInterval(() => { try { sock.write(encodeFrame(0x9, Buffer.alloc(4, 7))); } catch {} }, 4000);
    setTimeout(() => { clearInterval(rd); clearInterval(pg); done(); }, 15000);
  });
})();
