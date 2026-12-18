/** 集中配置：全部来自环境变量，启动时校验并快速失败 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function parsePositiveInt(raw, fallback, name, min, max) {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`配置错误: ${name} 必须是 ${min}-${max} 的整数，当前值 "${raw}"`);
  }
  return n;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  // 0 表示由操作系统分配随机端口（测试/嵌入场景合法）
  const port = parsePositiveInt(env.PORT, 8080, 'PORT', 0, 65535);
  const host = env.HOST || '0.0.0.0';
  const dataDir = path.resolve(env.DATA_DIR || './data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'wallpapers'), { recursive: true });

  let jwtSecret = env.JWT_SECRET || '';
  if (jwtSecret) {
    if (jwtSecret.length < 32) {
      throw new Error('配置错误: JWT_SECRET 长度至少 32 个字符');
    }
  } else {
    // 未显式配置时：使用并持久化一份随机密钥（仅开发/零配置场景，生产环境建议通过环境变量注入）
    const secretFile = path.join(dataDir, '.jwt_secret');
    if (fs.existsSync(secretFile)) {
      jwtSecret = fs.readFileSync(secretFile, 'utf8').trim();
    } else {
      jwtSecret = crypto.randomBytes(48).toString('hex');
      fs.writeFileSync(secretFile, jwtSecret, { mode: 0o600 });
    }
    if (nodeEnv === 'production') {
      // 结构化 warn 由 logger 接管前的最早阶段，直接输出到 stderr
      process.stderr.write(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), msg: 'JWT_SECRET 未设置，已使用数据目录中的自动生成密钥（建议在生产环境通过环境变量注入）' }) + '\n');
    }
  }

  return Object.freeze({
    nodeEnv,
    isProd: nodeEnv === 'production',
    port,
    host,
    dataDir,
    wallpapersDir: path.join(dataDir, 'wallpapers'),
    dbPath: path.join(dataDir, 'genisorc-panel.db'),
    jwtSecret,
    accessTokenTtlSec: parsePositiveInt(env.ACCESS_TOKEN_TTL_SEC, 900, 'ACCESS_TOKEN_TTL_SEC', 60, 86400),
    refreshTokenTtlSec: parsePositiveInt(env.REFRESH_TOKEN_TTL_SEC, 30 * 24 * 3600, 'REFRESH_TOKEN_TTL_SEC', 3600, 365 * 24 * 3600),
    monitorIntervalSec: parsePositiveInt(env.MONITOR_INTERVAL_SEC, 30, 'MONITOR_INTERVAL_SEC', 5, 3600),
    webDist: env.WEB_DIST ? path.resolve(env.WEB_DIST) : null,
  });
}
