/** 内存固定窗口限流器（按 key 分桶，定期清理） */
import { tooMany } from '../lib/errors.js';

export function createRateLimiter({ windowMs, max, keyFn = (req) => req.ip, message }) {
  const buckets = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }, windowMs);
  cleanup.unref?.();

  return function rateLimit(req, _res, next) {
    const key = keyFn(req);
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > max) return next(tooMany(message));
    next();
  };
}
