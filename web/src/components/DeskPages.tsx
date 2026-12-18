import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { AppItem, Group } from '../types';
import { cx } from '../utils';
import AppIcon from './AppIcon';

interface Page {
  key: string;
  groupId: number | null;
  name: string;
  color: string;
}

interface Props {
  groups: Group[];
  apps: AppItem[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onOpen: (app: AppItem) => void;
  onAppContextMenu: (e: React.MouseEvent, appId: number) => void;
  onGroupContextMenu: (e: React.MouseEvent, groupId: number | null) => void;
  onAdd: (groupId: number | null) => void;
  onReorder: (orderedPageApps: AppItem[]) => void;
}

/**
 * 桌面图标 · 分组分页：
 * - 每个分组一页（含可选的「未分组」页），页头显示分组名 + 翻页圆点 + 前后翻页
 * - 图标可拖动排序（跨页移动请用右键「移到上一组 / 下一组」或在编辑器中修改分组）
 * - 每组末尾提供「添加」磁贴，直接在当前分组新建应用
 */
export default function DeskPages(props: Props) {
  const { groups, apps, selectedId } = props;

  const pages = useMemo<Page[]>(() => {
    const list: Page[] = groups.map((g) => ({ key: `g${g.id}`, groupId: g.id, name: g.name, color: g.color }));
    const hasUngrouped = apps.some((a) => a.groupId === null && a.showOnDesktop);
    if (hasUngrouped || list.length === 0) {
      list.push({ key: 'none', groupId: null, name: list.length === 0 ? '桌面' : '未分组', color: '#8e8e93' });
    }
    return list;
  }, [groups, apps]);

  const [pageIdx, setPageIdx] = useState(0);
  useEffect(() => {
    if (pageIdx > pages.length - 1) setPageIdx(Math.max(0, pages.length - 1));
  }, [pages.length, pageIdx]);

  const safeIdx = Math.min(pageIdx, pages.length - 1);
  const page = pages[safeIdx] ?? { key: 'none', groupId: null, name: '桌面', color: '#0a84ff' };
  const pageApps = useMemo(() => apps.filter((a) => a.showOnDesktop && a.groupId === page.groupId), [apps, page.groupId]);

  // 最新值引用（供全局 pointer 监听器读取）
  const latest = useRef({ pageApps, onReorder: props.onReorder, onSelect: props.onSelect });
  latest.current = { pageApps, onReorder: props.onReorder, onSelect: props.onSelect };

  const pendingRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; overId: number | null } | null>(null);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; overId: number | null } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (!p) return;
      const cur = dragRef.current;
      if (!cur) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
        const next = { id: p.id, x: e.clientX, y: e.clientY, overId: null as number | null };
        dragRef.current = next;
        setDrag(next);
        return;
      }
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const target = el?.closest<HTMLElement>('[data-desk-app]');
      const rawId = target?.dataset.deskApp ? Number(target.dataset.deskApp) : null;
      const overId = rawId != null && rawId !== p.id ? rawId : null;
      const next = { ...cur, x: e.clientX, y: e.clientY, overId };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = () => {
      const p = pendingRef.current;
      const d = dragRef.current;
      pendingRef.current = null;
      dragRef.current = null;
      if (!p) return;
      if (!d) return; // 未超过阈值：视为点击
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
      setDrag(null);
      if (d.overId != null) {
        const list = latest.current.pageApps;
        const from = list.findIndex((a) => a.id === d.id);
        const to = list.findIndex((a) => a.id === d.overId);
        if (from >= 0 && to >= 0 && from !== to) {
          const next = [...list];
          const [moved] = next.splice(from, 1);
          next.splice(to, 0, moved);
          latest.current.onReorder(next);
        }
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // 切换页面时清除选中与拖拽残留
  function goPage(next: number) {
    pendingRef.current = null;
    dragRef.current = null;
    setDrag(null);
    setPageIdx(((next % pages.length) + pages.length) % pages.length);
    props.onSelect(null);
  }

  const dragging = drag ? pageApps.find((a) => a.id === drag.id) : null;

  return (
    <div
      className="desk-pages"
      role="region"
      aria-label="桌面图标分组"
      onContextMenu={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest('[data-desk-app], .dp-add, .dp-nav, .dp-dots, .dp-nav-btn, .dp-dotbtn')) return;
        e.preventDefault();
        e.stopPropagation();
        props.onGroupContextMenu(e, page.groupId);
      }}
    >
      <div className="dp-head">
        <span className="dp-color" style={{ background: page.color }} />
        <span className="dp-name">{page.name}</span>
        <span className="dp-count">{pageApps.length}</span>
        {pages.length > 1 ? (
          <div className="dp-nav">
            <button type="button" className="dp-nav-btn" onClick={() => goPage(safeIdx - 1)} aria-label="上一组" title="上一组">
              <ChevronLeft size={14} />
            </button>
            <div className="dp-dots" role="tablist" aria-label="分组页">
              {pages.map((p, i) => (
                <button
                  key={p.key}
                  type="button"
                  role="tab"
                  aria-selected={i === safeIdx}
                  aria-label={`第 ${i + 1} 页：${p.name}`}
                  title={p.name}
                  className={cx('dp-dotbtn', i === safeIdx && 'on')}
                  onClick={() => goPage(i)}
                />
              ))}
            </div>
            <button type="button" className="dp-nav-btn" onClick={() => goPage(safeIdx + 1)} aria-label="下一组" title="下一组">
              <ChevronRight size={14} />
            </button>
          </div>
        ) : null}
      </div>

      <div className="dp-icons">
        {pageApps.map((app) => {
          const isDragging = drag?.id === app.id;
          const isOver = drag?.overId === app.id;
          return (
            <div
              key={app.id}
              data-desk-app={app.id}
              data-desk-icon
              role="listitem"
              tabIndex={0}
              className={cx('desk-icon', selectedId === app.id && 'selected', isDragging && 'dragging', isOver && 'drop-target')}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                pendingRef.current = { id: app.id, x: e.clientX, y: e.clientY };
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (suppressClickRef.current) return;
                props.onSelect(app.id);
              }}
              onDoubleClick={() => {
                if (!suppressClickRef.current) props.onOpen(app);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                props.onAppContextMenu(e, app.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') props.onOpen(app);
              }}
              title={`${app.description || app.name}（拖动可调整顺序，右键可编辑 / 移动分组 / 删除）`}
            >
              <AppIcon
                name={app.name}
                iconType={app.iconType}
                icon={app.icon}
                color={app.color}
                size={54}
                status={app.monitor ? app.status.state : undefined}
              />
              <span className="desk-label">{app.name}</span>
            </div>
          );
        })}

        <button type="button" className="dp-add" onClick={() => props.onAdd(page.groupId)} title={`在「${page.name}」中添加应用`} aria-label={`在 ${page.name} 中添加应用`}>
          <span className="dp-add-ic">
            <Plus size={24} strokeWidth={1.8} />
          </span>
          <span className="desk-label">添加</span>
        </button>
      </div>

      {pageApps.length === 0 ? (
        <div className="dp-empty">
          「{page.name}」暂无桌面图标
          <br />
          点击「添加」或在此处右键新建
        </div>
      ) : null}

      {drag && dragging ? (
        <div className="dp-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          <AppIcon name={dragging.name} iconType={dragging.iconType} icon={dragging.icon} color={dragging.color} size={52} />
          <span>{dragging.name}</span>
        </div>
      ) : null}
    </div>
  );
}
