export type Role = 'admin' | 'member';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  avatarColor: string;
  createdAt?: string;
}

export interface AppStatus {
  state: 'up' | 'down' | 'unknown';
  statusCode: number | null;
  latencyMs: number | null;
  checkedAt: number | null;
}

export interface AppItem {
  id: number;
  groupId: number | null;
  name: string;
  description: string;
  url: string;
  lanUrl: string;
  openMode: 'new' | 'self' | 'iframe';
  iconType: 'emoji' | 'url' | 'letter';
  icon: string;
  color: string;
  showOnDesktop: boolean;
  pinToDock: boolean;
  monitor: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
  status: AppStatus;
}

export interface Group {
  id: number;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
}

export interface Settings {
  theme: 'light' | 'dark' | 'auto';
  wallpaper: string;
  networkMode: 'auto' | 'lan' | 'wan';
  dockSize: number;
  dockAutoHide: boolean;
  desktopIcons: boolean;
  showWidgets: boolean;
  showClockWidget: boolean;
  showSystemWidget: boolean;
  showLocalWidget: boolean;
  autoFullscreen: boolean;
  weatherCity: string;
  accent: string;
  glass: number;
  reduceMotion: boolean;
  customCss: string;
}

export interface WeatherLocation {
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: 'city' | 'ip' | 'tz' | 'coords';
}

export interface WeatherDaily {
  date: string;
  code: number;
  description: string;
  max: number;
  min: number;
}

export interface WeatherInfo {
  location: WeatherLocation;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    weatherCode: number;
    description: string;
    windSpeed: number;
    isDay: boolean;
    observedAt: string;
  };
  today: { code: number; description: string; max: number; min: number };
  daily: WeatherDaily[];
  updatedAt: number;
}

export interface WallpaperRow {
  id: number;
  name: string;
  mime: string;
  token: string;
  createdAt: string;
  ref?: string;
}

export interface SystemInfo {
  hostname: string;
  platform: string;
  kernel: string;
  uptimeSec: number;
  load: number[];
  cpu: { usagePercent: number; cores: number; model: string };
  memory: { totalBytes: number; usedBytes: number; percent: number };
  disk: { totalBytes: number; usedBytes: number; percent: number };
  network: { rxPerSec: number; txPerSec: number; rxTotalBytes: number; txTotalBytes: number };
  process: { pid: number; rssBytes: number; nodeVersion: string };
  timestamp: number;
}

export interface BootstrapData {
  user: User;
  groups: Group[];
  apps: AppItem[];
  settings: Settings;
  wallpapers: WallpaperRow[];
}

export type WindowKind = 'iframe' | 'settings' | 'about' | 'monitor' | 'editor';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WinState extends Rect {
  id: string;
  kind: WindowKind;
  title: string;
  iconEmoji?: string;
  appId?: number;
  url?: string;
  z: number;
  minimized: boolean;
  maximized: boolean;
  prev?: Rect;
  settingsTab?: string;
  editorApp?: AppItem | null;
  editorGroupId?: number | null;
}

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'error';
  title: string;
  message?: string;
}

export type ContextMenuState =
  | { type: 'desktop'; x: number; y: number; groupId?: number | null }
  | { type: 'icon'; x: number; y: number; appId: number }
  | { type: 'win'; x: number; y: number; winId: string }
  | null;
