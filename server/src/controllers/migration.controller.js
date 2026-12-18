/** SunPanel 配置迁移控制器：预览（只读）与执行（事务写入） */
import { Router } from 'express';

export function createMigrationController({ migrationService, auth, limiters }) {
  const router = Router();

  router.post('/import/sunpanel/preview', auth.requireAuth, limiters.sensitive, (req, res) => {
    res.json({ ok: true, data: migrationService.preview(req.user.id, req.body) });
  });

  router.post('/import/sunpanel', auth.requireAuth, limiters.sensitive, (req, res) => {
    res.status(201).json({ ok: true, data: migrationService.apply(req.user.id, req.body) });
  });

  return router;
}
