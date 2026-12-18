/** 浏览器全屏（无边框）辅助：需在用户手势（点击 / 按键）中调用 requestFullscreen */
export function isFullscreen(): boolean {
  return !!document.fullscreenElement;
}

export function fullscreenSupported(): boolean {
  return typeof document.documentElement.requestFullscreen === 'function';
}

export async function enterFullscreen(): Promise<boolean> {
  try {
    if (document.fullscreenElement) return true;
    if (!fullscreenSupported()) return false;
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreen(): Promise<boolean> {
  try {
    if (!document.fullscreenElement) return true;
    await document.exitFullscreen();
    return true;
  } catch {
    return false;
  }
}

/** 切换全屏，返回切换后的状态（true = 当前全屏） */
export async function toggleFullscreen(): Promise<boolean> {
  if (document.fullscreenElement) {
    await exitFullscreen();
    return false;
  }
  return enterFullscreen();
}
