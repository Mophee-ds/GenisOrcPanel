/** 全局错误处理：AppError → 规范 JSON；未知错误 → 500 且不泄露内部细节 */
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `接口不存在: ${req.method} ${req.path}`));
}

export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return;
  if (err instanceof AppError) {
    logger.warn('http.error', { requestId: req.id, code: err.code, status: err.status, message: err.message });
    res.status(err.status).json({ ok: false, error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // body-parser 抛出的 JSON 解析错误 / 体积超限
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ ok: false, error: { code: 'INVALID_JSON', message: '请求体不是合法的 JSON' } });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ ok: false, error: { code: 'PAYLOAD_TOO_LARGE', message: '请求体过大' } });
    return;
  }
  logger.error('http.unhandled_error', { requestId: req.id, message: err?.message, stack: err?.stack });
  res.status(500).json({ ok: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误，请稍后再试' } });
}
