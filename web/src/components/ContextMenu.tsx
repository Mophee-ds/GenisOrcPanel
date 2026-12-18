import type { ReactNode } from 'react';

export type MenuItemDef =
  | { type: 'separator' }
  | { type: 'label'; label: string }
  | { type: 'item'; label: string; icon?: ReactNode; key?: string; danger?: boolean; disabled?: boolean; onClick: () => void };

export default function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItemDef[]; onClose: () => void }) {
  const estHeight = items.reduce((h, it) => h + (it.type === 'item' ? 30 : it.type === 'separator' ? 9 : 22), 12);
  const estWidth = 216;
  const left = Math.max(6, Math.min(x, window.innerWidth - estWidth - 6));
  const top = Math.max(6, Math.min(y, window.innerHeight - estHeight - 6));
  return (
    <div className="ctx" style={{ left, top }} role="menu" onContextMenu={(e) => e.preventDefault()}>
      {items.map((it, i) => {
        if (it.type === 'separator') return <div key={i} className="menu-sep" />;
        if (it.type === 'label')
          return (
            <div key={i} className="spot-section" style={{ padding: '4px 10px 2px' }}>
              {it.label}
            </div>
          );
        return (
          <button
            key={i}
            className={`menu-entry ${it.danger ? 'danger' : ''}`}
            disabled={it.disabled}
            style={it.disabled ? { opacity: 0.4 } : undefined}
            onClick={() => {
              onClose();
              it.onClick();
            }}
          >
            {it.icon}
            <span>{it.label}</span>
            {it.key ? <span className="menu-key">{it.key}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
