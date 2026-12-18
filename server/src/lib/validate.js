/** zod 校验辅助：校验失败统一抛出 400 + 字段级错误 */
import { ZodError } from 'zod';
import { AppError } from './errors.js';
import { formatZodIssues } from './schemas.js';

export function parse(schema, data) {
  try {
    return schema.parse(data);
  } catch (err) {
    if (err instanceof ZodError) {
      const details = formatZodIssues(err);
      throw new AppError(400, 'VALIDATION_ERROR', details[0]?.message || '请求参数不合法', details);
    }
    throw err;
  }
}

export function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'ID 不合法');
  return id;
}
