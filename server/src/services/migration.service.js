/**
 * SunPanel 配置迁移：只识别「分组」与「链接」，写入现有 groups / apps 表。
 *
 * 设计约束（重要）：
 * - 不改动本项目任何数据结构、字段格式、schema 或既有业务逻辑；本模块只新增数据行。
 * - 只导入分组名、链接名、URL、局域网 URL、描述、分组归属与顺序；
 *   图标 / 背景色 / 卡片样式 / 打开方式 / 用户与设置 / md5 等一律忽略。
 * - 缺失字段一律使用本项目 appCreateSchema 的默认值，不引入 SunPanel 私有取值。
 * - 全程不发起任何外链请求（仅做字符串与 URL 语法校验），写入走仓储层，不触发监控探测。
 */
import { z } from 'zod';
import { badRequest } from '../lib/errors.js';
import { withTransaction } from '../db.js';

const IMPORT_APP_NAME = 'Sun-Panel-Config';
const MAX_GROUPS = 200;
const MAX_LINKS = 2000;
const SORT_UNSET = 9999;

/** 与 appCreateSchema 保持一致的导入默认值 */
const DEFAULTS = Object.freeze({
  groupIcon: 'folder',
  groupColor: '#0a84ff',
  openMode: 'iframe',
  iconType: 'letter',
  icon: '',
  color: '#0a84ff',
  showOnDesktop: true,
  pinToDock: false,
  monitor: true,
});

const sunPanelSchema = z
  .object({
    appName: z.literal(IMPORT_APP_NAME),
    appVersion: z.string().optional().default(''),
    exportTime: z.string().optional().default(''),
    icons: z.array(z.unknown()).max(MAX_GROUPS, `分组数量超过 ${MAX_GROUPS} 个上限`),
  })
  .passthrough();

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** 仅做语法校验，不发请求；与 schemas.js 的 httpUrl 规则一致 */
function isHttpUrl(v) {
  if (typeof v !== 'string' || !v || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** SunPanel sort：9999 / 非法值视为「未设置」，排到末尾；同值保持导出数组原顺序 */
function sunSort(v) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n >= SORT_UNSET) return Number.MAX_SAFE_INTEGER;
  return n;
}

function stableSort(items, keyOf) {
  return items
    .map((value, index) => ({ value, index, key: keyOf(value) }))
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map((x) => x.value);
}

/**
 * 解析并规范化 SunPanel 导出内容。
 * @returns {{source: {appName: string, appVersion: string, exportTime: string},
 *            groups: Array<{name: string, links: Array<{name: string, url: string, lanUrl: string, description: string}>}>,
 *            skipped: Array<{group: string, name: string, url: string, reason: string}>}}
 */
export function parseSunPanel(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw badRequest('导入内容需为 SunPanel 导出的 JSON 对象');
  }
  const result = sunPanelSchema.safeParse(raw);
  if (!result.success) {
    const msg = result.error.issues[0]?.message || '配置结构不合法';
    throw badRequest(`不是有效的 SunPanel 导出配置：${msg}`);
  }

  const source = {
    appName: result.data.appName,
    appVersion: result.data.appVersion,
    exportTime: result.data.exportTime,
  };
  const groups = [];
  const skipped = [];
  let linkTotal = 0;

  for (const rawGroup of stableSort(result.data.icons, (g) => sunSort(g?.sort))) {
    const g = rawGroup && typeof rawGroup === 'object' ? rawGroup : {};
    const groupName = str(g.title).slice(0, 40);
    if (!groupName) {
      skipped.push({ group: '', name: '', url: '', reason: '分组名为空' });
      continue;
    }
    const children = Array.isArray(g.children) ? g.children : [];
    const links = [];

    for (const rawLink of stableSort(children, (c) => sunSort(c?.sort))) {
      linkTotal += 1;
      if (linkTotal > MAX_LINKS) throw badRequest(`链接数量超过 ${MAX_LINKS} 条上限`);
      const c = rawLink && typeof rawLink === 'object' ? rawLink : {};
      const name = str(c.title).slice(0, 40);
      const url = str(c.url);
      if (!name) {
        skipped.push({ group: groupName, name: '', url: url.slice(0, 120), reason: '链接名称为空' });
        continue;
      }
      if (!isHttpUrl(url)) {
        skipped.push({ group: groupName, name, url: url.slice(0, 120), reason: '地址非法（需 http(s) 合法 URL）' });
        continue;
      }
      const lan = str(c.lanUrl);
      links.push({
        name,
        url,
        lanUrl: isHttpUrl(lan) ? lan : '',
        description: str(c.description).slice(0, 200),
      });
    }
    groups.push({ name: groupName, links });
  }

  return { source, groups, skipped };
}

