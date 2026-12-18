import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ExternalLink,
  Globe,
  Grid3X3,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  MonitorSmartphone,
  Moon,
  Pencil,
  Plus,
  Settings as SettingsIcon,
  Trash2,
} from 'lucide-react';
import { ApiError, authApi, dataApi, restoreSession, setAccessToken, setSessionLostHandler } from './api';
import type { EmbedCheck } from './api';
import type { AppItem, ContextMenuState, Group, Rect, Settings, SystemInfo, ToastItem, User, WallpaperRow, WeatherInfo, WinState } from './types';
import {
  BUILTIN_WALLPAPERS,
  cx,
  detectImageTone,
  effectiveNetwork,
  resolveAppUrl,
  resolveWallpaper,
  type EffectiveNetwork,
} from './utils';
import MenuBar from './components/MenuBar';
import Dock from './components/Dock';
import DeskPages from './components/DeskPages';
import Widgets from './components/Widgets';
import Window from './components/Window';
import Launchpad from './components/Launchpad';
import Spotlight, { type SpotlightAction } from './components/Spotlight';
import ControlCenter from './components/ControlCenter';
import ContextMenu, { type MenuItemDef } from './components/ContextMenu';
import Toasts from './components/Toasts';
import AuthScreen from './components/AuthScreen';
import SettingsView from './components/Settings';
import AppEditor from './components/AppEditor';
import MonitorView from './components/MonitorView';
import AboutView from './components/AboutView';
import IframeView from './components/IframeView';
import SpotlightEntry from './components/SpotlightEntry';
import { WallpaperLayer } from './components/WallpaperLayer';
import { toggleFullscreen } from './lib/fullscreen';

