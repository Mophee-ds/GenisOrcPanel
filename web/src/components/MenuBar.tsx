import { useEffect, useMemo, useRef, useState } from 'react';
import { Apple, Check, Cpu, Download, Globe, LockKeyhole, LogOut, Maximize, Monitor, Settings, SlidersHorizontal, Wifi } from 'lucide-react';
import type { Settings as SettingsT, SystemInfo, User } from '../types';
import { cx, formatClock, type EffectiveNetwork } from '../utils';
import { promptInstall, usePwaInstall } from '../lib/pwa';

interface Props {
  user: User;
  net: EffectiveNetwork;
  networkMode: SettingsT['networkMode'];
  now: Date;
  system: SystemInfo | null;
  ccOpen: boolean;
  onToggleCC: () => void;
  onOpenSettings: (tab?: string) => void;
  onOpenAbout: () => void;
  onOpenMonitor: () => void;
  onOpenLaunchpad: () => void;
  onNewApp: () => void;
  onToggleTheme: () => void;
  onToggleFullscreen: () => void;
  onLock: () => void;
  onLogout: () => void;
  onSetNetworkMode: (m: SettingsT['networkMode']) => void;
}

type MenuKey = 'apple' | 'app' | 'view' | 'net' | null;

export default function MenuBar(props: Props) {
  const { user, net, networkMode, now, system, ccOpen } = props;
  const [menu, setMenu] = useState<MenuKey>(null);
  const pwa = usePwaInstall();
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (leftRef.current?.contains(t) || rightRef.current?.contains(t)) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const clock = useMemo(() => formatClock(now), [now]);
  const toggle = (k: Exclude<MenuKey, null>) => setMenu((m) => (m === k ? null : k));
  const act = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };

  return (
    <header className="menubar" role="menubar">
      <div ref={leftRef} style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <button className={cx('mb-btn mb-logo', menu === 'apple' && 'open')} onClick={() => toggle('apple')} aria-label="系统菜单">
          <Apple size={16} strokeWidth={2.2} fill="currentColor" />
        </button>
        <button className={cx('mb-btn app-name', menu === 'app' && 'open')} onClick={() => toggle('app')}>
          桌面
        </button>
        <button className={cx('mb-btn mb-hide-sm', menu === 'view' && 'open')} onClick={() => toggle('view')}>
          显示
        </button>

        {menu === 'apple' ? (
          <div className="menu-drop apple" role="menu">
            <button className="menu-entry" onClick={act(props.onOpenAbout)}>
              <Monitor size={14} /> 关于本机
            </button>
            {pwa.canInstall ? (
              <button
                className="menu-entry"
                onClick={() => {
                  setMenu(null);
                  void promptInstall();
                }}
              >
                <Download size={14} /> 安装 GenisOrcPanel 应用…
              </button>
            ) : null}
            <div className="menu-sep" />
            <button className="menu-entry" onClick={act(() => props.onOpenSettings('general'))}>
              <Settings size={14} /> 系统设置…
            </button>
            <div className="menu-sep" />
            <button className="menu-entry" onClick={act(props.onLock)}>
              <LockKeyhole size={14} /> 锁定屏幕
              <span className="menu-key">⌃⌘Q</span>
            </button>
            <button className="menu-entry danger" onClick={act(props.onLogout)}>
              <LogOut size={14} /> 退出登录…
            </button>
          </div>
        ) : null}

        {menu === 'app' ? (
          <div className="menu-drop apple" role="menu" style={{ left: 40 }}>
            <button className="menu-entry" onClick={act(props.onNewApp)}>
              新建应用…
              <span className="menu-key">⌘N</span>
            </button>
            <button className="menu-entry" onClick={act(props.onOpenLaunchpad)}>
              打开启动台
              <span className="menu-key">F4</span>
            </button>
            <div className="menu-sep" />
            <button className="menu-entry" onClick={act(props.onOpenMonitor)}>
              活动监视器
            </button>
            <button className="menu-entry" onClick={act(() => props.onOpenSettings('apps'))}>
              管理应用…
            </button>
            <button className="menu-entry" onClick={act(() => props.onOpenSettings('appearance'))}>
              更换壁纸…
            </button>
          </div>
        ) : null}

        {menu === 'view' ? (
          <div className="menu-drop apple" role="menu" style={{ left: 86 }}>
            <div className="spot-section">外观</div>
            <button className="menu-entry" onClick={act(props.onToggleTheme)}>
              切换浅色 / 深色主题
              <span className="menu-key">⌘⇧L</span>
            </button>
            <div className="menu-sep" />
            <button className="menu-entry" onClick={act(props.onToggleFullscreen)}>
              <Maximize size={14} /> 切换全屏（无边框）
              <span className="menu-key">F11</span>
            </button>
            <div className="menu-sep" />
            <div className="spot-section">网络位置</div>
            {(
              [
                ['auto', '自动选择地址'],
                ['lan', '强制使用内网地址'],
                ['wan', '强制使用外网地址'],
              ] as const
            ).map(([m, label]) => (
              <button key={m} className="menu-entry" onClick={act(() => props.onSetNetworkMode(m))}>
                <span style={{ width: 14 }}>{networkMode === m ? <Check size={14} /> : null}</span>
                {label}
              </button>
            ))}
            <div className="menu-sep" />
            <button className="menu-entry" onClick={act(() => props.onOpenSettings('desktop'))}>
              桌面与 Dock 设置…
            </button>
          </div>
        ) : null}
      </div>

      <div className="mb-spacer" />

      <div ref={rightRef} className="mb-right">
        {system ? (
          <div className="mb-status mb-hide-sm" title={`CPU 使用率 ${system.cpu.usagePercent}%`}>
            <Cpu size={13} />
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round(system.cpu.usagePercent)}%</span>
          </div>
        ) : null}

        <button className="mb-status" onClick={() => toggle('net')} title="网络位置">
          <span className="net-dot" />
          {net === 'lan' ? <Wifi size={14} /> : <Globe size={14} />}
          <span>{net === 'lan' ? '内网' : '外网'}</span>
        </button>

        <button
          className={cx('mb-btn mb-logo', ccOpen && 'open')}
          data-cc-toggle="true"
          onClick={() => {
            setMenu(null);
            props.onToggleCC();
          }}
          aria-label="控制中心"
          title="控制中心"
        >
          <SlidersHorizontal size={15} />
        </button>
        <div className="mb-clock" title={now.toLocaleString('zh-CN')}>
          {clock.date} {clock.weekday} {clock.time}
        </div>

        {menu === 'net' ? (
          <div className="menu-drop" role="menu" style={{ right: 8, left: 'auto', top: 26, position: 'absolute' }}>
            <div className="spot-section">网络地址切换</div>
            {(
              [
                ['auto', '自动', '按当前访问地址自动判断'],
                ['lan', '内网', '优先使用「内网地址」'],
                ['wan', '外网', '始终使用主地址'],
              ] as const
            ).map(([m, label, desc]) => (
              <button key={m} className="menu-entry" style={{ alignItems: 'flex-start' }} onClick={act(() => props.onSetNetworkMode(m))}>
                <span style={{ width: 14, marginTop: 2 }}>{networkMode === m ? <Check size={14} /> : null}</span>
                <span>
                  <div style={{ fontWeight: 500 }}>{label}</div>
                  <div style={{ fontSize: 11, opacity: 0.62, fontWeight: 400 }}>{desc}</div>
                </span>
              </button>
            ))}
            <div className="menu-sep" />
            <div style={{ padding: '4px 10px 6px', fontSize: 11.5, color: 'var(--text-2)' }}>
              当前生效：{net === 'lan' ? '内网地址' : '外网地址'} · {user.name}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
