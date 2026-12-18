import { useMemo, useState } from 'react';
import { Check, Plus, Trash2, Wand2, X } from 'lucide-react';
import { ApiError, dataApi } from '../api';
import type { AppItem, Group } from '../types';
import { ACCENT_COLORS, cx } from '../utils';
import AppIcon from './AppIcon';

interface Props {
  app: AppItem | null;
  /** 新建时的默认分组（从桌面某个分组页的「添加」进入时带入） */
  defaultGroupId?: number | null;
  groups: Group[];
  onGroupCreated: (g: Group) => void;
  onSaved: (app: AppItem, isNew: boolean) => void;
  onDeleted: (id: number) => void;
  onClose: () => void;
}

const EMOJIS = ['🏠', '📁', '🔧', '📊', '🎬', '🎵', '📷', '☁️', '🔒', '💬', '🎮', '📝', '🖥️', '🗄️', '📦', '🧭', '⚡', '🌐', '🤖', '🔔', '📚', '🛒', '📡', '⭐'];

function validHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function AppEditor({ app, defaultGroupId, groups, onGroupCreated, onSaved, onDeleted, onClose }: Props) {
  const isNew = !app;
  const [name, setName] = useState(app?.name ?? '');
  const [description, setDescription] = useState(app?.description ?? '');
  const [groupId, setGroupId] = useState<number | null>(app ? app.groupId : defaultGroupId !== undefined ? defaultGroupId : groups[0]?.id ?? null);
  const [url, setUrl] = useState(app?.url ?? '');
  const [lanUrl, setLanUrl] = useState(app?.lanUrl ?? '');
  const [iconType, setIconType] = useState<AppItem['iconType']>(app?.iconType ?? 'letter');
  const [icon, setIcon] = useState(app?.icon ?? '');
  const [color, setColor] = useState(app?.color ?? '#0a84ff');
  const [showOnDesktop, setShowOnDesktop] = useState(app?.showOnDesktop ?? true);
  const [monitor, setMonitor] = useState(app?.monitor ?? true);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);

  const preview = useMemo(
    () => ({ name: name || '应用', iconType, icon: iconType === 'url' ? icon : icon, color }),
    [name, iconType, icon, color],
  );

  function switchIconType(t: AppItem['iconType']) {
    setIconType(t);
    if (t === 'letter') setIcon('');
  }

  async function createGroupInline() {
    const n = newGroupName.trim();
    if (!n || groupBusy) return;
    setGroupBusy(true);
    try {
      const { group } = await dataApi.createGroup({ name: n });
      onGroupCreated(group);
      setGroupId(group.id);
      setNewGroupName('');
      setNewGroupOpen(false);
    } catch (e) {
      setErrors([e instanceof ApiError ? e.message : '创建分组失败']);
    } finally {
      setGroupBusy(false);
    }
  }

  function fillFavicon() {
    if (!validHttpUrl(url.trim())) {
      setErrors(['请先填写合法的访问地址（http/https），再自动填入图标']);
      return;
    }
    try {
      const origin = new URL(url.trim()).origin;
      setIconType('url');
      setIcon(`${origin}/favicon.ico`);
      setErrors([]);
    } catch {
      setErrors(['地址格式不正确，无法推导图标地址']);
    }
  }

  async function save() {
    if (saving) return;
    const errs: string[] = [];
    if (!name.trim()) errs.push('请填写应用名称');
    if (name.trim().length > 40) errs.push('名称最多 40 个字符');
    if (!validHttpUrl(url.trim())) errs.push('访问地址必须是 http:// 或 https:// 开头的合法 URL');
    if (lanUrl.trim() && !validHttpUrl(lanUrl.trim())) errs.push('内网地址必须是 http:// 或 https:// 开头的合法 URL');
    if (errs.length) {
      setErrors(errs);
      return;
    }
    setErrors([]);
    setSaving(true);
    const payload = {
      name: name.trim(),
      description: description.trim(),
      groupId,
      url: url.trim(),
      lanUrl: lanUrl.trim(),
      iconType,
      icon: icon.trim(),
      color,
      showOnDesktop,
      monitor,
    };
    try {
      const res = app ? await dataApi.updateApp(app.id, payload) : await dataApi.createApp(payload);
      onSaved(res.app, isNew);
    } catch (e) {
      setErrors([e instanceof ApiError ? e.message : '保存失败，请稍后重试']);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!app || deleting) return;
    setDeleting(true);
    try {
      await dataApi.deleteApp(app.id);
      onDeleted(app.id);
    } catch (e) {
      setErrors([e instanceof ApiError ? e.message : '删除失败']);
      setDeleting(false);
    }
  }

  return (
    <div className="editor">
      <div style={{ marginBottom: 12 }}>
        <div className="set-h2" style={{ fontSize: 17 }}>
          {isNew ? '新建应用' : '编辑应用'}
        </div>
        <div className="set-desc" style={{ marginBottom: 0 }}>
          {isNew ? '填写应用信息，保存后会出现在对应分组页、启动台与聚焦搜索中；打开时以无边框小窗浮于桌面顶部。' : '修改应用的外观、地址与所属分组页。'}
        </div>
      </div>

      <div className="set-section-title">基本信息</div>
      <div className="card">
        <div className="form-stack">
          <div className="field">
            <label className="field-label" htmlFor="ed-name">
              名称
            </label>
            <input id="ed-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：NAS 文件管理" maxLength={40} autoFocus={isNew} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-desc">
              描述（可选）
            </label>
            <input id="ed-desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="一句话说明这个应用" maxLength={200} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-group">
              分组
            </label>
            <div className="inline">
              <select id="ed-group" className="input" value={groupId ?? ''} onChange={(e) => setGroupId(e.target.value === '' ? null : Number(e.target.value))}>
                <option value="">未分组</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <button className="btn" onClick={() => setNewGroupOpen((v) => !v)} type="button" title="新建分组">
                <Plus size={14} /> 分组
              </button>
            </div>
            {newGroupOpen ? (
              <div className="inline" style={{ marginTop: 7 }}>
                <input
                  className="input"
                  placeholder="新分组名称"
                  value={newGroupName}
                  maxLength={40}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') createGroupInline();
                  }}
                />
                <button className="btn" onClick={createGroupInline} disabled={groupBusy || !newGroupName.trim()}>
                  添加
                </button>
                <button className="icon-btn" onClick={() => setNewGroupOpen(false)} aria-label="取消">
                  <X size={14} />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="set-section-title">图标与颜色</div>
      <div className="card">
        <div className="form-stack">
          <div className="icon-row">
            <div className="icon-preview">
              <AppIcon name={preview.name} iconType={preview.iconType} icon={preview.icon} color={preview.color} size={64} />
            </div>
            <div className="icon-fields">
              <div className="seg sm" style={{ alignSelf: 'flex-start' }}>
                {(
                  [
                    ['emoji', '表情'],
                    ['url', '图片地址'],
                    ['letter', '首字母'],
                  ] as const
                ).map(([v, l]) => (
                  <button key={v} type="button" className={cx(iconType === v && 'on')} onClick={() => switchIconType(v)}>
                    {l}
                  </button>
                ))}
              </div>
              {iconType === 'emoji' ? (
                <>
                  <div className="inline">
                    <input
                      className="input"
                      style={{ width: 84, flex: 'none', textAlign: 'center', fontSize: 17 }}
                      value={icon}
                      onChange={(e) => setIcon(e.target.value)}
                      placeholder="😀"
                      maxLength={8}
                      aria-label="表情图标"
                    />
                    <span className="field-hint" style={{ marginTop: 0 }}>
                      输入或选择下方表情
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className="icon-btn"
                        style={{ fontSize: 17, background: icon === em ? 'var(--seg-bg)' : undefined }}
                        onClick={() => setIcon(em)}
                        aria-label={`使用 ${em}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              {iconType === 'url' ? (
                <>
                  <div className="inline">
                    <input
                      className="input"
                      value={icon}
                      onChange={(e) => setIcon(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      aria-label="图标图片地址"
                    />
                    <button className="btn" type="button" onClick={fillFavicon} title="使用目标站点 /favicon.ico">
                      <Wand2 size={14} /> 自动
                    </button>
                  </div>
                  <div className="field-hint">使用站点图标（/favicon.ico）或任意图片地址；加载失败时自动回退为首字母图标。</div>
                </>
              ) : null}
              {iconType === 'letter' ? <div className="field-hint">使用应用名称的第一个字符，搭配下方渐变底色生成图标。</div> : null}
            </div>
          </div>
          <div className="field">
            <span className="field-label">图标底色</span>
            <div className="swatches">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={cx('swatch', color === c && 'on')}
                  style={{ background: c, color: c }}
                  onClick={() => setColor(c)}
                  aria-label={`底色 ${c}`}
                />
              ))}
              <span style={{ fontSize: 11.5, color: 'var(--text-3)', marginLeft: 2 }} className="mono">
                {color}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="set-section-title">访问地址</div>
      <div className="card">
        <div className="form-stack">
          <div className="field">
            <label className="field-label" htmlFor="ed-url">
              访问地址
            </label>
            <input id="ed-url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.168.7:8080 或 https://example.com" inputMode="url" autoCapitalize="off" spellCheck={false} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-lan">
              内网地址（可选）
            </label>
            <input id="ed-lan" className="input" value={lanUrl} onChange={(e) => setLanUrl(e.target.value)} placeholder="http://192.168.168.x:端口" inputMode="url" autoCapitalize="off" spellCheck={false} />
            <div className="field-hint">当网络位置为「内网」时优先使用此地址；留空则始终使用访问地址。</div>
          </div>
          <div className="field">
            <span className="field-label">打开方式</span>
            <div className="field-hint" style={{ marginTop: 0 }}>
              通过桌面图标、启动台、聚焦搜索或 Dock 打开时，统一以「无边框浮窗」显示在桌面最上层（可拖动 / 缩放 / 最小化到底部 Dock）。如果目标站点禁止被嵌入（X-Frame-Options / CSP）或你想用外部浏览器查看，可右键图标或窗口控制条选择「在新标签页打开」。
            </div>
          </div>
        </div>
      </div>

      <div className="set-section-title">显示与检测</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">在桌面显示图标</div>
            <div className="row-sub">显示在所属分组的桌面页中，双击以浮窗打开；可拖动调整位置</div>
          </div>
          <button type="button" className={cx('switch', showOnDesktop && 'on')} role="switch" aria-checked={showOnDesktop} onClick={() => setShowOnDesktop((v) => !v)} />
        </div>
        <div className="row">
          <div>
            <div className="row-title">启用可用性检测</div>
            <div className="row-sub">服务端每 30 秒探测一次，在图标右下角显示在线状态</div>
          </div>
          <button type="button" className={cx('switch', monitor && 'on')} role="switch" aria-checked={monitor} onClick={() => setMonitor((v) => !v)} />
        </div>
      </div>

      {errors.length > 0 ? (
        <div className="form-msg err" style={{ marginTop: 12 }} role="alert">
          {errors.map((er, i) => (
            <div key={i}>· {er}</div>
          ))}
        </div>
      ) : null}

      <div className="editor-foot">
        {app ? (
          confirmDel ? (
            <>
              <button className="btn danger" onClick={remove} disabled={deleting}>
                {deleting ? '删除中…' : '确认删除'}
              </button>
              <button className="btn" onClick={() => setConfirmDel(false)} disabled={deleting}>
                取消
              </button>
            </>
          ) : (
            <button className="btn danger" onClick={() => setConfirmDel(true)}>
              <Trash2 size={14} /> 删除
            </button>
          )
        ) : null}
        <div className="spacer" />
        {!confirmDel ? (
          <>
            <button className="btn" onClick={onClose} disabled={saving}>
              取消
            </button>
            <button className="btn primary" onClick={save} disabled={saving}>
              {saving ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Check size={14} />}
              {isNew ? '添加应用' : '保存更改'}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
