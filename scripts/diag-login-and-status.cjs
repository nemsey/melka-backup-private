#!/usr/bin/env node
// ورود مالک + واکشی وضعیت رله و اتصالات — با مهلت سخت‌گیرانه
'use strict';
const http = require('http');
const fs = require('fs');

function post(path, body, cookie, timeoutMs) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path,
        method: body ? 'POST' : 'GET',
        headers: {
          ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}),
          ...(cookie ? { cookie } : {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let buf = '';
        const setCookie = res.headers['set-cookie'];
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ code: res.statusCode, body: buf, setCookie }));
      }
    );
    req.on('timeout', () => { req.destroy(new Error('client-timeout')); });
    req.on('error', (e) => resolve({ err: e.message }));
    if (data) req.write(data);
    req.end();
  });
}

(async () => {
  const mc = fs
    .readFileSync('/home/z/my-project/.env.local', 'utf8')
    .match(/^MASTER_ACCESS_CODE=(.*)$/m)[1]
    .trim()
    .replace(/^["']|["']$/g, '');
  const t0 = Date.now();
  const login = await post('/api/auth/master-login', { masterCode: mc }, null, 20000);
  console.log(`login (${Date.now() - t0}ms):`, login.err ?? `${login.code} ${String(login.body).slice(0, 120)}`);
  if (login.err || login.code !== 200) process.exit(1);
  const token = JSON.parse(login.body).token;
  const auth = { authorization: `Bearer ${token}` };
  for (const ep of ['/api/admin/relay/status', '/api/connection/status', '/api/relay/health']) {
    const t = Date.now();
    const r = await postWith(ep, auth, 25000);
    console.log(`\n=== ${ep} (${Date.now() - t}ms) ${r.err ? 'ERR:' + r.err : r.code} ===`);
    console.log(String(r.body).slice(0, 1300));
  }
})();
function postWith(path, headers, timeoutMs) {
  return new Promise((resolve) => {
    const req = http.request(
      { hostname: '127.0.0.1', port: 3000, path, method: 'GET', headers, timeout: timeoutMs },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ code: res.statusCode, body: buf }));
      }
    );
    req.on('timeout', () => { req.destroy(new Error('client-timeout')); });
    req.on('error', (e) => resolve({ err: e.message }));
    req.end();
  });
}
