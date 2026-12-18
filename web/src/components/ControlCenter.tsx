import { useRef } from 'react';
import {
  Globe,
  ImagePlus,
  LockKeyhole,
  MonitorSmartphone,
  Moon,
  Palette,
  Settings as SettingsIcon,
  Sun,
  SunMoon,
  Wifi,
} from 'lucide-react';
import type { Settings, SystemInfo, User, WallpaperRow } from '../types';
import { ACCENT_COLORS, BUILTIN_WALLPAPERS, cx, type EffectiveNetwork } from '../utils';
import { WallpaperSwatch } from './WallpaperLayer';

interface Props {
  settings: Settings;
  user: User;
  net: EffectiveNetwork;
  system: SystemInfo | null;
  wallpapers: WallpaperRow[];
  onPatch: (p: Partial<Settings>) => void;
  onUpload: (file: File) => void;
  onOpenSettings: (tab?: string) => void;
  onLock: () => void;
}

const THEMES: Array<{ v: Settings['theme']; label: string; icon: React.ReactNode }> = [
  { v: 'light', label: '浅色', icon: <Sun size={13} /> },
  { v: 'dark', label: '深色', icon: <Moon size={13} /> },
  { v: 'auto', label: '自动', icon: <SunMoon size={13} /> },
];

export default function ControlCenter({ settings, net, system, wallpapers, onPatch, onUpload, onOpenSettings, onLock }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="cc" onContextMenu={(e) => e.preventDefault()}>
      <div className="cc-row">
        {/* 网络 */}
        <div className="cc-card">
          <div className="cc-head">
            <div className="cc-ic" style={{ background: net === 'lan' ? '#30d158' : '#0a84ff' }}>
              {net === 'lan' ? <Wifi size={15} /> : <Globe size={15} />}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="cc-title">网络地址</div>
              <div className="cc-sub">{net === 'lan' ? '内网环境' : '外网环境'}</div>
            </div>
          </div>
          <div className="seg sm">
            {(
              [
                ['auto', '自动'],
                ['lan', '内网'],
                ['wan', '外网'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} className={cx(settings.networkMode === v && 'on')} onClick={() => onPatch({ networkMode: v })}>
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* 外观 */}
        <div className="cc-card">
          <div className="cc-head">
            <div className="cc-ic" style={{ background: '#5e5ce6' }}>
              <Palette size={15} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="cc-title">外观</div>
              <div className="cc-sub">浅色 / 深色模式</div>
            </div>
          </div>
          <div className="seg sm">
            {THEMES.map((t) => (
              <button key={t.v} className={cx(settings.theme === t.v && 'on')} onClick={() => onPatch({ theme: t.v })}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 强调色 */}
      <div className="cc-card">
        <div className="cc-head">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="cc-title">强调色</div>
          </div>
          <div className="swatches sm">
            {ACCENT_COLORS.map((c) => (
              <button
                key={c}
                className={cx('swatch', settings.accent === c && 'on')}
                style={{ background: c, color: c }}
                onClick={() => onPatch({ accent: c })}
                aria-label={`强调色 ${c}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 壁纸 */}
      <div className="cc-card">
        <div className="cc-head">
          <div className="cc-ic" style={{ background: '#bf5af2' }}>
            <MonitorSmartphone size={15} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="cc-title">壁纸</div>
          </div>
          <button className="btn sm" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={13} /> 上传
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = '';
            }}
          />
        </div>
        <div className="cc-wp-strip">
          {BUILTIN_WALLPAPERS.map((w) => {
            const ref = `builtin:${w.id}`;
            return (
              <button key={w.id} className={cx('cc-wp', settings.wallpaper === ref && 'on')} title={w.name} onClick={() => onPatch({ wallpaper: ref })}>
                <WallpaperSwatch wallpaperRef={ref} wallpapers={wallpapers} />
              </button>
            );
          })}
          {wallpapers.map((w) => {
            const ref = `custom:${w.id}`;
            return (
              <button key={w.id} className={cx('cc-wp', settings.wallpaper === ref && 'on')} title={w.name} onClick={() => onPatch({ wallpaper: ref })}>
                <WallpaperSwatch wallpaperRef={ref} wallpapers={wallpapers} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Dock 与桌面 */}
      <div className="cc-card">
        <div className="cc-head">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="cc-title">Dock 与桌面</div>
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--text-2)' }}>{system ? system.hostname : ''}</span>
        </div>
        <div className="cc-line">
          <span>Dock 大小</span>
          <input
            className="slider"
            type="range"
            min={44}
            max={80}
            step={2}
            value={settings.dockSize}
            onChange={(e) => onPatch({ dockSize: Number(e.target.value) })}
          />
        </div>
        <div className="cc-line">
          <span>自动隐藏 Dock</span>
          <button className={cx('switch', settings.dockAutoHide && 'on')} role="switch" aria-checked={settings.dockAutoHide} onClick={() => onPatch({ dockAutoHide: !settings.dockAutoHide })} />
        </div>
        <div className="cc-line">
          <span>显示桌面图标</span>
          <button className={cx('switch', settings.desktopIcons && 'on')} role="switch" aria-checked={settings.desktopIcons} onClick={() => onPatch({ desktopIcons: !settings.desktopIcons })} />
        </div>
        <div className="cc-line">
          <span>显示桌面小组件</span>
          <button className={cx('switch', settings.showWidgets && 'on')} role="switch" aria-checked={settings.showWidgets} onClick={() => onPatch({ showWidgets: !settings.showWidgets })} />
        </div>
        <div className="cc-line">
          <span>本机状态小组件</span>
          <button className={cx('switch', settings.showLocalWidget && 'on')} role="switch" aria-checked={settings.showLocalWidget} onClick={() => onPatch({ showLocalWidget: !settings.showLocalWidget })} />
        </div>
        <div className="cc-line">
          <span>全屏无边框模式</span>
          <button className={cx('switch', settings.autoFullscreen && 'on')} role="switch" aria-checked={settings.autoFullscreen} onClick={() => onPatch({ autoFullscreen: !settings.autoFullscreen })} />
        </div>
      </div>

      <div className="cc-foot">
        <button className="btn" onClick={onLock}>
          <LockKeyhole size={13} /> 锁定屏幕
        </button>
        <button className="btn primary" onClick={() => onOpenSettings()}>
          <SettingsIcon size={13} /> 系统设置
        </button>
      </div>
    </div>
  );
}
