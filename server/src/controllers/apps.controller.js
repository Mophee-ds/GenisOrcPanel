/** 应用与分组控制器 */
import { Router } from 'express';
import { parse, parseId } from '../lib/validate.js';
import { appCreateSchema, appUpdateSchema, groupCreateSchema, groupUpdateSchema, reorderSchema } from '../lib/schemas.js';

export function createAppsController({ appsService, auth }) {
  const router = Router();

  // ---------- 分组 ----------
  router.get('/groups', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { groups: appsService.listGroups(req.user.id) } });
  });

  router.post('/groups', auth.requireAuth, (req, res) => {
    const input = parse(groupCreateSchema, req.body);
    res.status(201).json({ ok: true, data: { group: appsService.createGroup(req.user.id, input) } });
  });

  router.post('/groups/reorder', auth.requireAuth, (req, res) => {
    const { ids } = parse(reorderSchema, req.body);
    res.json({ ok: true, data: { groups: appsService.reorderGroups(req.user.id, ids) } });
  });

  router.patch('/groups/:id', auth.requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    const patch = parse(groupUpdateSchema, req.body);
    res.json({ ok: true, data: { group: appsService.updateGroup(req.user.id, id, patch) } });
  });

  router.delete('/groups/:id', auth.requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    appsService.deleteGroup(req.user.id, id);
    res.json({ ok: true, data: { deleted: true } });
  });

  // ---------- 应用 ----------
  router.get('/apps', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { apps: appsService.listApps(req.user.id) } });
  });

  router.post('/apps', auth.requireAuth, (req, res) => {
    const input = parse(appCreateSchema, req.body);
    res.status(201).json({ ok: true, data: { app: appsService.createApp(req.user.id, input) } });
  });

  router.post('/apps/reorder', auth.requireAuth, (req, res) => {
    const { ids } = parse(reorderSchema, req.body);
    res.json({ ok: true, data: { apps: appsService.reorderApps(req.user.id, ids) } });
  });

  router.patch('/apps/:id', auth.requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    const patch = parse(appUpdateSchema, req.body);
    res.json({ ok: true, data: { app: appsService.updateApp(req.user.id, id, patch) } });
  });

  router.delete('/apps/:id', auth.requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    appsService.deleteApp(req.user.id, id);
    res.json({ ok: true, data: { deleted: true } });
  });

  router.post('/apps/:id/check', auth.requireAuth, async (req, res) => {
    const id = parseId(req.params.id);
    const app = await appsService.checkApp(req.user.id, id);
    res.json({ ok: true, data: { app } });
  });

  return router;
}
