/** 进程入口：加载配置 → 启动 HTTP 服务 → 启动监控 → 优雅停机 */
import fs from 'node:fs';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { logger } from './lib/logger.js';

const config = loadConfig();
const ctx = createApp(config);
const { app, db, monitor } = ctx;

const server = app.listen(config.port, config.host, () => {
  logger.info('server.started', {
    host: config.host,
    port: config.port,
    env: config.nodeEnv,
    webDist: config.webDist,
    webDistExists: !!(config.webDist && fs.existsSync(config.webDist)),
  });
});

monitor.start();

// 定期清理过期 Refresh Token
const purgeTimer = setInterval(() => {
  try {
    ctx.repos.tokens.purgeExpired();
  } catch (err) {
    logger.warn('tokens.purge_failed', { error: err.message });
  }
}, 6 * 3600 * 1000);
purgeTimer.unref();

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('server.stopping', { signal });
  monitor.stop();
  clearInterval(purgeTimer);
  const force = setTimeout(() => {
    logger.error('server.force_exit', {});
    process.exit(1);
  }, 10_000);
  force.unref();
  server.close(() => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    logger.info('server.stopped', {});
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('process.unhandled_rejection', { message: String(reason) });
});
