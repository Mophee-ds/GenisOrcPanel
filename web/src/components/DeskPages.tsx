import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import type { AppItem, Group, ToastItem } from '../types';
import { cx } from '../utils';
import { dataApi } from '../api';
import AppIcon from './AppIcon';
import ContextMenu, { type MenuItemDef } from './ContextMenu';

interface NavItem {
  key: string;
  groupId: number | null;
  name: string;
  color: string;
  real: boolean;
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
  onSetGroups: (groups: Group[]) => void;
  onSetApps: (apps: AppItem[]) => void;
  showToast: (kind: ToastItem['kind'], title: string, message?: string) => void;
}

const GROUP_COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff453a', '#bf5af2', '#64d2ff', '#ff375f', '#8e8e93'];

/**
 * 桌面图标 · 双栏分组导航：
 * - 左栏：所有分组从上到下纵向排列（颜色圆点 + 名称 + 数量），点击切换、拖动排序、右键管理、底部新建
 * - 右栏：当前分组的应用从最顶部向下逐行列表显示（小图标 + 名称 + 描述），可拖动排序、双击打开、右键编辑
 */
export default function DeskPages(props: Props) {
  const { groups, apps, selectedId } = props;

  const navItems = useMemo<NavItem[]>(() => {
    const list: NavItem[] = groups.map((g) => ({ key: `g${g.id}`, groupId: g.id, name: g.name, color: g.color, real: true }));
    const hasUngrouped = apps.some((a) => a.groupId === null && a.showOnDesktop);
    if (hasUngrouped || list.length === 0) {
      list.push({ key: 'none', groupId: null, name: list.length === 0 ? '桌面' : '未分组', color: '#8e8e93', real: false });
    }
    return list;
  }, [groups, apps]);

  const [activeKey, setActiveKey] = useState<string>(() => navItems[0]?.key ?? 'none');
  useEffect(() => {
    if (!navItems.some((i) => i.key === activeKey)) setActiveKey(navItems[0]?.key ?? 'none');
  }, [navItems, activeKey]);

  const page = navItems.find((i) => i.key === activeKey) ?? navItems[0] ?? { key: 'none', groupId: null, name: '桌面', color: '#0a84ff', real: false };
  const pageApps = useMemo(() => apps.filter((a) => a.showOnDesktop && a.groupId === page.groupId), [apps, page.groupId]);

  // 最新值引用（供全局 pointer 监听器 / 异步回调读取）
  const latest = useRef({
    pageApps,
    navItems,
    groups,
    apps,
    onReorder: props.onReorder,
    onSelect: props.onSelect,
    onSetGroups: props.onSetGroups,
    onSetApps: props.onSetApps,
    showToast: props.showToast,
  });
  latest.current = {
    pageApps,
    navItems,
    groups,
    apps,
    onReorder: props.onReorder,
    onSelect: props.onSelect,
    onSetGroups: props.onSetGroups,
    onSetApps: props.onSetApps,
    showToast: props.showToast,
  };

  // ---- 应用行拖拽排序 ----
  const pendingRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; overId: number | null } | null>(null);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; overId: number | null } | null>(null);
  const suppressClickRef = useRef(false);

  // ---- 分组行拖拽排序 ----
  const gPendingRef = useRef<{ key: string; x: number; y: number } | null>(null);
  const gDragRef = useRef<{ key: string; x: number; y: number; overKey: string | null } | null>(null);
  const [gDrag, setGDrag] = useState<{ key: string; x: number; y: number; overKey: string | null } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p) {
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
        const next = { ...cur, x: e.clientX, y: e.clientY, overId: rawId != null && rawId !== p.id ? rawId : null };
        dragRef.current = next;
        setDrag(next);
      }
      const gp = gPendingRef.current;
      if (gp) {
        const cur = gDragRef.current;
        if (!cur) {
          if (Math.hypot(e.clientX - gp.x, e.clientY - gp.y) < 6) return;
          const next = { key: gp.key, x: e.clientX, y: e.clientY, overKey: null as string | null };
          gDragRef.current = next;
          setGDrag(next);
          return;
        }
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const target = el?.closest<HTMLElement>('[data-desk-group]');
        const rawKey = target?.dataset.deskGroup ?? null;
        const next = { ...cur, x: e.clientX, y: e.clientY, overKey: rawKey && rawKey !== gp.key && target?.dataset.deskGroupReal === '1' ? rawKey : null };
        gDragRef.current = next;
        setGDrag(next);
      }
    };
    const onUp = () => {
      const p = pendingRef.current;
      const d = dragRef.current;
      pendingRef.current = null;
      dragRef.current = null;
      if (p && d) {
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
      }
      const gp = gPendingRef.current;
      const gd = gDragRef.current;
      gPendingRef.current = null;
      gDragRef.current = null;
      if (gp && gd) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
        setGDrag(null);
        if (gd.overKey != null) {
          const real = latest.current.navItems.filter((i) => i.real);
          const from = real.findIndex((i) => i.key === gd.key);
          const to = real.findIndex((i) => i.key === gd.overKey);
          if (from >= 0 && to >= 0 && from !== to) {
            const next = [...real];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved);
            const ids = next.map((i) => Number(i.key.slice(1)));
            const prev = latest.current.groups;
            const optimistic = ids.map((id) => prev.find((g) => g.id === id)).filter((g): g is Group => !!g);
            latest.current.onSetGroups(optimistic);
            void dataApi
              .reorderGroups(ids)
              .then((res) => latest.current.onSetGroups(res.groups))
              .catch(() => {
                latest.current.onSetGroups(prev);
                latest.current.showToast('error', '调整分组顺序失败', '请稍后重试');
              });
          }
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

  function switchGroup(key: string) {
    pendingRef.current = null;
    dragRef.current = null;
    gPendingRef.current = null;
    gDragRef.current = null;
    setDrag(null);
    setGDrag(null);
    setActiveKey(key);
    props.onSelect(null);
  }

  // ---- 分组管理：右键菜单 / 内联重命名 / 改色 / 删除 / 新建 ----
  const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; key: string } | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [pendingDelKey, setPendingDelKey] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(GROUP_COLORS[0]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pendingDelKey) return undefined;
    const t = window.setTimeout(() => setPendingDelKey(null), 3500);
    return () => window.clearTimeout(t);
  }, [pendingDelKey]);

  // 分组右键菜单：点击外部 / Esc / 窗口失焦时关闭（与全局右键菜单行为一致）
  useEffect(() => {
    if (!groupMenu) return undefined;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.ctx')) return;
      setGroupMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGroupMenu(null);
    };
    const onBlur = () => setGroupMenu(null);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [groupMenu]);

  async function saveGroupName(key: string) {
    if (!key.startsWith('g')) {
      setEditingKey(null);
      return;
    }
    const id = Number(key.slice(1));
    const name = editName.trim();
    if (!name) {
      setEditingKey(null);
      return;
    }
    try {
      const { group } = await dataApi.updateGroup(id, { name });
      props.onSetGroups(groups.map((g) => (g.id === id ? group : g)));
    } catch {
      props.showToast('error', '重命名分组失败', '请稍后重试');
    } finally {
      setEditingKey(null);
    }
  }

  async function recolorGroup(key: string, color: string) {
    if (!key.startsWith('g')) return;
    const id = Number(key.slice(1));
    try {
      const { group } = await dataApi.updateGroup(id, { color });
      props.onSetGroups(groups.map((g) => (g.id === id ? group : g)));
    } catch {
      props.showToast('error', '修改分组颜色失败', '请稍后重试');
    }
  }

  async function moveGroup(key: string, dir: -1 | 1) {
    const idx = groups.findIndex((g) => `g${g.id}` === key);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[idx], next[target]] = [next[target], next[idx]];
    props.onSetGroups(next);
    try {
      const res = await dataApi.reorderGroups(next.map((g) => g.id));
      props.onSetGroups(res.groups);
    } catch {
      props.onSetGroups(groups);
      props.showToast('error', '调整分组顺序失败', '请稍后重试');
    }
  }

  async function removeGroup(key: string) {
    if (!key.startsWith('g')) return;
    const id = Number(key.slice(1));
    try {
      await dataApi.deleteGroup(id);
      props.onSetGroups(groups.filter((g) => g.id !== id));
      props.onSetApps(apps.map((a) => (a.groupId === id ? { ...a, groupId: null } : a)));
      setPendingDelKey(null);
      props.showToast('success', '分组已删除', '分组内的应用已移至「未分组」');
    } catch {
      props.showToast('error', '删除分组失败', '请稍后重试');
    }
  }

  async function createGroup() {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const { group } = await dataApi.createGroup({ name, color: newColor });
      props.onSetGroups([...groups, group]);
      setActiveKey(`g${group.id}`);
      setNewName('');
      setNewOpen(false);
      props.showToast('success', '分组已创建', name);
    } catch {
      props.showToast('error', '创建分组失败', '请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  function groupMenuItems(key: string): MenuItemDef[] {
    const item = navItems.find((i) => i.key === key);
    if (!item) return [];
    const list: MenuItemDef[] = [
      { type: 'label', label: item.name },
      { type: 'item', label: '在该分组中新建应用…', icon: <Plus size={14} />, onClick: () => props.onAdd(item.groupId) },
      { type: 'item', label: '新建分组…', icon: <Plus size={14} />, onClick: () => setNewOpen(true) },
    ];
    if (!item.real) return list;
    list.push({ type: 'separator' });
    list.push({ type: 'item', label: '重命名分组…', onClick: () => { setEditingKey(key); setEditName(item.name); } });
    list.push({ type: 'label', label: '分组颜色' });
    for (const c of GROUP_COLORS) {
      list.push({ type: 'item', label: `颜色 ${c}`, onClick: () => void recolorGroup(key, c) });
    }
    const idx = groups.findIndex((g) => `g${g.id}` === key);
    list.push({ type: 'separator' });
    list.push({ type: 'item', label: '上移分组', icon: <ChevronUp size={14} />, disabled: idx <= 0, onClick: () => void moveGroup(key, -1) });
    list.push({ type: 'item', label: '下移分组', icon: <ChevronDown size={14} />, disabled: idx < 0 || idx >= groups.length - 1, onClick: () => void moveGroup(key, 1) });
    list.push({ type: 'separator' });
    list.push({
      type: 'item',
      label: pendingDelKey === key ? '再次点击确认删除…' : '删除分组',
      icon: <Trash2 size={14} />,
      danger: true,
      onClick: () => {
        if (pendingDelKey === key) void removeGroup(key);
        else {
          setPendingDelKey(key);
          props.showToast('info', '再次右键并点击确认删除', `分组「${item.name}」`);
        }
      },
    });
    return list;
  }

  const dragging = drag ? pageApps.find((a) => a.id === drag.id) : null;
  const draggingGroup = gDrag ? navItems.find((i) => i.key === gDrag.key) : null;
  const countOf = (groupId: number | null) => apps.filter((a) => a.showOnDesktop && a.groupId === groupId).length;

  return (
    <div
      className="desk-pages"
      role="region"
      aria-label="桌面图标分组"
      onContextMenu={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest('[data-desk-app], [data-desk-group], .dp-side-add, .dp-new-form, .dp-list-add, .ctx')) return;
        e.preventDefault();
        e.stopPropagation();
        props.onGroupContextMenu(e, page.groupId);
      }}
    >
      <div className="dp-sidebar" role="tablist" aria-label="分组列表">
        <div className="dp-side-head">分组</div>
        <div className="dp-side-scroll">
          {navItems.map((it) => (
            <div
              key={it.key}
              data-desk-group={it.key}
              data-desk-group-real={it.real ? '1' : '0'}
              role="tab"
              aria-selected={activeKey === it.key}
              tabIndex={0}
              className={cx('dp-group-row', activeKey === it.key && 'on', gDrag?.key === it.key && 'dragging', gDrag?.overKey === it.key && 'drop-target')}
              onPointerDown={(e) => {
                if (e.button !== 0 || !it.real || editingKey === it.key) return;
                gPendingRef.current = { key: it.key, x: e.clientX, y: e.clientY };
              }}
              onClick={() => {
                if (suppressClickRef.current) return;
                switchGroup(it.key);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') switchGroup(it.key);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setGroupMenu({ x: e.clientX, y: e.clientY, key: it.key });
              }}
              title={`${it.name}（${countOf(it.groupId)} 个应用）· 拖动可排序，右键可管理`}
            >
              {editingKey === it.key ? (
                <input
                  className="dp-group-edit"
                  value={editName}
                  maxLength={40}
                  autoFocus
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void saveGroupName(it.key);
                    if (e.key === 'Escape') setEditingKey(null);
                  }}
                  onBlur={() => void saveGroupName(it.key)}
                />
              ) : (
                <>
                  <span className="dp-group-dot" style={{ background: it.color }} />
                  <span className="dp-group-name">{it.name}</span>
                  <span className="dp-group-count">{countOf(it.groupId)}</span>
                </>
              )}
            </div>
          ))}
        </div>
        <button type="button" className="dp-side-add" onClick={() => setNewOpen(true)} title="新建分组">
          <Plus size={13} /> 新建分组
        </button>
        {newOpen ? (
          <div className="dp-new-form" onContextMenu={(e) => e.stopPropagation()}>
            <input
              className="input"
              placeholder="分组名称"
              value={newName}
              maxLength={40}
              autoFocus
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void createGroup();
                if (e.key === 'Escape') setNewOpen(false);
              }}
            />
            <div className="dp-swatches">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={cx('dp-swatch', newColor === c && 'on')}
                  style={{ background: c, color: c }}
                  aria-label={`分组颜色 ${c}`}
                  onClick={() => setNewColor(c)}
                />
              ))}
            </div>
            <div className="dp-new-actions">
              <button className="btn primary" onClick={() => void createGroup()} disabled={busy || !newName.trim()}>
                创建
              </button>
              <button className="btn" onClick={() => setNewOpen(false)}>
                取消
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="dp-list" role="list" aria-label={`${page.name} 应用列表`}>
        <div className="dp-list-head">
          <span className="dp-list-title">{page.name}</span>
          <span className="dp-list-count">{pageApps.length} 个应用</span>
        </div>
        <div className="dp-list-scroll">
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
                className={cx('dp-row', selectedId === app.id && 'selected', isDragging && 'dragging', isOver && 'drop-target')}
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
                <AppIcon name={app.name} iconType={app.iconType} icon={app.icon} color={app.color} size={28} status={app.monitor ? app.status.state : undefined} />
                <span className="dp-row-name">{app.name}</span>
                {app.description ? <span className="dp-row-desc">{app.description}</span> : null}
              </div>
            );
          })}
          {pageApps.length === 0 ? (
            <div className="dp-list-empty">
              「{page.name}」暂无应用
              <br />
              点击下方添加或在此处右键新建
            </div>
          ) : null}
          <button type="button" className="dp-list-add" onClick={() => props.onAdd(page.groupId)} title={`在「${page.name}」中添加应用`}>
            <Plus size={14} /> 添加到当前分组
          </button>
        </div>
      </div>

      {groupMenu ? <ContextMenu x={groupMenu.x} y={groupMenu.y} items={groupMenuItems(groupMenu.key)} onClose={() => setGroupMenu(null)} /> : null}
      {drag && dragging ? (
        <div className="dp-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          <AppIcon name={dragging.name} iconType={dragging.iconType} icon={dragging.icon} color={dragging.color} size={28} />
          <span>{dragging.name}</span>
        </div>
      ) : null}
      {gDrag && draggingGroup ? <div className="dp-group-ghost" style={{ left: gDrag.x, top: gDrag.y }} aria-hidden>{draggingGroup.name}</div> : null}
    </div>
  );
}
