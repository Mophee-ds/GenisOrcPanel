/** 后端集成测试：真实 HTTP 服务 + 临时 SQLite 数据库（node --test） */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function startServer(opts = {}) {
  // 主测试服务器放宽限流阈值（限流逻辑由独立用例验证）
  const rateLimits = { loginMax: 1000, sensitiveMax: 1000, ...(opts.rateLimits || {}) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spm-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '0',
    DATA_DIR: dir,
    JWT_SECRET: 't'.repeat(48),
    WEB_DIST: '',
    MONITOR_INTERVAL_SEC: '3600',
  });
  const ctx = createApp(config, { rateLimits });
  const server = await new Promise((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = async () => {
    ctx.monitor.stop();
    await new Promise((r) => server.close(r));
    ctx.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { ...ctx, config, base, close };
}

function client(base) {
  let access = null;
  let refresh = null;
  async function call(method, url, { body, headers = {}, auth = true } = {}) {
    const h = { ...headers };
    if (body !== undefined) h['content-type'] = 'application/json';
    if (auth && access) h.authorization = `Bearer ${access}`;
    if (refresh) h.cookie = `sp_rt=${refresh}`;
    const res = await fetch(base + url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const m = /sp_rt=([^;]*)/.exec(setCookie);
      if (m) refresh = m[1] || null;
    }
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
    if (data?.ok && data?.data?.accessToken) access = data.data.accessToken;
    return { status: res.status, data, headers: res.headers };
  }
  return {
    call,
    get access() {
      return access;
    },
    get refresh() {
      return refresh;
    },
    setRefresh(v) {
      refresh = v;
    },
  };
}

let S;
before(async () => {
  S = await startServer();
});
after(async () => {
  await S.close();
});

test('健康检查、初始化状态与安全头', async () => {
  const c = client(S.base);
  const health = await c.call('GET', '/api/health', { auth: false });
  assert.equal(health.status, 200);
  assert.equal(health.data.data.status, 'ok');
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.ok(health.headers.get('x-request-id'));

  const ready = await c.call('GET', '/api/ready', { auth: false });
  assert.equal(ready.status, 200);

  const status = await c.call('GET', '/api/auth/status', { auth: false });
  assert.equal(status.data.data.initialized, false);

  const missing = await c.call('GET', '/api/nope', { auth: false });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.ok, false);
  assert.equal(missing.data.error.code, 'NOT_FOUND');
});

test('初始化管理员：校验、重复初始化冲突、HttpOnly Cookie', async () => {
  const c = client(S.base);
  const weak = await c.call('POST', '/api/auth/setup', { body: { email: 'admin@local.test', password: 'short' }, auth: false });
  assert.equal(weak.status, 400);
  assert.equal(weak.data.error.code, 'VALIDATION_ERROR');

  const res = await c.call('POST', '/api/auth/setup', {
    body: { email: 'Admin@Local.test', name: '管理员', password: 'Admin12345' },
    auth: false,
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.data.user.role, 'admin');
  assert.equal(res.data.data.user.email, 'admin@local.test');
  assert.ok(res.data.data.accessToken);
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /sp_rt=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\/api\/auth/);

  const again = await c.call('POST', '/api/auth/setup', {
    body: { email: 'x@local.test', password: 'Admin12345' },
    auth: false,
  });
  assert.equal(again.status, 409);
  assert.equal(again.data.error.code, 'ALREADY_INITIALIZED');

  const status = await c.call('GET', '/api/auth/status', { auth: false });
  assert.equal(status.data.data.initialized, true);
});

test('鉴权：未登录/伪造令牌被拒绝，错误密码不泄露账号是否存在', async () => {
  const c = client(S.base);
  assert.equal((await c.call('GET', '/api/apps', { auth: false })).status, 401);
  const fake = await c.call('GET', '/api/apps', { auth: false, headers: { authorization: 'Bearer abc.def.ghi' } });
  assert.equal(fake.status, 401);

  const bad1 = await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Wrong12345' }, auth: false });
  const bad2 = await c.call('POST', '/api/auth/login', { body: { email: 'ghost@local.test', password: 'Wrong12345' }, auth: false });
  assert.equal(bad1.status, 401);
  assert.equal(bad2.status, 401);
  assert.equal(bad1.data.error.code, 'INVALID_CREDENTIALS');
  assert.equal(bad2.data.error.code, bad1.data.error.code);
});

test('登录、me、Refresh 轮换与登出', async () => {
  const c = client(S.base);
  const login = await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });
  assert.equal(login.status, 200);
  const firstRefresh = c.refresh;
  assert.ok(firstRefresh);

  const me = await c.call('GET', '/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.data.user.name, '管理员');

  // 等待 1ms 以上以获得不同的 JWT iat 无关，直接验证轮换
  const refreshed = await c.call('POST', '/api/auth/refresh', { auth: false });
  assert.equal(refreshed.status, 200);
  const secondRefresh = c.refresh;
  assert.ok(secondRefresh);
  assert.notEqual(secondRefresh, firstRefresh);

  // 旧 refresh token 已撤销 → 重放失败
  const replay = client(S.base);
  replay.setRefresh(firstRefresh);
  const replayed = await replay.call('POST', '/api/auth/refresh', { auth: false });
  assert.equal(replayed.status, 401);

  // 登出后 refresh 失效
  const logout = await c.call('POST', '/api/auth/logout', { auth: false });
  assert.equal(logout.status, 200);
  const afterLogout = client(S.base);
  afterLogout.setRefresh(secondRefresh);
  assert.equal((await afterLogout.call('POST', '/api/auth/refresh', { auth: false })).status, 401);
});

