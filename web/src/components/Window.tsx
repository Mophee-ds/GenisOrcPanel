import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Rect, WinState } from '../types';
import { cx } from '../utils';

interface Props {
  win: WinState;
  active: boolean;
  /** 无边框浮窗模式（应用 iframe / 搜索窗口）：无标题栏，悬停顶部显示悬浮控制条 */
  frameless?: boolean;
  children: ReactNode;
  actions?: ReactNode;
  bottomReserve?: number;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onRectChange: (id: string, rect: Rect) => void;
}

const MENUBAR = 30;

export default function Window({ win, active, frameless = false, children, actions, bottomReserve = 0, onFocus, onClose, onMinimize, onToggleMaximize, onRectChange }: Props) {
  const dragRef = useRef<{ px: number; py: number; rect: Rect } | null>(null);
  const resizeRef = useRef<{ px: number; py: number; rect: Rect; x: number; y: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);

  function startDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(win.id);
    if (win.maximized) return;
    dragRef.current = { px: e.clientX, py: e.clientY, rect: { x: win.x, y: win.y, w: win.w, h: win.h } };
    barRef.current?.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = Math.min(vw - 140, Math.max(0, d.rect.x + e.clientX - d.px));
    // 窗口整体不低于 Dock 让位线（窗口高于可用区时以顶部菜单栏为下限）
    const maxY = Math.max(MENUBAR, vh - bottomReserve - d.rect.h - 6);
    const y = Math.min(maxY, Math.max(MENUBAR, d.rect.y + e.clientY - d.py));
    onRectChange(win.id, { ...d.rect, x, y });
  }
  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    dragRef.current = null;
    if (barRef.current?.hasPointerCapture(e.pointerId)) barRef.current.releasePointerCapture(e.pointerId);
  }

  function startResize(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.stopPropagation();
    onFocus(win.id);
    resizeRef.current = { px: e.clientX, py: e.clientY, rect: { x: win.x, y: win.y, w: win.w, h: win.h }, x: win.x, y: win.y };
    handleRef.current?.setPointerCapture(e.pointerId);
  }
  function moveResize(e: ReactPointerEvent<HTMLDivElement>) {
    const d = resizeRef.current;
    if (!d) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = frameless ? 340 : 400;
    const minH = frameless ? 240 : 300;
    const w = Math.min(vw - d.x, Math.max(minW, d.rect.w + e.clientX - d.px));
    const h = Math.min(vh - d.y - bottomReserve - 6, Math.max(minH, d.rect.h + e.clientY - d.py));
    onRectChange(win.id, { x: d.x, y: d.y, w, h });
  }
  function endResize(e: ReactPointerEvent<HTMLDivElement>) {
    resizeRef.current = null;
    if (handleRef.current?.hasPointerCapture(e.pointerId)) handleRef.current.releasePointerCapture(e.pointerId);
  }

  const traffic = (
    <div className="traffic">
      <button className="tl close" onClick={() => onClose(win.id)} aria-label="关闭" title="关闭">
        <svg width="8" height="8" viewBox="0 0 10 10">
          <path d="M2 2 L8 8 M8 2 L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </button>
      <button className="tl min" onClick={() => onMinimize(win.id)} aria-label="最小化到 Dock" title="最小化到 Dock">
        <svg width="8" height="8" viewBox="0 0 10 10">
          <path d="M2 5 H8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </button>
      <button className="tl max" onClick={() => onToggleMaximize(win.id)} aria-label="缩放" title={win.maximized ? '还原' : '最大化'}>
        <svg width="8" height="8" viewBox="0 0 10 10">
          <path d="M2 5 H8 M5 2 V8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </button>
    </div>
  );

  return (
    <div
      className={cx('window', frameless && 'frameless', active && 'active', win.maximized && 'maximized', win.minimized && 'minimized')}
      style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: 100 + win.z }}
      onPointerDown={() => onFocus(win.id)}
      role="dialog"
      aria-label={win.title}
      data-window-id={win.id}
      data-window-kind={win.kind}
    >
      {frameless ? (
        <>
          <div className="win-body">{children}</div>
          <div
            ref={barRef}
            className="float-pill"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              onToggleMaximize(win.id);
            }}
            role="toolbar"
            aria-label={`${win.title} 窗口控制`}
          >
            {traffic}
            <div className="float-extra">
              <span className="float-title">
                {win.iconEmoji ? <span style={{ marginRight: 4 }}>{win.iconEmoji}</span> : null}
                {win.title}
              </span>
              {actions ? (
                <>
                  <span className="fp-sep" />
                  {actions}
                </>
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <>
          <div
            ref={barRef}
            className="win-titlebar"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              onToggleMaximize(win.id);
            }}
          >
            {traffic}
            <div className="win-title">
              {win.iconEmoji ? <span style={{ fontSize: 14, lineHeight: 1 }}>{win.iconEmoji}</span> : null}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{win.title}</span>
            </div>
            <div className="win-actions">{actions}</div>
          </div>
          <div className="win-body">{children}</div>
        </>
      )}
      <div
        ref={handleRef}
        className="win-resize"
        onPointerDown={startResize}
        onPointerMove={moveResize}
        onPointerUp={endResize}
        onPointerCancel={endResize}
      />
    </div>
  );
}