const DEFAULT_SETTINGS: Settings = {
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

type Phase = 'boot' | 'setup' | 'login' | 'locked' | 'ready';

/** 顶部菜单栏高度（最大化窗口 y 起点） */
const TOP_BAR = 30;

const WIN_DEFAULTS: Record<WinState['kind'], { w: number; h: number }> = {
  settings: { w: 940, h: 640 },
  editor: { w: 620, h: 800 },
  about: { w: 470, h: 640 },
  monitor: { w: 900, h: 660 },
  iframe: { w: 800, h: 540 },
};

/** 嵌入可行性结果缓存（与后端 30 分钟缓存对齐；探测失败 / 超时不缓存，下次打开重试） */
const EMBED_CACHE_TTL = 30 * 60 * 1000;
const EMBED_RACE_MS = 1800;
const embedCache = new Map<string, { allowed: boolean; reason: string; at: number }>();

async function resolveEmbed(url: string): Promise<{ allowed: boolean; reason: string }> {
  const hit = embedCache.get(url);
  if (hit && Date.now() - hit.at < EMBED_CACHE_TTL) return { allowed: hit.allowed, reason: hit.reason };
  const fallback = { allowed: true, reason: '' };
  let result: EmbedCheck | null = null;
  try {
    result = await Promise.race([
      dataApi.checkEmbeddable(url).catch(() => null),
      new Promise<null>((r) => window.setTimeout(() => r(null), EMBED_RACE_MS)),
    ]);
  } catch {
    result = null;
  }
  // 超时 / 网络异常 / 后端探测失败：保守尝试浮窗，且不写入缓存
  if (!result || !result.checked) return fallback;
  const value = { allowed: result.allowed, reason: result.reason };
  embedCache.set(url, { ...value, at: Date.now() });
  return value;
}

function BootScreen() {
  return (
    <div className="boot-screen">
      <div className="boot-logo">
        <svg width="40" height="40" viewBox="0 0 64 64" fill="none" aria-hidden>
          <circle cx="32" cy="32" r="18" fill="rgba(255,255,255,.95)" />
          <circle cx="32" cy="32" r="9" fill="#5b6cf0" />
        </svg>
      </div>
      <div className="spinner" style={{ borderTopColor: '#fff', borderColor: 'rgba(255,255,255,.25)' }} />
      <div className="boot-text">正在启动 GenisOrcPanel…</div>
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [user, setUser] = useState<User | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [wallpapers, setWallpapers] = useState<WallpaperRow[]>([]);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [windows, setWindows] = useState<WinState[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState>(null);
  const [selectedIcon, setSelectedIcon] = useState<number | null>(null);
  const [launchpad, setLaunchpad] = useState(false);
  const [spotlight, setSpotlight] = useState(false);
  const [ccOpen, setCcOpen] = useState(false);

  const [now, setNow] = useState(() => new Date());
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [sysErr, setSysErr] = useState(false);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherErr, setWeatherErr] = useState(false);
  const [settingsReq, setSettingsReq] = useState({ tab: 'appearance', n: 0 });
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [imageTone, setImageTone] = useState<'light' | 'dark'>('dark');
  const [dockRevealed, setDockRevealed] = useState(false);

  const zRef = useRef(10);
  const winSeq = useRef(0);
  const toastSeq = useRef(0);
  const patchSeq = useRef(0);
  const hideTimer = useRef<number | null>(null);
  const dockHoverRef = useRef(false);

  const net: EffectiveNetwork = useMemo(() => effectiveNetwork(settings), [settings.networkMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Toast ----------
  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const showToast = useCallback((kind: ToastItem['kind'], title: string, message?: string) => {
    const id = `t${Date.now()}_${++toastSeq.current}`;
    setToasts((t) => [...t.slice(-3), { id, kind, title, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6500 : 3800);
  }, []);

  // ---------- 会话失效 ----------
  useEffect(() => {
    setSessionLostHandler(() => {
      setAccessToken(null);
      setWindows([]);
      setLaunchpad(false);
      setSpotlight(false);
      setCcOpen(false);
      setCtxMenu(null);
      setPhase('login');
      showToast('info', '登录已过期', '请重新登录');
    });
    return () => setSessionLostHandler(null);
  }, [showToast]);

  // ---------- 启动流程 ----------
  const applyBootstrap = useCallback(async () => {
    const data = await dataApi.bootstrap();
    setUser(data.user);
    setGroups(data.groups);
    setApps(data.apps);
    setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    setWallpapers(data.wallpapers);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const st = await authApi.status();
        if (!alive) return;
        if (!st.initialized) {
          setPhase('setup');
          return;
        }
        const token = await restoreSession();
        if (!alive) return;
        if (!token) {
          setPhase('login');
          return;
        }
        await applyBootstrap();
        if (alive) setPhase('ready');
      } catch {
        if (alive) setPhase('login');
      }
    })();
    return () => {
      alive = false;
    };
  }, [applyBootstrap]);

  const handleAuthenticated = useCallback(
    async (session: { accessToken: string; user: User }) => {
      setAccessToken(session.accessToken);
      try {
        await applyBootstrap();
        setPhase('ready');
      } catch (e) {
        setAccessToken(null);
        throw e;
      }
    },
    [applyBootstrap],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* 忽略登出接口错误，本地状态仍然清理 */
    }
    setAccessToken(null);
    setWindows([]);
    setUser(null);
    setGroups([]);
    setApps([]);
    setWallpapers([]);
    setSettings(DEFAULT_SETTINGS);
    setLaunchpad(false);
    setSpotlight(false);
    setCcOpen(false);
    setCtxMenu(null);
    setSelectedIcon(null);
    setPhase('login');
  }, []);

  const lockScreen = useCallback(() => {
    setCcOpen(false);
    setCtxMenu(null);
    setLaunchpad(false);
    setSpotlight(false);
    setPhase('locked');
  }, []);

  // ---------- 时钟 ----------
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // ---------- 主题 / 强调色 / 玻璃 ----------
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  const resolvedTheme: 'light' | 'dark' = settings.theme === 'auto' ? (prefersDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.style.setProperty('--accent', settings.accent);
    root.style.setProperty('--glass', String(settings.glass));
  }, [resolvedTheme, settings.accent, settings.glass]);

  // ---------- 壁纸色调 ----------
  const wp = useMemo(() => resolveWallpaper(settings.wallpaper, wallpapers), [settings.wallpaper, wallpapers]);
  useEffect(() => {
    if (wp.type === 'image') {
      let alive = true;
      setImageTone('dark');
      detectImageTone(wp.url).then((t) => {
        if (alive) setImageTone(t);
      });
      return () => {
        alive = false;
      };
    }
    setImageTone('dark');
    return undefined;
  }, [wp]);
  const tone: 'light' | 'dark' = wp.type === 'builtin' ? wp.tone : imageTone;

  // ---------- 系统信息轮询 ----------
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await dataApi.system();
        if (!stop) {
          setSystem(res.system);
          setSysErr(false);
        }
      } catch {
        if (!stop) setSysErr(true);
      }
    };
    tick();
    const t = window.setInterval(tick, 3000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [phase]);

  // ---------- 天气：进入桌面后加载，每 10 分钟刷新；天气城市 / 时区变化时重新获取 ----------
  const weatherCity = settings.weatherCity;
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    let alive = true;
    let clientTz = '';
    try {
      clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      clientTz = '';
    }
    setWeather(null);
    setWeatherErr(false);
    const load = async () => {
      try {
        const res = await dataApi.weather(weatherCity, clientTz);
        if (alive) {
          setWeather(res.weather);
          setWeatherErr(false);
        }
      } catch {
        if (alive) setWeatherErr(true);
      }
    };
    void load();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 10 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [phase, weatherCity]);

  // ---------- 应用在线状态轮询 ----------
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      dataApi
        .listApps()
        .then((res) => {
          const map = new Map(res.apps.map((a) => [a.id, a]));
          setApps((prev) => prev.map((a) => map.get(a.id) ?? a));
        })
        .catch(() => {});
    }, 20000);
    return () => window.clearInterval(t);
  }, [phase]);

  // ---------- 设置更新（乐观更新 + 失败回滚重载） ----------
  const patchSettings = useCallback(
    (patch: Partial<Settings>) => {
      const my = ++patchSeq.current;
      setSettings((prev) => ({ ...prev, ...patch }));
      dataApi
        .patchSettings(patch)
        .then((res) => {
          if (my === patchSeq.current) setSettings(res.settings);
        })
        .catch((err) => {
          if (my === patchSeq.current) {
            showToast('error', '保存设置失败', err instanceof ApiError ? err.message : '请稍后重试');
            applyBootstrap().catch(() => {});
          }
        });
    },
    [applyBootstrap, showToast],
  );

  // ---------- 壁纸 ----------
  const uploadWallpaper = useCallback(
    async (file: File) => {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
        showToast('error', '不支持的图片格式', '仅支持 PNG / JPEG / WebP / GIF');
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        showToast('error', '图片过大', '壁纸大小上限为 8MB');
        return;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result));
          fr.onerror = () => reject(new Error('读取文件失败'));
          fr.readAsDataURL(file);
        });
        const name = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || '我的壁纸';
        const res = await dataApi.uploadWallpaper({ name, dataUrl });
        setWallpapers((prev) => [res.wallpaper, ...prev]);
        patchSettings({ wallpaper: `custom:${res.wallpaper.id}` });
        showToast('success', '壁纸已更换', name);
      } catch (e) {
        showToast('error', '上传壁纸失败', e instanceof ApiError ? e.message : '请稍后重试');
      }
    },
    [patchSettings, showToast],
  );

  const deleteWallpaper = useCallback(
    async (id: number) => {
      const wasActive = settingsRef.current.wallpaper === `custom:${id}`;
      try {
        const res = await dataApi.deleteWallpaper(id);
        setWallpapers((prev) => prev.filter((w) => w.id !== id));
        setSettings((prev) => ({ ...prev, ...res.settings }));
        showToast(wasActive ? 'info' : 'success', '壁纸已删除', wasActive ? '当前壁纸已恢复为默认' : undefined);
      } catch (e) {
        showToast('error', '删除壁纸失败', e instanceof ApiError ? e.message : '请稍后重试');
      }
    },
    [showToast],
  );

  // ---------- 窗口管理 ----------
  /**
   * 计算窗口底部需要为 Dock 让出的空间：
   * Dock 自身顶部 + 高斯放大上浮最高点（最大 1.52×，上浮 0.36×(s-1)×size → 0.7072×size）+ 8px 间隙。
   * 这样最大化 / 贴底摆放的窗口既不会压住 Dock，也不会被悬停放大的 Dock 图标遮挡。
   */
  const measureDockReserve = useCallback(() => {
    const s = settingsRef.current;
    if (s.dockAutoHide) return 12;
    const dock = document.querySelector<HTMLElement>('.dock');
    if (!dock) return Math.round(s.dockSize * 1.71 + 32);
    const rect = dock.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(dock).getPropertyValue('--dock-size')) || s.dockSize;
    const hoverTop = rect.top - size * 0.7072 - 8;
    return Math.max(24, Math.ceil(window.innerHeight - hoverTop));
  }, []);

  const [dockReserve, setDockReserve] = useState(() => (settings.dockAutoHide ? 12 : Math.round(settings.dockSize * 1.71 + 32)));
  const dockReserveRef = useRef(dockReserve);
  dockReserveRef.current = dockReserve;

  // Dock 尺寸 / 数量 / 视口变化时重新测量让位空间
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const update = () => {
      const next = measureDockReserve();
      dockReserveRef.current = next;
      setDockReserve((prev) => (prev === next ? prev : next));
    };
    update();
    window.addEventListener('resize', update);
    const dock = document.querySelector<HTMLElement>('.dock');
    let ro: ResizeObserver | null = null;
    if (dock && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(dock);
    }
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, [phase, settings.dockAutoHide, settings.dockSize, windows.length, measureDockReserve]);

  const openWindow = useCallback((spec: { kind: WinState['kind']; title: string; iconEmoji?: string; appId?: number; url?: string; settingsTab?: string; editorApp?: AppItem | null; editorGroupId?: number | null }) => {
    setWindows((prev) => {
      let existing: WinState | undefined;
      if (spec.kind === 'iframe') {
        existing = spec.appId != null ? prev.find((w) => w.kind === 'iframe' && w.appId === spec.appId) : undefined;
      } else {
        existing = prev.find((w) => w.kind === spec.kind);
      }
      if (existing) {
        const z = ++zRef.current;
        return prev.map((w) => {
          if (w.id !== existing!.id) return w;
          const next: WinState = { ...w, minimized: false, z };
          if (spec.kind === 'iframe') {
            if (spec.url) next.url = spec.url;
            next.title = spec.title;
          }
          if (spec.kind === 'settings' && spec.settingsTab) next.settingsTab = spec.settingsTab;
          if (spec.kind === 'editor') {
            next.editorApp = spec.editorApp ?? null;
            next.editorGroupId = spec.editorGroupId;
            next.title = spec.editorApp ? `编辑：${spec.editorApp.name}` : '新建应用';
          }
          return next;
        });
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const reserve = measureDockReserve();
      const availH = vh - TOP_BAR - reserve;
      const d = WIN_DEFAULTS[spec.kind];
      const w = Math.min(d.w, Math.max(360, vw - 24));
      const h = Math.min(d.h, Math.max(300, availH - 14));
      const cascade = (prev.length % 6) - 2.5;
      const x = Math.max(8, Math.min(vw - w - 8, Math.round((vw - w) / 2 + cascade * 24)));
      const y = Math.max(34, Math.min(vh - reserve - h - 6, Math.round(TOP_BAR + (availH - h) / 2 + cascade * 18)));
      const win: WinState = {
        id: `w${++winSeq.current}`,
        kind: spec.kind,
        title: spec.title,
        iconEmoji: spec.iconEmoji,
        appId: spec.appId,
        url: spec.url,
        settingsTab: spec.settingsTab,
        editorApp: spec.editorApp ?? null,
        editorGroupId: spec.editorGroupId,
        x,
        y,
        w,
        h,
        z: ++zRef.current,
        minimized: false,
        maximized: false,
      };
      return [...prev, win];
    });
  }, []);

  const focusWindow = useCallback((id: string) => {
    setWindows((prev) => {
      const target = prev.find((w) => w.id === id);
      if (!target) return prev;
      if (!target.minimized && target.z === zRef.current) return prev;
      const z = ++zRef.current;
      return prev.map((w) => (w.id === id ? { ...w, z, minimized: false } : w));
    });
  }, []);

  const closeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const minimizeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)));
  }, []);

  const toggleMaximizeWindow = useCallback((id: string) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const reserve = measureDockReserve();
    const maxH = Math.max(240, vh - TOP_BAR - reserve);
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        if (w.maximized) {
          const p = w.prev ?? { x: 80, y: 56, w: 900, h: 620 };
          return { ...w, x: p.x, y: p.y, w: p.w, h: p.h, prev: undefined, maximized: false, z: ++zRef.current, minimized: false };
        }
        return {
          ...w,
          prev: { x: w.x, y: w.y, w: w.w, h: w.h },
          // 最大化范围：顶部紧贴菜单栏下沿（不覆盖顶部栏），底部停在 Dock 上方（含悬停放大空间）
          x: 0,
          y: TOP_BAR,
          w: vw,
          h: maxH,
          maximized: true,
          minimized: false,
          z: ++zRef.current,
        };
      }),
    );
  }, [measureDockReserve]);

  const updateWindowRect = useCallback((id: string, rect: Rect) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, ...rect } : w)));
  }, []);

  const closeAllWindows = useCallback(() => setWindows([]), []);

  // ---------- 无边框全屏（自动进入；浏览器要求用户手势时，在首次点击/按键时补上） ----------
  const fsAttemptedRef = useRef(false);
  useEffect(() => {
    if (!settings.autoFullscreen) {
      fsAttemptedRef.current = false;
      return undefined;
    }
    let disposed = false;
    const attempt = () => {
      if (disposed || fsAttemptedRef.current) return;
      if (document.fullscreenElement) {
        fsAttemptedRef.current = true;
        return;
      }
      const el = document.documentElement;
      if (typeof el.requestFullscreen !== 'function') {
        fsAttemptedRef.current = true;
        return;
      }
      el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
        .then(() => {
          fsAttemptedRef.current = true;
        })
        .catch(() => {
          /* 无用户手势时浏览器会拒绝，等待首次交互再试 */
        });
    };
    // 页面加载 / 阶段切换时立即尝试一次（已有用户手势上下文时生效）
    attempt();
    const onGesture = () => attempt();
    const onKeyGesture = (e: KeyboardEvent) => {
      if (e.key === 'F11') return; // F11 交给切换全屏逻辑
      attempt();
    };
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onKeyGesture, true);
    return () => {
      disposed = true;
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onKeyGesture, true);
    };
  }, [settings.autoFullscreen, phase]);

  // 视口 / Dock 让位空间变化时：重新约束最大化窗口，并保持普通窗口可见
  useEffect(() => {
    const applyViewport = () => {
      const reserve = dockReserveRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setWindows((prev) => {
        let changed = false;
        const next = prev.map((w) => {
          if (w.maximized) {
            const nh = Math.max(240, vh - TOP_BAR - reserve);
            if (w.x === 0 && w.y === TOP_BAR && w.w === vw && w.h === nh) return w;
            changed = true;
            return { ...w, x: 0, y: TOP_BAR, w: vw, h: nh };
          }
          if (w.x > vw - 120 || w.y > vh - 60 || w.x + w.w < 120 || w.y + w.h > vh - reserve) {
            changed = true;
            return {
              ...w,
              x: Math.max(0, Math.min(w.x, vw - 160)),
              y: Math.max(TOP_BAR, Math.min(w.y, vh - reserve - 80)),
              w: Math.min(w.w, vw),
              h: Math.min(w.h, Math.max(240, vh - reserve - TOP_BAR)),
            };
          }
          return w;
        });
        return changed ? next : prev;
      });
    };
    applyViewport();
    window.addEventListener('resize', applyViewport);
    return () => window.removeEventListener('resize', applyViewport);
  }, [dockReserve]);

  const openSettings = useCallback(
    (tab?: string) => {
      setCtxMenu(null);
      setCcOpen(false);
      setLaunchpad(false);
      setSpotlight(false);
      setSettingsReq((r) => ({ tab: tab ?? r.tab ?? 'appearance', n: r.n + 1 }));
      openWindow({ kind: 'settings', title: '系统设置', settingsTab: tab });
    },
    [openWindow],
  );

  const openEditor = useCallback(
    (app: AppItem | null, groupId?: number | null) => {
      setCtxMenu(null);
      setLaunchpad(false);
      setSpotlight(false);
      openWindow({ kind: 'editor', title: app ? `编辑：${app.name}` : '新建应用', editorApp: app, editorGroupId: groupId });
    },
    [openWindow],
  );

  const openMonitor = useCallback(() => {
    setCtxMenu(null);
    setLaunchpad(false);
    openWindow({ kind: 'monitor', title: '活动监视器' });
  }, [openWindow]);

  const openAbout = useCallback(() => {
    setCtxMenu(null);
    openWindow({ kind: 'about', title: '关于本机' });
  }, [openWindow]);

  // ---------- 应用操作 ----------
  // 打开方式三态：iframe（无边框浮窗，默认）/ new（新标签页）/ self（当前页）。
  // iframe 模式先做嵌入可行性探测，站点禁止被嵌入（X-Frame-Options / CSP）时自动降级为新标签页并明确告知。
  const openApp = useCallback(
    (app: AppItem) => {
      const url = resolveAppUrl(app, net);
      setLaunchpad(false);
      setSpotlight(false);
      setCtxMenu(null);
      setSelectedIcon(null);
      setCcOpen(false);
      void (async () => {
        const mode = app.openMode || 'iframe';
        if (mode === 'new') {
          window.open(url, '_blank', 'noopener,noreferrer');
          return;
        }
        if (mode === 'self') {
          window.location.href = url;
          return;
        }
        const check = await resolveEmbed(url);
        if (!check.allowed) {
          window.open(url, '_blank', 'noopener,noreferrer');
          showToast('info', '已在新标签页打开', `${app.name} 禁止被嵌入（${check.reason}），已自动改为新标签页`);
          return;
        }
        openWindow({ kind: 'iframe', title: app.name, iconEmoji: app.iconType === 'emoji' ? app.icon : undefined, appId: app.id, url });
      })();
    },
    [net, openWindow, showToast],
  );

  const quickUpdateApp = useCallback(
    async (id: number, patch: Partial<AppItem>) => {
      try {
        const res = await dataApi.updateApp(id, patch);
        setApps((prev) => prev.map((a) => (a.id === id ? res.app : a)));
        return res.app;
      } catch (e) {
        showToast('error', '更新应用失败', e instanceof ApiError ? e.message : '请稍后重试');
        return null;
      }
    },
    [showToast],
  );

  const deleteApp = useCallback(
    async (id: number) => {
      try {
        await dataApi.deleteApp(id);
        setApps((prev) => prev.filter((a) => a.id !== id));
        setWindows((prev) => prev.filter((w) => !(w.kind === 'iframe' && w.appId === id) && !(w.kind === 'editor' && w.editorApp?.id === id)));
        showToast('success', '应用已删除');
      } catch (e) {
        showToast('error', '删除失败', e instanceof ApiError ? e.message : '请稍后重试');
      }
    },
    [showToast],
  );

  const handleEditorSaved = useCallback(
    (app: AppItem, isNew: boolean) => {
      setApps((prev) => (isNew ? [...prev, app] : prev.map((a) => (a.id === app.id ? app : a))));
      setWindows((prev) => prev.filter((w) => w.kind !== 'editor'));
      showToast('success', isNew ? '应用已添加' : '应用已更新', app.name);
    },
    [showToast],
  );

  const handleEditorDeleted = useCallback(
    (id: number) => {
      setApps((prev) => prev.filter((a) => a.id !== id));
      setWindows((prev) => prev.filter((w) => w.kind !== 'editor' && !(w.kind === 'iframe' && w.appId === id)));
      showToast('info', '应用已删除');
    },
    [showToast],
  );

  // ---------- 快捷动作 ----------
  const toggleTheme = useCallback(() => {
    const next: Settings['theme'] = settings.theme === 'light' ? 'dark' : settings.theme === 'dark' ? 'light' : resolvedTheme === 'dark' ? 'light' : 'dark';
    patchSettings({ theme: next });
  }, [settings.theme, resolvedTheme, patchSettings]);

  const cycleWallpaper = useCallback(() => {
    const refs: string[] = [...BUILTIN_WALLPAPERS.map((w) => `builtin:${w.id}`), ...wallpapers.map((w) => `custom:${w.id}`)];
    const idx = refs.indexOf(settings.wallpaper);
    patchSettings({ wallpaper: refs[(idx + 1) % refs.length] });
  }, [settings.wallpaper, wallpapers, patchSettings]);

  const cycleNetwork = useCallback(() => {
    const order: Settings['networkMode'][] = ['auto', 'lan', 'wan'];
    const next = order[(order.indexOf(settings.networkMode) + 1) % order.length];
    patchSettings({ networkMode: next });
    showToast('info', '网络位置已切换', next === 'auto' ? '自动判断内外网' : next === 'lan' ? '强制使用内网地址' : '强制使用外网地址');
  }, [settings.networkMode, patchSettings, showToast]);

  // ---------- 键盘快捷键 ----------
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'k') {
        e.preventDefault();
        setSpotlight((s) => !s);
        setLaunchpad(false);
        setCcOpen(false);
        setCtxMenu(null);
      } else if (e.key === 'F4') {
        e.preventDefault();
        setLaunchpad((l) => !l);
        setSpotlight(false);
      } else if (mod && e.shiftKey && key === 'l') {
        e.preventDefault();
        lockScreen();
      } else if (mod && key === 'n') {
        e.preventDefault();
        openEditor(null);
      } else if (e.key === 'F11') {
        e.preventDefault();
        fsAttemptedRef.current = true;
        void toggleFullscreen();
      } else if (e.key === 'Escape') {
        setCtxMenu(null);
        setCcOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, lockScreen, openEditor]);

  // ---------- 浮层关闭逻辑 ----------
  useEffect(() => {
    if (!ccOpen) return undefined;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.cc') || t.closest('[data-cc-toggle]')) return;
      setCcOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [ccOpen]);

  useEffect(() => {
    if (!ctxMenu) return undefined;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.ctx')) return;
      setCtxMenu(null);
    };
    const onBlur = () => setCtxMenu(null);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [ctxMenu]);

  // ---------- Dock 自动隐藏 ----------
  const scheduleDockHide = useCallback(() => {
    if (!settingsRef.current.dockAutoHide) return;
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!dockHoverRef.current) setDockRevealed(false);
      hideTimer.current = null;
    }, 550);
  }, []);

  const onDesktopMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!settingsRef.current.dockAutoHide) return;
      if (e.clientY >= window.innerHeight - 26) {
        if (hideTimer.current) {
          window.clearTimeout(hideTimer.current);
          hideTimer.current = null;
        }
        setDockRevealed(true);
      } else {
        scheduleDockHide();
      }
    },
    [scheduleDockHide],
  );

  // ---------- 桌面右键 / 图标右键 ----------
  const onDesktopContextMenu = useCallback((e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-desk-icon], .desk-pages, .window-layer, .menubar, .widgets, .ctx, .cc, .spot-entry-wrap')) return;
    e.preventDefault();
    setSelectedIcon(null);
    setCcOpen(false);
    setCtxMenu({ type: 'desktop', x: e.clientX, y: e.clientY });
  }, []);

  const onAppContextMenu = useCallback((e: React.MouseEvent, appId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setCcOpen(false);
    setCtxMenu({ type: 'icon', x: e.clientX, y: e.clientY, appId });
  }, []);

  const onDesktopMouseDown = useCallback((e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('.window, .menubar, .desk-icon, .desk-pages, .widgets, .ctx, .spot-entry-wrap')) return;
    setSelectedIcon(null);
  }, []);

  // ---------- 派生数据 ----------
  const topWinId = useMemo(() => {
    let best: WinState | null = null;
    for (const w of windows) {
      if (w.minimized) continue;
      if (!best || w.z > best.z) best = w;
    }
    return best?.id ?? null;
  }, [windows]);

  const spotlightActions = useMemo<SpotlightAction[]>(() => {
    const netLabel = settings.networkMode === 'auto' ? '自动' : settings.networkMode === 'lan' ? '内网' : '外网';
    return [
      { id: 'new-app', label: '新建应用', sub: '向桌面与 Dock 添加一个应用', keywords: 'new app add create 新建 添加 应用', icon: <Plus size={15} />, run: () => openEditor(null) },
      { id: 'settings', label: '打开系统设置', sub: '外观、壁纸、Dock 与应用管理', keywords: 'settings preference 设置 偏好', icon: <SettingsIcon size={15} />, run: () => openSettings() },
      { id: 'launchpad', label: '打开启动台', sub: '全屏查看所有应用', keywords: 'launchpad 启动台 所有应用', icon: <Grid3X3 size={15} />, run: () => setLaunchpad(true) },
      { id: 'theme', label: '切换浅色 / 深色外观', sub: `当前：${settings.theme === 'auto' ? '跟随系统' : settings.theme === 'light' ? '浅色' : '深色'}`, keywords: 'theme dark light 主题 深色 浅色 外观', icon: <Moon size={15} />, run: toggleTheme },
      { id: 'wallpaper', label: '更换壁纸', sub: '切换到下一张壁纸', keywords: 'wallpaper 壁纸 背景 换', icon: <ImageIcon size={15} />, run: cycleWallpaper },
      { id: 'network', label: '切换网络位置', sub: `当前：${netLabel}（生效：${net === 'lan' ? '内网地址' : '外网地址'}）`, keywords: 'network lan wan 内网 外网 网络 地址', icon: <Globe size={15} />, run: cycleNetwork },
      { id: 'monitor', label: '打开活动监视器', sub: '实时查看服务器 CPU、内存与网络', keywords: 'monitor activity 活动监视器 系统 监控 资源', icon: <Activity size={15} />, run: openMonitor },
      { id: 'about', label: '关于本机', sub: '版本与主机信息', keywords: 'about 关于 版本 信息', icon: <Info size={15} />, run: openAbout },
      { id: 'lock', label: '锁定屏幕', sub: '离开时保护桌面', keywords: 'lock 锁屏 锁定', icon: <LockKeyhole size={15} />, run: lockScreen },
      { id: 'logout', label: '退出登录', sub: '结束当前会话', keywords: 'logout 退出 注销', icon: <LogOut size={15} />, run: () => void logout() },
    ];
  }, [settings.networkMode, settings.theme, net, openEditor, openSettings, toggleTheme, cycleWallpaper, cycleNetwork, openMonitor, openAbout, lockScreen, logout]);

  // ---------- Dock / 桌面分组操作 ----------
  /** 点击 Dock 中的窗口项：浮窗显示 ↔ 缩小到底部（最小化）切换 */
  const toggleWindowFromDock = useCallback((id: string) => {
    setWindows((prev) => {
      const w = prev.find((x) => x.id === id);
      if (!w) return prev;
      if (w.minimized) {
        const z = ++zRef.current;
        return prev.map((x) => (x.id === id ? { ...x, minimized: false, z } : x));
      }
      return prev.map((x) => (x.id === id ? { ...x, minimized: true } : x));
    });
  }, []);

  /** 将应用移动到指定分组（null = 未分组） */
  const moveAppToGroup = useCallback(
    async (id: number, groupId: number | null) => {
      const a = await quickUpdateApp(id, { groupId });
      if (a) {
        const g = groupId === null ? null : groups.find((x) => x.id === groupId);
        showToast('success', groupId === null ? '已移到「未分组」' : `已移到「${g?.name ?? '分组'}」`, a.name);
      }
    },
    [quickUpdateApp, groups, showToast],
  );

  /** 右侧分组列表内拖动排序：把本组新顺序写回全局顺序并持久化 */
  const reorderDesktopApps = useCallback(
    (ordered: AppItem[]) => {
      setApps((prev) => {
        const ids = new Set(ordered.map((a) => a.id));
        let k = 0;
        const next = prev.map((a) => (ids.has(a.id) ? ordered[k++] : a));
        void dataApi
          .reorderApps(next.map((a) => a.id))
          .then((res) => setApps(res.apps))
          .catch((err) => {
            setApps(prev);
            showToast('error', '调整图标顺序失败', err instanceof ApiError ? err.message : '请稍后重试');
          });
        return next;
      });
    },
    [showToast],
  );

  // ---------- 右键菜单项 ----------
  function buildCtxItems(menu: NonNullable<ContextMenuState>): MenuItemDef[] {
    if (menu.type === 'desktop') {
      const prefix: MenuItemDef[] = [];
      if (menu.groupId !== undefined) {
        const g = menu.groupId === null ? null : groups.find((x) => x.id === menu.groupId);
        prefix.push({ type: 'item', label: `在「${g?.name ?? '未分组'}」中新建应用…`, icon: <Plus size={14} />, onClick: () => openEditor(null, menu.groupId) });
        prefix.push({ type: 'separator' });
      }
      return [
        ...prefix,
        { type: 'item', label: '新建应用…', icon: <Plus size={14} />, key: '⌘N', onClick: () => openEditor(null) },
        { type: 'item', label: '打开启动台', icon: <Grid3X3 size={14} />, key: 'F4', onClick: () => setLaunchpad(true) },
        { type: 'item', label: '打开系统设置…', icon: <SettingsIcon size={14} />, onClick: () => openSettings('appearance') },
        { type: 'separator' },
        { type: 'item', label: '更换壁纸', icon: <ImageIcon size={14} />, onClick: cycleWallpaper },
        { type: 'item', label: settings.showWidgets ? '隐藏桌面小组件' : '显示桌面小组件', icon: <MonitorSmartphone size={14} />, onClick: () => patchSettings({ showWidgets: !settings.showWidgets }) },
        { type: 'item', label: settings.desktopIcons ? '隐藏桌面图标' : '显示桌面图标', icon: <LayoutGrid size={14} />, onClick: () => patchSettings({ desktopIcons: !settings.desktopIcons }) },
        { type: 'separator' },
        { type: 'item', label: '关闭所有窗口', disabled: windows.length === 0, onClick: closeAllWindows },
        { type: 'item', label: '锁定屏幕', icon: <LockKeyhole size={14} />, onClick: lockScreen },
      ];
    }
    if (menu.type === 'win') {
      const w = windows.find((x) => x.id === menu.winId);
      if (!w) return [];
      const list: MenuItemDef[] = [
        { type: 'item', label: w.minimized ? '还原浮窗' : '最小化到 Dock', onClick: () => toggleWindowFromDock(w.id) },
      ];
      if (w.kind === 'iframe' && w.url) {
        list.push({ type: 'item', label: '在新标签页打开', icon: <ExternalLink size={14} />, onClick: () => window.open(w.url, '_blank', 'noopener,noreferrer') });
      }
      list.push({ type: 'separator' });
      list.push({ type: 'item', label: '关闭窗口', danger: true, icon: <Trash2 size={14} />, onClick: () => closeWindow(w.id) });
      return list;
    }
    const app = apps.find((a) => a.id === menu.appId);
    if (!app) return [];
    const resolved = resolveAppUrl(app, net);
    const items: MenuItemDef[] = [
      { type: 'item', label: '打开', onClick: () => openApp(app) },
      { type: 'item', label: '在新标签页打开', icon: <ExternalLink size={14} />, onClick: () => window.open(resolved, '_blank', 'noopener,noreferrer') },
      { type: 'item', label: '编辑应用…', icon: <Pencil size={14} />, onClick: () => openEditor(app) },
      { type: 'separator' },
    ];
    // 移动到其他分组
    const gIdx = groups.findIndex((g) => g.id === app.groupId);
    if (gIdx >= 0) {
      if (gIdx > 0) items.push({ type: 'item', label: `移到上一组：${groups[gIdx - 1].name}`, onClick: () => void moveAppToGroup(app.id, groups[gIdx - 1].id) });
      if (gIdx < groups.length - 1) items.push({ type: 'item', label: `移到下一组：${groups[gIdx + 1].name}`, onClick: () => void moveAppToGroup(app.id, groups[gIdx + 1].id) });
    } else if (groups.length > 0) {
      items.push({ type: 'item', label: `移入分组：${groups[0].name}`, onClick: () => void moveAppToGroup(app.id, groups[0].id) });
    }
    if (app.groupId !== null) items.push({ type: 'item', label: '移到未分组', onClick: () => void moveAppToGroup(app.id, null) });
    items.push({
      type: 'item',
      label: '从桌面隐藏',
      onClick: () => {
        void quickUpdateApp(app.id, { showOnDesktop: false }).then((a) => a && showToast('info', '已从桌面隐藏', a.name));
      },
    });
    items.push({ type: 'separator' });
    items.push({
      type: 'item',
      label: '删除应用',
      danger: true,
      icon: <Trash2 size={14} />,
      onClick: () => {
        if (window.confirm(`确定要删除应用「${app.name}」吗？此操作不可撤销。`)) void deleteApp(app.id);
      },
    });
    return items;
  }

  // ---------- 渲染 ----------
  if (phase === 'boot') return <BootScreen />;
  if (phase === 'setup' || phase === 'login' || phase === 'locked') {
    return (
      <AuthScreen
        mode={phase}
        wallpaperRef={settings.wallpaper || 'builtin:sequoia'}
        user={user}
        onAuthenticated={handleAuthenticated}
        onSwitchAccount={() => void logout()}
      />
    );
  }
  if (!user) return <BootScreen />;

  const dockHidden = settings.dockAutoHide && !dockRevealed;

  function renderWindowBody(w: WinState): { body: ReactNode; actions?: ReactNode } {
    if (w.kind === 'iframe') {
      return {
        body: <IframeView url={w.url || 'about:blank'} title={w.title} />,
        actions: (
          <button className="icon-btn" title="在浏览器新标签页打开" onClick={() => window.open(w.url, '_blank', 'noopener,noreferrer')}>
            <ExternalLink size={14} />
          </button>
        ),
      };
    }
    if (w.kind === 'settings') {
      return {
        body: (
          <SettingsView
            user={user!}
            groups={groups}
            apps={apps}
            settings={settings}
            wallpapers={wallpapers}
            system={system}
            initialTab={settingsReq.tab}
            requestId={settingsReq.n}
            onPatchSettings={patchSettings}
            onUploadWallpaper={(f) => void uploadWallpaper(f)}
            onDeleteWallpaper={(id) => void deleteWallpaper(id)}
            onOpenEditor={openEditor}
            onDeleteApp={deleteApp}
            onSetApps={setApps}
            onSetGroups={setGroups}
            onSetWallpapers={setWallpapers}
            onSetUser={setUser}
            onLogout={() => void logout()}
            showToast={showToast}
          />
        ),
      };
    }
    if (w.kind === 'editor') {
      return {
        body: (
          <AppEditor
            app={w.editorApp ?? null}
            defaultGroupId={w.editorGroupId}
            groups={groups}
            onGroupCreated={(g) => setGroups((prev) => [...prev, g])}
            onSaved={handleEditorSaved}
            onDeleted={handleEditorDeleted}
            onClose={() => closeWindow(w.id)}
          />
        ),
      };
    }
    if (w.kind === 'monitor') return { body: <MonitorView system={system} /> };
    return { body: <AboutView user={user!} system={system} /> };
  }

  return (
    <div className="screen" data-theme={resolvedTheme}>
      <WallpaperLayer wallpaperRef={settings.wallpaper} wallpapers={wallpapers} />

      <div
        className={cx('desktop', settings.reduceMotion && 'reduce-motion')}
        data-tone={tone}
        onContextMenu={onDesktopContextMenu}
        onMouseDown={onDesktopMouseDown}
        onMouseMove={onDesktopMouseMove}
      >
        <MenuBar
          user={user}
          net={net}
          networkMode={settings.networkMode}
          now={now}
          system={system}
          ccOpen={ccOpen}
          onToggleCC={() => {
            setCcOpen((v) => !v);
            setCtxMenu(null);
          }}
          onOpenSettings={(tab) => openSettings(tab)}
          onOpenAbout={openAbout}
          onOpenMonitor={openMonitor}
          onOpenLaunchpad={() => setLaunchpad(true)}
          onNewApp={() => openEditor(null)}
          onToggleTheme={toggleTheme}
          onLock={lockScreen}
          onLogout={() => void logout()}
          onSetNetworkMode={(m) => patchSettings({ networkMode: m })}
          onToggleFullscreen={() => {
            fsAttemptedRef.current = true;
            void toggleFullscreen();
          }}
        />

        {settings.desktopIcons ? (
          <DeskPages
            groups={groups}
            apps={apps}
            selectedId={selectedIcon}
            onSelect={setSelectedIcon}
            onOpen={openApp}
            onAppContextMenu={(e, id) => onAppContextMenu(e, id)}
            onGroupContextMenu={(e, gid) => {
              setSelectedIcon(null);
              setCcOpen(false);
              setCtxMenu({ type: 'desktop', x: e.clientX, y: e.clientY, groupId: gid });
            }}
            onAdd={(gid) => openEditor(null, gid)}
            onReorder={reorderDesktopApps}
            onSetGroups={setGroups}
            onSetApps={setApps}
            showToast={showToast}
          />
        ) : null}

        {!spotlight ? (
          <SpotlightEntry
            onOpen={() => {
              setSpotlight(true);
              setLaunchpad(false);
              setCcOpen(false);
              setCtxMenu(null);
            }}
          />
        ) : null}

        {settings.showWidgets ? <Widgets now={now} system={system} systemError={sysErr} weather={weather} weatherError={weatherErr} settings={settings} /> : null}

        <div className="window-layer">
          {windows.map((w) => {
            const { body, actions } = renderWindowBody(w);
            return (
              <Window
                key={w.id}
                win={w}
                active={w.id === topWinId}
                frameless={w.kind === 'iframe'}
                actions={actions}
                bottomReserve={dockReserve}
                onFocus={focusWindow}
                onClose={closeWindow}
                onMinimize={minimizeWindow}
                onToggleMaximize={toggleMaximizeWindow}
                onRectChange={updateWindowRect}
              >
                {body}
              </Window>
            );
          })}
        </div>
      </div>

      <Dock
        windows={windows}
        apps={apps}
        activeWinId={topWinId}
        dockSize={settings.dockSize}
        hidden={dockHidden}
        onWinClick={toggleWindowFromDock}
        onWinContextMenu={(e, winId) => {
          e.preventDefault();
          e.stopPropagation();
          setCcOpen(false);
          setCtxMenu({ type: 'win', x: e.clientX, y: e.clientY, winId });
        }}
        onOpenSpotlight={() => {
          setSpotlight(true);
          setCcOpen(false);
          setCtxMenu(null);
          setLaunchpad(false);
        }}
        onOpenLaunchpad={() => setLaunchpad(true)}
        onOpenSettings={() => openSettings()}
        onOpenMonitor={openMonitor}
        onNewApp={() => openEditor(null)}
        onDockEnter={() => {
          dockHoverRef.current = true;
          if (hideTimer.current) {
            window.clearTimeout(hideTimer.current);
            hideTimer.current = null;
          }
          setDockRevealed(true);
        }}
        onDockLeave={() => {
          dockHoverRef.current = false;
          scheduleDockHide();
        }}
      />

      {launchpad ? (
        <Launchpad
          apps={apps}
          groups={groups}
          onOpenApp={openApp}
          onNewApp={() => {
            setLaunchpad(false);
            openEditor(null);
          }}
          onClose={() => setLaunchpad(false)}
        />
      ) : null}

      {spotlight ? <Spotlight apps={apps} groups={groups} net={net} actions={spotlightActions} onOpenApp={openApp} onClose={() => setSpotlight(false)} /> : null}

      {ccOpen ? (
        <ControlCenter
          settings={settings}
          user={user}
          net={net}
          system={system}
          wallpapers={wallpapers}
          onPatch={patchSettings}
          onUpload={(f) => void uploadWallpaper(f)}
          onOpenSettings={(tab) => openSettings(tab)}
          onLock={lockScreen}
        />
      ) : null}

      {ctxMenu ? <ContextMenu x={ctxMenu.x} y={ctxMenu.y} items={buildCtxItems(ctxMenu)} onClose={() => setCtxMenu(null)} /> : null}

      <Toasts toasts={toasts} onClose={dismissToast} />

      {settings.customCss ? <style>{settings.customCss}</style> : null}
    </div>
  );
}
