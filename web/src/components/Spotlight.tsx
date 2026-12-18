import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import type { AppItem, Group } from '../types';
import { cx, hostOf, resolveAppUrl, type EffectiveNetwork } from '../utils';
import AppIcon from './AppIcon';

export interface SpotlightAction {
  id: string;
  label: string;
  sub: string;
  keywords: string;
  icon: ReactNode;
  run: () => void;
}

interface Props {
  apps: AppItem[];
  groups: Group[];
  net: EffectiveNetwork;
  actions: SpotlightAction[];
  onOpenApp: (app: AppItem) => void;
  onClose: () => void;
}

type Row = { key: string; kind: 'app'; app: AppItem } | { key: string; kind: 'action'; action: SpotlightAction };

export default function Spotlight({ apps, groups, net, actions, onOpenApp, onClose }: Props) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const kw = q.trim().toLowerCase();

  const matchedApps = useMemo(() => {
    if (!kw) return apps.slice(0, 6);
    return apps
      .filter((a) => {
        const g = groups.find((x) => x.id === a.groupId)?.name || '';
        return `${a.name} ${a.description} ${a.url} ${a.lanUrl} ${g}`.toLowerCase().includes(kw);
      })
      .slice(0, 6);
  }, [apps, groups, kw]);

  const matchedActions = useMemo(() => {
    if (!kw) return actions;
    return actions.filter((a) => `${a.label} ${a.sub} ${a.keywords}`.toLowerCase().includes(kw));
  }, [actions, kw]);

  const rows: Row[] = useMemo(
    () => [...matchedApps.map((app) => ({ key: `app-${app.id}`, kind: 'app' as const, app })), ...matchedActions.map((action) => ({ key: `act-${action.id}`, kind: 'action' as const, action }))],
    [matchedApps, matchedActions],
  );

  useEffect(() => {
    setIdx(0);
  }, [kw]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('.spot-row.active');
    el?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  function runRow(row: Row | undefined) {
    if (!row) return;
    onClose();
    if (row.kind === 'app') onOpenApp(row.app);
    else row.action.run();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => (rows.length ? (i + 1) % rows.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => (rows.length ? (i - 1 + rows.length) % rows.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runRow(rows[idx]);
    }
  }

  return (
    <div
      className="spot-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="spot">
        <div className="spot-input-row">
          <Search size={22} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="搜索应用与快捷操作…"
            spellCheck={false}
            autoComplete="off"
          />
          {q ? <kbd>Esc 关闭</kbd> : null}
        </div>
        <div className="spot-results" ref={listRef}>
          {rows.length === 0 ? (
            <div className="spot-empty">没有找到「{q.trim()}」相关的结果</div>
          ) : (
            <>
              {matchedApps.length > 0 ? <div className="spot-section">应用程序</div> : null}
              {matchedApps.map((app, i) => {
                const active = idx === i;
                const g = groups.find((x) => x.id === app.groupId)?.name || '未分组';
                return (
                  <button
                    key={`app-${app.id}`}
                    className={cx('spot-row', active && 'active')}
                    onMouseEnter={() => setIdx(i)}
                    onClick={() => runRow(rows[i])}
                  >
                    <AppIcon name={app.name} iconType={app.iconType} icon={app.icon} color={app.color} size={30} />
                    <div className="spot-row-main">
                      <div className="spot-row-title">{app.name}</div>
                      <div className="spot-row-sub">
                        {g} · {hostOf(resolveAppUrl(app, net))}
                      </div>
                    </div>
                    <kbd>打开</kbd>
                  </button>
                );
              })}
              {matchedActions.length > 0 ? <div className="spot-section">快捷操作</div> : null}
              {matchedActions.map((action, j) => {
                const i = matchedApps.length + j;
                const active = idx === i;
                return (
                  <button
                    key={`act-${action.id}`}
                    className={cx('spot-row', active && 'active')}
                    onMouseEnter={() => setIdx(i)}
                    onClick={() => runRow(rows[i])}
                  >
                    <div className="spot-op-ic">{action.icon}</div>
                    <div className="spot-row-main">
                      <div className="spot-row-title">{action.label}</div>
                      <div className="spot-row-sub">{action.sub}</div>
                    </div>
                  </button>
                );
              })}
            </>
          )}
        </div>
        <div className="spot-foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> 选择
          </span>
          <span>
            <kbd>↵</kbd> 执行
          </span>
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
          <span style={{ marginLeft: 'auto' }}>聚焦搜索</span>
        </div>
      </div>
    </div>
  );
}
