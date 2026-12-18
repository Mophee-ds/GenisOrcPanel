import type { AppItem } from '../types';
import { cx } from '../utils';
import AppIcon from './AppIcon';

interface Props {
  apps: AppItem[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onOpen: (app: AppItem) => void;
  onContextMenu: (e: React.MouseEvent, appId: number) => void;
}

/** 桌面图标网格：单击选中、双击打开、右键菜单、Enter 打开 */
export default function DeskIcons({ apps, selectedId, onSelect, onOpen, onContextMenu }: Props) {
  return (
    <div className="desk-icons" role="list" aria-label="桌面图标">
      {apps.map((app) => (
        <div
          key={app.id}
          data-desk-icon
          role="listitem"
          tabIndex={0}
          className={cx('desk-icon', selectedId === app.id && 'selected')}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(app.id);
          }}
          onDoubleClick={() => onOpen(app)}
          onContextMenu={(e) => onContextMenu(e, app.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOpen(app);
          }}
          title={app.description || app.name}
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
      ))}
    </div>
  );
}