function summarize(groups, skipped) {
  const links = groups.flatMap((g) => g.links);
  return {
    groupCount: groups.length,
    existingGroupCount: groups.filter((g) => g.existing).length,
    newGroupCount: groups.filter((g) => !g.existing).length,
    linkCount: links.length,
    importableCount: links.filter((l) => !l.duplicate).length,
    duplicateCount: links.filter((l) => l.duplicate).length,
    skippedCount: skipped.length,
  };
}

export function createMigrationService({ repos, db }) {
  /** 生成导入计划（只读）：标注同名分组与重复 URL，不写库 */
  function buildPlan(userId, raw) {
    const parsed = parseSunPanel(raw);
    const groupIds = new Map(repos.groups.listByUser(userId).map((g) => [g.name, g.id]));
    const plannedNew = new Set();
    const urls = new Set(repos.apps.listByUser(userId).map((a) => a.url));

    const groups = parsed.groups.map((g) => {
      const knownId = groupIds.get(g.name) ?? null;
      const existing = knownId !== null;
      // 同名分组在本次导入中复用同一个（已存在或本次新建的）分组
      const reusePlanned = !existing && plannedNew.has(g.name);
      if (!existing) plannedNew.add(g.name);
      const links = g.links.map((l) => {
        const duplicate = urls.has(l.url);
        if (!duplicate) urls.add(l.url);
        return { ...l, duplicate };
      });
      return { name: g.name, existing, existingId: existing ? knownId : null, reusePlanned, links };
    });

    return { source: parsed.source, groups, skipped: parsed.skipped, summary: summarize(groups, parsed.skipped) };
  }

  return {
    preview(userId, raw) {
      return buildPlan(userId, raw);
    },

    /** 事务内执行：同名分组复用、重复 URL 跳过、其余追加；失败全部回滚 */
    apply(userId, raw) {
      return withTransaction(db, () => {
        const plan = buildPlan(userId, raw);
        const groupIds = new Map(repos.groups.listByUser(userId).map((g) => [g.name, g.id]));
        const createdGroupIds = [];
        const createdAppIds = [];

        for (const g of plan.groups) {
          const importable = g.links.filter((l) => !l.duplicate);
          if (importable.length === 0 && groupIds.has(g.name)) continue;
          let gid = groupIds.get(g.name) ?? null;
          // 空分组不新建（避免产生无内容的分组）
          if (gid === null && importable.length > 0) {
            gid = repos.groups.create(userId, { name: g.name, icon: DEFAULTS.groupIcon, color: DEFAULTS.groupColor }).id;
            groupIds.set(g.name, gid);
            createdGroupIds.push(gid);
          }
          if (gid === null) continue;
          for (const l of importable) {
            const row = repos.apps.create(userId, {
              groupId: gid,
              name: l.name,
              description: l.description,
              url: l.url,
              lanUrl: l.lanUrl,
              openMode: DEFAULTS.openMode,
              iconType: DEFAULTS.iconType,
              icon: DEFAULTS.icon,
              color: DEFAULTS.color,
              showOnDesktop: DEFAULTS.showOnDesktop,
              pinToDock: DEFAULTS.pinToDock,
              monitor: DEFAULTS.monitor,
            });
            createdAppIds.push(row.id);
          }
        }

        return {
          createdGroupIds,
          createdAppIds,
          createdGroups: createdGroupIds.length,
          createdApps: createdAppIds.length,
          summary: plan.summary,
          skipped: plan.skipped,
        };
      });
    },
  };
}
