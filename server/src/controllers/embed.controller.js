/** 嵌入可行性探测控制器：只读，不改变任何数据 */
import { Router } from 'express';
import { parse } from '../lib/validate.js';
import { embedCheckSchema } from '../lib/schemas.js';

export function createEmbedController({ embedService, auth, limiters }) {
  const router = Router();

  router.post('/embed-check', auth.requireAuth, limiters.embed, async (req, res, next) => {
    try {
      const input = parse(embedCheckSchema, req.body);
      const origin = input.origin || req.headers.origin || '';
      res.json({ ok: true, data: await embedService.check(input.url, origin) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
