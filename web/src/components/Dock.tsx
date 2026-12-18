import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Activity, Globe, Grid3X3, Info, Plus, Search, Settings as SettingsIcon } from 'lucide-react';
import type { AppItem, WinState } from '../types';
import { cx } from '../utils';
import AppIcon from './AppIcon';

interface Props {
  /** 当前打开的窗口（Dock 仅显示打开的页面，按打开顺序排列） */
  windows: WinState[];
  apps: AppItem[];
  activeWinId: string | null;
  dockSize: number;
  hidden: boolean;
  onWinClick: (winId: string) => void;
  onWinContextMenu: (e: React.MouseEvent, winId: string) => void;
  onOpenSpotlight: () => void;
  onOpenLaunchpad: () => void;
  onOpenSettings: () => void;
  onOpenMonitor: () => void;
  onNewApp: () => void;
  onDockEnter?: () => void;
  onDockLeave?: () => void;
}

const SYS_COUNT = 5; // 搜索 + 启动台 + 活动监视器 + 系统设置 + 添加应用
const GAP_DESKTOP = 6;
const GAP_MOBILE = 3;
const DOCK_PADDING_X = 20; // .dock 左右 padding 10 + 10
const WRAP_PADDING_X = 24; // .dock-wrap 左右 padding 12 + 12

function tile(color: string, node: ReactNode) {
  return (
    <div className="app-icon" style={{ '--c': color } as CSSProperties}>
      {node}
    </div>
  );
}

/** 根据窗口类型渲染 Dock 图标：应用 iframe 用应用图标；内置窗口用功能图标 */
function WinDockIcon({ win, apps, dockSize }: { win: WinState; apps: AppItem[]; dockSize: number }) {
  const glyph = Math.round(dockSize * 0.46);
  if (win.kind === 'iframe') {
    const app = apps.find((a) => a.id === win.appId);
    if (app) return <AppIcon name={app.name} iconType={app.iconType} icon={app.icon} color={app.color} />;
    return tile('#0a84ff', <Globe size={glyph} strokeWidth={1.9} />);
  }
  if (win.kind === 'settings') return tile('#8e8e93', <SettingsIcon size={glyph} strokeWidth={1.9} />);
  if (win.kind === 'editor') return tile('#0a84ff', <Plus size={glyph} strokeWidth={2.1} />);
  if (win.kind === 'monitor') return tile('#1c8c3a', <Activity size={glyph} strokeWidth={2} />);
  return tile('#5e5ce6', <Info size={glyph} strokeWidth={2} />);
}

/** 按视口宽度计算 Dock 实际可用的图标尺寸：窗口很多时自动缩小，保证全部完整显示、不裁切 */
function computeFitSize(dockSize: number, winCount: number): number {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const mobile = vw <= 560;
  const gap = mobile ? GAP_MOBILE : GAP_DESKTOP;
  const count = winCount + SYS_COUNT;
  const sepCount = winCount > 0 ? 1 : 0;
  // 无打开窗口时显示的「暂无打开的窗口」提示占位
  const idleWidth = winCount === 0 ? (mobile ? 86 : 120) : 0;
  const gaps = Math.max(0, count + sepCount - 1) * gap;
  const fixed = sepCount * 7 + idleWidth + DOCK_PADDING_X + 4;
  const avail = vw - WRAP_PADDING_X - 8;
  const maxSize = Math.floor((avail - fixed - gaps) / count);
  const cap = mobile ? Math.min(dockSize, 44) : dockSize;
  return Math.max(30, Math.min(cap, maxSize));
}

/**
 * Dock：
 * - 左侧仅显示「当前打开的窗口（页面）」，点击在「最小化到底部」与「浮窗显示」之间切换
 * - 分隔线右侧固定：聚焦搜索 / 启动台 / 活动监视器 / 系统设置 / 添加应用
 * - 鼠标悬停按距离高斯放大；悬浮气泡显示窗口标题
 * - 放大用 requestAnimationFrame 节流 + 基准中心点计算，避免布局抖动与裁剪
 */
