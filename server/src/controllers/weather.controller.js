/** 天气控制器：仅解析请求 → 调用天气服务 → 返回结构化的当前天气与短期预报 */
import { Router } from 'express';
import { parse } from '../lib/validate.js';
import { weatherQuerySchema } from '../lib/schemas.js';

export function createWeatherController({ weatherService, auth, limiters }) {
  const router = Router();

  router.get('/weather', auth.requireAuth, limiters.weather, async (req, res) => {
    const query = parse(weatherQuerySchema, req.query);
    const weather = await weatherService.getWeather(query);
    res.json({ ok: true, data: { weather } });
  });

  return router;
}