test('Bootstrap 返回完整桌面数据', async () => {
  const c = client(S.base);
  await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });
  const boot = await c.call('GET', '/api/bootstrap');
  assert.equal(boot.status, 200);
  const d = boot.data.data;
  assert.equal(d.user.email, 'admin@local.test');
  assert.ok(Array.isArray(d.groups));
  assert.equal(d.groups.length, 2); // setup 时创建的两个默认分组
  assert.ok(Array.isArray(d.apps));
  assert.equal(d.settings.theme, 'auto');
  assert.equal(d.settings.dockSize, 56);
  assert.equal(d.settings.autoFullscreen, true);
  assert.equal(d.settings.showLocalWidget, true);
  assert.equal(d.settings.weatherCity, '');
  assert.ok(Array.isArray(d.wallpapers));
});

test('分组与应用 CRUD、排序、可用性探测、删除分组解除关联', async () => {
  const c = client(S.base);
  await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });

  const g = await c.call('POST', '/api/groups', { body: { name: '家庭服务', icon: 'home', color: '#30d158' } });
  assert.equal(g.status, 201);
  const gid = g.data.data.group.id;

  const badUrl = await c.call('POST', '/api/apps', { body: { name: '坏地址', url: 'ftp://x' } });
  assert.equal(badUrl.status, 400);
  const badGroup = await c.call('POST', '/api/apps', { body: { name: '孤儿', url: 'http://a.test', groupId: 99999 } });
  assert.equal(badGroup.status, 404);

  const a1 = await c.call('POST', '/api/apps', {
    body: { name: '服务 A', url: `${S.base}/api/health`, groupId: gid, iconType: 'emoji', icon: '🏠', openMode: 'iframe' },
  });
  assert.equal(a1.status, 201);
  const app1 = a1.data.data.app;
  assert.equal(app1.groupId, gid);
  assert.equal(app1.status.state, 'unknown');

  const a2 = await c.call('POST', '/api/apps', { body: { name: '服务 B', url: 'http://example.invalid', lanUrl: 'http://192.168.168.7:18083' } });
  assert.equal(a2.status, 201);
  const app2 = a2.data.data.app;
  assert.equal(app2.lanUrl, 'http://192.168.168.7:18083');

  // 手动探测：指向自身健康检查 → up
  const checked = await c.call('POST', `/api/apps/${app1.id}/check`);
  assert.equal(checked.status, 200);
  assert.equal(checked.data.data.app.status.state, 'up');
  assert.equal(checked.data.data.app.status.statusCode, 200);

  // 更新
  const upd = await c.call('PATCH', `/api/apps/${app1.id}`, { body: { name: '服务 A2', description: '描述', showOnDesktop: false } });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.data.app.name, '服务 A2');
  assert.equal(upd.data.data.app.showOnDesktop, false);
  assert.equal(upd.data.data.app.url, `${S.base}/api/health`);

  const badPatch = await c.call('PATCH', `/api/apps/${app1.id}`, { body: { url: 'notaurl' } });
  assert.equal(badPatch.status, 400);

  // 排序
  const reorder = await c.call('POST', '/api/apps/reorder', { body: { ids: [app2.id, app1.id] } });
  assert.equal(reorder.status, 200);
  const ids = reorder.data.data.apps.map((x) => x.id);
  assert.ok(ids.indexOf(app2.id) < ids.indexOf(app1.id));

  // 删除分组 → 应用保留但 groupId 置空
  assert.equal((await c.call('DELETE', `/api/groups/${gid}`)).status, 200);
  const list = await c.call('GET', '/api/apps');
  const found = list.data.data.apps.find((x) => x.id === app1.id);
  assert.equal(found.groupId, null);

  // 删除应用
  assert.equal((await c.call('DELETE', `/api/apps/${app1.id}`)).status, 200);
  assert.equal((await c.call('DELETE', `/api/apps/${app1.id}`)).status, 404);
});

