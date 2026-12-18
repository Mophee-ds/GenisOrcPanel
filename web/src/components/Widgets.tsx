import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Clock3, Cpu, HardDrive, Laptop, MemoryStick, Server } from 'lucide-react';
import type { Settings, SystemInfo, WeatherInfo } from '../types';
import { formatBytes, formatClock, formatSpeed, formatUptime } from '../utils';
import WeatherGlyph from './WeatherGlyph';

interface Props {
  now: Date;
  system: SystemInfo | null;
  systemError: boolean;
  weather: WeatherInfo | null;
  weatherError: boolean;
  settings: Pick<Settings, 'showClockWidget' | 'showSystemWidget' | 'showLocalWidget'>;
}

export default function Widgets({ now, system, systemError, weather, weatherError, settings }: Props) {
  const clock = useMemo(() => formatClock(now), [now]);
  if (!settings.showClockWidget && !settings.showSystemWidget && !settings.showLocalWidget) return null;

  return (
    <aside className="widgets" aria-label="桌面小组件">
      {settings.showClockWidget ? (
        <section
          className="widget clock"
          title={
            weather
              ? `${weather.location.name}${weather.location.region && weather.location.region !== weather.location.name ? ' · ' + weather.location.region : ''}\n${weather.current.description} ${weather.current.temperature}°C（体感 ${weather.current.apparentTemperature}°C）\n湿度 ${weather.current.humidity}% · 风速 ${weather.current.windSpeed} km/h\n今日 ${weather.today.min}°C ~ ${weather.today.max}°C · 数据来自 Open-Meteo`
              : undefined
          }
        >
          <div className="w-clock-top">
            <span>{clock.weekday}</span>
            <Clock3 size={15} />
          </div>
          <div className="w-clock-time">{clock.time}</div>
          <div className="w-clock-date">
            {now.getFullYear()}年{clock.date}
          </div>
          <div className="w-clock-weather">
            {weather ? (
              <>
                <span className="wcw-ic">
                  <WeatherGlyph code={weather.current.weatherCode} isDay={weather.current.isDay} size={20} />
                </span>
                <span className="wcw-temp">{Math.round(weather.current.temperature)}°</span>
                <span className="wcw-desc">{weather.current.description}</span>
                <span className="wcw-city">{weather.location.name}</span>
              </>
            ) : weatherError ? (
              <span className="wcw-err">天气暂不可用</span>
            ) : (
              <span className="wcw-err">正在获取天气…</span>
            )}
          </div>
          {weather ? (
            <div className="w-clock-range">
              今日 {Math.round(weather.today.min)}° ~ {Math.round(weather.today.max)}° · 体感 {Math.round(weather.current.apparentTemperature)}°
            </div>
          ) : null}
        </section>
      ) : null}

      {settings.showSystemWidget ? (
        <section className="widget sys">
          <div className="w-sys-head">
            <div className="w-sys-host">
              <Server size={14} />
              <span>{system?.hostname || '本机'}</span>
            </div>
            <span className="w-sys-live">
              <i />
              {systemError ? '离线' : '实时'}
            </span>
          </div>
          {system ? (
            <>
              <div className="w-metric">
                <div className="w-metric-top">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Cpu size={12} /> CPU · {system.cpu.cores} 核
                  </span>
                  <b>{system.cpu.usagePercent.toFixed(0)}%</b>
                </div>
                <div className="w-bar">
                  <i
                    style={{
                      width: `${Math.min(100, system.cpu.usagePercent)}%`,
                      background: system.cpu.usagePercent > 85 ? '#ff453a' : system.cpu.usagePercent > 60 ? '#ff9f0a' : '#32d74b',
                    }}
                  />
                </div>
              </div>
              <div className="w-metric">
                <div className="w-metric-top">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MemoryStick size={12} /> 内存
                  </span>
                  <b>
                    {formatBytes(system.memory.usedBytes)} / {formatBytes(system.memory.totalBytes)}
                  </b>
                </div>
                <div className="w-bar">
                  <i
                    style={{
                      width: `${Math.min(100, system.memory.percent)}%`,
                      background: system.memory.percent > 85 ? '#ff453a' : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
              <div className="w-metric">
                <div className="w-metric-top">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <HardDrive size={12} /> 磁盘
                  </span>
                  <b>{system.disk.percent.toFixed(0)}%</b>
                </div>
                <div className="w-bar">
                  <i style={{ width: `${Math.min(100, system.disk.percent)}%`, background: '#bf5af2' }} />
                </div>
              </div>
              <div className="w-net">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#5ee07f' }}>
                  <ArrowDown size={12} />
                  <b style={{ color: '#fff' }}>{formatSpeed(system.network.rxPerSec)}</b>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#64d2ff' }}>
                  <ArrowUp size={12} />
                  <b style={{ color: '#fff' }}>{formatSpeed(system.network.txPerSec)}</b>
                </span>
                <span style={{ marginLeft: 'auto', fontSize: 11, color: 'rgba(255,255,255,.55)', whiteSpace: 'nowrap' }}>
                  运行 {formatUptime(system.uptimeSec)}
                </span>
              </div>
            </>
          ) : (
            <div className="w-sys-empty">{systemError ? '无法获取主机状态' : '正在读取主机状态…'}</div>
          )}
        </section>
      ) : null}

      {settings.showLocalWidget ? <LocalWidget /> : null}
    </aside>
  );
}

/* ============================================================
   本机状态小组件：读取浏览器所在电脑的可见信息
   （操作系统 / 浏览器 / 逻辑核心 / FPS / 页面内存 / 网络 / 电池）
   ============================================================ */

interface BatteryInfo {
  level: number;
  charging: boolean;
}

interface LocalStats {
  os: string;
  browser: string;
  cores: number;
  screen: string;
  heapUsedMB: number | null;
  heapLimitMB: number | null;
  deviceMemoryGB: number | null;
  fps: number;
  netType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  online: boolean;
  battery: BatteryInfo | null;
  tz: string;
}

interface BatteryStatusLike extends EventTarget {
  level: number;
  charging: boolean;
}

type NavigatorWithExtras = Navigator & {
  deviceMemory?: number;
  connection?: EventTarget & { effectiveType?: string; downlink?: number; rtt?: number };
  getBattery?: () => Promise<BatteryStatusLike>;
};

type PerformanceWithMemory = Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } };

