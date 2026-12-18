/** 用户管理服务（仅管理员可调用） */
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { hashPassword, randomColor } from '../lib/crypto.js';
import { publicUser } from './auth.service.js';

export function createUsersService({ repos }) {
  const { users, groups, tokens } = repos;

  return {
    list() {
      return users.list().map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        avatarColor: u.avatar_color,
        createdAt: u.created_at,
      }));
    },

    create({ email, name, password, role }) {
      if (users.findByEmail(email)) throw conflict('该邮箱已被注册', 'EMAIL_TAKEN');
      const user = users.create({ email, name, passwordHash: hashPassword(password), role });
      groups.create(user.id, { name: '常用服务', icon: 'star', color: '#0a84ff' });
      return publicUser(user);
    },

    remove(actorId, targetId) {
      if (actorId === targetId) throw badRequest('不能删除当前登录的账号');
      const target = users.findById(targetId);
      if (!target) throw notFound('用户不存在');
      tokens.revokeAllForUser(targetId);
      users.remove(targetId);
    },

    /** 修改自己的资料 */
    updateSelf(userId, patch) {
      const row = users.updateProfile(userId, patch);
      return publicUser(row);
    },
  };
}
