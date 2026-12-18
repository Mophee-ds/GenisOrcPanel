/** 应用可用性探测：定时并发探测各应用 URL，结果写入 app_statuses */
import { serializeApp } from './apps.service.js';
import { notFound } from '../lib/errors.js';

const CONCURRENCY = 6;

export function createMonitorService({ repos, logger, intervalSec }) {
  let timer = null;
  let sweeping = false;

  async function probe(url) {
    const started = performance.now();
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
        headers: { 'user-agent': 'GenisOrcPanel-Monitor/1.0', accept: '*/*' },
      });
      const latencyMs = Math.round(performance.now() - started);
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      const state = res.status >= 500 ? 'down' : 'up';
      return { state, statusCode: res.status, latencyMs };
    } catch {
      return { state: 'down', statusCode: null, latencyMs: Math.round(performance.now() - started) };
    }
  }

  async function checkApp(app) {
    if (!app || !app.monitor) return null;
    const result = await probe(app.url);
    repos.apps.setStatus(app.id, result);
    return result;
  }

  async function checkOne(appId) {
    const app = repos.apps.findById(appId);
    if (!app) return null;
    const result = await checkApp(app);
    if (result) logger.debug('monitor.check_one', { appId, ...result });
    return result;
  }

  async function checkAll() {
    if (sweeping) return;
    sweeping = true;
    try {
      const list = repos.apps.listMonitored();
      let cursor = 0;
      const workers = Array.from({ length: Math.min(CONCURRENCY, list.length) }, async () => {
        while (cursor < list.length) {
          const app = list[cursor++];
          try {
            await checkApp(app);
          } catch (err) {
            logger.warn('monitor.check_failed', { appId: app.id, error: err.message });
          }
        }
      });
      await Promise.all(workers);
    } finally {
      sweeping = false;
    }
  }

  return {
    start() {
      if (timer) return;
      timer = setInterval(() => {
        checkAll().catch((err) => logger.error('monitor.sweep_failed', { error: err.message }));
      }, intervalSec * 1000);
      timer.unref?.();
      // 启动后稍后做首轮探测，不阻塞服务就绪
      setTimeout(() => {
        checkAll().catch(() => {});
      }, 1200).unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    checkAll,
    checkOne,
    /** 手动探测并返回最新应用视图 */
    async checkAndReport(userId, appId) {
      const row = repos.apps.findForUser(appId, userId);
      if (!row) throw notFound('应用不存在');
      await checkOne(appId);
      return serializeApp(repos.apps.findForUser(appId, userId));
    },
  };
}