export default function Dock(props: Props) {
  const { windows, apps, activeWinId, dockSize, hidden } = props;
  const innerRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const centersRef = useRef<Map<string, number>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastClientXRef = useRef(0);
  const scalesRef = useRef<Record<string, number>>({});
  const [scales, setScales] = useState<Record<string, number>>({});
  const [tip, setTip] = useState<{ label: string; x: number } | null>(null);

  // 视口变化 / 窗口数量变化时自适应图标尺寸
  const [fitSize, setFitSize] = useState(() => computeFitSize(dockSize, windows.length));
  useEffect(() => {
    const update = () => setFitSize(computeFitSize(dockSize, windows.length));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [dockSize, windows.length]);

  /** 读取图标基准中心（水平缩放以 bottom center 为原点，中心 x 不受放大影响），缓存避免每次移动都触发布局读取 */
  const measure = useCallback(() => {
    const dockEl = dockRef.current;
    const dockLeft = dockEl ? dockEl.getBoundingClientRect().left + dockEl.clientLeft : 0;
    const map = new Map<string, number>();
    innerRef.current?.querySelectorAll<HTMLElement>('[data-dock-key]').forEach((el) => {
      const key = el.dataset.dockKey;
      if (!key) return;
      const r = el.getBoundingClientRect();
      map.set(key, r.left + r.width / 2 - dockLeft);
    });
    centersRef.current = map;
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, windows.length, fitSize, dockSize, activeWinId, apps]);

  const showTip = useCallback((label: string, key: string) => {
    const x = centersRef.current.get(key);
    if (x === undefined) return;
    setTip({ label, x });
  }, []);

  const applyScales = useCallback(
    (clientX: number) => {
      const dockLeft = dockRef.current ? dockRef.current.getBoundingClientRect().left + dockRef.current.clientLeft : 0;
      const px = clientX - dockLeft;
      const sigma = fitSize * 1.55;
      const next: Record<string, number> = {};
      centersRef.current.forEach((center, key) => {
        const d = px - center;
        const s = 1 + 0.52 * Math.exp(-(d * d) / (2 * sigma * sigma));
        next[key] = Math.round(s * 1000) / 1000;
      });
      // 避免浮点微小差异引发的无意义重渲染
      const prev = scalesRef.current;
      const keys = Object.keys(next);
      let changed = keys.length !== Object.keys(prev).length;
      if (!changed) {
        for (const k of keys) {
          if (Math.abs((prev[k] ?? 1) - next[k]) > 0.0005) {
            changed = true;
            break;
          }
        }
      }
      if (changed) {
        scalesRef.current = next;
        setScales(next);
      }
    },
    [fitSize],
  );

  const onMove = useCallback(
    (e: React.MouseEvent) => {
      lastClientXRef.current = e.clientX;
      if (centersRef.current.size === 0) measure();
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        applyScales(lastClientXRef.current);
      });
    },
    [applyScales, measure],
  );

  const reset = useCallback(() => {
    if (rafRef.current != null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    scalesRef.current = {};
    setScales({});
    setTip(null);
  }, []);

  useEffect(
    () => () => {
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const iconStyle = useMemo(
    () =>
      ({
        '--dock-size': `${fitSize}px`,
        // 气泡位于放大后图标最高点的上方
        '--dock-tip-offset': `${Math.round(fitSize * 0.707 + 12)}px`,
      }) as CSSProperties,
    [fitSize],
  );
  const itemStyle = (key: string): CSSProperties => {
    const s = scales[key] ?? 1;
    return {
      transform: `translate3d(0, ${(-(s - 1) * fitSize * 0.36).toFixed(2)}px, 0) scale(${s})`,
      zIndex: Math.round(s * 100),
    };
  };

  const glyphSize = Math.round(fitSize * 0.46);

  return (
    <div className="dock-wrap">
      <div
        ref={dockRef}
        className={cx('dock', hidden && 'dock-hidden')}
        onMouseMove={onMove}
        onMouseLeave={() => {
          reset();
          props.onDockLeave?.();
        }}
        onMouseEnter={props.onDockEnter}
        style={iconStyle}
        role="toolbar"
        aria-label="Dock"
      >
        {tip ? (
          <div className="dock-tip-float" style={{ left: tip.x }}>
            {tip.label}
          </div>
        ) : null}
        <div className="dock-inner">
          <div className="dock-scroll" ref={innerRef}>
            {windows.length === 0 ? <div className="dock-idle">暂无打开的窗口</div> : null}
            {windows.map((w) => {
              const key = `win-${w.id}`;
              return (
                <div
                  key={key}
                  data-dock-key={key}
                  data-dock-win={w.id}
                  className={cx('dock-item', 'win-item', activeWinId === w.id && 'is-active')}
                  style={itemStyle(key)}
                  onClick={() => props.onWinClick(w.id)}
                  onMouseEnter={() => showTip(w.title, key)}
                  onContextMenu={(e) => props.onWinContextMenu(e, w.id)}
                  role="button"
                  aria-label={`窗口：${w.title}`}
                  aria-pressed={!w.minimized}
                >
                  <WinDockIcon win={w} apps={apps} dockSize={fitSize} />
                  <i className={cx('run-dot', w.minimized && 'minimized')} />
                </div>
              );
            })}
            {windows.length > 0 ? <div className="dock-sep" /> : null}
            <div
              data-dock-key="sys-search"
              className="dock-item"
              style={itemStyle('sys-search')}
              onClick={props.onOpenSpotlight}
              onMouseEnter={() => showTip('聚焦搜索 (Ctrl/⌘ + K)', 'sys-search')}
              role="button"
              aria-label="聚焦搜索"
            >
              <div className="app-icon" style={{ '--c': '#5e5ce6' } as CSSProperties}>
                <Search size={Math.round(fitSize * 0.46)} strokeWidth={2.1} />
              </div>
            </div>
            <div
              data-dock-key="sys-launchpad"
              className="dock-item"
              style={itemStyle('sys-launchpad')}
              onClick={props.onOpenLaunchpad}
              onMouseEnter={() => showTip('启动台', 'sys-launchpad')}
              role="button"
              aria-label="启动台"
            >
              <div className="app-icon" style={{ '--c': '#636e7b' } as CSSProperties}>
                <Grid3X3 size={Math.round(fitSize * 0.44)} strokeWidth={1.8} />
              </div>
            </div>
            <div
              data-dock-key="sys-monitor"
              className="dock-item"
              style={itemStyle('sys-monitor')}
              onClick={props.onOpenMonitor}
              onMouseEnter={() => showTip('活动监视器', 'sys-monitor')}
              role="button"
              aria-label="活动监视器"
            >
              <div className="app-icon" style={{ '--c': '#1c8c3a' } as CSSProperties}>
                <Activity size={glyphSize} strokeWidth={2.1} />
              </div>
            </div>
            <div
              data-dock-key="sys-settings"
              className="dock-item"
              style={itemStyle('sys-settings')}
              onClick={props.onOpenSettings}
              onMouseEnter={() => showTip('系统设置', 'sys-settings')}
              role="button"
              aria-label="系统设置"
            >
              <div className="app-icon" style={{ '--c': '#8e8e93' } as CSSProperties}>
                <SettingsIcon size={glyphSize} strokeWidth={1.9} />
              </div>
            </div>
            <div
              data-dock-key="sys-add"
              className="dock-item"
              style={itemStyle('sys-add')}
              onClick={props.onNewApp}
              onMouseEnter={() => showTip('添加应用', 'sys-add')}
              role="button"
              aria-label="添加应用"
            >
              <div className="app-icon" style={{ '--c': '#0a84ff' } as CSSProperties}>
                <Plus size={Math.round(fitSize * 0.5)} strokeWidth={2.2} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
