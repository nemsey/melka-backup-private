#!/usr/bin/env node
// آزمون WS روی مسیرهای داخلی مختلف: 127.0.0.1:81 (Caddy محلی) و مستقیم 3000
'use strict';
const http = require('http');
const crypto = require('crypto');
const { execSync } = require('child_process');

const row = require('fs').readFileSync('/tmp/wsbridge-test/device.json', 'utf8');
const { deviceId, secret } = JSON.parse(row);

const sha256Hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const key = crypto.randomBytes(16).toString('base64');

function testWs(label, port, hostHeader, path) {
  return new Promise((resolve) => {
    const ts = Date.now();
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`POST\n/relay/ws\n${sha256Hex('')}\n${ts}`, 'utf8')
      .digest('hex');
    const t0 = Date.now();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        headers: {
          Host: hostHeader,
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
        res.resume();
        res.on('end', () => { console.log(`${label}: HTTP ${res.statusCode} (${Date.now() - t0}ms)`); resolve(false); });
      }
    );
    req.on('upgrade', (res, sock) => {
      let gotHello = false;
      sock.on('data', () => { gotHello = true; });
      setTimeout(() => {
        console.log(`${label}: 101 ✓ — فریم دریافت شد=${gotHello} (${Date.now() - t0}ms)`);
        sock.destroy();
        resolve(gotHello);
      }, 2500);
    });
    req.on('error', (e) => { console.log(`${label}: خطا ${e.message}`); resolve(false); });
    req.setTimeout(8000, () => { req.destroy(); console.log(`${label}: تایم‌اوت`); resolve(false); });
    req.end();
  });
}

(async () => {
  const host = 'preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai';
  await testWs('Caddy81+Host', 81, host, '/relay/ws');
  await testWs('Caddy81 بدون Host خاص', 81, `127.0.0.1:81`, '/relay/ws');
  await testWs('مستقیم 3000 (شاهد)', 3000, `127.0.0.1:3000`, '/relay/ws');
})();
