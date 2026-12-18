/** 系统信息、健康检查、图标抓取与用户管理控制器 */
import { Router } from 'express';
import { parse, parseId } from '../lib/validate.js';
import { iconProxyQuerySchema, userCreateSchema } from '../lib/schemas.js';
import { fetchFavicon } from '../services/icon.service.js';

export function createSystemController({ systemService, auth, repos }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, data: { status: 'ok', uptimeSec: Math.floor(process.uptime()), timestamp: Date.now() } });
  });

  router.get('/ready', (_req, res) => {
    try {
      repos.users.count();
      res.json({ ok: true, data: { status: 'ready' } });
    } catch {
      res.status(503).json({ ok: false, error: { code: 'NOT_READY', message: '服务尚未就绪' } });
    }
  });

  router.get('/system', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { system: systemService.overview() } });
  });

  router.get('/icon', auth.requireAuth, async (req, res) => {
    const { url } = parse(iconProxyQuerySchema, req.query);
    const { buffer, mime } = await fetchFavicon(url);
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  });

  return router;
}

export function createUsersController({ usersService, auth }) {
  const router = Router();
  router.use(auth.requireAuth, auth.requireAdmin);

  router.get('/', (_req, res) => {
    res.json({ ok: true, data: { users: usersService.list() } });
  });

  router.post('/', (req, res) => {
    const input = parse(userCreateSchema, req.body);
    res.status(201).json({ ok: true, data: { user: usersService.create(input) } });
  });

  router.delete('/:id', (req, res) => {
    usersService.remove(req.user.id, req.params.id);
    res.json({ ok: true, data: { deleted: true } });
  });

  return router;
}
