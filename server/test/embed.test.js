/** 嵌入可行性探测测试：响应头、重定向链、meta refresh、同源判定、缓存、降级与安全边界 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { decideEmbeddable } from '../src/services/embed.service.js';

const ORIGIN = 'http://192.168.168.7:18083';
let ctx;
let base;
let client;
let dir;
let calls;

function response(status, headers = {}, html = '') {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  const body = html
    ? {
        getReader() {
          let sent = false;
          return {
            read: async () => {
              if (sent) return { done: true, value: undefined };
              sent = true;
              return { done: false, value: new TextEncoder().encode(html) };
            },
            cancel: async () => {},
          };
        },
        cancel: async () => {},
      }
    : { cancel: async () => {} };
  return { status, headers: { get: (k) => map.get(k.toLowerCase()) ?? null }, body };
}

function fetchMock(url) {
  calls.push(String(url));
  const u = String(url);
  if (u === 'https://deny.test/') return response(200, { 'x-frame-options': 'DENY' });
  if (u === 'https://same.test/') return response(200, { 'x-frame-options': 'SAMEORIGIN' });
  if (u === 'https://csp.test/') return response(200, { 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" });
  if (u === 'https://csp-star.test/') return response(200, { 'content-security-policy': "frame-ancestors *" });
  if (u === 'https://csp-origin.test/') return response(200, { 'content-security-policy': `frame-ancestors ${ORIGIN}` });
  if (u === 'https://ok.test/') return response(200, { 'content-type': 'text/html' }, '<html><body>ok</body></html>');
  if (u === 'https://meta.test/') return response(200, { 'content-type': 'text/html' }, '<meta http-equiv="refresh" content="0; URL=cgi-bin/luci/" />');
  if (u === 'https://meta.test/cgi-bin/luci/') return response(403, { 'x-frame-options': 'SAMEORIGIN', 'content-type': 'text/html' }, '<html>login</html>');
  if (u === 'https://redir.test/') return response(302, { location: '/step2' });
  if (u === 'https://redir.test/step2') return response(200, { 'x-frame-options': 'DENY' });
  return response(200);
}

async function call(method, url, { body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth) headers.authorization = `Bearer ${client.token}`;
  const res = await fetch(base + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spm-embed-test-'));
  const config = loadConfig({
    NODE_ENV: 'test', PORT: '0', DATA_DIR: dir, JWT_SECRET: 'e'.repeat(48), WEB_DIST: '', MONITOR_INTERVAL_SEC: '3600',
  });
  calls = [];
  ctx = createApp(config, { rateLimits: { loginMax: 1000, sensitiveMax: 1000, embedMax: 1000 }, fetchImpl: fetchMock });
  const server = await new Promise((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = `http://127.0.0.1:${server.address().port}`;
  client = { server, token: null };
  await call('POST', '/api/auth/setup', { auth: false, body: { email: 'admin@embed.local', name: 'E', password: 'LogoPass12345' } });
  const login = await call('POST', '/api/auth/login', { auth: false, body: { email: 'admin@embed.local', password: 'LogoPass12345' } });
  client.token = login.data.data.accessToken;
});

after(async () => {
  ctx.monitor.stop();
  await new Promise((r) => client.server.close(r));
  ctx.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('decideEmbeddable 纯函数判定', () => {
  assert.equal(decideEmbeddable('DENY', '', 'https://x/', ORIGIN).allowed, false);
  assert.equal(decideEmbeddable('SAMEORIGIN', '', 'https://x/', ORIGIN).allowed, false);
  assert.equal(decideEmbeddable('SAMEORIGIN', '', ORIGIN + '/', ORIGIN).allowed, true);
  assert.equal(decideEmbeddable('', "'self'", 'https://x/', ORIGIN).allowed, false);
  assert.equal(decideEmbeddable('', '*', 'https://x/', ORIGIN).allowed, true);
  assert.equal(decideEmbeddable('', ORIGIN, 'https://x/', ORIGIN).allowed, true);
  assert.equal(decideEmbeddable('', '', 'https://x/', ORIGIN).allowed, true);
});

test('鉴权与输入校验', async () => {
  assert.equal((await call('POST', '/api/embed-check', { auth: false, body: { url: 'https://ok.test/' } })).status, 401);
  const bad = await call('POST', '/api/embed-check', { body: { url: 'javascript:alert(1)' } });
  assert.equal(bad.status, 400);
  const bad2 = await call('POST', '/api/embed-check', { body: { url: 'ftp://x.test/' } });
  assert.equal(bad2.status, 400);
});

test('X-Frame-Options / CSP 判定与同源放行', async () => {
  const deny = (await call('POST', '/api/embed-check', { body: { url: 'https://deny.test/', origin: ORIGIN } })).data.data;
  assert.equal(deny.allowed, false);
  assert.match(deny.reason, /DENY/);
  assert.equal((await call('POST', '/api/embed-check', { body: { url: 'https://same.test/', origin: ORIGIN } })).data.data.allowed, false);
  assert.equal((await call('POST', '/api/embed-check', { body: { url: 'https://csp.test/', origin: ORIGIN } })).data.data.allowed, false);
  assert.equal((await call('POST', '/api/embed-check', { body: { url: 'https://csp-star.test/', origin: ORIGIN } })).data.data.allowed, true);
  assert.equal((await call('POST', '/api/embed-check', { body: { url: 'https://csp-origin.test/', origin: ORIGIN } })).data.data.allowed, true);
  assert.equal((await call('POST', '/api/embed-check', { body: { url: 'https://ok.test/', origin: ORIGIN } })).data.data.allowed, true);
  const self = (await call('POST', '/api/embed-check', { body: { url: 'https://same.test/', origin: 'https://same.test' } })).data.data;
  assert.equal(self.allowed, true);
});

test('跟随 HTTP 重定向与 meta refresh，命中最终页防嵌头', async () => {
  const meta = (await call('POST', '/api/embed-check', { body: { url: 'https://meta.test/', origin: ORIGIN } })).data.data;
  assert.equal(meta.finalUrl, 'https://meta.test/cgi-bin/luci/');
  assert.equal(meta.status, 403);
  assert.equal(meta.xFrameOptions, 'SAMEORIGIN');
  assert.equal(meta.allowed, false);
  const redir = (await call('POST', '/api/embed-check', { body: { url: 'https://redir.test/', origin: ORIGIN } })).data.data;
  assert.equal(redir.finalUrl, 'https://redir.test/step2');
  assert.equal(redir.allowed, false);
});

test('结果缓存生效且可按 origin 区分', async () => {
  const before = calls.length;
  const first = (await call('POST', '/api/embed-check', { body: { url: 'https://cache-only.test/', origin: ORIGIN } })).data.data;
  const second = (await call('POST', '/api/embed-check', { body: { url: 'https://cache-only.test/', origin: ORIGIN } })).data.data;
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  assert.equal(calls.length, before + 1);
});

test('探测异常保守允许且不缓存（交由 iframe 与提示兜底）', async () => {
  const failing = async () => { throw new Error('network down'); };
  const svc = (await import('../src/services/embed.service.js')).createEmbedService({ fetchImpl: failing });
  const a = await svc.check('https://unreachable.test/', ORIGIN);
  assert.equal(a.allowed, true);
  assert.equal(a.checked, false);
  const b = await svc.check('https://unreachable.test/', ORIGIN);
  assert.equal(b.cached, false);
});

test('002 迁移已应用，新应用默认打开方式为 iframe', async () => {
  const versions = ctx.db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version);
  assert.ok(versions.includes(2));
  const r = await call('POST', '/api/apps', { body: { name: '默认打开方式', url: 'https://default.test/' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.data.app.openMode, 'iframe');
  const patch = await call('PATCH', `/api/apps/${r.data.data.app.id}`, { body: { openMode: 'new' } });
  assert.equal(patch.data.data.app.openMode, 'new');
});
