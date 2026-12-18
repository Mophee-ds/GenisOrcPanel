/** 应用组装：依赖注入 + 中间件顺序 + 路由挂载 */
import express, { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase } from './db.js';
import { logger } from './lib/logger.js';
import { createRepositories } from './repositories/index.js';
import { createAuthService } from './services/auth.service.js';
import { createAppsService } from './services/apps.service.js';
import { createSettingsService } from './services/settings.service.js';
import { createWallpapersService } from './services/wallpapers.service.js';
import { createSystemService } from './services/system.service.js';
import { createUsersService } from './services/users.service.js';
import { createMonitorService } from './services/monitor.service.js';
import { createWeatherService } from './services/weather.service.js';
import { createMigrationService } from './services/migration.service.js';
import { createEmbedService } from './services/embed.service.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { requestContext, securityHeaders } from './middleware/context.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { createAuthController } from './controllers/auth.controller.js';
import { createAppsController } from './controllers/apps.controller.js';
import { createSettingsController } from './controllers/settings.controller.js';
import { createSystemController, createUsersController } from './controllers/system.controller.js';
import { createWeatherController } from './controllers/weather.controller.js';
import { createMigrationController } from './controllers/migration.controller.js';
import { createEmbedController } from './controllers/embed.controller.js';

export function createApp(config, overrides = {}) {
  const db = overrides.db ?? openDatabase(config.dbPath);
  const repos = createRepositories(db);

  const monitor = createMonitorService({ repos, logger, intervalSec: config.monitorIntervalSec });
  const authService = createAuthService({ repos, config });
  const appsService = createAppsService({ repos, monitor });
  const settingsService = createSettingsService({ repos });
  const wallpapersService = createWallpapersService({ repos, config });
  const systemService = createSystemService({ dataDir: config.dataDir });
  const usersService = createUsersService({ repos, config });
  const weatherService = createWeatherService({ logger, fetchImpl: overrides.fetchImpl });
  const migrationService = createMigrationService({ repos, db });
  const embedService = createEmbedService({ fetchImpl: overrides.fetchImpl });
  const auth = createAuthMiddleware({ authService, repos });

  const limits = { loginMax: 10, sensitiveMax: 20, weatherMax: 60, embedMax: 120, ...(overrides.rateLimits || {}) };
  const limiters = {
    login: createRateLimiter({ windowMs: 5 * 60 * 1000, max: limits.loginMax, message: '登录尝试过于频繁，请 5 分钟后再试' }),
    sensitive: createRateLimiter({ windowMs: 5 * 60 * 1000, max: limits.sensitiveMax }),
    weather: createRateLimiter({
      windowMs: 60 * 1000,
      max: limits.weatherMax,
      keyFn: (req) => req.user?.id || req.ip,
      message: '天气查询过于频繁，请稍后再试',
    }),
    embed: createRateLimiter({
      windowMs: 5 * 60 * 1000,
      max: limits.embedMax,
      keyFn: (req) => req.user?.id || req.ip,
      message: '嵌入检测过于频繁，请稍后再试',
    }),
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestContext);
  app.use(securityHeaders);
  app.use(express.json({ limit: '12mb' }));

  // ---------- API ----------
  const api = Router();
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use('/auth', createAuthController({ authService, usersService, config, auth, limiters }));
  api.use('/', createAppsController({ appsService, auth }));
  api.use('/', createSettingsController({ settingsService, wallpapersService, appsService, repos, auth }));
  api.use('/', createSystemController({ systemService, auth, repos }));
  api.use('/', createWeatherController({ weatherService, auth, limiters }));
  api.use('/', createMigrationController({ migrationService, auth, limiters }));
  api.use('/', createEmbedController({ embedService, auth, limiters }));
  api.use('/users', createUsersController({ usersService, auth }));
  api.use((_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: '接口不存在' } });
  });
  app.use('/api', api);

  // ---------- 前端静态资源（生产：由 Express 直接托管） ----------
  const webDist = config.webDist;
  const indexHtml = webDist ? path.join(webDist, 'index.html') : null;
  if (webDist && indexHtml && fs.existsSync(indexHtml)) {
    app.use(
      express.static(webDist, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      // GET / HEAD 均回退到 index.html（HEAD 供 uptime 探针 / 代理预检使用）
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api')) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, db, repos, monitor, services: { authService, appsService, settingsService, wallpapersService, systemService, usersService, weatherService, migrationService, embedService } };
}
