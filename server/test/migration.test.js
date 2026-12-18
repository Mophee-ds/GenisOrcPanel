/** SunPanel 配置迁移测试：仅分组与链接、格式不变、事务与冲突策略 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

let ctx;
let base;
let client;
let dir;

function link(overrides = {}) {
  return {
    icon: { itemType: 2, src: '/uploads/2026/1/23/x.svg', text: '', backgroundColor: '' },
    sort: 9999,
    title: 'gemini',
    url: 'https://gemini.google.com/app',
    lanUrl: '',
    description: 'Google AI',
    openMethod: 2,
    cardType: 1,
    backgroundColor: '#2a2a2a6b',
    expandParam: {},
    ...overrides,
  };
}

function exported(icons, overrides = {}) {
  return {
    version: 1,
    appName: 'Sun-Panel-Config',
    exportTime: '2026-12-18 23:46:43',
    appVersion: '1.8.1',
    md5: 'c58541510e5194ec1ebae38648780699',
    icons,
    ...overrides,
  };
}

function group(title, children = [], overrides = {}) {
  return { title, sort: 9999, children, cardStyle: { style: 0, textColor: '#ffffff' }, ...overrides };
}

async function call(method, url, { body, auth = true, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth) headers.authorization = `Bearer ${token || client.token}`;
  const res = await fetch(base + url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spm-mig-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '0',
    DATA_DIR: dir,
    JWT_SECRET: 'm'.repeat(48),
    WEB_DIST: '',
    MONITOR_INTERVAL_SEC: '3600',
  });
  ctx = createApp(config, { rateLimits: { loginMax: 1000, sensitiveMax: 1000 } });
  const server = await new Promise((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = `http://127.0.0.1:${server.address().port}`;
  client = { server, token: null };
  await call('POST', '/api/auth/setup', { auth: false, body: { email: 'admin@mig.local', name: 'MigAdmin', password: 'LogoPass12345' } });
  const login = await call('POST', '/api/auth/login', { auth: false, body: { email: 'admin@mig.local', password: 'LogoPass12345' } });
  client.token = login.data.data.accessToken;
});

after(async () => {
  ctx.monitor.stop();
  await new Promise((r) => client.server.close(r));
  ctx.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('拒绝非 SunPanel 导出配置（appName 不匹配 / 缺 icons）', async () => {
  const bad1 = await call('POST', '/api/import/sunpanel/preview', { body: exported([], { appName: 'Other' }) });
  assert.equal(bad1.status, 400);
  assert.match(bad1.data.error.message, /SunPanel/);
  const bad2 = await call('POST', '/api/import/sunpanel/preview', { body: { appName: 'Sun-Panel-Config' } });
  assert.equal(bad2.status, 400);
  const bad3 = await call('POST', '/api/import/sunpanel/preview', { body: [1, 2, 3] });
  assert.equal(bad3.status, 400);
});

test('未登录不可预览或导入', async () => {
  const r = await call('POST', '/api/import/sunpanel/preview', { auth: false, body: exported([]) });
  assert.equal(r.status, 401);
});

test('数量上限防滥用', async () => {
  const many = Array.from({ length: 201 }, (_, i) => group('G' + i, [link({ url: `https://e.com/${i}` })]));
  const r = await call('POST', '/api/import/sunpanel/preview', { body: exported(many) });
  assert.equal(r.status, 400);
});

test('预览只读，不写库', async () => {
  const before = await call('GET', '/api/apps');
  const beforeG = await call('GET', '/api/groups');
  const payload = exported([
    group('AI', [link(), link({ title: 'Copilot', url: 'https://copilot.microsoft.com/' })]),
    group('APP', [link({ title: 'LibreTV', url: 'https://libretv.local/' })]),
  ]);
  const r = await call('POST', '/api/import/sunpanel/preview', { body: payload });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.data.summary, {
    groupCount: 2,
    existingGroupCount: 0,
    newGroupCount: 2,
    linkCount: 3,
    importableCount: 3,
    duplicateCount: 0,
    skippedCount: 0,
  });
  assert.equal(r.data.data.source.appVersion, '1.8.1');
  assert.equal((await call('GET', '/api/apps')).data.data.apps.length, before.data.data.apps.length);
  assert.equal((await call('GET', '/api/groups')).data.data.groups.length, beforeG.data.data.groups.length);
});

test('执行导入：字段映射、默认值、顺序、只写分组与链接', async () => {
  const payload = exported([
    group('AI', [
      link({ sort: 2, title: 'B', url: 'https://b.local/', description: 'B desc', lanUrl: 'http://192.168.1.2/' }),
      link({ sort: 1, title: 'A', url: 'https://a.local/', description: 'A desc' }),
      link({ sort: 9999, title: 'Z', url: 'https://z.local/', description: 'Z desc' }),
    ]),
    group('APP', [link({ title: 'LibreTV', url: 'https://libretv.local/', description: '家庭影院' })]),
  ], { appVersion: '1.8.1' });
  const r = await call('POST', '/api/import/sunpanel', { body: payload });
  assert.equal(r.status, 201);
  assert.equal(r.data.data.createdApps, 4);
  assert.equal(r.data.data.createdGroups, 2);
  assert.equal(r.data.data.createdAppIds.length, 4);

  const apps = (await call('GET', '/api/apps')).data.data.apps;
  const groups = (await call('GET', '/api/groups')).data.data.groups;
  const imported = apps.filter((a) => r.data.data.createdAppIds.includes(a.id));
  assert.equal(imported.length, 4);
  // SunPanel sort：1 → 2 → 9999（末尾），组顺序同理
  assert.deepEqual(imported.map((a) => a.name), ['A', 'B', 'Z', 'LibreTV']);
  const ai = groups.find((g) => g.name === 'AI');
  assert.ok(ai);
  assert.equal(imported[1].groupId, ai.id);
  assert.equal(imported[1].description, 'B desc');
  assert.equal(imported[1].lanUrl, 'http://192.168.1.2/');
  // 全部使用本项目默认值，不写入 SunPanel 图标 / 背景 / 打开方式 / 卡片样式
  for (const a of imported) {
    assert.equal(a.icon, '');
    assert.equal(a.iconType, 'letter');
    assert.equal(a.color, '#0a84ff');
    assert.equal(a.openMode, 'iframe');
    assert.equal(a.showOnDesktop, true);
    assert.equal(a.pinToDock, false);
    assert.equal(a.monitor, true);
    assert.equal(a.status.state, 'unknown');
  }
  assert.equal(ai.icon, 'folder');
  assert.equal(ai.color, '#0a84ff');
});

test('同名分组复用、重复 URL 跳过、二次导入幂等', async () => {
  const payload = exported([
    group('AI', [link({ title: 'A', url: 'https://a.local/' }), link({ title: 'New', url: 'https://new.local/' })]),
  ]);
  const pv = await call('POST', '/api/import/sunpanel/preview', { body: payload });
  assert.equal(pv.data.data.groups[0].existing, true);
  assert.deepEqual(pv.data.data.groups[0].links.map((l) => l.duplicate), [true, false]);
  assert.equal(pv.data.data.summary.importableCount, 1);
  const r = await call('POST', '/api/import/sunpanel', { body: payload });
  assert.equal(r.data.data.createdGroups, 0);
  assert.equal(r.data.data.createdApps, 1);
  const apps = (await call('GET', '/api/apps')).data.data.apps;
  assert.equal(apps.filter((a) => a.url === 'https://a.local/').length, 1);
  assert.equal(apps.filter((a) => a.name === 'New')[0].groupId, pv.data.data.groups[0].existingId);

  const again = await call('POST', '/api/import/sunpanel', { body: payload });
  assert.equal(again.data.data.createdGroups, 0);
  assert.equal(again.data.data.createdApps, 0);
});

test('非法项跳过并给出原因；lanUrl 非法置空；长名称/描述截断', async () => {
  const payload = exported([
    group('边界组', [
      link({ title: '', url: 'https://empty-name.local/' }),
      link({ title: 'JS', url: 'javascript:alert(1)' }),
      link({ title: 'FTP', url: 'ftp://x.local/' }),
      link({ title: 'X'.repeat(60), url: 'https://long.local/', description: 'D'.repeat(230), lanUrl: 'not-a-url' }),
      link({ title: '组内重复', url: 'https://dup.local/' }),
      link({ title: '组内重复2', url: 'https://dup.local/' }),
      link({ sort: 1, title: '有效1', url: 'https://ok1.local/' }),
    ]),
    group('', [link({ title: '孤儿', url: 'https://orphan.local/' })]),
  ]);
  const r = await call('POST', '/api/import/sunpanel', { body: payload });
  assert.equal(r.status, 201);
  assert.equal(r.data.data.createdApps, 3); // ok1 + long + dup（首个）
  assert.equal(r.data.data.createdGroups, 1);
  assert.equal(r.data.data.skipped.length, 4);
  assert.ok(r.data.data.skipped.some((s) => s.reason === '链接名称为空'));
  assert.ok(r.data.data.skipped.some((s) => s.reason.includes('地址非法')));
  assert.ok(r.data.data.skipped.some((s) => s.reason === '分组名为空'));

  const apps = (await call('GET', '/api/apps')).data.data.apps;
  const long = apps.find((a) => a.url === 'https://long.local/');
  assert.equal(long.name.length, 40);
  assert.equal(long.description.length, 200);
  assert.equal(long.lanUrl, '');
  assert.equal(apps.filter((a) => a.url === 'https://dup.local/').length, 1);
  // sort=1 的「有效1」排在该组最前
  const groupId = long.groupId;
  const groupApps = apps.filter((a) => a.groupId === groupId).sort((a, b) => a.sortOrder - b.sortOrder);
  assert.equal(groupApps[0].name, '有效1');
});

test('用户隔离：导入只影响当前账户', async () => {
  const created = await call('POST', '/api/users', { body: { email: 'member@mig.local', name: 'Member', password: 'LogoPass12345', role: 'member' } });
  assert.equal(created.status, 201);
  const login = await call('POST', '/api/auth/login', { auth: false, body: { email: 'member@mig.local', password: 'LogoPass12345' } });
  const memberToken = login.data.data.accessToken;
  const apps = await call('GET', '/api/apps', { token: memberToken });
  assert.equal(apps.data.data.apps.length, 0);
  const groups = await call('GET', '/api/groups', { token: memberToken });
  const groupsBefore = groups.data.data.groups.length;
  const memberImport = await call('POST', '/api/import/sunpanel', {
    token: memberToken,
    body: exported([group('成员组', [link({ title: '成员链接', url: 'https://member.local/' })])]),
  });
  assert.equal(memberImport.data.data.createdApps, 1);
  assert.equal((await call('GET', '/api/groups', { token: memberToken })).data.data.groups.length, groupsBefore + 1);
  assert.equal((await call('GET', '/api/apps')).data.data.apps.filter((a) => a.url === 'https://member.local/').length, 0);
});
