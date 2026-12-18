/** 应用/分组服务：资源归属校验、字段映射、排序与状态联动 */
import { notFound } from '../lib/errors.js';

export function serializeApp(row) {
  return {
    id: row.id,
    groupId: row.group_id,
    name: row.name,
    description: row.description,
    url: row.url,
    lanUrl: row.lan_url,
    openMode: row.open_mode,
    iconType: row.icon_type,
    icon: row.icon,
    color: row.color,
    showOnDesktop: !!row.show_on_desktop,
    pinToDock: !!row.pin_to_dock,
    monitor: !!row.monitor,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: {
      state: row.status_state || 'unknown',
      statusCode: row.status_code ?? null,
      latencyMs: row.status_latency_ms ?? null,
      checkedAt: row.status_checked_at ?? null,
    },
  };
}

export function serializeGroup(row) {
  return { id: row.id, name: row.name, icon: row.icon, color: row.color, sortOrder: row.sort_order, createdAt: row.created_at };
}

export function createAppsService({ repos, monitor }) {
  const { groups, apps } = repos;

  function assertGroupOwned(userId, groupId) {
    if (groupId === null || groupId === undefined) return null;
    const g = groups.findForUser(groupId, userId);
    if (!g) throw notFound('所选分组不存在');
    return g.id;
  }

  return {
    listGroups(userId) {
      return groups.listByUser(userId).map(serializeGroup);
    },

    createGroup(userId, data) {
      return serializeGroup(groups.create(userId, data));
    },

    updateGroup(userId, id, patch) {
      const row = groups.update(id, userId, patch);
      if (!row) throw notFound('分组不存在');
      return serializeGroup(row);
    },

    deleteGroup(userId, id) {
      if (!groups.remove(id, userId)) throw notFound('分组不存在');
    },

    reorderGroups(userId, ids) {
      const owned = new Set(groups.listByUser(userId).map((g) => g.id));
      const valid = ids.filter((id) => owned.has(id));
      groups.reorder(userId, valid);
      return this.listGroups(userId);
    },

    listApps(userId) {
      return apps.listByUser(userId).map(serializeApp);
    },

    getApp(userId, id) {
      const row = apps.findForUser(id, userId);
      if (!row) throw notFound('应用不存在');
      return serializeApp(row);
    },

    createApp(userId, data) {
      const groupId = assertGroupOwned(userId, data.groupId ?? null);
      const row = apps.create(userId, { ...data, groupId, lanUrl: data.lanUrl ?? '' });
      if (row.monitor) monitor?.checkOne(row.id).catch(() => {});
      return serializeApp(row);
    },

    updateApp(userId, id, patch) {
      const cur = apps.findForUser(id, userId);
      if (!cur) throw notFound('应用不存在');
      const next = { ...patch };
      if (next.groupId !== undefined) next.groupId = assertGroupOwned(userId, next.groupId);
      if (next.lanUrl === undefined) delete next.lanUrl;
      const row = apps.update(id, userId, next);
      monitor?.checkOne(id).catch(() => {});
      return serializeApp(row);
    },

    deleteApp(userId, id) {
      if (!apps.remove(id, userId)) throw notFound('应用不存在');
    },

    reorderApps(userId, ids) {
      const owned = new Set(apps.listByUser(userId).map((a) => a.id));
      apps.reorder(userId, ids.filter((id) => owned.has(id)));
      return this.listApps(userId);
    },

    async checkApp(userId, id) {
      if (!monitor) throw notFound('应用不存在');
      return monitor.checkAndReport(userId, id);
    },
  };
}
