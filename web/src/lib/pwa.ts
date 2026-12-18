import { useEffect, useState } from 'react';

/**
 * PWA 辅助：
 * - 捕获 beforeinstallprompt，支持在面板内主动触发「安装到桌面 / 设备」
 * - 注册 Service Worker（离线外壳 + 静态资源缓存 + 自动更新接管）
 * - 判断是否已作为独立应用（standalone）运行、iOS 环境等
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    // 阻止浏览器默认横幅，改由面板内按钮 / 菜单触发
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
}

export function canInstall(): boolean {
  return !!deferredPrompt;
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mq || iosStandalone;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isSecureContext(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext;
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const evt = deferredPrompt;
  deferredPrompt = null;
  emit();
  try {
    await evt.prompt();
    const choice = await evt.userChoice;
    return choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch {
    return 'dismissed';
  }
}

export function subscribeInstall(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export interface PwaInstallState {
  canInstall: boolean;
  standalone: boolean;
  ios: boolean;
  secure: boolean;
}

/** React Hook：订阅安装可用性 / standalone 状态变化 */
export function usePwaInstall(): PwaInstallState {
  const read = (): PwaInstallState => ({
    canInstall: canInstall(),
    standalone: isStandalone(),
    ios: isIOS(),
    secure: isSecureContext(),
  });
  const [state, setState] = useState<PwaInstallState>(read);
  useEffect(() => {
    const update = () => setState(read());
    const off = subscribeInstall(update);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', update);
    update();
    return () => {
      off();
      mq?.removeEventListener?.('change', update);
    };
  }, []);
  return state;
}

/** 注册 Service Worker（仅生产构建；HTTPS 或 localhost 下生效） */
export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  const register = () => {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // 新版 SW 接管（skipWaiting + clients.claim）后自动刷新一次，加载新资源
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        reg.update?.().catch(() => {});
      })
      .catch((err) => {
        console.warn('[GenisOrcPanel PWA] Service Worker 注册失败：', err);
      });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