function detectPlatform(ua: string): { os: string; browser: string } {
  let os = '未知系统';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '浏览器';
  let m: RegExpExecArray | null;
  if ((m = /Edg\/(\d+)/.exec(ua))) browser = `Edge ${m[1]}`;
  else if ((m = /OPR\/(\d+)/.exec(ua))) browser = `Opera ${m[1]}`;
  else if ((m = /Firefox\/(\d+)/.exec(ua))) browser = `Firefox ${m[1]}`;
  else if ((m = /Chrome\/(\d+)/.exec(ua))) browser = `Chrome ${m[1]}`;
  else if ((m = /Version\/(\d+).*Safari/.exec(ua))) browser = `Safari ${m[1]}`;
  return { os, browser };
}

function initialLocalStats(): LocalStats {
  const nav = navigator as NavigatorWithExtras;
  const perf = performance as PerformanceWithMemory;
  const { os, browser } = detectPlatform(navigator.userAgent || '');
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  return {
    os,
    browser,
    cores: typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 0,
    screen: typeof window !== 'undefined' && window.screen ? `${window.screen.width}×${window.screen.height}` : '—',
    heapUsedMB: perf.memory ? Math.round(perf.memory.usedJSHeapSize / 1048576) : null,
    heapLimitMB: perf.memory ? Math.round(perf.memory.jsHeapSizeLimit / 1048576) : null,
    deviceMemoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    fps: 0,
    netType: nav.connection?.effectiveType ? String(nav.connection.effectiveType).toUpperCase() : null,
    downlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    rttMs: typeof nav.connection?.rtt === 'number' ? nav.connection.rtt : null,
    online: typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
    battery: null,
    tz,
  };
}

