import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, SearchX, Search } from 'lucide-react';
import type { AppItem, Group } from '../types';
import AppIcon from './AppIcon';

interface Props {
  apps: AppItem[];
  groups: Group[];
  onOpenApp: (app: AppItem) => void;
  onNewApp: () => void;
  onClose: () => void;
}

export default function Launchpad({ apps, groups, onOpenApp, onNewApp, onClose }: Props) {
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const list = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return apps;
    return apps.filter((a) => {
      const g = groups.find((x) => x.id === a.groupId)?.name || '';
      return `${a.name} ${a.description} ${a.url} ${a.lanUrl} ${g}`.toLowerCase().includes(kw);
    });
  }, [apps, groups, q]);

  return (
    <div
      className="launchpad"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="lp-search">
        <Search size={14} style={{ opacity: 0.6 }} />
        <input ref={inputRef} placeholder="搜索应用" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div
        className="lp-scroll"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {list.length === 0 && q.trim() ? (
          <div className="lp-empty">
            <SearchX size={30} style={{ opacity: 0.5, marginBottom: 8 }} />
            <div>没有找到与「{q.trim()}」匹配的应用</div>
          </div>
        ) : (
          <div className="lp-grid">
            {list.map((app) => (
              <button key={app.id} className="lp-item" onClick={() => onOpenApp(app)} title={`${app.name} · ${app.openMode === 'iframe' ? '内嵌窗口' : app.openMode === 'new' ? '新标签页' : '当前页打开'}`}>
                <AppIcon name={app.name} iconType={app.iconType} icon={app.icon} color={app.color} size={74} status={app.monitor ? app.status.state : undefined} />
                <span className="lp-label">{app.name}</span>
              </button>
            ))}
            {!q.trim() ? (
              <button className="lp-item add" onClick={onNewApp}>
                <div className="lp-plus">
                  <Plus size={30} strokeWidth={1.8} />
                </div>
                <span className="lp-label">添加应用</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
      <div className="lp-hint">按 Esc 返回桌面 · 点击空白区域关闭</div>
    </div>
  );
}
