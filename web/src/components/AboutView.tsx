import type { SystemInfo, User } from '../types';
import { APP_VERSION, formatUptime } from '../utils';

export default function AboutView({ user, system }: { user: User; system: SystemInfo | null }) {
  return (
    <div className="about">
      <div className="about-logo">
        <svg width="44" height="44" viewBox="0 0 64 64" fill="none" aria-hidden>
          <circle cx="32" cy="32" r="18" fill="rgba(255,255,255,.95)" />
          <circle cx="32" cy="32" r="9" fill="#5b6cf0" />
        </svg>
      </div>
      <h3>GenisOrcPanel · Mac Edition</h3>
      <div className="ver">版本 {APP_VERSION}（2026.12 更新）</div>
      <div style={{ fontSize: 12.5, color: 'var(--text-2)', maxWidth: 360, lineHeight: 1.55 }}>
        把 NAS 与自托管服务装进一块 macOS 风格的桌面：Dock、窗口、聚焦搜索、启动台与实时系统小组件。
      </div>

      <div className="card about-card">
        <div className="row">
          <div className="row-title">当前账户</div>
          <div className="row-value">
            {user.name} · {user.role === 'admin' ? '管理员' : '成员'}
          </div>
        </div>
        <div className="row">
          <div className="row-title">主机</div>
          <div className="row-value mono">{system?.hostname ?? '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">运行环境</div>
          <div className="row-value mono">{system ? `${system.platform} · ${system.kernel}` : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">已运行</div>
          <div className="row-value">{system ? formatUptime(system.uptimeSec) : '—'}</div>
        </div>
        <div className="row">
          <div className="row-title">技术栈</div>
          <div className="row-value" style={{ fontSize: 12 }}>
            React 18 · Vite 6 · Express 5 · Node SQLite
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 14 }}>
        灵感来自 Sun-Panel 与 macOS 桌面体验 · 自托管，无外部依赖
      </div>
    </div>
  );
}
