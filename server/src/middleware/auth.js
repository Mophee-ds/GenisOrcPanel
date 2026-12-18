/** 鉴权中间件：校验 Bearer 访问令牌，加载用户到 req.user */
import { unauthorized, forbidden } from '../lib/errors.js';

export function createAuthMiddleware({ authService, repos }) {
  return {
    requireAuth(req, _res, next) {
      try {
        const header = req.headers.authorization || '';
        const [scheme, token] = header.split(' ');
        if (scheme !== 'Bearer' || !token) throw unauthorized('请先登录');
        const { userId } = authService.verifyAccessToken(token);
        const user = repos.users.findById(userId);
        if (!user) throw unauthorized('账号不存在或已被删除');
        req.user = user;
        next();
      } catch (err) {
        next(err);
      }
    },
    requireAdmin(req, _res, next) {
      if (!req.user || req.user.role !== 'admin') return next(forbidden('仅管理员可执行此操作'));
      next();
    },
  };
}
