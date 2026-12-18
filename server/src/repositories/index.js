/** 仓储层：只负责数据访问，不含业务逻辑 */
import crypto from 'node:crypto';

export function createRepositories(db) {
  const now = () => new Date().toISOString();

  const users = {
    count() {
      return db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
    },
    findById(id) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(id) ?? null;
    },
    findByEmail(email) {
      return db.prepare('SELECT * FROM users WHERE email = ?').get(email) ?? null;
    },
    list() {
      return db.prepare('SELECT id, email, name, role, avatar_color, created_at FROM users ORDER BY created_at ASC').all();
    },
    create({ email, name, passwordHash, role }) {
      const id = crypto.randomUUID();
      const ts = now();
      db.prepare(
        'INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(id, email, name, passwordHash, role, ts, ts);
      return this.findById(id);
    },
    updateProfile(id, { name, avatarColor }) {
      const current = this.findById(id);
      if (!current) return null;
      db.prepare('UPDATE users SET name = ?, avatar_color = ?, updated_at = ? WHERE id = ?').run(
        name ?? current.name,
        avatarColor ?? current.avatar_color,
        now(),
        id,
      );
      return this.findById(id);
    },
    updatePassword(id, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(passwordHash, now(), id);
    },
    remove(id) {
      return db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;
    },
  };

  const tokens = {
    create({ userId, tokenHash, expiresAt, userAgent }) {
      db.prepare(
        'INSERT INTO refresh_tokens (user_id, token_hash, expires_at, created_at, user_agent) VALUES (?, ?, ?, ?, ?)',
      ).run(userId, tokenHash, expiresAt, Date.now(), userAgent ?? '');
    },
    findValidByHash(tokenHash) {
      return (
        db
          .prepare('SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?')
          .get(tokenHash, Date.now()) ?? null
      );
    },
    revokeByHash(tokenHash) {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').run(Date.now(), tokenHash);
    },
    revokeAllForUser(userId) {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(Date.now(), userId);
    },
    purgeExpired() {
      db.prepare('DELETE FROM refresh_tokens WHERE expires_at < ? OR revoked_at IS NOT NULL').run(Date.now() - 24 * 3600 * 1000);
    },
  };

  const groups = {
    listByUser(userId) {
      return db.prepare('SELECT * FROM groups WHERE user_id = ? ORDER BY sort_order ASC, id ASC').all(userId);
    },
    findForUser(id, userId) {
      return db.prepare('SELECT * FROM groups WHERE id = ? AND user_id = ?').get(id, userId) ?? null;
    },
    create(userId, { name, icon, color }) {
      const ts = now();
      const max = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM groups WHERE user_id = ?').get(userId).m;
      const r = db
        .prepare('INSERT INTO groups (user_id, name, icon, color, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(userId, name, icon, color, max + 1, ts, ts);
      return this.findForUser(Number(r.lastInsertRowid), userId);
    },
    update(id, userId, patch) {
      const cur = this.findForUser(id, userId);
      if (!cur) return null;
      db.prepare('UPDATE groups SET name = ?, icon = ?, color = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        patch.name ?? cur.name,
        patch.icon ?? cur.icon,
        patch.color ?? cur.color,
        now(),
        id,
        userId,
      );
      return this.findForUser(id, userId);
    },
    remove(id, userId) {
      return db.prepare('DELETE FROM groups WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
    },
    reorder(userId, ids) {
      const stmt = db.prepare('UPDATE groups SET sort_order = ?, updated_at = ? WHERE id = ? AND user_id = ?');
      const ts = now();
      ids.forEach((id, idx) => stmt.run(idx, ts, id, userId));
    },
  };

  const apps = {
    listByUser(userId) {
      return db
        .prepare(
          `SELECT a.*, COALESCE(s.state, 'unknown') AS status_state, s.status_code AS status_code,
                  s.latency_ms AS status_latency_ms, s.checked_at AS status_checked_at
           FROM apps a LEFT JOIN app_statuses s ON s.app_id = a.id
           WHERE a.user_id = ? ORDER BY a.sort_order ASC, a.id ASC`,
        )
        .all(userId);
    },
    findForUser(id, userId) {
      return (
        db
          .prepare(
            `SELECT a.*, COALESCE(s.state, 'unknown') AS status_state, s.status_code AS status_code,
                    s.latency_ms AS status_latency_ms, s.checked_at AS status_checked_at
             FROM apps a LEFT JOIN app_statuses s ON s.app_id = a.id
             WHERE a.id = ? AND a.user_id = ?`,
          )
          .get(id, userId) ?? null
      );
    },
    create(userId, data) {
      const ts = now();
      const max = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM apps WHERE user_id = ?').get(userId).m;
      const r = db
        .prepare(
          `INSERT INTO apps (user_id, group_id, name, description, url, lan_url, open_mode, icon_type, icon, color,
             show_on_desktop, pin_to_dock, monitor, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          userId,
          data.groupId ?? null,
          data.name,
          data.description,
          data.url,
          data.lanUrl,
          data.openMode,
          data.iconType,
          data.icon,
          data.color,
          data.showOnDesktop ? 1 : 0,
          data.pinToDock ? 1 : 0,
          data.monitor ? 1 : 0,
          max + 1,
          ts,
          ts,
        );
      return this.findForUser(Number(r.lastInsertRowid), userId);
    },
    update(id, userId, patch) {
      const cur = this.findForUser(id, userId);
      if (!cur) return null;
      const pick = (key, col, transform = (v) => v) => (patch[key] !== undefined ? transform(patch[key]) : cur[col]);
      db.prepare(
        `UPDATE apps SET group_id = ?, name = ?, description = ?, url = ?, lan_url = ?, open_mode = ?, icon_type = ?,
           icon = ?, color = ?, show_on_desktop = ?, pin_to_dock = ?, monitor = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
      ).run(
        pick('groupId', 'group_id'),
        pick('name', 'name'),
        pick('description', 'description'),
        pick('url', 'url'),
        pick('lanUrl', 'lan_url'),
        pick('openMode', 'open_mode'),
        pick('iconType', 'icon_type'),
        pick('icon', 'icon'),
        pick('color', 'color'),
        pick('showOnDesktop', 'show_on_desktop', (v) => (v ? 1 : 0)),
        pick('pinToDock', 'pin_to_dock', (v) => (v ? 1 : 0)),
        pick('monitor', 'monitor', (v) => (v ? 1 : 0)),
        now(),
        id,
        userId,
      );
      return this.findForUser(id, userId);
    },
    remove(id, userId) {
      return db.prepare('DELETE FROM apps WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
    },
    reorder(userId, ids) {
      const stmt = db.prepare('UPDATE apps SET sort_order = ?, updated_at = ? WHERE id = ? AND user_id = ?');
      const ts = now();
      ids.forEach((id, idx) => stmt.run(idx, ts, id, userId));
    },
    setStatus(appId, { state, statusCode, latencyMs }) {
      db.prepare(
        `INSERT INTO app_statuses (app_id, state, status_code, latency_ms, checked_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(app_id) DO UPDATE SET state = excluded.state, status_code = excluded.status_code,
           latency_ms = excluded.latency_ms, checked_at = excluded.checked_at`,
      ).run(appId, state, statusCode, latencyMs, Date.now());
    },
    findById(id) {
      return db.prepare('SELECT * FROM apps WHERE id = ?').get(id) ?? null;
    },
    listMonitored() {
      return db.prepare('SELECT id, user_id, url, name, monitor FROM apps WHERE monitor = 1').all();
    },
  };

  const settings = {
    get(userId) {
      const row = db.prepare('SELECT data FROM settings WHERE user_id = ?').get(userId);
      if (!row) return {};
      try {
        return JSON.parse(row.data);
      } catch {
        return {};
      }
    },
    save(userId, data) {
      db.prepare(
        `INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      ).run(userId, JSON.stringify(data), now());
    },
  };

  const wallpapers = {
    listByUser(userId) {
      return db.prepare('SELECT id, name, mime, token, created_at FROM wallpapers WHERE user_id = ? ORDER BY id DESC').all(userId);
    },
    findForUser(id, userId) {
      return db.prepare('SELECT * FROM wallpapers WHERE id = ? AND user_id = ?').get(id, userId) ?? null;
    },
    findById(id) {
      return db.prepare('SELECT * FROM wallpapers WHERE id = ?').get(id) ?? null;
    },
    findByToken(token) {
      return db.prepare('SELECT * FROM wallpapers WHERE token = ?').get(token) ?? null;
    },
    create(userId, { name, mime, file, token }) {
      const r = db
        .prepare('INSERT INTO wallpapers (user_id, name, mime, file, token, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(userId, name, mime, file, token, now());
      return this.findForUser(Number(r.lastInsertRowid), userId);
    },
    remove(id, userId) {
      const row = this.findForUser(id, userId);
      if (!row) return null;
      db.prepare('DELETE FROM wallpapers WHERE id = ? AND user_id = ?').run(id, userId);
      return row;
    },
  };

  return { users, tokens, groups, apps, settings, wallpapers, now };
}
