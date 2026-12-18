/** 天气服务与接口测试（node --test）：注入 fetch，不依赖外网 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { createWeatherService, describeWeather, WEATHER_TEXT, TIMEZONE_CITIES } from '../src/services/weather.service.js';

const FORECAST_FIXTURE = {
  latitude: 22.54,
  longitude: 114.05,
  timezone: 'Asia/Shanghai',
  current: {
    time: '2026-12-18T13:45',
    interval: 900,
    temperature_2m: 24.5,
    relative_humidity_2m: 60,
    apparent_temperature: 25.14,
    weather_code: 1,
    wind_speed_10m: 8.24,
    is_day: 1,
  },
  daily: {
    time: ['2026-12-18', '2026-12-19', '2026-12-20'],
    weather_code: [1, 3, 61],
    temperature_2m_max: [26.04, 24.0, 21.0],
    temperature_2m_min: [18.0, 17.0, 15.02],
  },
};

const GEO_SHENZHEN = { results: [{ name: '深圳', admin1: '广东省', country: '中国', latitude: 22.54, longitude: 114.05, timezone: 'Asia/Shanghai' }] };
const GEO_SHANGHAI = { results: [{ name: '上海', admin1: '上海市', country: '中国', latitude: 31.22, longitude: 121.46, timezone: 'Asia/Shanghai' }] };
const IP_SINGAPORE = {
  success: true,
  city: 'Singapore',
  region: 'Central Singapore',
  country: 'Singapore',
  country_code: 'SG',
  latitude: 1.29,
  longitude: 103.85,
  timezone: { id: 'Asia/Singapore' },
};

function makeStub(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    for (const [prefix, handler] of Object.entries(overrides)) {
      if (String(url).startsWith(prefix)) {
        const r = typeof handler === 'function' ? handler(url) : handler;
        if (r instanceof Response) return r;
        return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    }
    if (String(url).startsWith('https://geocoding-api.open-meteo.com/v1/search')) {
      return new Response(JSON.stringify(String(url).includes(encodeURIComponent('上海')) ? GEO_SHANGHAI : GEO_SHENZHEN), { status: 200 });
    }
    if (String(url).startsWith('https://api.open-meteo.com/v1/forecast')) return new Response(JSON.stringify(FORECAST_FIXTURE), { status: 200 });
    if (String(url).startsWith('https://ipwho.is')) return new Response(JSON.stringify(IP_SINGAPORE), { status: 200 });
    return new Response('not found', { status: 404 });
  };
  return { fetchImpl, calls };
}

test('describeWeather：WMO 代码映射为中文描述', () => {
  assert.equal(describeWeather(0), '晴');
  assert.equal(describeWeather(1), '晴间多云');
  assert.equal(describeWeather(3), '阴');
  assert.equal(describeWeather(61), '小雨');
  assert.equal(describeWeather(95), '雷阵雨');
  assert.equal(describeWeather(12345), '未知天气');
  assert.equal(describeWeather('61'), '小雨');
  assert.ok(Object.keys(WEATHER_TEXT).length >= 25);
  assert.equal(TIMEZONE_CITIES['Asia/Shanghai'], '上海');
});

test('指定城市：地理编码 → 实时天气与 3 天预报，结果命中缓存', async () => {
  const { fetchImpl, calls } = makeStub();
  const svc = createWeatherService({ fetchImpl });
  const w = await svc.getWeather({ city: '深圳' });
  assert.equal(w.location.name, '深圳');
  assert.equal(w.location.source, 'city');
  assert.equal(w.location.region, '广东省');
  assert.equal(w.location.timezone, 'Asia/Shanghai');
  assert.equal(w.current.temperature, 24.5);
  assert.equal(w.current.apparentTemperature, 25.1);
  assert.equal(w.current.humidity, 60);
  assert.equal(w.current.weatherCode, 1);
  assert.equal(w.current.description, '晴间多云');
  assert.equal(w.current.isDay, true);
  assert.equal(w.today.max, 26);
  assert.equal(w.today.min, 18);
  assert.equal(w.today.code, 1);
  assert.equal(w.daily.length, 3);
  assert.equal(w.daily[2].description, '小雨');
  assert.equal(w.daily[2].min, 15);
  assert.equal(typeof w.updatedAt, 'number');
  assert.ok(calls.some((u) => u.includes('geocoding-api.open-meteo.com') && u.includes(encodeURIComponent('深圳'))));

  const before = calls.length;
  const w2 = await svc.getWeather({ city: '深圳' });
  assert.equal(w2.location.name, '深圳');
  assert.equal(calls.length, before, '第二次相同城市应全部命中缓存，不再请求上游');
});

test('自动定位：浏览器时区与出口 IP 时区不一致时回退到时区代表城市', async () => {
  const { fetchImpl } = makeStub();
  const svc = createWeatherService({ fetchImpl });
  const w = await svc.getWeather({ tz: 'Asia/Shanghai' });
  assert.equal(w.location.source, 'tz');
  assert.equal(w.location.name, '上海');
  assert.equal(w.current.temperature, 24.5);
});

test('自动定位：时区与出口 IP 时区一致时直接使用 IP 定位', async () => {
  const { fetchImpl } = makeStub();
  const svc = createWeatherService({ fetchImpl });
  const w = await svc.getWeather({ tz: 'Asia/Singapore' });
  assert.equal(w.location.source, 'ip');
  assert.equal(w.location.name, 'Singapore');
  assert.equal(w.location.country, 'Singapore');
});

test('自动定位：ipwho.is 失败时回退 ip-api.com；两者都失败且无可映射时区则报错', async () => {
  const { fetchImpl } = makeStub({
    'https://ipwho.is': () => new Response('boom', { status: 500 }),
    'http://ip-api.com': {
      status: 'success',
      city: '台北',
      regionName: '台北市',
      country: '中国台湾',
      countryCode: 'TW',
      lat: 25.03,
      lon: 121.56,
      timezone: 'Asia/Taipei',
    },
  });
  const svc = createWeatherService({ fetchImpl });
  const w = await svc.getWeather({ tz: 'Asia/Taipei' });
  assert.equal(w.location.source, 'ip');
  assert.equal(w.location.name, '台北');

  const { fetchImpl: broken } = makeStub({
    'https://ipwho.is': () => new Response('boom', { status: 500 }),
    'http://ip-api.com': () => new Response('boom', { status: 500 }),
  });
  const svc2 = createWeatherService({ fetchImpl: broken });
  await assert.rejects(() => svc2.getWeather({ tz: 'Mars/Olympus' }), (e) => e.code === 'WEATHER_UPSTREAM_FAILED' && e.status === 502);
});

test('指定经纬度：直接查询预报（source=coords，默认名称「当前位置」）', async () => {
  const { fetchImpl, calls } = makeStub();
  const svc = createWeatherService({ fetchImpl });
  const w = await svc.getWeather({ lat: 31.22, lon: 121.46 });
  assert.equal(w.location.source, 'coords');
  assert.equal(w.location.name, '当前位置');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('latitude=31.22'));
});

test('城市不存在返回 400 WEATHER_CITY_NOT_FOUND；上游失败返回 502', async () => {
  const { fetchImpl } = makeStub({ 'https://geocoding-api.open-meteo.com/v1/search': { results: [] } });
  const svc = createWeatherService({ fetchImpl });
  await assert.rejects(() => svc.getWeather({ city: '不存在的城市名' }), (e) => e.code === 'WEATHER_CITY_NOT_FOUND' && e.status === 400);

  const { fetchImpl: f500 } = makeStub({ 'https://api.open-meteo.com/v1/forecast': () => new Response('err', { status: 500 }) });
  const svc2 = createWeatherService({ fetchImpl: f500 });
  await assert.rejects(() => svc2.getWeather({ city: '深圳' }), (e) => e.code === 'WEATHER_UPSTREAM_FAILED' && e.status === 502);

  const { fetchImpl: fThrow } = makeStub({
    'https://api.open-meteo.com/v1/forecast': () => {
      throw new Error('timeout');
    },
  });
  const svc3 = createWeatherService({ fetchImpl: fThrow });
  await assert.rejects(() => svc3.getWeather({ city: '深圳' }), (e) => e.code === 'WEATHER_UPSTREAM_FAILED');

  const { fetchImpl: fIncomplete } = makeStub({ 'https://api.open-meteo.com/v1/forecast': { timezone: 'Asia/Shanghai' } });
  const svc4 = createWeatherService({ fetchImpl: fIncomplete });
  await assert.rejects(() => svc4.getWeather({ city: '深圳' }), (e) => e.code === 'WEATHER_UPSTREAM_FAILED');
});

test('GET /api/weather：鉴权、校验、限流与注入 fetch 的端到端返回', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spm-weather-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '0',
    DATA_DIR: dir,
    JWT_SECRET: 'w'.repeat(48),
    WEB_DIST: '',
    MONITOR_INTERVAL_SEC: '3600',
  });
  const { fetchImpl } = makeStub();
  const ctx = createApp(config, { fetchImpl, rateLimits: { loginMax: 1000, sensitiveMax: 1000, weatherMax: 3 } });
  const server = await new Promise((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = (method, p, body, token) =>
    fetch(base + p, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  try {
    assert.equal((await json('GET', '/api/weather')).status, 401);

    const setup = await (await json('POST', '/api/auth/setup', { email: 'w@b.test', name: 'W', password: 'Admin12345' })).json();
    const token = setup.data.accessToken;

    // 校验：城市过长 → 400（计入限流 1 次）
    assert.equal((await json('GET', '/api/weather?city=' + 'a'.repeat(41), null, token)).status, 400);
    // 校验：只给 lat 不给 lon → 400（计入限流 2 次）
    assert.equal((await json('GET', '/api/weather?lat=31', null, token)).status, 400);

    // 正常请求（计入限流 3 次）：指定城市
    const ok = await json('GET', '/api/weather?city=' + encodeURIComponent('深圳'), null, token);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.data.weather.location.name, '深圳');
    assert.equal(body.data.weather.current.temperature, 24.5);
    assert.equal(body.data.weather.today.max, 26);

    // 第 4 次触发限流
    const limited = await json('GET', '/api/weather?city=' + encodeURIComponent('深圳'), null, token);
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error.code, 'TOO_MANY_REQUESTS');
  } finally {
    ctx.monitor.stop();
    await new Promise((r) => server.close(r));
    ctx.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
