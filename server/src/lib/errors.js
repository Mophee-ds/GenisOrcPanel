/** 类型化错误体系：服务层抛出 AppError，全局处理器统一转换为规范 JSON */

export class AppError extends Error {
  /**
   * @param {number} status HTTP 状态码
   * @param {string} code 机器可读错误码
   * @param {string} message 面向用户的中文提示
   * @param {unknown} [details] 可选细节（字段级校验错误等）
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.expose = true;
  }
}

export const badRequest = (message, details) => new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = '未登录或登录已过期') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = '没有权限执行此操作') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = '资源不存在') => new AppError(404, 'NOT_FOUND', message);
export const conflict = (message, code = 'CONFLICT') => new AppError(409, code, message);
export const tooMany = (message = '请求过于频繁，请稍后再试') => new AppError(429, 'TOO_MANY_REQUESTS', message);
export const payloadTooLarge = (message = '内容过大') => new AppError(413, 'PAYLOAD_TOO_LARGE', message);
