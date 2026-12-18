/** 用户设置服务：默认值合并 + 壁纸引用合法性校验 */
import { badRequest } from '../lib/errors.js';
import { DEFAULT_SETTINGS } from '../lib/schemas.js';

export function createSettingsService({ repos }) {
  const { settings, wallpapers } = repos;

  function get(userId) {
    // 仅保留当前版本已知的设置项，自动丢弃已废弃 / 历史遗留字段（例如 v1.6.0 移除的 searchEngine）
    const stored = settings.get(userId) || {};
    const clean = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (stored[key] !== undefined) clean[key] = stored[key];
    }
    return { ...DEFAULT_SETTINGS, ...clean };
  }

  function validateWallpaperRef(userId, ref) {
    if (ref.startsWith('builtin:')) return;
    if (ref.startsWith('custom:')) {
      const id = Number(ref.slice('custom:'.length));
      if (!Number.isInteger(id) || !wallpapers.findForUser(id, userId)) {
        throw badRequest('所选自定义壁纸不存在');
      }
      return;
    }
    if (ref.startsWith('url:')) {
      try {
        const u = new URL(ref.slice(4));
        if (u.protocol === 'http:' || u.protocol === 'https:') return;
      } catch {
        /* fallthrough */
      }
    }
    throw badRequest('壁纸引用不合法');
  }

  return {
    get,
    patch(userId, patch) {
      if (patch.wallpaper !== undefined) validateWallpaperRef(userId, patch.wallpaper);
      const next = { ...get(userId), ...patch };
      settings.save(userId, next);
      return next;
    },
  };
}