function LocalWidget() {
  const [stats, setStats] = useState<LocalStats>(() => initialLocalStats());

  // 1. FPS：通过 requestAnimationFrame 每秒统计一次
  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let last = performance.now();
    const loop = (t: number) => {
      frames += 1;
      if (t - last >= 1000) {
        const fps = Math.max(0, Math.round((frames * 1000) / (t - last)));
        frames = 0;
        last = t;
        setStats((s) => (s.fps === fps ? s : { ...s, fps }));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 2. 页面 JS 堆内存（Chromium 提供 performance.memory）
  useEffect(() => {
    const perf = performance as PerformanceWithMemory;
    if (!perf.memory) return undefined;
    const t = window.setInterval(() => {
      const mem = (performance as PerformanceWithMemory).memory;
      if (!mem) return;
      const used = Math.round(mem.usedJSHeapSize / 1048576);
      const limit = Math.round(mem.jsHeapSizeLimit / 1048576);
      setStats((s) => (s.heapUsedMB === used && s.heapLimitMB === limit ? s : { ...s, heapUsedMB: used, heapLimitMB: limit }));
    }, 2000);
    return () => window.clearInterval(t);
  }, []);

  // 3. 屏幕分辨率变化（浏览器窗口移动 / 缩放）
  useEffect(() => {
    const update = () => {
      const screenText = `${window.screen.width}×${window.screen.height}`;
      setStats((s) => (s.screen === screenText ? s : { ...s, screen: screenText }));
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // 4. 在线状态
  useEffect(() => {
    const on = () => setStats((s) => ({ ...s, online: true }));
    const off = () => setStats((s) => ({ ...s, online: false }));
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // 5. 网络连接信息（Network Information API，Chromium 提供）
  useEffect(() => {
    const conn = (navigator as NavigatorWithExtras).connection;
    if (!conn) return undefined;
    const update = () => {
      const next = {
        netType: conn.effectiveType ? String(conn.effectiveType) : null,
        downlinkMbps: typeof conn.downlink === 'number' ? conn.downlink : null,
        rttMs: typeof conn.rtt === 'number' ? conn.rtt : null,
      };
      setStats((s) =>
        s.netType === next.netType && s.downlinkMbps === next.downlinkMbps && s.rttMs === next.rttMs ? s : { ...s, ...next },
      );
    };
    update();
    conn.addEventListener('change', update);
    return () => conn.removeEventListener('change', update);
  }, []);

  // 6. 电池状态（Battery Status API，Chromium 提供；台式机通常报告 level=1 且 charging=true）
  useEffect(() => {
    const nav = navigator as NavigatorWithExtras;
    if (typeof nav.getBattery !== 'function') return undefined;
    let alive = true;
    let battery: BatteryStatusLike | null = null;
    const update = () => {
      if (!battery) return;
      const level = battery.level;
      const charging = battery.charging;
      setStats((s) => {
        if (s.battery && s.battery.level === level && s.battery.charging === charging) return s;
        return { ...s, battery: { level, charging } };
      });
    };
    nav
      .getBattery!()
      .then((b) => {
        if (!alive) return;
        battery = b;
        update();
        b.addEventListener('levelchange', update);
        b.addEventListener('chargingchange', update);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (battery) {
        battery.removeEventListener('levelchange', update);
        battery.removeEventListener('chargingchange', update);
      }
    };
  }, []);

  const battery = stats.battery;
  const batteryText = battery
    ? battery.charging
      ? battery.level >= 0.995
        ? '已接通电源'
        : `充电中 ${Math.round(battery.level * 100)}%`
      : `${Math.round(battery.level * 100)}%${battery.level <= 0.2 ? ' · 电量低' : ''}`
    : null;

  const heapPct = stats.heapUsedMB != null && stats.heapLimitMB ? Math.min(100, (stats.heapUsedMB / stats.heapLimitMB) * 100) : null;

  const netText = !stats.online
    ? '离线'
    : [stats.netType, stats.downlinkMbps != null ? `${stats.downlinkMbps.toFixed(1)} Mbps` : null, stats.rttMs != null ? `${stats.rttMs} ms` : null]
        .filter(Boolean)
        .join(' · ') || '在线';

  return (
    <section className="widget local">
      <div className="w-sys-head">
        <div className="w-sys-host">
          <Laptop size={14} />
          <span>本机 · {stats.os}</span>
        </div>
        <span className="w-sys-live">
          <i />
          浏览器所在设备
        </span>
      </div>

      <div className="l-rows">
        <div className="l-row">
          <span>浏览器</span>
          <b title={`${stats.browser} · ${stats.screen}`}>
            {stats.browser} · {stats.screen}
          </b>
        </div>
        <div className="l-row">
          <span>逻辑核心</span>
          <b>
            {stats.cores ? `${stats.cores} 线程` : '未提供'} · {stats.fps || '—'} FPS
          </b>
        </div>
        <div className="l-row">
          <span>页面内存</span>
          <b title={stats.heapLimitMB ? `JS 堆上限 ${stats.heapLimitMB} MB` : undefined}>
            {stats.heapUsedMB != null
              ? `${stats.heapUsedMB} MB${stats.heapLimitMB ? ` / ${stats.heapLimitMB} MB` : ''}`
              : stats.deviceMemoryGB
                ? `设备内存 ≈ ${stats.deviceMemoryGB} GB`
                : '未提供'}
          </b>
        </div>
        {heapPct != null ? (
          <div className="w-bar">
            <i style={{ width: `${Math.max(2, heapPct)}%`, background: heapPct > 80 ? '#ff453a' : '#64d2ff' }} />
          </div>
        ) : null}
        <div className="l-row">
          <span>网络</span>
          <b title={netText}>{netText}</b>
        </div>
        {batteryText ? (
          <div className="l-row">
            <span>电源 / 电池</span>
            <b>{batteryText}</b>
          </div>
        ) : null}
      </div>

      <div className="l-foot" title={`时区 ${stats.tz || '—'} · 浏览器硬件信息为近似值`}>
        {stats.tz ? stats.tz : '浏览器本机信息'} · 数据来自浏览器 API
      </div>
    </section>
  );
}