test('设置部分更新、校验与壁纸生命周期', async () => {
  const c = client(S.base);
  await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });

  const patch = await c.call('PATCH', '/api/settings', { body: { theme: 'dark', dockSize: 64, glass: 0.7 } });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.data.settings.theme, 'dark');
  assert.equal(patch.data.data.settings.dockSize, 64);
  assert.equal(patch.data.data.settings.wallpaper, 'builtin:sequoia'); // 未改动的保留默认

  const newFields = await c.call('PATCH', '/api/settings', { body: { autoFullscreen: false, showLocalWidget: false, weatherCity: '深圳' } });
  assert.equal(newFields.status, 200);
  assert.equal(newFields.data.data.settings.autoFullscreen, false);
  assert.equal(newFields.data.data.settings.showLocalWidget, false);
  assert.equal(newFields.data.data.settings.weatherCity, '深圳');
  // 已移除的搜索引擎字段：不再出现在返回设置中，也不允许再被写入
  assert.equal('searchEngine' in newFields.data.data.settings, false);
  const removedField = await c.call('PATCH', '/api/settings', { body: { searchEngine: 'google' } });
  assert.equal(removedField.status, 400);
  // 复原，避免影响后续断言
  await c.call('PATCH', '/api/settings', { body: { autoFullscreen: true, showLocalWidget: true, weatherCity: '' } });

  const badKey = await c.call('PATCH', '/api/settings', { body: { evil: true } });
  assert.equal(badKey.status, 400);
  const badSize = await c.call('PATCH', '/api/settings', { body: { dockSize: 200 } });
  assert.equal(badSize.status, 400);
  const badWall = await c.call('PATCH', '/api/settings', { body: { wallpaper: 'custom:9999' } });
  assert.equal(badWall.status, 400);

  // 上传壁纸
  const up = await c.call('POST', '/api/wallpapers', { body: { name: '测试壁纸', dataUrl: PNG_1PX } });
  assert.equal(up.status, 201);
  const wid = up.data.data.wallpaper.id;
  const wtoken = up.data.data.wallpaper.token;
  assert.match(wtoken, /^[a-f0-9]{32}$/);

  const img = await c.call('GET', `/api/wallpapers/img/${wtoken}`, { auth: false });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  // 数字 ID 不可直接访问、非法 token 返回 404
  assert.equal((await c.call('GET', `/api/wallpapers/${wid}/image`, { auth: false })).status, 404);

  const setWall = await c.call('PATCH', '/api/settings', { body: { wallpaper: `custom:${wid}` } });
  assert.equal(setWall.status, 200);
  assert.equal(setWall.data.data.settings.wallpaper, `custom:${wid}`);

  // 伪图片被拒绝
  const fake = await c.call('POST', '/api/wallpapers', {
    body: { name: '假图', dataUrl: 'data:image/png;base64,' + Buffer.from('not an image').toString('base64') },
  });
  assert.equal(fake.status, 400);

  // 删除壁纸 → 当前壁纸回退到默认
  const del = await c.call('DELETE', `/api/wallpapers/${wid}`);
  assert.equal(del.status, 200);
  assert.equal(del.data.data.settings.wallpaper, 'builtin:sequoia');
  assert.equal((await c.call('GET', `/api/wallpapers/img/${wtoken}`, { auth: false })).status, 404);
});

