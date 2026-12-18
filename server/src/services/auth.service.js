/** 认证服务：scrypt 密码、JWT 短期访问令牌、服务端可撤销 Refresh Token 轮换 */
import jwt from 'jsonwebtoken';
import { AppError, conflict, unauthorized } from '../lib/errors.js';
import { generateRefreshToken, hashPassword, sha256, verifyPassword } from '../lib/crypto.js';

export function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    avatarColor: u.avatar_color,
    createdAt: u.created_at,
  };
}

export function createAuthService({ repos, config }) {
  const { users, tokens, groups } = repos;
  const ISSUER = 'genisorc-panel';

  function signAccessToken(user) {
    return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: config.accessTokenTtlSec,
      issuer: ISSUER,
      audience: 'genisorc-panel-web',
    });
  }

  function issueRefreshToken(userId, userAgent) {
    const raw = generateRefreshToken();
    tokens.create({
      userId,
      tokenHash: sha256(raw),
      expiresAt: Date.now() + config.refreshTokenTtlSec * 1000,
      userAgent: (userAgent || '').slice(0, 200),
    });
    return raw;
  }

  function createSession(user, userAgent) {
    return {
      accessToken: signAccessToken(user),
      refreshToken: issueRefreshToken(user.id, userAgent),
      expiresIn: config.accessTokenTtlSec,
      user: publicUser(user),
    };
  }

  return {
    isInitialized() {
      return users.count() > 0;
    },

    setup({ email, name, password, userAgent }) {
      if (users.count() > 0) {
        throw conflict('系统已完成初始化，请直接登录', 'ALREADY_INITIALIZED');
      }
      const user = users.create({ email, name: name || '管理员', passwordHash: hashPassword(password), role: 'admin' });
      groups.create(user.id, { name: '常用服务', icon: 'star', color: '#0a84ff' });
      groups.create(user.id, { name: 'NAS 与工具', icon: 'server', color: '#30d158' });
      return createSession(user, userAgent);
    },

    login({ email, password, userAgent }) {
      const user = users.findByEmail(email);
      // 无论邮箱是否存在都执行一次哈希比较，降低时序侧信道泄露
      const stored = user ? user.password_hash : 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);
      const ok = verifyPassword(password, stored);
      if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', '邮箱或密码不正确');
      return createSession(user, userAgent);
    },

    refresh(rawRefreshToken, userAgent) {
      if (!rawRefreshToken) throw unauthorized('缺少刷新凭据');
      const hash = sha256(rawRefreshToken);
      const row = tokens.findValidByHash(hash);
      if (!row) throw unauthorized('登录已过期，请重新登录');
      const user = users.findById(row.user_id);
      if (!user) throw unauthorized('账号不存在');
      // 轮换：旧 Refresh Token 立即失效，签发新令牌对
      tokens.revokeByHash(hash);
      return createSession(user, userAgent);
    },

    logout(rawRefreshToken) {
      if (rawRefreshToken) tokens.revokeByHash(sha256(rawRefreshToken));
    },

    verifyAccessToken(token) {
      try {
        const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER, audience: 'genisorc-panel-web' });
        return { userId: payload.sub, role: payload.role };
      } catch {
        throw unauthorized('登录已过期，请重新登录');
      }
    },

    changePassword(userId, { currentPassword, newPassword }) {
      const user = users.findById(userId);
      if (!user) throw unauthorized();
      if (!verifyPassword(currentPassword, user.password_hash)) {
        throw new AppError(400, 'INVALID_CURRENT_PASSWORD', '当前密码不正确');
      }
      users.updatePassword(userId, hashPassword(newPassword));
      tokens.revokeAllForUser(userId);
    },
  };
}
