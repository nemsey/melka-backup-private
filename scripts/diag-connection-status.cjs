#!/usr/bin/env node
// زمان‌سنجی /api/connection/status — مسئله «در حال بررسی...»
'use strict';
const http = require('http');
const fs = require('fs');

const mc = fs.readFileSync('/home/z/my-project/.env.local', 'utf8').match(/^MASTER_ACCESS_CODE=(.*)$/m)[1].trim().replace(/^["']|["']$/g, '');

function req(path, method, body, headers, timeoutMs) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request(
      { hostname: '127.0.0.1', port: 3000, path, method, headers: { ...(data ? { 'content-type': 'application/json' } : {}), ...headers }, timeout: timeoutMs },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ code: res.statusCode, body: buf }));
      }
    );
    r.on('timeout', () => { r.destroy(new Error('client-timeout')); });
    r.on('error', (e) => resolve({ err: e.message }));
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const login = await req('/api/auth/master-login', 'POST', { masterCode: mc }, null, 15000);
  const token = JSON.parse(login.body).token;
  const auth = { authorization: `Bearer ${token}` };

  // ۱) زمان وضعیت اتصال‌ها
  const t1 = Date.now();
  const cs = await req('/api/connection/status', 'GET', null, auth, 120000);
  console.log(`\n/api/connection/status → ${Date.now() - t1}ms ${cs.err ? 'ERR ' + cs.err : cs.code}`);
  if (cs.body) {
    try {
      const j = JSON.parse(cs.body);
      console.log(JSON.stringify(j, null, 1).slice(0, 2000));
    } catch { console.log(String(cs.body).slice(0, 500)); }
  }

  // ۲) بخش‌های دیگر که UI صدا می‌زند
  for (const ep of ['/api/crm/departments/status', '/api/mtb-watch']) {
    const t = Date.now();
    const r = await req(ep, 'GET', null, auth, 60000);
    console.log(`\n${ep} → ${Date.now() - t}ms ${r.err ? 'ERR ' + r.err : r.code}`);
    console.log(String(r.body).slice(0, 700));
  }
})();