test('多用户隔离与权限边界', async () => {
  const admin = client(S.base);
  await admin.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });

  // 管理员创建成员
  const created = await admin.call('POST', '/api/users', {
    body: { email: 'member@local.test', name: '成员', password: 'Member12345', role: 'member' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.data.user.role, 'member');
  const dup = await admin.call('POST', '/api/users', { body: { email: 'member@local.test', name: '重复', password: 'Member12345' } });
  assert.equal(dup.status, 409);

  // 管理员自己创建的应用
  const adminApp = await admin.call('POST', '/api/apps', { body: { name: '管理员专属', url: 'http://example.invalid' } });
  const adminAppId = adminApp.data.data.app.id;

  // 成员登录
  const member = client(S.base);
  const login = await member.call('POST', '/api/auth/login', { body: { email: 'member@local.test', password: 'Member12345' }, auth: false });
  assert.equal(login.status, 200);
  assert.equal(login.data.data.user.role, 'member');

  // 成员看不到管理员的任何数据
  const boot = await member.call('GET', '/api/bootstrap');
  assert.equal(boot.data.data.apps.length, 0);
  assert.equal(boot.data.data.groups.length, 1); // 只有初始化时给自己的默认分组
  assert.equal(boot.data.data.settings.theme, 'auto'); // 管理员改的 dark 不影响成员

  // 成员无法修改/删除管理员的应用
  assert.equal((await member.call('PATCH', `/api/apps/${adminAppId}`, { body: { name: '篡改' } })).status, 404);
  assert.equal((await member.call('DELETE', `/api/apps/${adminAppId}`)).status, 404);
  assert.equal((await member.call('POST', `/api/apps/${adminAppId}/check`)).status, 404);

  // 成员不能访问用户管理
  assert.equal((await member.call('GET', '/api/users')).status, 403);
  assert.equal((await member.call('POST', '/api/users', { body: { email: 'x@y.test', password: 'Xyz12345' } })).status, 403);

  // 管理员不能删除自己
  const me = await admin.call('GET', '/api/auth/me');
  assert.equal((await admin.call('DELETE', `/api/users/${me.data.data.user.id}`)).status, 400);

  // 成员修改自己的资料与密码
  const upd = await member.call('PATCH', '/api/auth/me', { body: { name: '新名字', avatarColor: '#bf5af2' } });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.data.user.name, '新名字');

  const wrongCur = await member.call('POST', '/api/auth/change-password', { body: { currentPassword: 'Wrong12345', newPassword: 'Newpass12345' } });
  assert.equal(wrongCur.status, 400);
  const changed = await member.call('POST', '/api/auth/change-password', { body: { currentPassword: 'Member12345', newPassword: 'Newpass12345' } });
  assert.equal(changed.status, 200);

  // 旧 refresh 失效，新密码可登录
  const relogin = client(S.base);
  assert.equal((await relogin.call('POST', '/api/auth/login', { body: { email: 'member@local.test', password: 'Member12345' }, auth: false })).status, 401);
  assert.equal((await relogin.call('POST', '/api/auth/login', { body: { email: 'member@local.test', password: 'Newpass12345' }, auth: false })).status, 200);
});

test('系统监控接口返回有效结构', async () => {
  const c = client(S.base);
  await c.call('POST', '/api/auth/login', { body: { email: 'admin@local.test', password: 'Admin12345' }, auth: false });
  const res = await c.call('GET', '/api/system');
  assert.equal(res.status, 200);
  const s = res.data.data.system;
  assert.equal(typeof s.cpu.usagePercent, 'number');
  assert.ok(s.cpu.cores >= 1);
  assert.ok(s.memory.totalBytes > 0);
  assert.ok(s.memory.percent >= 0 && s.memory.percent <= 100);
  assert.ok(s.disk.totalBytes > 0);
  assert.equal(typeof s.network.rxPerSec, 'number');
  assert.equal(typeof s.uptimeSec, 'number');
});

test('登录限流：超过阈值返回 429', async () => {
  const limited = await startServer({ rateLimits: { loginMax: 3 } });
  try {
    for (let i = 0; i < 3; i++) {
      const r = await client(limited.base).call('POST', '/api/auth/login', { body: { email: 'a@b.test', password: 'Wrong12345' }, auth: false });
      assert.equal(r.status, 401);
    }
    const blocked = await client(limited.base).call('POST', '/api/auth/login', { body: { email: 'a@b.test', password: 'Wrong12345' }, auth: false });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.error.code, 'TOO_MANY_REQUESTS');
  } finally {
    await limited.close();
  }
});

test('非法 JSON 返回规范 400', async () => {
  const res = await fetch(`${S.base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.error.code, 'INVALID_JSON');
});
