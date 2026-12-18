import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Code2,
  Cpu,
  Download,
  Globe,
  ImagePlus,
  Import,
  KeyRound,
  LayoutGrid,
  LogOut,
  MonitorSmartphone,
  Palette,
  Pencil,
  Plus,
  Trash2,
  User as UserIcon,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { ApiError, authApi, dataApi } from '../api';
import type { SunPanelApplyResult, SunPanelPreview } from '../api';
import type { AppItem, Group, Settings as SettingsT, SystemInfo, User, WallpaperRow } from '../types';
import {
  ACCENT_COLORS,
  BUILTIN_WALLPAPERS,
  cx,
  effectiveNetwork,
  formatBytes,
  formatSpeed,
  formatUptime,
  hostOf,
  isLanHost,
  resolveAppUrl,
  wallpaperLabel,
} from '../utils';
import AppIcon from './AppIcon';
import { WallpaperSwatch } from './WallpaperLayer';
import { promptInstall, usePwaInstall } from '../lib/pwa';

interface Props {
  user: User;
  groups: Group[];
  apps: AppItem[];
  settings: SettingsT;
  wallpapers: WallpaperRow[];
  system: SystemInfo | null;
  initialTab: string;
  requestId: number;
  onPatchSettings: (p: Partial<SettingsT>) => void;
  onUploadWallpaper: (file: File) => void;
  onDeleteWallpaper: (id: number) => void;
  onOpenEditor: (app: AppItem | null) => void;
  onDeleteApp: (id: number) => Promise<void>;
  onSetApps: (apps: AppItem[]) => void;
  onSetGroups: (groups: Group[]) => void;
  onSetWallpapers: (w: WallpaperRow[]) => void;
  onSetUser: (u: User) => void;
  onLogout: () => void;
  showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void;
}

const TABS: Array<{ id: string; label: string; icon: React.ReactNode; group: string; adminOnly?: boolean }> = [
  { id: 'appearance', label: '外观', icon: <Palette size={15} />, group: '个性化' },
  { id: 'desktop', label: '桌面与 Dock', icon: <MonitorSmartphone size={15} />, group: '个性化' },
  { id: 'network', label: '网络位置', icon: <Globe size={15} />, group: '个性化' },
  { id: 'apps', label: '应用管理', icon: <LayoutGrid size={15} />, group: '内容' },
  { id: 'migration', label: '数据迁移', icon: <Import size={15} />, group: '内容' },
  { id: 'account', label: '账户', icon: <UserIcon size={15} />, group: '账户' },
  { id: 'users', label: '用户管理', icon: <Users size={15} />, group: '账户', adminOnly: true },
  { id: 'general', label: '系统信息', icon: <Cpu size={15} />, group: '系统' },
  { id: 'pwa', label: '安装与离线', icon: <Download size={15} />, group: '系统' },
  { id: 'advanced', label: '高级', icon: <Code2 size={15} />, group: '系统' },
];

const GROUP_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff453a', '#bf5af2', '#64d2ff', '#ff375f', '#8e8e93'];

function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : '操作失败，请稍后重试';
}

export default function Settings(props: Props) {
  const { user, groups, apps, settings, wallpapers, system, showToast } = props;
  const [tab, setTab] = useState(props.initialTab || 'appearance');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (props.initialTab) setTab(props.initialTab);
    // 仅当外部发起新的标签跳转请求时同步
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.requestId]);

  const visibleTabs = useMemo(() => TABS.filter((t) => !t.adminOnly || user.role === 'admin'), [user.role]);
  const activeTab = visibleTabs.find((t) => t.id === tab) ?? visibleTabs[0];
  const groupNames = useMemo(() => {
    const arr: string[] = [];
    for (const t of visibleTabs) if (!arr.includes(t.group)) arr.push(t.group);
    return arr;
  }, [visibleTabs]);

  function onPickFile(file: File | undefined) {
    if (!file) return;
    props.onUploadWallpaper(file);
  }

  return (
    <div className="settings">
      <aside className="set-sidebar">
        <div className="set-user">
          <div className="set-avatar" style={{ background: user.avatarColor }}>
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="set-user-meta">
            <div className="set-user-name">{user.name}</div>
            <div className="set-user-role">{user.role === 'admin' ? '管理员' : '成员'}</div>
          </div>
        </div>
        {groupNames.map((g) => (
          <div key={g} style={{ display: 'contents' }}>
            <div className="set-nav-group">{g}</div>
            {visibleTabs
              .filter((t) => t.group === g)
              .map((t) => (
                <button key={t.id} className={cx('set-nav-item', activeTab.id === t.id && 'on')} onClick={() => setTab(t.id)}>
                  {t.icon}
                  {t.label}
                </button>
              ))}
          </div>
        ))}
      </aside>

      <main className="set-main">
        {activeTab.id === 'appearance' ? (
          <AppearancePage {...props} onPickFile={onPickFile} fileRef={fileRef} />
        ) : activeTab.id === 'desktop' ? (
          <DesktopPage settings={settings} onPatch={props.onPatchSettings} showToast={showToast} />
        ) : activeTab.id === 'network' ? (
          <NetworkPage settings={settings} apps={apps} onPatch={props.onPatchSettings} />
        ) : activeTab.id === 'apps' ? (
          <AppsPage groups={groups} apps={apps} onSetGroups={props.onSetGroups} onSetApps={props.onSetApps} onOpenEditor={props.onOpenEditor} onDeleteApp={props.onDeleteApp} showToast={showToast} />
        ) : activeTab.id === 'migration' ? (
          <MigrationPage onSetGroups={props.onSetGroups} onSetApps={props.onSetApps} showToast={showToast} />
        ) : activeTab.id === 'account' ? (
          <AccountPage user={user} onSetUser={props.onSetUser} onLogout={props.onLogout} showToast={showToast} />
        ) : activeTab.id === 'users' ? (
          <UsersPage self={user} showToast={showToast} />
        ) : activeTab.id === 'general' ? (
          <GeneralPage system={system} apps={apps} groups={groups} />
        ) : activeTab.id === 'pwa' ? (
          <PwaPage showToast={showToast} />
        ) : (
          <AdvancedPage settings={settings} onPatch={props.onPatchSettings} showToast={showToast} />
        )}
      </main>
    </div>
  );
}

