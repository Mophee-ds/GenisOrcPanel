import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchSiteIcon, fetchSiteMeta, toDataUrl, _clearIconCache } from '../src/services/icon.service.js';

// 最小合法图片字节
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082', 'hex');
const ICO = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x10, 0x10, 0x00, 0x00, 0x01, 0x00, 0x20, 0x00, 0x68, 0x04, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');

let base = '';
let srv;
const requestLog = [];

before(async () => {
  srv = http.createServer((req, res) => {
    requestLog.push(req.url);
    const url = req.url || '/';
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type });
      res.end(body);
    };
    if (url === '/page-link') {
      return send(
        200,
        'text/html; charset=utf-8',
        `<!doctype html><html><head><title>My Cool - Home</title>
         <meta name="description" content="A cool site for testing">
         <link rel="icon" href="/small.png" sizes="32x32">
         <link rel="apple-touch-icon" href="/apple.png">
         </head><body>ok</body></html>`,
      );
    }
    if (url === '/page-og') {
      return send(200, 'text/html', `<html><head><meta property="og:site_name" content="Orc Portal"><title>Something Else</title></head></html>`);
    }
    if (url === '/page-data') {
      return send(
        200,
        'text/html',
        `<html><head><title>Inline Logo</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>')}"></head></html>`,
      );
    }
    if (url === '/page-fallback') {
      return send(200, 'text/html', `<html><head><title>Fallback Site</title></head></html>`);
    }
    if (url === '/page-noicon') {
      return send(200, 'text/html', `<html><head><title>No Icon</title></head></html>`);
    }
    if (url === '/page-redirect') {
      res.writeHead(302, { location: '/nested/page-link' });
      return res.end();
    }
    if (url === '/nested/page-link') {
      return send(200, 'text/html', `<html><head><title>Nested</title><link rel="icon" href="icon.png"></head></html>`);
    }
    if (url === '/nested/icon.png') return send(200, 'image/png', PNG);
    if (url === '/apple.png') return send(200, 'image/png', Buffer.concat([PNG, Buffer.alloc(400)]));
    if (url === '/small.png') return send(200, 'image/png', PNG);
    if (url === '/favicon.ico') return send(200, 'image/x-icon', ICO);
    if (url === '/noicon/favicon.ico') return send(200, 'text/html', '<html>spa fallback</html>');
    return send(404, 'text/plain', 'not found');
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${srv.address().port}`;
});

after(() => srv.close());

test('fetchSiteMeta: 解析标题 / 描述 / 优先选择较大尺寸的声明图标', async () => {
  _clearIconCache();
  const meta = await fetchSiteMeta(`${base}/page-link`);
  assert.equal(meta.name, 'My Cool');
  assert.equal(meta.description, 'A cool site for testing');
  assert.ok(meta.icon);
  assert.equal(meta.icon.mime, 'image/png');
  assert.ok(meta.icon.source.endsWith('/apple.png'), `source=${meta.icon.source}`);
  assert.ok(meta.icon.buffer.length > 400);
});

test('fetchSiteMeta: 优先 og:site_name 作为名称', async () => {
  _clearIconCache();
  const meta = await fetchSiteMeta(`${base}/page-og`);
  assert.equal(meta.name, 'Orc Portal');
  assert.ok(meta.icon);
  assert.equal(meta.icon.mime, 'image/x-icon');
  assert.ok(meta.icon.source.endsWith('/favicon.ico'));
});

test('fetchSiteMeta: 支持 data: 内联 SVG 图标', async () => {
  _clearIconCache();
  const meta = await fetchSiteMeta(`${base}/page-data`);
  assert.equal(meta.name, 'Inline Logo');
  assert.equal(meta.icon.mime, 'image/svg+xml');
  assert.equal(meta.icon.source, 'data');
  assert.ok(toDataUrl(meta.icon).startsWith('data:image/svg+xml;base64,'));
});

test('fetchSiteMeta: 无声明图标时回退 /favicon.ico；重定向后按最终地址解析相对图标', async () => {
  _clearIconCache();
  const fb = await fetchSiteMeta(`${base}/page-fallback`);
  assert.equal(fb.name, 'Fallback Site');
  assert.equal(fb.icon.mime, 'image/x-icon');

  const nested = await fetchSiteMeta(`${base}/page-redirect`);
  assert.equal(nested.name, 'Nested');
  assert.ok(nested.icon.source.endsWith('/nested/icon.png'), `source=${nested.icon.source}`);
  assert.equal(nested.icon.mime, 'image/png');
});

test('fetchSiteMeta: 图标地址返回 HTML 时拒绝（icon=null）；fetchSiteIcon 抛错', async () => {
  _clearIconCache();
  // 独立端口：/ 返回无图标的 HTML，/favicon.ico 返回 SPA 回退 HTML
  const bare = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(req.url === '/favicon.ico' ? '<html>spa fallback</html>' : '<html><head><title>No Icon</title></head></html>');
  });
  await new Promise((r) => bare.listen(0, '127.0.0.1', r));
  const noIconBase = `http://127.0.0.1:${bare.address().port}`;
  try {
    const meta = await fetchSiteMeta(`${noIconBase}/`);
    assert.equal(meta.name, 'No Icon');
    assert.equal(meta.icon, null);
    await assert.rejects(() => fetchSiteIcon(`${noIconBase}/`), /未能获取该站点的图标/);
  } finally {
    bare.close();
  }
});

test('fetchSiteMeta: 非法协议 / 格式错误抛 400', async () => {
  await assert.rejects(() => fetchSiteMeta('ftp://example.com'), /仅支持 http/);
  await assert.rejects(() => fetchSiteMeta('not a url'), /网址格式不正确/);
});

test('fetchSiteMeta: 结果缓存（第二次不再请求上游）', async () => {
  _clearIconCache();
  requestLog.length = 0;
  await fetchSiteMeta(`${base}/page-fallback`);
  const first = requestLog.length;
  await fetchSiteMeta(`${base}/page-fallback`);
  assert.ok(first >= 1);
  assert.equal(requestLog.length, first, '第二次命中缓存不应产生新的上游请求');
});
