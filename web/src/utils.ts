import type { AppItem, Settings, WallpaperRow } from './types';

export const APP_VERSION = '1.6.2';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export const ACCENT_COLORS = [
  '#0a84ff',
  '#30d158',
  '#ff9f0a',
  '#ff453a',
  '#bf5af2',
  '#64d2ff',
  '#ff375f',
  '#5e5ce6',
  '#ffd60a',
  '#ff6482',
  '#40c8e0',
  '#8e8e93',
];

export interface BuiltinWallpaper {
  id: string;
  name: string;
  tone: 'light' | 'dark';
}

export const BUILTIN_WALLPAPERS: BuiltinWallpaper[] = [
  { id: 'sequoia', name: 'Sequoia 森林', tone: 'dark' },
  { id: 'sonoma', name: 'Sonoma 晨曦', tone: 'dark' },
  { id: 'ventura', name: 'Ventura 深海', tone: 'dark' },
  { id: 'monterey', name: 'Monterey 幻夜', tone: 'dark' },
  { id: 'midnight', name: '午夜星河', tone: 'dark' },
  { id: 'graphite', name: '石墨', tone: 'dark' },
  { id: 'bigsur', name: 'Big Sur 晴空', tone: 'light' },
  { id: 'sunrise', name: '日出霞光', tone: 'light' },
];

export type WallpaperResolved =
  | { type: 'builtin'; id: string; tone: 'light' | 'dark' }
  | { type: 'image'; url: string; tone: 'light' | 'dark' };

export function resolveWallpaper(ref: string, wallpapers: WallpaperRow[] = []): WallpaperResolved {
  if (ref.startsWith('builtin:')) {
    const id = ref.slice(8);
    const found = BUILTIN_WALLPAPERS.find((w) => w.id === id) ?? BUILTIN_WALLPAPERS[0];
    return { type: 'builtin', id: found.id, tone: found.tone };
  }
  if (ref.startsWith('custom:')) {
    const id = Number(ref.slice(7));
    const row = wallpapers.find((w) => w.id === id);
    if (row) return { type: 'image', url: `/api/wallpapers/img/${row.token}`, tone: 'dark' };
    return { type: 'builtin', id: BUILTIN_WALLPAPERS[0].id, tone: BUILTIN_WALLPAPERS[0].tone };
  }
  if (ref.startsWith('url:')) {
    return { type: 'image', url: ref.slice(4), tone: 'dark' };
  }
  return { type: 'builtin', id: 'sequoia', tone: 'dark' };
}

export function defaultSettingsForTest(): Settings {
  return {
    theme: 'auto',
    wallpaper: 'builtin:sequoia',
    networkMode: 'auto',
    dockSize: 56,
    dockAutoHide: false,
    desktopIcons: true,
    showWidgets: true,
    showClockWidget: true,
    showSystemWidget: true,
    showLocalWidget: true,
    autoFullscreen: false,
    weatherCity: '',
    accent: '#0a84ff',
    glass: 0.6,
    reduceMotion: false,
    customCss: '',
  };
}

/** 当前访问地址是否处于内网环境（用于 networkMode = auto） */
export function isLanHost(hostname: string = window.location.hostname): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0') return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.internal')) return true;
  // 无点的主机名（如 nas、router）视作内网
  if (!h.includes('.') && !h.includes(':')) return true;
  return false;
}

export type EffectiveNetwork = 'lan' | 'wan';

export function effectiveNetwork(settings: Pick<Settings, 'networkMode'>): EffectiveNetwork {
  if (settings.networkMode === 'lan') return 'lan';
  if (settings.networkMode === 'wan') return 'wan';
  return isLanHost() ? 'lan' : 'wan';
}

/** 根据内外网模式解析应用最终访问地址 */
export function resolveAppUrl(app: Pick<AppItem, 'url' | 'lanUrl'>, net: EffectiveNetwork): string {
  if (net === 'lan' && app.lanUrl) return app.lanUrl;
  return app.url;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

// ---------- 格式化 ----------
export function formatBytes(n: number, digits = 1): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function formatSpeed(n: number): string {
  if (!Number.isFinite(n) || n < 1) return '0 B/s';
  return `${formatBytes(n, 1)}/s`;
}

export function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d} 天 ${h} 小时`;
  if (h > 0) return `${h} 小时 ${m} 分`;
  return `${m} 分钟`;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatClock(d: Date): { time: string; date: string; weekday: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    date: `${d.getMonth() + 1}月${d.getDate()}日`,
    weekday: WEEKDAYS[d.getDay()],
  };
}

export function formatRelativeTime(ts: number | null | undefined): string {
  if (!ts) return '尚未检测';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 15000) return '刚刚';
  if (diff < 60000) return `${Math.floor(diff / 1000)} 秒前`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  return `${Math.floor(diff / 3600000)} 小时前`;
}

export function wallpaperLabel(ref: string, wallpapers: WallpaperRow[]): string {
  if (ref.startsWith('builtin:')) {
    return BUILTIN_WALLPAPERS.find((w) => w.id === ref.slice(8))?.name ?? '内置壁纸';
  }
  if (ref.startsWith('custom:')) {
    const id = Number(ref.slice(7));
    return wallpapers.find((w) => w.id === id)?.name ?? '自定义壁纸';
  }
  return '网络壁纸';
}

/** 读取图片平均亮度并判定色调（用于自定义壁纸自动选择菜单栏配色） */
export function detectImageTone(url: string): Promise<'light' | 'dark'> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 32;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve('dark');
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 16) {
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
          count += 1;
        }
        resolve(count > 0 && sum / count > 0.62 ? 'light' : 'dark');
      } catch {
        resolve('dark');
      }
    };
    img.onerror = () => resolve('dark');
    img.src = url;
  });
}