/* ============================ 外观 ============================ */
function AppearancePage({
  settings,
  wallpapers,
  onPatchSettings,
  onDeleteWallpaper,
  onPickFile,
  fileRef,
}: Props & { onPickFile: (f: File | undefined) => void; fileRef: React.RefObject<HTMLInputElement> }) {
  const themeOptions: Array<{ v: SettingsT['theme']; label: string; desc: string }> = [
    { v: 'light', label: '浅色', desc: '' },
    { v: 'dark', label: '深色', desc: '' },
    { v: 'auto', label: '自动', desc: '跟随系统' },
  ];
  return (
    <div className="set-page">
      <h2 className="set-h2">外观</h2>
      <p className="set-desc">自定义桌面外观：深浅色模式、强调色与壁纸。所有更改即时生效并自动保存。</p>

      <div className="set-section-title" style={{ marginTop: 4 }}>
        外观模式
      </div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">深浅色模式</div>
            <div className="row-sub">「自动」会跟随操作系统的外观设置</div>
          </div>
          <div className="seg">
            {themeOptions.map((t) => (
              <button key={t.v} className={cx(settings.theme === t.v && 'on')} onClick={() => onPatchSettings({ theme: t.v })}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">强调色</div>
            <div className="row-sub">用于按钮、选中状态与高亮元素</div>
          </div>
          <div className="swatches" style={{ maxWidth: 300, justifyContent: 'flex-end' }}>
            {ACCENT_COLORS.map((c) => (
              <button key={c} className={cx('swatch', settings.accent === c && 'on')} style={{ background: c, color: c }} onClick={() => onPatchSettings({ accent: c })} aria-label={`强调色 ${c}`} />
            ))}
          </div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">减少动态效果</div>
            <div className="row-sub">关闭 Dock 放大与部分过渡动画</div>
          </div>
          <button className={cx('switch', settings.reduceMotion && 'on')} role="switch" aria-checked={settings.reduceMotion} onClick={() => onPatchSettings({ reduceMotion: !settings.reduceMotion })} />
        </div>
      </div>

      <div className="set-section-title">壁纸 · 当前：{wallpaperLabel(settings.wallpaper, wallpapers)}</div>
      <div className="card pad">
        <div className="wp-grid">
          {BUILTIN_WALLPAPERS.map((w) => {
            const ref = `builtin:${w.id}`;
            const on = settings.wallpaper === ref;
            return (
              <button key={w.id} className={cx('wp-thumb', on && 'on')} onClick={() => onPatchSettings({ wallpaper: ref })} title={w.name}>
                <WallpaperSwatch wallpaperRef={ref} wallpapers={wallpapers} />
                <span className="wp-name">{w.name}</span>
                {on ? (
                  <span className="wp-check">
                    <Check size={12} />
                  </span>
                ) : null}
              </button>
            );
          })}
          {wallpapers.map((w) => {
            const ref = `custom:${w.id}`;
            const on = settings.wallpaper === ref;
            return (
              <div key={`c-${w.id}`} style={{ position: 'relative' }}>
                <button className={cx('wp-thumb', on && 'on')} style={{ width: '100%' }} onClick={() => onPatchSettings({ wallpaper: ref })} title={w.name}>
                  <WallpaperSwatch wallpaperRef={ref} wallpapers={wallpapers} />
                  <span className="wp-name">{w.name}</span>
                  {on ? (
                    <span className="wp-check">
                      <Check size={12} />
                    </span>
                  ) : null}
                </button>
                <button type="button" className="wp-del" title="删除壁纸" onClick={() => onDeleteWallpaper(w.id)}>
                  <Trash2 size={11} />
                </button>
              </div>
            );
          })}
          <button type="button" className="wp-upload" onClick={() => fileRef.current?.click()} title="支持 PNG / JPG / WebP / GIF，大小不超过 8MB">
            <ImagePlus size={20} />
            上传壁纸
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={(e) => {
            onPickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <p className="set-desc" style={{ marginTop: 8 }}>
        自定义壁纸保存在服务器数据目录中；菜单栏与 Dock 会根据壁纸明暗自动调整配色。
      </p>
    </div>
  );
}

/* ============================ 桌面与 Dock ============================ */
function DesktopPage({ settings, onPatch, showToast }: { settings: SettingsT; onPatch: (p: Partial<SettingsT>) => void; showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void }) {
  const [cityInput, setCityInput] = useState(settings.weatherCity);
  useEffect(() => {
    setCityInput(settings.weatherCity);
  }, [settings.weatherCity]);
  const cityDirty = cityInput.trim() !== settings.weatherCity;
  function saveCity() {
    const next = cityInput.trim();
    onPatch({ weatherCity: next });
    setCityInput(next);
    showToast('success', next ? '天气城市已更新' : '已切换为自动定位', next ? `时钟方块将显示「${next}」的天气` : '按服务器出口 IP 与浏览器时区自动定位');
  }
  return (
    <div className="set-page">
      <h2 className="set-h2">桌面与 Dock</h2>
      <p className="set-desc">调整全屏行为、Dock 尺寸、自动隐藏、桌面图标与小组件的显示。</p>

      <div className="set-section-title" style={{ marginTop: 4 }}>
        全屏与显示
      </div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">全屏无边框模式</div>
            <div className="row-sub">默认关闭，打开页面保持浏览器常规窗口；开启后打开页面自动进入浏览器全屏（无地址栏与边框）；随时可按 F11 切换、ESC 退出</div>
          </div>
          <button className={cx('switch', settings.autoFullscreen && 'on')} role="switch" aria-checked={settings.autoFullscreen} onClick={() => onPatch({ autoFullscreen: !settings.autoFullscreen })} />
        </div>
      </div>

      <div className="set-section-title">Dock</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">图标大小</div>
            <div className="row-sub">鼠标悬停时 Dock 会按距离平滑放大图标</div>
          </div>
          <div className="row-value">
            <input className="slider" type="range" min={44} max={80} step={2} value={settings.dockSize} onChange={(e) => onPatch({ dockSize: Number(e.target.value) })} />
            <span className="row-num">{settings.dockSize}px</span>
          </div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">自动隐藏 Dock</div>
            <div className="row-sub">鼠标移到屏幕底部时滑出</div>
          </div>
          <button className={cx('switch', settings.dockAutoHide && 'on')} role="switch" aria-checked={settings.dockAutoHide} onClick={() => onPatch({ dockAutoHide: !settings.dockAutoHide })} />
        </div>
        <div className="row">
          <div>
            <div className="row-title">毛玻璃不透明度</div>
            <div className="row-sub">影响菜单栏、Dock 与浮层面板的背景通透程度</div>
          </div>
          <div className="row-value">
            <input className="slider" type="range" min={0.35} max={0.95} step={0.05} value={settings.glass} onChange={(e) => onPatch({ glass: Number(e.target.value) })} />
            <span className="row-num">{Math.round(settings.glass * 100)}%</span>
          </div>
        </div>
      </div>

      <div className="set-section-title">桌面</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">显示桌面图标</div>
            <div className="row-sub">在桌面显示应用图标，单击选中、双击打开</div>
          </div>
          <button className={cx('switch', settings.desktopIcons && 'on')} role="switch" aria-checked={settings.desktopIcons} onClick={() => onPatch({ desktopIcons: !settings.desktopIcons })} />
        </div>
        <div className="row">
          <div>
            <div className="row-title">显示桌面小组件</div>
            <div className="row-sub">总开关：关闭后隐藏右上角的所有小组件</div>
          </div>
          <button className={cx('switch', settings.showWidgets && 'on')} role="switch" aria-checked={settings.showWidgets} onClick={() => onPatch({ showWidgets: !settings.showWidgets })} />
        </div>
        <div className="row">
          <div>
            <div className="row-title" style={{ opacity: settings.showWidgets ? 1 : 0.5 }}>
              时钟小组件（含实时天气）
            </div>
            <div className="row-sub">大号时钟、日期、所在地实时天气与今日高低温（Open-Meteo，每 10 分钟刷新）</div>
          </div>
          <button className={cx('switch', settings.showClockWidget && settings.showWidgets && 'on')} disabled={!settings.showWidgets} role="switch" aria-checked={settings.showClockWidget && settings.showWidgets} onClick={() => onPatch({ showClockWidget: !settings.showClockWidget })} />
        </div>
        <div className="row">
          <div>
            <div className="row-title" style={{ opacity: settings.showClockWidget && settings.showWidgets ? 1 : 0.5 }}>
              天气城市
            </div>
            <div className="row-sub">留空 = 自动定位（服务器出口 IP + 浏览器时区；走代理时可能定位到海外，建议手动填写城市名，如「深圳」「北京」）</div>
          </div>
          <div className="row-value">
            <input
              className="input"
              style={{ width: 132 }}
              placeholder="自动定位"
              value={cityInput}
              maxLength={40}
              disabled={!settings.showClockWidget || !settings.showWidgets}
              onChange={(e) => setCityInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && cityDirty) saveCity();
              }}
              aria-label="天气城市"
            />
            <button className="btn sm primary" onClick={saveCity} disabled={!cityDirty || !settings.showClockWidget || !settings.showWidgets}>
              保存
            </button>
            {settings.weatherCity ? (
              <button className="btn sm" onClick={() => { setCityInput(''); onPatch({ weatherCity: '' }); showToast('info', '已切换为自动定位'); }} disabled={!settings.showClockWidget || !settings.showWidgets}>
                自动
              </button>
            ) : null}
          </div>
        </div>
        <div className="row">
          <div>
            <div className="row-title" style={{ opacity: settings.showWidgets ? 1 : 0.5 }}>
              系统状态小组件
            </div>
            <div className="row-sub">服务器（面板所在主机）的 CPU、内存、磁盘与实时网络速率</div>
          </div>
          <button className={cx('switch', settings.showSystemWidget && settings.showWidgets && 'on')} disabled={!settings.showWidgets} role="switch" aria-checked={settings.showSystemWidget && settings.showWidgets} onClick={() => onPatch({ showSystemWidget: !settings.showSystemWidget })} />
        </div>
        <div className="row">
          <div>
            <div className="row-title" style={{ opacity: settings.showWidgets ? 1 : 0.5 }}>
              本机状态小组件
            </div>
            <div className="row-sub">浏览器所在电脑的操作系统、浏览器、线程数、FPS、页面内存、网络与电池（位于服务器状态下方）</div>
          </div>
          <button className={cx('switch', settings.showLocalWidget && settings.showWidgets && 'on')} disabled={!settings.showWidgets} role="switch" aria-checked={settings.showLocalWidget && settings.showWidgets} onClick={() => onPatch({ showLocalWidget: !settings.showLocalWidget })} />
        </div>
      </div>

      <div className="set-section-title">快捷键</div>
      <div className="card">
        <div className="row">
          <div className="row-title">聚焦搜索</div>
          <div className="row-value">
            <kbd>Ctrl</kbd>
            <span className="muted">/</span>
            <kbd>⌘</kbd>
            <span className="muted">+</span>
            <kbd>K</kbd>
          </div>
        </div>
        <div className="row">
          <div className="row-title">启动台</div>
          <div className="row-value">
            <kbd>F4</kbd>
          </div>
        </div>
        <div className="row">
          <div className="row-title">切换全屏（无边框）</div>
          <div className="row-value">
            <kbd>F11</kbd>
          </div>
        </div>
        <div className="row">
          <div className="row-title">锁定屏幕</div>
          <div className="row-value">
            <kbd>⌘</kbd>
            <span className="muted">/</span>
            <kbd>Ctrl</kbd>
            <span className="muted">+</span>
            <kbd>Shift</kbd>
            <span className="muted">+</span>
            <kbd>L</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ 网络位置 ============================ */
function NetworkPage({ settings, apps, onPatch }: { settings: SettingsT; apps: AppItem[]; onPatch: (p: Partial<SettingsT>) => void }) {
  const detected = isLanHost() ? 'lan' : 'wan';
  const effective = effectiveNetwork(settings);
  return (
    <div className="set-page">
      <h2 className="set-h2">网络位置</h2>
      <p className="set-desc">GenisOrcPanel 会为每个应用保存「访问地址」与「内网地址」。切换网络位置即可一键在内外网地址之间切换。</p>

      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">当前网络位置</div>
            <div className="row-sub">按当前浏览器地址（{window.location.hostname}）自动判断</div>
          </div>
          <span className={cx('pill', detected === 'lan' && 'up')}>{detected === 'lan' ? '内网环境' : '外网环境'}</span>
        </div>
        <div className="row">
          <div>
            <div className="row-title">地址选择策略</div>
            <div className="row-sub">
              自动：{detected === 'lan' ? '内网环境，优先使用内网地址' : '外网环境，使用访问地址'}
              <br />
              当前生效：{effective === 'lan' ? '内网地址（无内网地址时回退访问地址）' : '访问地址'}
            </div>
          </div>
          <div className="seg">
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
      </div>

      <div className="set-section-title">内网判定规则</div>
      <div className="card pad">
        <div className="set-desc" style={{ marginBottom: 0 }}>
          访问地址为 <code className="mono">localhost</code>、<code className="mono">127.*</code>、<code className="mono">10.*</code>、<code className="mono">192.168.*</code>、
          <code className="mono">172.16-31.*</code>、<code className="mono">*.local</code> / <code className="mono">*.lan</code> 或不含点的主机名时判定为内网环境。
          例如在本机或局域网通过 <code className="mono">192.168.1.10:18083</code> 访问时自动使用内网地址；通过域名从外网访问时自动使用访问地址。
        </div>
      </div>

      <div className="set-section-title">地址解析预览（{effective === 'lan' ? '内网' : '外网'}）</div>
      <div className="card">
        {apps.length === 0 ? (
          <div className="empty">还没有应用，添加应用后可在此预览实际打开的地址</div>
        ) : (
          apps.slice(0, 12).map((a) => {
            const resolved = resolveAppUrl(a, effective);
            return (
              <div key={a.id} className="app-row">
                <AppIcon name={a.name} iconType={a.iconType} icon={a.icon} color={a.color} size={28} />
                <div className="app-row-main">
                  <div className="app-row-name">{a.name}</div>
                  <div className="app-row-url mono">{resolved}</div>
                </div>
                {effective === 'lan' && !a.lanUrl ? <span className="pill">未设内网地址</span> : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ============================ 应用管理 ============================ */
function AppsPage({
  groups,
  apps,
  onSetGroups,
  onSetApps,
  onOpenEditor,
  onDeleteApp,
  showToast,
}: {
  groups: Group[];
  apps: AppItem[];
  onSetGroups: (g: Group[]) => void;
  onSetApps: (a: AppItem[]) => void;
  onOpenEditor: (app: AppItem | null) => void;
  onDeleteApp: (id: number) => Promise<void>;
  showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'none' | number>('all');
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0]);
  const [busy, setBusy] = useState(false);
  const [editGroupId, setEditGroupId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [pendingDel, setPendingDel] = useState<{ kind: 'app' | 'group'; id: number } | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoConfirm, setLogoConfirm] = useState(false);
  const [logoProgress, setLogoProgress] = useState<{ done: number; total: number; ok: number; fail: number } | null>(null);

  /** 尚未使用内嵌网站 Logo 的应用（表情 / 首字母 / 直链 favicon.ico 等） */
  const logoEligible = useMemo(() => apps.filter((a) => !(a.iconType === 'url' && a.icon.startsWith('data:image/'))), [apps]);

  useEffect(() => {
    if (!logoConfirm) return undefined;
    const t = setTimeout(() => setLogoConfirm(false), 4000);
    return () => clearTimeout(t);
  }, [logoConfirm]);

  /** 批量根据访问地址抓取网站 Logo（并补全空描述），写入应用图标 */
  async function autoFetchLogos() {
    if (logoBusy) return;
    if (!logoConfirm) {
      if (!logoEligible.length) {
        showToast('info', '无需更新', '所有应用都已使用网站 Logo');
        return;
      }
      setLogoConfirm(true);
      return;
    }
    setLogoConfirm(false);
    const targets = apps.filter((a) => !(a.iconType === 'url' && a.icon.startsWith('data:image/')));
    if (!targets.length) return;
    setLogoBusy(true);
    setLogoProgress({ done: 0, total: targets.length, ok: 0, fail: 0 });
    let ok = 0;
    let fail = 0;
    let done = 0;
    const queue = [...targets];
    let latest = apps;
    const worker = async () => {
      while (queue.length) {
        const app = queue.shift();
        if (!app) break;
        try {
          const { site } = await dataApi.fetchSiteMeta(app.url);
          if (!site.icon) throw new Error('no icon');
          const patch: Partial<AppItem> = { iconType: 'url', icon: site.icon.dataUrl };
          if (!app.description && site.description) patch.description = site.description;
          const res = await dataApi.updateApp(app.id, patch);
          latest = latest.map((x) => (x.id === res.app.id ? res.app : x));
          onSetApps(latest);
          ok += 1;
        } catch {
          fail += 1;
        }
        done += 1;
        setLogoProgress({ done, total: targets.length, ok, fail });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, targets.length) }, () => worker()));
    setLogoBusy(false);
    setLogoProgress(null);
    if (ok > 0) showToast('success', '已自动获取网站 Logo', `成功更新 ${ok} 个应用${fail ? `，${fail} 个未获取到图标（可手动设置）` : ''}`);
    else showToast('error', '未能获取网站 Logo', `${fail} 个应用均未找到可用图标，可在编辑器中手动设置`);
  }

  const filtered = useMemo(() => {
    if (filter === 'all') return apps;
    if (filter === 'none') return apps.filter((a) => a.groupId === null);
    return apps.filter((a) => a.groupId === filter);
  }, [apps, filter]);

  useEffect(() => {
    if (!pendingDel) return;
    const t = setTimeout(() => setPendingDel(null), 3500);
    return () => clearTimeout(t);
  }, [pendingDel]);

  async function createGroup() {
    const n = newGroupName.trim();
    if (!n || busy) return;
    setBusy(true);
    try {
      const { group } = await dataApi.createGroup({ name: n, color: newGroupColor });
      onSetGroups([...groups, group]);
      setNewGroupName('');
      setNewGroupOpen(false);
      showToast('success', '分组已创建', n);
    } catch (e) {
      showToast('error', '创建分组失败', errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup(id: number) {
    const n = editName.trim();
    if (!n) return;
    try {
      const { group } = await dataApi.updateGroup(id, { name: n });
      onSetGroups(groups.map((g) => (g.id === id ? group : g)));
      setEditGroupId(null);
    } catch (e) {
      showToast('error', '保存分组失败', errMsg(e));
    }
  }

  async function recolorGroup(id: number, color: string) {
    try {
      const { group } = await dataApi.updateGroup(id, { color });
      onSetGroups(groups.map((g) => (g.id === id ? group : g)));
    } catch (e) {
      showToast('error', '修改分组颜色失败', errMsg(e));
    }
  }

  async function moveGroup(id: number, dir: -1 | 1) {
    const idx = groups.findIndex((g) => g.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[idx], next[target]] = [next[target], next[idx]];
    onSetGroups(next);
    try {
      const res = await dataApi.reorderGroups(next.map((g) => g.id));
      onSetGroups(res.groups);
    } catch (e) {
      onSetGroups(groups);
      showToast('error', '调整分组顺序失败', errMsg(e));
    }
  }

  async function removeGroup(id: number) {
    try {
      await dataApi.deleteGroup(id);
      onSetGroups(groups.filter((g) => g.id !== id));
      onSetApps(apps.map((a) => (a.groupId === id ? { ...a, groupId: null } : a)));
      if (filter === id) setFilter('all');
      showToast('success', '分组已删除', '分组内的应用已移至「未分组」');
    } catch (e) {
      showToast('error', '删除分组失败', errMsg(e));
    }
  }

  async function moveApp(id: number, dir: -1 | 1) {
    // 在当前筛选结果内交换相邻项，再按「筛选集合占据原槽位」的方式回写全局顺序
    const list = filtered;
    const idx = list.findIndex((a) => a.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    const nextFiltered = [...list];
    [nextFiltered[idx], nextFiltered[target]] = [nextFiltered[target], nextFiltered[idx]];
    const ids = new Set(nextFiltered.map((a) => a.id));
    let k = 0;
    const next = apps.map((a) => (ids.has(a.id) ? nextFiltered[k++] : a));
    onSetApps(next);
    try {
      const res = await dataApi.reorderApps(next.map((a) => a.id));
      onSetApps(res.apps);
    } catch (e) {
      onSetApps(apps);
      showToast('error', '调整应用顺序失败', errMsg(e));
    }
  }

  async function handleDeleteApp(id: number) {
    if (pendingDel?.kind !== 'app' || pendingDel.id !== id) {
      setPendingDel({ kind: 'app', id });
      return;
    }
    setPendingDel(null);
    await onDeleteApp(id);
  }

  return (
    <div className="set-page" style={{ maxWidth: 680 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 className="set-h2">应用管理</h2>
          <p className="set-desc">管理桌面与 Dock 上的应用：分组、排序、编辑与删除。</p>
        </div>
        <div className="inline" style={{ gap: 8, flexShrink: 0 }}>
          <button
            className={cx('btn', logoConfirm && 'primary')}
            onClick={() => void autoFetchLogos()}
            disabled={logoBusy}
            title="根据每个应用的访问地址自动抓取网站 Logo（覆盖表情 / 首字母图标，可随时在编辑器中改回）"
          >
            {logoBusy ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Wand2 size={14} />}
            {logoBusy
              ? `获取中 ${logoProgress?.done ?? 0}/${logoProgress?.total ?? 0}`
              : logoConfirm
                ? `确认更新 ${logoEligible.length} 个`
                : '自动获取 Logo'}
          </button>
          <button className="btn primary" onClick={() => onOpenEditor(null)}>
            <Plus size={14} /> 添加应用
          </button>
        </div>
      </div>

      <div className="card">
        <div className="group-chips">
          <button className={cx('group-chip', filter === 'all' && 'on')} onClick={() => setFilter('all')}>
            全部 <span style={{ opacity: 0.65 }}>{apps.length}</span>
          </button>
          {groups.map((g) => (
            <button key={g.id} className={cx('group-chip', filter === g.id && 'on')} onClick={() => setFilter(g.id)}>
              <i style={{ ['--chip-c' as string]: g.color }} />
              {g.name}
              <span style={{ opacity: 0.65 }}>{apps.filter((a) => a.groupId === g.id).length}</span>
            </button>
          ))}
          {apps.some((a) => a.groupId === null) ? (
            <button className={cx('group-chip', filter === 'none' && 'on')} onClick={() => setFilter('none')}>
              未分组 <span style={{ opacity: 0.65 }}>{apps.filter((a) => a.groupId === null).length}</span>
            </button>
          ) : null}
          <button className="group-chip add" onClick={() => setNewGroupOpen((v) => !v)}>
            <Plus size={12} /> 新建分组
          </button>
        </div>

        {newGroupOpen ? (
          <div style={{ padding: '8px 14px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="inline">
              <input className="input" placeholder="分组名称" value={newGroupName} maxLength={40} onChange={(e) => setNewGroupName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createGroup()} />
              <button className="btn primary" onClick={createGroup} disabled={busy || !newGroupName.trim()}>
                创建
              </button>
              <button className="icon-btn" onClick={() => setNewGroupOpen(false)} aria-label="取消">
                <X size={14} />
              </button>
            </div>
            <div className="swatches sm">
              {GROUP_COLORS.map((c) => (
                <button key={c} className={cx('swatch', newGroupColor === c && 'on')} style={{ background: c, color: c }} onClick={() => setNewGroupColor(c)} aria-label={`分组颜色 ${c}`} />
              ))}
            </div>
          </div>
        ) : null}

        <div style={{ borderTop: '1px solid var(--separator)' }}>
          {filtered.length === 0 ? (
            <div className="empty">
              <LayoutGrid size={26} />
              <div>{filter === 'all' ? '还没有应用，点击右上角「添加应用」开始搭建你的桌面' : '这个分组下还没有应用'}</div>
            </div>
          ) : (
            filtered.map((app, i) => {
              const g = groups.find((x) => x.id === app.groupId);
              const confirming = pendingDel?.kind === 'app' && pendingDel.id === app.id;
              return (
                <div key={app.id} className="app-row">
                  <AppIcon name={app.name} iconType={app.iconType} icon={app.icon} color={app.color} size={34} />
                  <div className="app-row-main">
                    <div className="app-row-name">
                      {app.name}
                      {g ? (
                        <span className="pill" style={{ color: g.color }}>
                          {g.name}
                        </span>
                      ) : null}
                      {app.monitor ? <span className={cx('pill', app.status.state === 'up' ? 'up' : app.status.state === 'down' ? 'down' : '')}>{app.status.state === 'up' ? '在线' : app.status.state === 'down' ? '离线' : '未检测'}</span> : null}
                    </div>
                    <div className="app-row-url mono">{hostOf(app.url)}</div>
                  </div>
                  <div className="row-value" style={{ gap: 2 }}>
                    <button className="icon-btn" title="上移" disabled={i === 0} style={{ opacity: i === 0 ? 0.35 : 1 }} onClick={() => moveApp(app.id, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button className="icon-btn" title="下移" disabled={i === filtered.length - 1} style={{ opacity: i === filtered.length - 1 ? 0.35 : 1 }} onClick={() => moveApp(app.id, 1)}>
                      <ArrowDown size={14} />
                    </button>
                    <button className="icon-btn" title="编辑" onClick={() => onOpenEditor(app)}>
                      <Pencil size={14} />
                    </button>
                    <button className={cx('btn sm', confirming && 'danger')} style={confirming ? undefined : { borderColor: 'transparent', background: 'transparent', padding: '0 6px', color: 'var(--text-2)' }} onClick={() => handleDeleteApp(app.id)} title="删除">
                      {confirming ? '确认删除' : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="set-section-title">分组管理</div>
      <div className="card">
        {groups.length === 0 ? (
          <div className="empty">还没有分组</div>
        ) : (
          groups.map((g, i) => (
            <div key={g.id} className="user-row" style={{ flexWrap: 'wrap' }}>
              {editGroupId === g.id ? (
                <>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: g.color, flexShrink: 0 }} />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 120 }}
                    value={editName}
                    maxLength={40}
                    autoFocus
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveGroup(g.id);
                      if (e.key === 'Escape') setEditGroupId(null);
                    }}
                  />
                  <div className="swatches sm">
                    {GROUP_COLORS.map((c) => (
                      <button key={c} className={cx('swatch', g.color === c && 'on')} style={{ background: c, color: c }} onClick={() => recolorGroup(g.id, c)} aria-label={`颜色 ${c}`} />
                    ))}
                  </div>
                  <button className="icon-btn" onClick={() => saveGroup(g.id)} title="保存" aria-label="保存">
                    <Check size={15} />
                  </button>
                  <button className="icon-btn" onClick={() => setEditGroupId(null)} title="取消" aria-label="取消">
                    <X size={15} />
                  </button>
                </>
              ) : (
                <>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: g.color, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 100 }}>
                    <div className="row-title">{g.name}</div>
                    <div className="row-sub">{apps.filter((a) => a.groupId === g.id).length} 个应用</div>
                  </div>
                  <div className="row-value" style={{ gap: 2 }}>
                    <button className="icon-btn" title="上移" disabled={i === 0} style={{ opacity: i === 0 ? 0.35 : 1 }} onClick={() => moveGroup(g.id, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button className="icon-btn" title="下移" disabled={i === groups.length - 1} style={{ opacity: i === groups.length - 1 ? 0.35 : 1 }} onClick={() => moveGroup(g.id, 1)}>
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className="icon-btn"
                      title="重命名 / 修改颜色"
                      onClick={() => {
                        setEditGroupId(g.id);
                        setEditName(g.name);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    {pendingDel?.kind === 'group' && pendingDel.id === g.id ? (
                      <button className="btn sm danger" onClick={() => removeGroup(g.id)}>
                        确认删除
                      </button>
                    ) : (
                      <button className="icon-btn danger" title="删除分组" onClick={() => setPendingDel({ kind: 'group', id: g.id })}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
      <p className="set-desc" style={{ marginTop: 8 }}>
        删除分组不会删除其中的应用，它们会被移动到「未分组」。桌面左侧纵向排列所有分组，点击后右侧列表显示该分组应用，两侧均可拖动调整顺序；底部 Dock 仅显示当前打开的窗口。
      </p>
    </div>
  );
}

/* ============================ 账户 ============================ */
function AccountPage({ user, onSetUser, onLogout, showToast }: { user: User; onSetUser: (u: User) => void; onLogout: () => void; showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void }) {
  const [name, setName] = useState(user.name);
  const [color, setColor] = useState(user.avatarColor);
  const [savingProfile, setSavingProfile] = useState(false);
  const colorSavingRef = useRef(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  /** 头像颜色：点击色块即时保存并同步到全局用户态（无需再点「保存资料」） */
  async function applyColor(c: string) {
    if (c === color || colorSavingRef.current) return;
    const prev = user.avatarColor;
    colorSavingRef.current = true;
    setColor(c);
    onSetUser({ ...user, avatarColor: c });
    try {
      const res = await authApi.updateMe({ avatarColor: c });
      onSetUser(res.user);
      showToast('success', '头像颜色已更新');
    } catch (e) {
      setColor(prev);
      onSetUser({ ...user, avatarColor: prev });
      showToast('error', '头像颜色保存失败', errMsg(e));
    } finally {
      colorSavingRef.current = false;
    }
  }

  async function saveProfile() {
    if (!name.trim()) {
      showToast('error', '保存失败', '显示名称不能为空');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await authApi.updateMe({ name: name.trim(), avatarColor: color });
      onSetUser(res.user);
      showToast('success', '资料已更新');
    } catch (e) {
      showToast('error', '保存失败', errMsg(e));
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePw() {
    if (pwBusy) return;
    setPwMsg(null);
    if (!curPw) return setPwMsg({ ok: false, text: '请输入当前密码' });
    if (newPw.length < 8) return setPwMsg({ ok: false, text: '新密码至少 8 位' });
    if (!/[A-Za-z]/.test(newPw) || !/\d/.test(newPw)) return setPwMsg({ ok: false, text: '新密码需同时包含字母和数字' });
    if (newPw !== confirmPw) return setPwMsg({ ok: false, text: '两次输入的新密码不一致' });
    setPwBusy(true);
    try {
      await authApi.changePassword({ currentPassword: curPw, newPassword: newPw });
      setPwMsg({ ok: true, text: '密码已修改，所有设备需要重新登录…' });
      showToast('success', '密码已修改', '请使用新密码重新登录');
      setTimeout(() => onLogout(), 900);
    } catch (e) {
      setPwMsg({ ok: false, text: errMsg(e) });
      setPwBusy(false);
    }
  }

  return (
    <div className="set-page">
      <h2 className="set-h2">账户</h2>
      <p className="set-desc">管理你的个人资料与登录密码。</p>

      <div className="set-section-title" style={{ marginTop: 4 }}>
        个人资料
      </div>
      <div className="card">
        <div className="form-stack">
          <div className="inline" style={{ gap: 14 }}>
            <div className="set-avatar" style={{ background: color, width: 56, height: 56, fontSize: 22 }}>
              {(name || user.name || '?').slice(0, 1).toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div className="field">
                <label className="field-label" htmlFor="acc-name">
                  显示名称
                </label>
                <input id="acc-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              </div>
            </div>
          </div>
          <div className="field">
            <span className="field-label">头像颜色</span>
            <div className="swatches">
              {ACCENT_COLORS.map((c) => (
                <button key={c} className={cx('swatch', color === c && 'on')} style={{ background: c, color: c }} onClick={() => void applyColor(c)} aria-label={`头像颜色 ${c}`} />
              ))}
            </div>
          </div>
          <div className="form-grid2">
            <div className="field">
              <span className="field-label">登录邮箱</span>
              <input className="input" value={user.email} readOnly disabled />
            </div>
            <div className="field">
              <span className="field-label">角色</span>
              <input className="input" value={user.role === 'admin' ? '管理员' : '成员'} readOnly disabled />
            </div>
          </div>
          <div>
            <button className="btn primary" onClick={saveProfile} disabled={savingProfile}>
              {savingProfile ? '保存中…' : '保存资料'}
            </button>
          </div>
        </div>
      </div>

      <div className="set-section-title">修改密码</div>
      <div className="card">
        <div className="form-stack">
          <div className="field">
            <label className="field-label" htmlFor="pw-cur">
              当前密码
            </label>
            <input id="pw-cur" className="input" type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" />
          </div>
          <div className="form-grid2">
            <div className="field">
              <label className="field-label" htmlFor="pw-new">
                新密码
              </label>
              <input id="pw-new" className="input" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" placeholder="至少 8 位，含字母与数字" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="pw-confirm">
                确认新密码
              </label>
              <input id="pw-confirm" className="input" type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
            </div>
          </div>
          {pwMsg ? <div className={cx('form-msg', pwMsg.ok ? 'ok' : 'err')}>{pwMsg.text}</div> : null}
          <div>
            <button className="btn" onClick={changePw} disabled={pwBusy}>
              <KeyRound size={14} /> {pwBusy ? '修改中…' : '修改密码'}
            </button>
          </div>
        </div>
      </div>

      <div className="set-section-title">会话</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">退出登录</div>
            <div className="row-sub">清除此浏览器中的会话；你创建的应用与设置会保留</div>
          </div>
          <button className="btn" onClick={onLogout}>
            <LogOut size={14} /> 退出登录
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================ 用户管理（管理员） ============================ */
function UsersPage({ self, showToast }: { self: User; showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'member' as 'member' | 'admin' });
  const [busy, setBusy] = useState(false);
  const [pendingDel, setPendingDel] = useState<string | null>(null);

  async function load() {
    try {
      const res = await dataApi.listUsers();
      setUsers(res.users);
    } catch (e) {
      showToast('error', '加载用户失败', errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    if (busy) return;
    if (!form.name.trim()) return showToast('error', '请填写名称');
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return showToast('error', '邮箱格式不正确');
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return showToast('error', '密码至少 8 位且包含字母与数字');
    setBusy(true);
    try {
      await dataApi.createUser({ name: form.name.trim(), email: form.email.trim().toLowerCase(), password: form.password, role: form.role });
      setForm({ name: '', email: '', password: '', role: 'member' });
      showToast('success', '成员已创建', '该成员拥有独立的桌面、应用与设置');
      await load();
    } catch (e) {
      showToast('error', '创建失败', errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (pendingDel !== id) {
      setPendingDel(id);
      setTimeout(() => setPendingDel((cur) => (cur === id ? null : cur)), 3500);
      return;
    }
    setPendingDel(null);
    try {
      await dataApi.deleteUser(id);
      setUsers((u) => u.filter((x) => x.id !== id));
      showToast('success', '用户已删除');
    } catch (e) {
      showToast('error', '删除失败', errMsg(e));
    }
  }

  return (
    <div className="set-page">
      <h2 className="set-h2">用户管理</h2>
      <p className="set-desc">每个账号拥有完全隔离的桌面、应用、分组与设置。GenisOrcPanel 不开放公开注册，成员由管理员在此创建。</p>

      <div className="set-section-title" style={{ marginTop: 4 }}>
        现有账户（{users.length}）
      </div>
      <div className="card">
        {loading ? (
          <div className="empty">正在加载…</div>
        ) : (
          users.map((u) => (
            <div key={u.id} className="user-row">
              <div className="set-avatar" style={{ background: u.avatarColor, width: 32, height: 32, fontSize: 13 }}>
                {u.name.slice(0, 1).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="app-row-name">
                  {u.name}
                  {u.id === self.id ? <span className="pill">当前账户</span> : null}
                  <span className={cx('pill', u.role === 'admin' && 'up')}>{u.role === 'admin' ? '管理员' : '成员'}</span>
                </div>
                <div className="app-row-url">{u.email}</div>
              </div>
              {u.id !== self.id ? (
                pendingDel === u.id ? (
                  <button className="btn sm danger" onClick={() => remove(u.id)}>
                    确认删除
                  </button>
                ) : (
                  <button className="icon-btn danger" title="删除用户" onClick={() => remove(u.id)}>
                    <Trash2 size={15} />
                  </button>
                )
              ) : null}
            </div>
          ))
        )}
      </div>

      <div className="set-section-title">新建成员</div>
      <div className="card">
        <div className="form-stack">
          <div className="form-grid2">
            <div className="field">
              <label className="field-label" htmlFor="nu-name">
                显示名称
              </label>
              <input id="nu-name" className="input" value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：小松" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="nu-email">
                邮箱
              </label>
              <input id="nu-email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="member@example.com" autoComplete="off" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="nu-pw">
                初始密码
              </label>
              <input id="nu-pw" className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="至少 8 位，含字母与数字" autoComplete="new-password" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="nu-role">
                角色
              </label>
              <select id="nu-role" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as 'member' | 'admin' })}>
                <option value="member">成员</option>
                <option value="admin">管理员</option>
              </select>
            </div>
          </div>
          <div>
            <button className="btn primary" onClick={create} disabled={busy}>
              <Plus size={14} /> {busy ? '创建中…' : '创建成员'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ 系统信息 ============================ */
function GeneralPage({ system, apps, groups }: { system: SystemInfo | null; apps: AppItem[]; groups: Group[] }) {
  return (
    <div className="set-page">
      <h2 className="set-h2">系统信息</h2>
      <p className="set-desc">当前服务器的实时资源占用与运行信息（小组件与活动监视器使用同一数据源）。</p>

      <div className="card" style={{ marginTop: 4 }}>
        <div className="stat-grid">
          <div className="stat-cell">
            <b>{system ? `${system.cpu.usagePercent.toFixed(0)}%` : '—'}</b>
            <span>CPU 使用率</span>
          </div>
          <div className="stat-cell">
            <b>{system ? system.cpu.cores : '—'}</b>
            <span>CPU 核心</span>
          </div>
          <div className="stat-cell">
            <b>{system ? `${system.memory.percent.toFixed(0)}%` : '—'}</b>
            <span>内存占用</span>
          </div>
          <div className="stat-cell">
            <b>{system ? `${system.disk.percent.toFixed(0)}%` : '—'}</b>
            <span>磁盘占用</span>
          </div>
        </div>
      </div>

      <div className="set-section-title">运行状态</div>
      <div className="card">
        <div className="row">
          <div className="row-title">主机名</div>
          <div className="row-value mono">{system?.hostname ?? '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">内核版本</div>
          <div className="row-value mono">{system ? `${system.platform} ${system.kernel}` : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">已运行</div>
          <div className="row-value">{system ? formatUptime(system.uptimeSec) : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">系统负载</div>
          <div className="row-value mono">{system ? system.load.join('  ') : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">CPU 型号</div>
          <div className="row-value" style={{ maxWidth: 360, textAlign: 'right', fontSize: 12.5 }}>
            {system?.cpu.model ?? '—'}
          </div>
        </div>
        <div className="row">
          <div className="row-title">网络速率</div>
          <div className="row-value mono">{system ? `↓ ${formatSpeed(system.network.rxPerSec)}  ↑ ${formatSpeed(system.network.txPerSec)}` : '—'}</div>
        </div>
      </div>

      <div className="set-section-title">存储与进程</div>
      <div className="card">
        <div className="row">
          <div className="row-title">内存</div>
          <div className="row-value mono">{system ? `${formatBytes(system.memory.usedBytes)} / ${formatBytes(system.memory.totalBytes)}` : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">磁盘</div>
          <div className="row-value mono">{system ? `${formatBytes(system.disk.usedBytes)} / ${formatBytes(system.disk.totalBytes)}` : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">服务进程</div>
          <div className="row-value mono">{system ? `PID ${system.process.pid} · Node ${system.process.nodeVersion} · ${formatBytes(system.process.rssBytes)}` : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">内容统计</div>
          <div className="row-value">
            {groups.length} 个分组 · {apps.length} 个应用 · {apps.filter((a) => a.status.state === 'up').length} 个在线
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ PWA（安装与离线） ============================ */
function PwaPage({ showToast }: { showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void }) {
  const pwa = usePwaInstall();
  const [busy, setBusy] = useState(false);
  const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const swActive = swSupported && !!navigator.serviceWorker?.controller;

  async function install() {
    if (busy) return;
    setBusy(true);
    const outcome = await promptInstall();
    setBusy(false);
    if (outcome === 'accepted') {
      showToast('success', '已开始安装 GenisOrcPanel', '安装完成后可从桌面 / 开始菜单作为独立应用启动');
    } else if (outcome === 'dismissed') {
      showToast('info', '已取消安装');
    } else {
      showToast('info', '浏览器暂未提供安装提示', '请使用 Chrome / Edge 地址栏右侧的安装图标，或参考页面下方说明');
    }
  }

  const statusText = pwa.standalone
    ? '已作为独立应用运行'
    : pwa.canInstall
      ? '可安装到桌面 / 设备'
      : pwa.secure
        ? '等待浏览器提供安装入口'
        : '当前为 HTTP 访问，暂不支持安装（需 HTTPS 或 localhost）';

  return (
    <div className="set-page">
      <h2 className="set-h2">安装与离线（PWA）</h2>
      <p className="set-desc">GenisOrcPanel 支持安装为渐进式 Web 应用（PWA）：拥有独立窗口、桌面 / 主屏幕图标，并在离线时打开已缓存的应用外壳。</p>

      <div className="card pad" style={{ marginTop: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src="/icons/icon-192.png" alt="GenisOrcPanel" width={56} height={56} style={{ borderRadius: 14, boxShadow: '0 6px 18px rgba(0,0,0,.18)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 650, letterSpacing: '-0.01em' }}>GenisOrcPanel</div>
            <div className="row-sub" style={{ marginTop: 2 }}>{statusText}</div>
          </div>
          <button className="btn primary" onClick={() => void install()} disabled={busy || pwa.standalone || !pwa.canInstall}>
            <Download size={14} /> {pwa.standalone ? '已安装' : busy ? '正在安装…' : '安装应用'}
          </button>
        </div>
        {pwa.ios && !pwa.standalone ? (
          <div className="field-hint" style={{ marginTop: 12 }}>
            iOS / iPadOS：请在 Safari 中点击工具栏「分享」→「添加到主屏幕」，即可像原生应用一样全屏启动。
          </div>
        ) : null}
        {!pwa.secure ? (
          <div className="field-hint" style={{ marginTop: 12 }}>
            提示：Service Worker、离线缓存与安装提示需要<strong>安全上下文</strong>（<code>https://</code> 或 <code>localhost</code>）。当前通过 HTTP 访问，可改为通过反代 HTTPS 域名访问（例如 <code>https://panel.example.com</code>）。
          </div>
        ) : null}
        {pwa.secure && !pwa.canInstall && !pwa.standalone && !pwa.ios ? (
          <div className="field-hint" style={{ marginTop: 12 }}>
            若浏览器未自动弹出安装入口：可在 Chrome / Edge 地址栏右侧点击「安装」图标；已安装后此页面会显示「已作为独立应用运行」。
          </div>
        ) : null}
      </div>

      <div className="set-section-title">PWA 能力</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">独立窗口运行</div>
            <div className="row-sub">以 standalone 模式启动，没有浏览器地址栏与标签栏，体验接近桌面应用</div>
          </div>
          <div className="row-value">{pwa.standalone ? '运行中' : '未安装'}</div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">桌面 / 主屏幕图标</div>
            <div className="row-sub">192 / 512 图标与 maskable 图标，支持 Windows / macOS / Android / iOS 安装</div>
          </div>
          <div className="row-value">已内置</div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">Service Worker 离线外壳</div>
            <div className="row-sub">预缓存应用外壳与静态资源；离线可打开界面，接口与外部应用仍走网络</div>
          </div>
          <div className="row-value">{swActive ? '已启用' : swSupported ? (pwa.secure ? '注册中' : '不可用（需 HTTPS）') : '浏览器不支持'}</div>
        </div>
        <div className="row">
          <div>
            <div className="row-title">自动更新</div>
            <div className="row-sub">检测到新版本 Service Worker 后自动接管并刷新一次页面</div>
          </div>
          <div className="row-value">已启用</div>
        </div>
      </div>
    </div>
  );
}

/* ============================ 高级（自定义 CSS） ============================ */
function AdvancedPage({ settings, onPatch, showToast }: { settings: SettingsT; onPatch: (p: Partial<SettingsT>) => void; showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void }) {
  const [css, setCss] = useState(settings.customCss);
  useEffect(() => setCss(settings.customCss), [settings.customCss]);
  const dirty = css !== settings.customCss;
  return (
    <div className="set-page">
      <h2 className="set-h2">高级</h2>
      <p className="set-desc">面向进阶用户的自定义能力。自定义 CSS 仅对当前账号生效，可用于微调面板外观。</p>
      <div className="set-section-title" style={{ marginTop: 4 }}>
        自定义 CSS
      </div>
      <div className="card pad">
        <textarea
          className="input mono"
          rows={10}
          spellCheck={false}
          value={css}
          onChange={(e) => setCss(e.target.value)}
          placeholder={'/* 示例：隐藏桌面小组件 */\n.widgets { display: none; }\n\n/* 示例：加粗 Dock 边框 */\n.dock { border-width: 2px; }'}
          style={{ fontSize: 12.5, lineHeight: 1.55 }}
        />
        <div className="inline" style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <span className="field-hint" style={{ marginTop: 0 }}>
            保存后立即注入到页面，最多 20000 个字符。请勿粘贴来源不明的样式。
          </span>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button className="btn" onClick={() => setCss('')} disabled={!css}>
              清空
            </button>
            <button
              className="btn primary"
              disabled={!dirty}
              onClick={() => {
                onPatch({ customCss: css });
                showToast('success', '自定义 CSS 已保存');
              }}
            >
              保存
            </button>
          </div>
        </div>
      </div>

      <div className="set-section-title">安全说明</div>
      <div className="card pad">
        <div className="set-desc" style={{ marginBottom: 0 }}>
          · 自定义 CSS 只作用于你自己账户的界面，不会影响其他用户。
          <br />· 访问令牌仅保存在当前页面内存中，刷新页面后通过 HttpOnly Cookie 静默续期，不写入 localStorage。
          <br />· 所有接口均做权限与归属校验；登录接口带频率限制。
        </div>
      </div>
    </div>
  );
}

/* ============================ 数据迁移（SunPanel 分组与链接） ============================ */
function MigrationPage({
  onSetGroups,
  onSetApps,
  showToast,
}: {
  onSetGroups: (g: Group[]) => void;
  onSetApps: (a: AppItem[]) => void;
  showToast: (kind: 'info' | 'success' | 'error', title: string, msg?: string) => void;
}) {
  const [raw, setRaw] = useState<unknown>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<SunPanelPreview | null>(null);
  const [result, setResult] = useState<SunPanelApplyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<Record<number, boolean>>({ 0: true });
  const fileRef = useRef<HTMLInputElement>(null);

  async function pickFile(file?: File | null) {
    if (!file) return;
    setError('');
    setPreview(null);
    setResult(null);
    setFileName(file.name);
    setRaw(null);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      setRaw(parsed);
      setBusy(true);
      const pv = await dataApi.previewSunPanel(parsed);
      setPreview(pv);
      setExpanded({ 0: true });
    } catch (e) {
      setError(e instanceof SyntaxError ? '文件不是合法的 JSON' : errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function doImport() {
    if (!raw || !preview || busy) return;
    setBusy(true);
    try {
      const r = await dataApi.applySunPanel(raw);
      setResult(r);
      const boot = await dataApi.bootstrap();
      onSetGroups(boot.groups);
      onSetApps(boot.apps);
      showToast('success', '导入完成', `新建 ${r.createdGroups} 个分组、${r.createdApps} 条链接`);
      setPreview(await dataApi.previewSunPanel(raw));
    } catch (e) {
      showToast('error', '导入失败', errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const s = preview?.summary;
  const metrics: Array<{ label: string; value: number; hint?: string }> = s
    ? [
        { label: '分组', value: s.groupCount },
        { label: '链接', value: s.linkCount },
        { label: '新建分组', value: s.newGroupCount },
        { label: '可导入', value: s.importableCount },
        { label: '重复跳过', value: s.duplicateCount },
        { label: '无效跳过', value: s.skippedCount },
      ]
    : [];

  return (
    <div className="set-page">
      <h2 className="set-h2">数据迁移</h2>
      <p className="set-desc">从 SunPanel 导出的配置中，只导入分组与链接。</p>
      <div className="set-section-title" style={{ marginTop: 4 }}>
        SunPanel 配置迁移
      </div>
      <div className="card pad">
        <div className="set-desc" style={{ marginBottom: 10 }}>
          选择 SunPanel 导出的 <code>*.sun-panel.json</code> 配置文件，仅识别并导入其中的分组与链接（名称、地址、局域网地址、描述、分组归属与顺序）。
          <br />· 图标、背景色、卡片样式、打开方式、用户与设置等其它内容一律不导入，全部沿用本项目自身格式与默认值。
          <br />· 同名分组直接复用，已存在的相同地址自动跳过；只新增数据，不修改或删除现有内容。
          <br />· 导入后可到「应用管理」使用「自动获取 Logo」批量补齐网站图标。
        </div>
        <div className="inline">
          <input
            ref={fileRef}
            type="file"
            accept=".json,.sun-panel.json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
          <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Import size={14} /> 选择导出文件
          </button>
          {fileName ? <span className="row-sub">已选择：{fileName}</span> : null}
          {busy ? <span className="spinner" style={{ width: 14, height: 14 }} /> : null}
        </div>
        {error ? <div className="field-hint" style={{ color: '#ff453a', marginTop: 8 }}>{error}</div> : null}
      </div>

      {preview ? (
        <>
          <div className="set-section-title">预览 · {preview.source.appName} {preview.source.appVersion}（{preview.source.exportTime}）</div>
          <div className="card pad">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {metrics.map((m) => (
                <div
                  key={m.label}
                  style={{
                    flex: '1 1 88px',
                    minWidth: 88,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(127,127,127,0.1)',
                  }}
                >
                  <div className="row-sub">{m.label}</div>
                  <div style={{ fontSize: 18, fontWeight: 500, lineHeight: 1.4 }}>{m.value}</div>
                </div>
              ))}
            </div>
            <div className="inline" style={{ marginTop: 12, justifyContent: 'space-between' }}>
              <span className="field-hint" style={{ marginTop: 0 }}>
                确认后一次性写入，事务保证要么全部成功、要么全部回滚。
              </span>
              <button className="btn primary" onClick={() => void doImport()} disabled={busy || s?.importableCount === 0}>
                {busy ? '导入中…' : `确认导入 ${s?.importableCount ?? 0} 条链接`}
              </button>
            </div>
            {result ? (
              <div className="field-hint" style={{ marginTop: 8 }}>
                上次导入：新建 {result.createdGroups} 个分组、{result.createdApps} 条链接；重复与无效项已跳过。
              </div>
            ) : null}
          </div>

          <div className="set-section-title">分组与链接明细</div>
          <div className="card">
            {preview.groups.length === 0 ? (
              <div className="empty">配置中没有可识别的分组</div>
            ) : (
              preview.groups.map((g, i) => (
                <div key={`${g.name}-${i}`} className="user-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
                  <div className="inline" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="row-title">{g.name}</span>
                      <span className="row-sub" style={{ flexShrink: 0 }}>
                        {g.existing ? '已存在 · 复用' : g.reusePlanned ? '本次新建 · 复用' : '新建'} · {g.links.length} 条
                      </span>
                    </div>
                    <button className="btn sm" onClick={() => setExpanded((v) => ({ ...v, [i]: !v[i] }))}>
                      {expanded[i] ? '收起' : '展开'}
                    </button>
                  </div>
                  {expanded[i] ? (
                    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {g.links.length === 0 ? (
                        <div className="row-sub">（无有效链接）</div>
                      ) : (
                        g.links.map((l, j) => (
                          <div key={`${l.url}-${j}`} className="inline" style={{ gap: 8, padding: '3px 0' }}>
                            <span className="row-title" style={{ fontSize: 12.5, flex: '0 0 auto', maxWidth: '28%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {l.name}
                            </span>
                            <span className="row-sub" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.url}>
                              {l.url}
                            </span>
                            {l.description ? (
                              <span className="row-sub" style={{ flex: '0 0 auto', maxWidth: '22%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {l.description}
                              </span>
                            ) : null}
                            {l.duplicate ? <span className="row-sub" style={{ color: 'var(--accent)', flexShrink: 0 }}>重复跳过</span> : null}
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {preview.skipped.length > 0 ? (
            <>
              <div className="set-section-title">跳过项（{preview.skipped.length}）</div>
              <div className="card">
                {preview.skipped.map((k, i) => (
                  <div key={i} className="user-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row-title">{k.group ? `${k.group} / ` : ''}{k.name || '（空名称）'}</div>
                      <div className="row-sub">{k.reason}{k.url ? ` · ${k.url}` : ''}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : (
        <div className="set-section-title">使用说明</div>
      )}
      {!preview ? (
        <div className="card pad">
          <div className="set-desc" style={{ marginBottom: 0 }}>
            尚未选择文件。请先选择 SunPanel 导出的配置文件，系统会先给出完整预览，确认无误后才会写入。
          </div>
        </div>
      ) : null}
    </div>
  );
}
