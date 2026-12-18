import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Trash2, Wand2, X } from 'lucide-react';
import { ApiError, dataApi } from '../api';
import type { AppItem, Group } from '../types';
import { ACCENT_COLORS, cx } from '../utils';
import AppIcon from './AppIcon';

interface Props {
  app: AppItem | null;
  /** 新建时的默认分组（从桌面某个分组的「添加」入口进入时带入） */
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
  const [openMode, setOpenMode] = useState<AppItem['openMode']>(app?.openMode ?? 'iframe');
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);
  const [siteBusy, setSiteBusy] = useState(false);
  const [siteHint, setSiteHint] = useState('');
  const siteBusyRef = useRef(false);
  const autoNameRef = useRef('');
  const legacyRef = useRef(false);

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

  const isLegacyFavicon = (t: AppItem['iconType'], v: string) => t === 'url' && /^https?:\/\/[^/]+\/favicon\.ico(\?.*)?$/i.test(v.trim());

  /**
   * 自动获取网站信息并填入：Logo → 图标、站点名称 → 名称、meta description → 描述。
   * 只填充「空字段」或此前自动填入的值，不覆盖用户手动填写的内容；forceIcon 时强制刷新图标。
   */
  async function autoFillFromSite(opts: { silent?: boolean; forceIcon?: boolean } = {}) {
    const target = url.trim();
    if (!validHttpUrl(target) || siteBusyRef.current) return null;
    siteBusyRef.current = true;
    setSiteBusy(true);
    setSiteHint('正在获取网站信息…');
    try {
      const { site } = await dataApi.fetchSiteMeta(target);
      const filled: string[] = [];
      const autoIcon = iconType === 'letter' ? !icon.trim() : isLegacyFavicon(iconType, icon);
      if (site.icon && (opts.forceIcon || autoIcon)) {
        setIconType('url');
        setIcon(site.icon.dataUrl);
        filled.push('Logo');
      }
      if (site.name && (!name.trim() || name === autoNameRef.current)) {
        setName(site.name);
        autoNameRef.current = site.name;
        filled.push('名称');
      }
      if (site.description && !description.trim()) {
        setDescription(site.description);
        filled.push('描述');
      }
      setSiteHint(filled.length ? `已自动填入：${filled.join(' / ')}${site.icon ? '' : '（该站点未提供图标）'}` : '网站信息已获取，无需更新');
      setErrors([]);
      return site;
    } catch (e) {
      setSiteHint(opts.silent ? '未自动获取到网站信息，可手动填写名称与图标' : e instanceof ApiError ? e.message : '获取网站信息失败，请稍后重试');
      return null;
    } finally {
      siteBusyRef.current = false;
      setSiteBusy(false);
    }
  }

  // 编辑旧应用：图标仍是直接指向 /favicon.ico 的旧式地址时，打开后自动升级为抓取到的网站 Logo
  useEffect(() => {
    if (legacyRef.current || !app) return;
    legacyRef.current = true;
    if (validHttpUrl(app.url) && isLegacyFavicon(app.iconType, app.icon)) {
      void autoFillFromSite({ silent: true, forceIcon: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (saving) return;
    setSaving(true);
    let finalName = name.trim();
    let finalDesc = description.trim();
    let finalType: AppItem['iconType'] = iconType;
    let finalIcon = icon.trim();
    // 未手动指定图标 / 名称为空时，保存前自动抓取一次网站信息（失败不阻断，保留首字母 / 手动内容）
    const needAuto = validHttpUrl(url.trim()) && ((finalType === 'letter' && !finalIcon) || isLegacyFavicon(finalType, finalIcon) || !finalName);
    if (needAuto && !siteBusyRef.current) {
      siteBusyRef.current = true;
      setSiteBusy(true);
      setSiteHint('正在获取网站信息…');
      try {
        const { site } = await dataApi.fetchSiteMeta(url.trim());
        if (site.icon && ((finalType === 'letter' && !finalIcon) || isLegacyFavicon(finalType, finalIcon))) {
          finalType = 'url';
          finalIcon = site.icon.dataUrl;
          setIconType('url');
          setIcon(finalIcon);
        }
        if (!finalName && site.name) {
          finalName = site.name;
          setName(finalName);
        }
        if (!finalDesc && site.description) {
          finalDesc = site.description;
          setDescription(finalDesc);
        }
        setSiteHint('已自动填入网站信息');
      } catch {
        setSiteHint('');
      } finally {
        siteBusyRef.current = false;
        setSiteBusy(false);
      }
    }
    const errs: string[] = [];
    if (!finalName) errs.push('请填写应用名称');
    if (finalName.length > 40) errs.push('名称最多 40 个字符');
    if (!validHttpUrl(url.trim())) errs.push('访问地址必须是 http:// 或 https:// 开头的合法 URL');
    if (lanUrl.trim() && !validHttpUrl(lanUrl.trim())) errs.push('内网地址必须是 http:// 或 https:// 开头的合法 URL');
    if (errs.length) {
      setErrors(errs);
      setSaving(false);
      return;
    }
    setErrors([]);
    const payload = {
      name: finalName,
      description: finalDesc,
      groupId,
      url: url.trim(),
      lanUrl: lanUrl.trim(),
      iconType: finalType,
      icon: finalIcon,
      color,
      showOnDesktop,
      monitor,
      openMode,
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
          {isNew ? '填写应用信息，保存后会出现在左侧分组对应的右侧列表、启动台与聚焦搜索中；打开时以无边框小窗浮于桌面顶部。' : '修改应用的外观、地址与所属分组。'}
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
                    <button className="btn" type="button" onClick={() => void autoFillFromSite({ forceIcon: true })} disabled={siteBusy} title="根据访问地址抓取网站 Logo">
                      {siteBusy ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Wand2 size={14} />} 获取
                    </button>
                  </div>
                  <div className="field-hint">使用网站 Logo（会自动抓取并内嵌保存，脱离目标站点也能显示）或任意图片地址；加载失败时自动回退为首字母图标。</div>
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
            <div className="inline" style={{ alignItems: 'center' }}>
              <input
                id="ed-url"
                className="input"
                style={{ flex: 1, minWidth: 0 }}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => void autoFillFromSite({ silent: true })}
                placeholder="http://192.168.1.10:8080 或 https://example.com"
                inputMode="url"
                autoCapitalize="off"
                spellCheck={false}
              />
              <button className="btn" type="button" onClick={() => void autoFillFromSite({ forceIcon: true })} disabled={siteBusy || !validHttpUrl(url.trim())} title="根据访问地址自动获取网站名称、描述与 Logo">
                {siteBusy ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Wand2 size={14} />}
                {siteBusy ? '获取中…' : '获取网站信息'}
              </button>
            </div>
            <div className="field-hint">填写访问地址后会自动获取网站名称、描述与 Logo 并填入（不覆盖你已手动填写的内容）；Logo 会直接作为应用图标显示。</div>
            {siteHint ? (
              <div className="field-hint" style={{ marginTop: -2, color: siteHint.startsWith('未') ? 'var(--text-2)' : 'var(--accent)' }}>
                {siteHint}
              </div>
            ) : null}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-lan">
              内网地址（可选）
            </label>
            <input id="ed-lan" className="input" value={lanUrl} onChange={(e) => setLanUrl(e.target.value)} placeholder="http://192.168.1.x:端口" inputMode="url" autoCapitalize="off" spellCheck={false} />
            <div className="field-hint">当网络位置为「内网」时优先使用此地址；留空则始终使用访问地址。</div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ed-open-mode">
              打开方式
            </label>
            <select id="ed-open-mode" className="input" value={openMode} onChange={(e) => setOpenMode(e.target.value as AppItem['openMode'])}>
              <option value="iframe">无边框浮窗（默认，自动降级）</option>
              <option value="new">在浏览器新标签页打开</option>
              <option value="self">在当前页面直接跳转</option>
            </select>
            <div className="field-hint" style={{ marginTop: 0 }}>
              浮窗模式会在打开前检测站点是否允许被嵌入（X-Frame-Options / CSP frame-ancestors）；若禁止（如路由器 / NAS / 下载器后台），自动改为新标签页打开并给出提示，避免白屏。也可为个别应用固定指定打开方式；窗口控制条的「在新标签页打开」始终可用。
            </div>
          </div>
        </div>
      </div>

      <div className="set-section-title">显示与检测</div>
      <div className="card">
        <div className="row">
          <div>
            <div className="row-title">在桌面显示图标</div>
            <div className="row-sub">显示在所属分组的右侧列表中，双击以浮窗打开；可拖动调整顺序</div>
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
