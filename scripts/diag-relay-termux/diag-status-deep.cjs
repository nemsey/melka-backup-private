#!/usr/bin/env node
'use strict';
const http = require('http');
const fs = require('fs');
function get(path, headers, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.request({ hostname: '127.0.0.1', port: 3000, path, method: 'GET', headers, timeout: timeoutMs }, (res) => {
      let buf = '';
      res.on('data', (c) => (buf += c));
      res.on('end', () => resolve({ code: res.statusCode, ms: Date.now() - t0, body: buf }));
    });
    req.on('timeout', () => { req.destroy(new Error('client-timeout')); });
    req.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    req.end();
  });
}
(async () => {
  const mc = fs.readFileSync('/home/z/my-project/.env.local', 'utf8').match(/^MASTER_ACCESS_CODE=(.*)$/m)[1].trim().replace(/^["']|["']$/g, '');
  const login = await get('/api/auth/master-login?x=1', { }, 20000); // GET not supported probably; use POST below
  const post = (path, body) => new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = http.request({ hostname: '127.0.0.1', port: 3000, path, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) }, timeout: 20000 }, (res) => {
      let buf = ''; res.on('data', (c) => (buf += c));
      res.on('end', () => resolve({ code: res.statusCode, body: buf }));
    });
    req.on('error', () => resolve(null)); req.end(data);
  });
  const lg = await post('/api/auth/master-login', { masterCode: mc });
  const token = JSON.parse(lg.body).token;
  const auth = { authorization: `Bearer ${token}` };
  console.log('== /api/indicators (60s budget) ==');
  const ind = await get('/api/indicators', auth, 60000);
  console.log(ind.err ? `ERR ${ind.err} after ${ind.ms}ms` : `${ind.code} in ${ind.ms}ms`);
  if (ind.body) console.log(ind.body.slice(0, 1600));
  console.log('\n== /api/connection/status (60s budget) ==');
  const cs = await get('/api/connection/status', auth, 60000);
  console.log(cs.err ? `ERR ${cs.err} after ${cs.ms}ms` : `${cs.code} in ${cs.ms}ms`);
  if (cs.body) console.log(cs.body.slice(0, 1200));
})();
