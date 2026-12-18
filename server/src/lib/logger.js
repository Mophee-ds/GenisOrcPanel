/** 结构化 JSON 日志：每条日志都携带 requestId，不记录密码/令牌等敏感信息 */

const SENSITIVE_KEYS = /^(password|newPassword|currentPassword|token|accessToken|refreshToken|authorization|cookie|secret)$/i;

function redact(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redact);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.test(k) ? '[redacted]' : redact(v);
  }
  return out;
}

function write(level, msg, fields) {
  const entry = { ts: new Date().toISOString(), level, msg, ...(fields ? redact(fields) : {}) };
  const line = JSON.stringify(entry) + '\n';
  if (level === 'error') process.stderr.write(line);
  else process.stdout.write(line);
}

export const logger = {
  info: (msg, fields) => write('info', msg, fields),
  warn: (msg, fields) => write('warn', msg, fields),
  error: (msg, fields) => write('error', msg, fields),
  debug: (msg, fields) => {
    if (process.env.LOG_LEVEL === 'debug') write('debug', msg, fields);
  },
};
