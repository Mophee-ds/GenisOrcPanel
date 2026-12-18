import { Search } from 'lucide-react';

interface Props {
  onOpen: () => void;
}

/** 桌面中央的放大镜聚焦搜索入口：点击（或 Ctrl/⌘ + K）呼出 Spotlight，搜索应用、分组与快捷操作 */
export default function SpotlightEntry({ onOpen }: Props) {
  return (
    <div className="spot-entry-wrap">
      <button type="button" className="spot-entry" onClick={onOpen} aria-label="聚焦搜索" title="聚焦搜索 (Ctrl/⌘ + K)">
        <Search size={22} strokeWidth={2} />
        <span className="spot-entry-text">聚焦搜索：搜索应用与快捷操作…</span>
        <kbd className="spot-entry-kbd">Ctrl K</kbd>
      </button>
      <div className="spot-entry-hint">放大镜搜索 · 点击或按 Ctrl / ⌘ + K 搜索应用、分组与快捷操作</div>
    </div>
  );
}
