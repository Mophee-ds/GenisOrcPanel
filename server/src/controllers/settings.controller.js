/** 设置、壁纸与桌面初始化数据控制器 */
import fs from 'node:fs';
import { Router } from 'express';
import { parse, parseId } from '../lib/validate.js';
import { settingsPatchSchema, wallpaperCreateSchema } from '../lib/schemas.js';
import { publicUser } from '../services/auth.service.js';

export function createSettingsController({ settingsService, wallpapersService, appsService, repos, auth }) {
  const router = Router();

  router.get('/bootstrap', auth.requireAuth, (req, res) => {
    const userId = req.user.id;
    res.json({
      ok: true,
      data: {
        user: publicUser(req.user),
        groups: appsService.listGroups(userId),
        apps: appsService.listApps(userId),
        settings: settingsService.get(userId),
        wallpapers: wallpapersService.list(userId),
      },
    });
  });

  router.get('/settings', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { settings: settingsService.get(req.user.id) } });
  });

  router.patch('/settings', auth.requireAuth, (req, res) => {
    const patch = parse(settingsPatchSchema, req.body);
    res.json({ ok: true, data: { settings: settingsService.patch(req.user.id, patch) } });
  });

  // ---------- 壁纸 ----------
  router.get('/wallpapers', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { wallpapers: wallpapersService.list(req.user.id) } });
  });

  router.post('/wallpapers', auth.requireAuth, (req, res) => {
    const input = parse(wallpaperCreateSchema, req.body);
    res.status(201).json({ ok: true, data: { wallpaper: wallpapersService.create(req.user.id, input) } });
  });

  router.delete('/wallpapers/:id', auth.requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    const row = repos.wallpapers.findForUser(id, req.user.id);
    wallpapersService.remove(req.user.id, id);
    // 如果用户当前壁纸引用了被删除的壁纸，回退到默认内置壁纸
    const current = settingsService.get(req.user.id);
    if (row && current.wallpaper === `custom:${id}`) settingsService.patch(req.user.id, { wallpaper: 'builtin:sequoia' });
    res.json({ ok: true, data: { deleted: true, settings: settingsService.get(req.user.id) } });
  });

  // 公开读取壁纸图片（凭随机 token，不可枚举；<img>/CSS 背景可直接引用）
  router.get('/wallpapers/img/:token', (req, res) => {
    const { filePath, mime } = wallpapersService.resolveFile(String(req.params.token));
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(filePath).pipe(res);
  });

  return router;
}
