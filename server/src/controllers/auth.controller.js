/** 认证控制器：只做请求解析 → 调用服务 → 格式化响应，不含业务逻辑 */
import { Router } from 'express';
import { parse } from '../lib/validate.js';
import { setupSchema, loginSchema, updateMeSchema, changePasswordSchema } from '../lib/schemas.js';
import { publicUser } from '../services/auth.service.js';
import { REFRESH_COOKIE, parseCookies, refreshCookie, clearRefreshCookie, isSecureRequest } from '../lib/cookies.js';

export function createAuthController({ authService, usersService, config, auth, limiters }) {
  const router = Router();

  const sessionBody = (session) => ({
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
    user: session.user,
  });

  router.get('/status', (req, res) => {
    res.json({ ok: true, data: { initialized: authService.isInitialized() } });
  });

  router.post('/setup', limiters.sensitive, (req, res) => {
    const input = parse(setupSchema, req.body);
    const session = authService.setup({ ...input, userAgent: req.headers['user-agent'] || '' });
    res.setHeader('Set-Cookie', refreshCookie(session.refreshToken, config.refreshTokenTtlSec, isSecureRequest(req)));
    res.status(201).json({ ok: true, data: sessionBody(session) });
  });

  router.post('/login', limiters.login, (req, res) => {
    const input = parse(loginSchema, req.body);
    const session = authService.login({ ...input, userAgent: req.headers['user-agent'] || '' });
    res.setHeader('Set-Cookie', refreshCookie(session.refreshToken, config.refreshTokenTtlSec, isSecureRequest(req)));
    res.json({ ok: true, data: sessionBody(session) });
  });

  router.post('/refresh', limiters.sensitive, (req, res) => {
    const raw = parseCookies(req.headers.cookie)[REFRESH_COOKIE];
    const session = authService.refresh(raw, req.headers['user-agent'] || '');
    res.setHeader('Set-Cookie', refreshCookie(session.refreshToken, config.refreshTokenTtlSec, isSecureRequest(req)));
    res.json({ ok: true, data: sessionBody(session) });
  });

  router.post('/logout', (req, res) => {
    const raw = parseCookies(req.headers.cookie)[REFRESH_COOKIE];
    authService.logout(raw);
    res.setHeader('Set-Cookie', clearRefreshCookie(isSecureRequest(req)));
    res.json({ ok: true, data: { loggedOut: true } });
  });

  router.get('/me', auth.requireAuth, (req, res) => {
    res.json({ ok: true, data: { user: publicUser(req.user) } });
  });

  router.patch('/me', auth.requireAuth, (req, res) => {
    const patch = parse(updateMeSchema, req.body);
    const user = usersService.updateSelf(req.user.id, patch);
    res.json({ ok: true, data: { user } });
  });

  router.post('/change-password', auth.requireAuth, limiters.sensitive, (req, res) => {
    const input = parse(changePasswordSchema, req.body);
    authService.changePassword(req.user.id, input);
    res.setHeader('Set-Cookie', clearRefreshCookie(isSecureRequest(req)));
    res.json({ ok: true, data: { changed: true, message: '密码已修改，请重新登录' } });
  });

  return router;
}
