/**
 * 天气服务：Open-Meteo 实时天气 + 未来 2 天预报（免密钥、免注册）。
 * 定位策略（优先级）：
 *   1. 指定城市名 → Open-Meteo Geocoding 解析坐标
 *   2. 指定经纬度 → 直接使用（为浏览器定位预留）
 *   3. 自动定位 → 服务器出口 IP 定位（ipwho.is，失败回退 ip-api.com）；
 *      若浏览器时区与出口 IP 所在时区不一致（常见于使用代理 / 加速器的场景），
 *      改用「时区 → 代表城市」映射（如 Asia/Shanghai → 上海），更贴近用户真实所在地；
 *      时区未收录时仍使用 IP 定位结果。
 * 缓存：地理编码 24h、IP 定位 6h、天气预报 10min（进程内 Map，带容量上限）。
 */
import { AppError } from '../lib/errors.js';

const TIMEOUT_MS = 7000;
const GEO_TTL = 24 * 3600 * 1000;
const IP_TTL = 6 * 3600 * 1000;
const FORECAST_TTL = 10 * 60 * 1000;
const CACHE_MAX = 300;

const UA = 'GenisOrcPanel-Weather/1.0 (Open-Meteo; self-hosted panel)';

/** WMO 天气代码 → 中文描述 */
export const WEATHER_TEXT = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '霜雾',
  51: '小毛毛雨',
  53: '毛毛雨',
  55: '大毛毛雨',
  56: '冻毛毛雨',
  57: '强冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '小阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '小阵雪',
  86: '大阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷暴伴冰雹',
};

export function describeWeather(code) {
  const n = Number(code);
  if (Number.isFinite(n) && Object.prototype.hasOwnProperty.call(WEATHER_TEXT, n)) return WEATHER_TEXT[n];
  return '未知天气';
}

/** 浏览器时区 → 代表城市（自动定位的兜底，尤其适用于代理出口与真实所在地不一致的情况） */
export const TIMEZONE_CITIES = {
  'Asia/Shanghai': '上海',
  'Asia/Chongqing': '重庆',
  'Asia/Harbin': '哈尔滨',
  'Asia/Urumqi': '乌鲁木齐',
  'Asia/Hong_Kong': '香港',
  'Asia/Macau': '澳门',
  'Asia/Taipei': '台北',
  'Asia/Tokyo': '东京',
  'Asia/Seoul': '首尔',
  'Asia/Singapore': '新加坡',
  'Asia/Bangkok': '曼谷',
  'Asia/Kuala_Lumpur': '吉隆坡',
  'Asia/Kolkata': '新德里',
  'Asia/Dubai': '迪拜',
  'Europe/London': '伦敦',
  'Europe/Paris': '巴黎',
  'Europe/Berlin': '柏林',
  'Europe/Moscow': '莫斯科',
  'America/New_York': '纽约',
  'America/Chicago': '芝加哥',
  'America/Denver': '丹佛',
  'America/Los_Angeles': '洛杉矶',
  'America/Toronto': '多伦多',
  'Australia/Sydney': '悉尼',
  'Australia/Melbourne': '墨尔本',
};

function round1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function createCache(ttlMs) {
  const map = new Map();
  return {
    get(key) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (hit.exp <= Date.now()) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value) {
      map.set(key, { exp: Date.now() + ttlMs, value });
      if (map.size > CACHE_MAX) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
    },
  };
}

export function createWeatherService({ logger, fetchImpl = fetch } = {}) {
  const geoCache = createCache(GEO_TTL);
  const ipCache = createCache(IP_TTL);
  const forecastCache = createCache(FORECAST_TTL);

  async function fetchJson(url, label) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { 'user-agent': UA, accept: 'application/json' },
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      logger?.warn?.('weather.upstream_error', { label, error: String(err?.message || err) });
      throw new AppError(502, 'WEATHER_UPSTREAM_FAILED', `${label} 请求超时或网络不可达，请稍后重试`);
    }
    if (!res.ok) {
      logger?.warn?.('weather.upstream_status', { label, status: res.status });
      throw new AppError(502, 'WEATHER_UPSTREAM_FAILED', `${label} 返回异常状态（HTTP ${res.status}），请稍后重试`);
    }
    try {
      return await res.json();
    } catch {
      throw new AppError(502, 'WEATHER_UPSTREAM_FAILED', `${label} 返回内容无法解析，请稍后重试`);
    }
  }

  async function geocodeCity(city, source) {
    const key = city.trim().toLowerCase();
    const cached = geoCache.get(key);
    if (cached) return { ...cached, source };
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`;
    const data = await fetchJson(url, '天气地理编码服务');
    const first = data?.results?.[0];
    if (!first || typeof first.latitude !== 'number' || typeof first.longitude !== 'number') {
      throw new AppError(400, 'WEATHER_CITY_NOT_FOUND', `未找到城市「${city}」，请尝试更完整的名称（如「深圳」「北京」或英文「Beijing」）`);
    }
    const loc = {
      name: first.name || city,
      region: first.admin1 || '',
      country: first.country || '',
      latitude: first.latitude,
      longitude: first.longitude,
      timezone: first.timezone || '',
    };
    geoCache.set(key, loc);
    return { ...loc, source };
  }

  async function locateByIp() {
    const cached = ipCache.get('ip');
    if (cached) return cached;
    // 主：ipwho.is（HTTPS、无需密钥）
    try {
      const data = await fetchJson('https://ipwho.is/', 'IP 定位服务');
      if (data && data.success !== false && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const loc = {
          name: data.city || data.region || data.country || '未知位置',
          region: data.region || '',
          country: data.country || '',
          countryCode: data.country_code || '',
          latitude: data.latitude,
          longitude: data.longitude,
          timezone: data.timezone?.id || '',
          source: 'ip',
        };
        ipCache.set('ip', loc);
        return loc;
      }
    } catch {
      /* 尝试备用服务 */
    }
    // 备用：ip-api.com
    try {
      const data = await fetchJson('http://ip-api.com/json/?fields=status,city,regionName,country,countryCode,lat,lon,timezone&lang=zh-CN', 'IP 定位服务');
      if (data && data.status === 'success' && typeof data.lat === 'number' && typeof data.lon === 'number') {
        const loc = {
          name: data.city || data.regionName || data.country || '未知位置',
          region: data.regionName || '',
          country: data.country || '',
          countryCode: data.countryCode || '',
          latitude: data.lat,
          longitude: data.lon,
          timezone: data.timezone || '',
          source: 'ip',
        };
        ipCache.set('ip', loc);
        return loc;
      }
    } catch {
      /* 忽略，返回 null 由上层处理 */
    }
    return null;
  }

  async function fetchForecast(latitude, longitude) {
    const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
    const cached = forecastCache.get(key);
    if (cached) return cached;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3';
    const data = await fetchJson(url, '天气服务');
    const cur = data?.current;
    const daily = data?.daily;
    if (!cur || !daily || !Array.isArray(daily.time) || daily.time.length === 0) {
      throw new AppError(502, 'WEATHER_UPSTREAM_FAILED', '天气服务返回的数据不完整，请稍后重试');
    }
    const days = daily.time.slice(0, 3).map((date, i) => {
      const code = Number(daily.weather_code?.[i] ?? 0);
      return {
        date: String(date),
        code,
        description: describeWeather(code),
        max: round1(daily.temperature_2m_max?.[i] ?? 0),
        min: round1(daily.temperature_2m_min?.[i] ?? 0),
      };
    });
    const code = Number(cur.weather_code ?? 0);
    const result = {
      timezone: data.timezone || '',
      current: {
        temperature: round1(cur.temperature_2m ?? 0),
        apparentTemperature: round1(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
        humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
        weatherCode: code,
        description: describeWeather(code),
        windSpeed: round1(cur.wind_speed_10m ?? 0),
        isDay: Number(cur.is_day ?? 1) === 1,
        observedAt: cur.time || '',
      },
      today: { code: days[0].code, description: days[0].description, max: days[0].max, min: days[0].min },
      daily: days,
    };
    forecastCache.set(key, result);
    return result;
  }

  return {
    async getWeather({ city = '', tz = '', lat, lon, name = '' } = {}) {
      let loc;
      if (typeof lat === 'number' && typeof lon === 'number') {
        loc = { name: name.trim() || '当前位置', region: '', country: '', latitude: lat, longitude: lon, timezone: '', source: 'coords' };
      } else if (city && city.trim()) {
        loc = await geocodeCity(city.trim(), 'city');
      } else {
        const ipLoc = await locateByIp();
        const tzCity = tz && Object.prototype.hasOwnProperty.call(TIMEZONE_CITIES, tz) ? TIMEZONE_CITIES[tz] : '';
        // 出口 IP 时区与浏览器时区一致，或 IP 位于中国 → 信任 IP 定位
        const trustIp = ipLoc && (!tz || !ipLoc.timezone || ipLoc.timezone === tz || ipLoc.countryCode === 'CN');
        if (trustIp) {
          loc = ipLoc;
        } else if (tzCity) {
          // 浏览器时区与出口 IP 时区不一致（代理 / 加速器出口）→ 按浏览器时区选择代表城市
          try {
            loc = await geocodeCity(tzCity, 'tz');
          } catch (err) {
            if (ipLoc) loc = ipLoc;
            else throw err;
          }
        } else if (ipLoc) {
          loc = ipLoc;
        } else {
          throw new AppError(502, 'WEATHER_UPSTREAM_FAILED', '无法自动定位所在地，请在「系统设置 → 桌面与 Dock」中填写天气城市');
        }
      }

      const fc = await fetchForecast(loc.latitude, loc.longitude);
      return {
        location: {
          name: loc.name,
          region: loc.region || '',
          country: loc.country || '',
          latitude: loc.latitude,
          longitude: loc.longitude,
          timezone: fc.timezone || loc.timezone || '',
          source: loc.source,
        },
        current: fc.current,
        today: fc.today,
        daily: fc.daily,
        updatedAt: Date.now(),
      };
    },
  };
}
