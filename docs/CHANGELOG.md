# 变更记录（CHANGELOG）

本项目遵循语义化版本；每个版本对应一个镜像 tag（`genisorc-panel:<version>`）。

## v1.9.0 — 2026-12-19 — 修复站点禁止嵌入导致的浮窗白屏（自动降级 + 打开方式三态）

### 用户反馈与根因
用户反馈「很多网站链接双击小窗打开后都拒绝访问，只有放大后才能显示」，典型为「家庭网络管理」分组的 `immortalwrt`。实测结论：**不是窗口尺寸问题，是目标站点主动禁止被 iframe 嵌入**。

| 环节 | 实测证据 |
|---|---|
| `immortalwrt` 入口 | `http://192.168.168.4/` 返回 200，内容仅 `<meta http-equiv="refresh" content="0; URL=cgi-bin/luci/">` |
| 实际页面 | `/cgi-bin/luci/` 返回 **403** + `x-frame-options: SAMEORIGIN` + `x-luci-login-required: yes` |
| 浏览器 | console：`Refused to display 'http://192.168.168.4/' in a frame because it set 'X-Frame-Options' to 'sameorigin'.` |
| 尺寸对照 | 800×540 小窗与放大到 1440×754 后均为同一空白错误页（碎文件图标）—— **放大不改变 XFO 判定** |
| 普遍性 | 抽查线上 18 个链接，`qBittorrent`（`SAMEORIGIN` + `frame-ancestors 'self'`）、GenisOrcPanel 自身同样设防嵌头；路由器 / NAS / 下载器后台普遍如此 |

**项目侧两个真正该修的点**：
1. `IframeView` 仅用 `onLoad` 判成功；XFO 拒绝时浏览器加载内部错误页仍触发 `onLoad` → 遮罩隐藏、7 秒「不允许被嵌入」提示被清除，只剩白屏 + 碎图标，用户看不出原因。
2. `openMode` 字段在后端 schema / 仓储 / 序列化中都存在（`new | self | iframe`），但前端 `openApp` 一律开 iframe 浮窗；线上 74 个应用里 72 个是 `new` 却从未生效。

### 方案（A 自动探测降级 + B 打开方式三态）
| 层 | 变更 |
|---|---|
| 新增 `server/src/services/embed.service.js` | 只读探测：跟随 HTTP 重定向与 HTML `<meta refresh>` 跳转（≤4 次）、每次仅读响应头（HTML 前缀 ≤64KB）、判定 `X-Frame-Options` / CSP `frame-ancestors`（含 `'self'` / 具体 origin 的同源比较）、30 分钟缓存；超时 / 网络异常一律**保守允许**且不缓存 |
| 新增 `server/src/controllers/embed.controller.js` | `POST /api/embed-check`（`{ url, origin }`），`requireAuth` + 独立 `embed` 限流（120 次 / 5 分钟 / 用户）；`embedCheckSchema` 用既有 `httpUrl` 校验 |
| 新增 `server/src/migrations/002_openmode.sql` | 把历史 `open_mode='new'`（从未生效的占位值）统一订正为 `'iframe'`，**保持既有应用原来的浮窗行为不变**；不改表结构 |
| `schemas.js` / `migration.service.js` | `openMode` 默认值 `'new'` → `'iframe'`；SunPanel 导入默认值同步 |
| `app.js` | 注入 `embedService`、新增 `limiters.embed`、挂一条路由（其余不动） |
| `web/src/App.tsx` | `openApp` 按三态分支：`iframe` 先经 `resolveEmbed()`（前端 30 分钟缓存 + 1.8s 竞速超时）→ 禁止嵌入则自动 `window.open` + Toast 说明原因；`new` 直接新标签页；`self` 当前页跳转 |
| `web/src/components/AppEditor.tsx` | 「打开方式」由静态说明改为可选下拉（浮窗 / 新标签页 / 当前页），保存到既有 `openMode` 字段 |
| `web/src/components/IframeView.tsx` + `window.css` | 浮窗右上角常驻低调「在新标签页打开」入口；7 秒提示文案改为「页面长时间空白？该站点可能禁止被嵌入」 |

**接口契约**：`POST /api/embed-check` 返回 `{ url, origin, finalUrl, status, xFrameOptions, frameAncestors, allowed, reason, checked, cached }`；`checked=false` 表示探测失败（前端按可嵌入处理，不写缓存）。

### 安全与稳定性
- 探测仅 http(s)、重定向 ≤4、单次 4.5s 超时、不消费非 HTML 响应体、需鉴权 + 限流；与既有 `/api/site-meta` / `/api/icon` 同属"用户自配 URL 的只读抓取"，未扩大攻击面。
- 探测失败 / 超时**保守允许**，避免误把正常站点降级；后端缓存与前端缓存均 30 分钟，超时结果不缓存、下次重试。
- 数据订正由版本化 SQL 迁移在启动时事务内执行，仅 `UPDATE`，不改表结构；`iframe` 成为新默认值后，新建与导入应用行为与 v1.8.0 及以前一致。
- **不采用**反代剥离 XFO 的方案（登录态 / cookie / 相对路径 / WebSocket 复杂且扩大 SSRF 面）。

### 测试
- 新增 `server/test/embed.test.js` **7 项**：纯函数判定 / 鉴权与校验 / XFO 与 CSP 与同源放行 / HTTP 重定向与 meta refresh / 缓存 / 异常保守允许且不缓存 / 002 迁移与新默认值；后端全套 **41/41 通过**。
- 新增 E2E `embed-e2e` **11/11**：用真实 `immortalwrt` 与 `qBittorrent` 验证自动降级（新标签页 + Toast 含 `SAMEORIGIN` 原因、不开浮窗）、可嵌入站点仍开浮窗且含常驻入口、`openMode=new` 直接新标签页、编辑器下拉与持久化、无脚本错误；截图 `127~129`。
- `migration.test.js` 中默认打开方式断言同步为 `iframe`；回归 `audit.mjs` **55/55**；`tsc --noEmit` + 构建通过。

### 线上实测（`.7` → `genisorc-panel:1.9.0`）
- `002_openmode.sql` 启动时自动执行，线上 74 个应用 `open_mode` 全部由历史 `new` 订正为 `iframe`（既有浮窗行为不变）。
- 线上 `live190` **10/10**：双击「家庭网络管理 → immortalwrt」自动在新标签页打开（无白屏浮窗）、Toast 明确写出 `X-Frame-Options: SAMEORIGIN` 原因；可嵌入站点（LibreTV）仍打开无边框浮窗且含常驻新标签页入口；编辑器「打开方式」下拉 3 项可用；`/api/embed-check` 命中 `meta refresh` 跳转与 `XFO`；无脚本错误。
- 截图 `130-live-v190-immortalwrt-downgrade.png`、`131-live-v190-normal-iframe.png`、`132-live-v190-openmode-editor.png`。

## v1.8.0 — 2026-12-18 — 新增 SunPanel 配置迁移模块（仅导入分组与链接）

### 变更背景
用户提供从 SunPanel 导出的 `SunPanel-Data202612182346.sun-panel.json`，要求开发迁移模块直接导入其中的链接配置；**不改动本项目的内容与格式，仅识别和导入分组及链接，其它一律不导入**。方案确认：同名分组复用 + 重复 URL 跳过、按 SunPanel 的 `sort` 排序（9999 视为末尾）、入口放在设置页「内容」组紧邻应用管理。

### 导出格式实测（Sun-Panel-Config v1.8.1）
| 项 | 实测 |
|---|---|
| 顶层 | `version / appName / exportTime / appVersion / md5 / icons[]` |
| 分组 | `icons[6]`：`title / sort / children / cardStyle` → AI、游戏娱乐、网络资源、APP、无人机、家庭网络管理 |
| 链接 | 共 **66** 条：`title / url / lanUrl / description / sort / icon / openMethod / cardType / backgroundColor / expandParam` |
| 质量 | URL 全部合法 http(s)、无空标题、无超长字段、无重复 URL；53 条有 `lanUrl`（25 条不同于 `url`）、64 条有描述 |
| 图标 | `itemType` 1=文字 12 / 2=`/uploads/...` 本地图 47 / 3=iconify 名 7 —— SunPanel 私有资源，不可迁移 |

### 字段映射（只认分组与链接）
| SunPanel | GenisOrcPanel | 规则 |
|---|---|---|
| `icons[].title` | `groups.name` | 去空白，≤40 字符截断 |
| `icons[].children[].title` | `apps.name` | 同上 |
| `url` | `apps.url` | 复用 `httpUrl` 校验（http(s) + ≤2048），非法则跳过并报告 |
| `lanUrl` | `apps.lan_url` | 合法 http(s) 才导入，否则 `''` |
| `description` | `apps.description` | ≤200 字符截断 |
| 分组归属 | `apps.group_id` | 指向同名分组 |
| 顺序 | `sort_order` | 按 `sort` 升序（9999 / 非法值视为末尾，同值保持原数组顺序），追加到现有末尾 |

**不导入**：`icon` / `backgroundColor` / `cardStyle` / `openMethod` / `cardType` / `expandParam` / `md5` / `version` / `appVersion` / `exportTime`，以及用户、设置、壁纸、主题等任何其它数据。缺失字段一律使用 `appCreateSchema` 默认值：`iconType=letter`、`icon=''`、`color=#0a84ff`、`openMode=new`、`showOnDesktop=true`、`pinToDock=false`、`monitor=true`、分组 `icon=folder`。导入后可在「应用管理」用已有「自动获取 Logo」批量补齐网站图标。

### 模块设计（纯新增，不动既有模块逻辑）
| 文件 | 内容 |
|---|---|
| `server/src/services/migration.service.js` | `parseSunPanel()` 解析/规范化 + `createMigrationService()` 的 `preview()` / `apply()`；zod 严格校验 `appName === 'Sun-Panel-Config'`，忽略所有未知字段 |
| `server/src/controllers/migration.controller.js` | `POST /api/import/sunpanel/preview`（只读解析，不写库）、`POST /api/import/sunpanel`（`withTransaction` 单事务写入，201 返回新建 id 与统计） |
| `server/src/app.js` | 仅新增 3 行 import/注入 + 1 行路由挂载 + `services` 导出 |
| `web/src/api.ts` | 新增 `previewSunPanel` / `applySunPanel` 与 `SunPanelPreview` / `SunPanelApplyResult` 类型 |
| `web/src/components/Settings.tsx` | 新增「数据迁移」tab：选文件 → 预览（来源信息 + 6 项统计 + 分组链接明细 + 跳过项）→ 确认导入 → `bootstrap()` 刷新全局状态 + Toast |

**接口契约**：preview 返回 `source / groups[].links[] / skipped / summary`（`groupCount / existingGroupCount / newGroupCount / linkCount / importableCount / duplicateCount / skippedCount`）；apply 额外返回 `createdGroupIds / createdAppIds / createdGroups / createdApps`，便于精确撤销。

### 冲突策略与安全性
- 同名分组复用（不新建）、同 URL 链接跳过（不覆盖）、空分组不新建；只新增行，**不修改/删除任何现有数据**。
- 事务原子性：写入走 `withTransaction`，任一步失败全部回滚；写入用仓储层 `repos.*.create`，**不触发监控探测、不发起任何外链请求**（仅做字符串与 URL 语法校验）。
- `requireAuth` + `limiters.sensitive`（20 次 / 5 分钟）；分组 ≤200、链接 ≤2000 上限防滥用；用户隔离（数据带 `user_id`，跨账户互不可见）。
- 字段全部走本项目既有 schema 默认值，不引入 SunPanel 私有取值；`javascript:` / `ftp:` 等协议被拒并列入跳过项。

### 测试
- 新增 `server/test/migration.test.js` **8 项**：非法配置拒绝 / 未登录 401 / 数量上限 / 预览只读 / 字段映射与默认值与顺序 / 同名分组复用与重复 URL 跳过与幂等 / 非法项跳过与截断 / 用户隔离。后端全套 **34/34 通过**。
- 新增 E2E `migration-e2e` **15/15**：用真实 22KB 导出文件走完整 UI 流程，验证 6 组 66 链接预览、确认导入、Toast、字段映射、无图标样式写入、导入后 66 项全部标记重复跳过且二次导入按钮禁用、桌面双栏出现新分组、无脚本错误；截图 `120~123`。
- 回归 `audit.mjs` **55/55**；事务失败回滚专项（模拟第 2 条写入抛错，分组与链接均无残留）通过；`tsc --noEmit` + 构建通过。

### 线上实测（`.7` → `genisorc-panel:1.8.0`）
- 线上导入前为 **3 个分组 / 16 个应用**；预览识别出「AI」分组同名、**8 条 URL 重复**，故统计为 `新建分组 5 / 可导入 58 / 重复跳过 8`（冲突策略按预期生效）。
- 执行导入后：`新建 5 个分组、58 条链接`，线上变为 **8 个分组 / 74 个应用**；桌面双栏左栏显示 8 组（4 / 4 / 13 / 8 / 8 / 20 / 3 / 14 个应用），右栏列表正常渲染。
- 只读一致性核验 **8/8**：导出 6 个分组名与 66 条 URL 线上全部存在、每条链接归属与原分组一致、58 条导入应用的名称 / 描述 / 内网地址映射正确（描述首尾空格按 `trim()` 规范化）、原有 16 条应用保持原状未被覆盖、再次预览 `可导入 0 / 重复跳过 66` 完全幂等。
- 截图 `124-live-v180-migration-preview.png`、`125-live-v180-migration-done.png`、`126-live-v180-desktop-after-import.png`；新建分组 id `4~8`，如需撤销可在「应用管理 / 分组管理」删除。

## v1.7.0 — 2026-12-18 — 桌面分组改为双栏导航（左栏分组 / 右栏应用列表）

### 变更背景
用户反馈「每组一页、靠圆点翻页」使用不便；期望所有分组在左侧从上到下纵向常驻，点击某分组后在其右侧从最顶部向下列表显示该分组的所有图标链接与名称。方案确认：右栏采用**紧凑行**（28px 图标 + 名称 + 描述），左栏同时补齐**右键分组菜单**、**底部新建分组**、**拖拽分组排序**三项能力。

### 结构对比
| 项 | 变更前（v1.6.5） | 变更后（v1.7.0） |
|---|---|---|
| 结构 | 左上角单栏浮层：页头（分组名 + 数量 + 翻页圆点 + 前后箭头）+ 图标纵向自动换列 | **双栏**：`.dp-sidebar`（左）+ `.dp-list`（右），两栏顶部对齐、等高自适应 |
| 分组可见性 | 一次只显示当前页，其余靠圆点 / 箭头翻页 | 所有分组**常驻左栏**，从上到下纵向排列；当前分组用强调色高亮 |
| 切换方式 | 点击翻页圆点 / 前后箭头 | 点击左栏分组行，右栏即时切换 |
| 应用呈现 | 54px 大图标 + 名称，超出高度换列 | 每行 28px 图标 + 名称 + 右侧描述小字，行高 44px，从右栏最顶部向下排列，超出高度在栏内滚动 |
| 分组序号 / 数量 | 页头显示 | 左栏每行显示分组颜色圆点 + 名称 + 应用数量 |
| 添加入口 | 每组末尾「＋添加」磁贴 | 右栏末尾「＋ 添加到当前分组」；左栏底部「＋ 新建分组」 |
| 翻页控件 | `.dp-head` / `.dp-nav` / `.dp-dots` / `.dp-nav-btn` | **移除**（不再需要） |

### 组件重写（`DeskPages.tsx`）
- `pages` / `pageIdx` → `navItems`（含「未分组」虚拟项）/ `activeKey`；`pageApps` 仍按当前分组过滤 `showOnDesktop`。
- 保留原有 Props 契约，`App.tsx` 仅追加 `onSetGroups` / `onSetApps` / `showToast`；桌面空白右键仍走原有 `onGroupContextMenu`（传当前分组）。
- 两套独立 pointer 拖拽：`[data-desk-app]` 应用行（复用 `onReorder`）、`[data-desk-group]` 分组行（新增，调用 `POST /api/groups/reorder`，乐观更新 + 失败回滚）。
- 右栏行保留单击选中、双击 / Enter 打开浮窗、右键应用菜单、拖拽排序（ghost + 落点高亮）、监控状态点；左栏行支持 Enter/空格切换。
- 分组右键菜单（`ContextMenu` 组件，组件内自治）：在该分组中新建应用 / 新建分组 / 重命名（内联输入框）/ 分组颜色（8 个准确色号项）/ 上移 / 下移 / 删除（两步确认，与设置页一致）；「未分组」虚拟项仅显示新建相关项。菜单自带全局关闭逻辑（点击外部 / `Esc` / 窗口失焦），与 App 全局右键菜单行为一致。
  - **实测发现并修复**：第一版组件内菜单未接全局关闭，线上打开分组菜单后按 Esc 或点外部均不关闭，残留菜单会拦截后续点击（`.ctx` 遮挡 `.dp-list-add`）。修复后新增 2 项 E2E 断言（Esc 关闭 / 点击外部关闭）。
- 底部新建分组：内联表单（名称 + 8 色点 + 创建/取消），创建后自动切换到新分组；删除分组后应用移入「未分组」并同步 `onSetApps`。

### 样式与边界
- `desktop.css` 重写分组样式段（`.desk-pages` 改 `flex-direction: row; align-items: stretch`），新增 `.dp-sidebar` / `.dp-list` / `.dp-group-row` / `.dp-row` / `.dp-list-add` / `.dp-new-form` / `.dp-ghost` 等；`webintosh.css` 覆盖段同步替换为浅色玻璃 + 行列表风格；清理全部旧 `.dp-head` / `.dp-nav` / `.dp-dots` / `.dp-icons` / `.dp-add` 规则。
- 窗口边界：`.desk-pages` 保持 `top = --menubar-h + 12px`，`max-width: min(46vw, 460px)`（左栏 152px + 间距 10px + 右栏自适应），`max-height: calc(100vh - --menubar-h - 132px)` 预留 Dock 让位；实测不与右侧时钟 / 系统 / 本机小组件重叠。
- 深浅壁纸 `data-tone` 适配、强调色 `--accent` 跟随（选中行 / 选中分组 / ghost）、≤560px 移动端降级（左栏 110px、隐藏描述）。
- 文案同步：应用编辑器、设置页、右键菜单注释中「分组页 / 分页 / 拖动调整位置」改为「分组 / 右侧列表 / 拖动调整顺序」。

### 测试
- 新增专项 E2E `group-nav-test`：**24/24 通过** —— 双栏并排与顶部对齐 / 菜单栏下方 / 不与小组件重叠 / 分组纵向且左对齐 / 右栏从最顶部向下 / 28px 图标 + 名称 + 描述 / 点击分组切换 / 应用行拖拽排序 / 底部新建分组并自动切换 / 空分组空态 / 添加入口带入当前分组 / 右键菜单项 / Esc 与外部点击关闭菜单 / 重命名 / 改色准确色号 `rgb(255,159,10)` / 分组拖拽排序 / 删除两步确认 / 双击打开浮窗 / 无脚本错误；截图 `115~117`。
- 回归：`audit.mjs` 中依赖旧选择器的 4 处断言更新为新结构，**55/55 通过**；后端 **26/26**；`tsc --noEmit` + 构建通过。
- 线上（`.7` / `http://192.168.168.7:18083`）实测 `live170` **13/13 通过**：三个分组（常用服务 / NAS 与工具 / AI）左侧纵向常驻、当前分组唯一高亮、两栏顶部对齐且等高（42~308px）、不与右侧小组件重叠（402.75 < 1160）、右栏从顶部向下 4 行紧凑列表（28px 图标 + 名称 + 描述）、4 个网站 Logo 仍为内嵌图片、无 UA 默认白底按钮、强调色 `#0a84ff`、点击分组切换右栏内容、分组右键菜单可用、添加入口带入当前分组、无脚本错误；截图 `118~119`；`sw.js` 缓存版本 `v1.7.0`、前端资源 hash 与本地构建一致。
- 部署：`.7` 上线 `genisorc-panel:1.7.0`（保留 1.6.5~1.3.0 回滚）；PWA 缓存版本同步 `v1.7.0`。

## v1.6.5 — 2026-12-18 — 修复桌面「添加」磁贴的白色方块背景

### 根因
| 现象 | 根因 |
|---|---|
| 桌面分组页末尾「＋添加」仍是约 94×76 的白色实心方块，深色壁纸下突兀，「添加」白字被压在白块上 | `DeskPages.tsx` 渲染的按钮类名是 **`dp-add`**，但 `desktop.css` 把「透明背景 / 无边框 / flex 列居中 / label 配色」规则全写在 **`.desk-add`**（DOM 中不存在）上；`<button>` 因此回落到浏览器 UA 默认样式：`background-color: rgb(240,240,240)` + `2px outset` 边框 + `display:block` + `padding:1px 6px` |
| v1.6.4 已去掉链接图标白底，该磁贴仍有白块 | v1.6.4 只修了 `.app-icon.url`；Webintosh 风格层只覆盖 `.dp-add .dp-add-ic`（半透明深色虚线方块）与 `.dp-add .desk-label`，**没有覆盖按钮本体**，形成「内部深色玻璃 + 外部白色方框」的割裂效果 |

### 修复
| 文件 | 变更前 | 变更后 |
|---|---|---|
| `web/src/styles/desktop.css` | `.desk-add { … }`、`.desk-add:hover .dp-add-ic`、`.desk-add .desk-label`、`.desktop[data-tone='light'] .desk-add .desk-label` | 4 处选择器统一改为 `.dp-add …`，与实际 DOM 类名一致；`background:transparent`、`border:none`、`display:flex`、`flex-direction:column`、`align-items:center`、`gap:5px`、`width:94px`、`padding:8px 4px 6px` 及浅色壁纸下的 label 阴影全部生效 |
| 视觉效果 | 白色实心块 + 内部灰色圆角「＋」 | 透明容器 + 54×54 半透明深色虚线圆角磁贴（`rgba(22,22,28,.28)`、`1.5px dashed rgba(255,255,255,.66)`、blur 18px saturate 1.5），白字「添加」带阴影，hover 为 `rgba(255,255,255,.22)` 高亮，与 Webintosh 风格一致 |

### 验证
- 修复前线上 computed：`bg rgb(240,240,240)` / `border 2px outset rgb(0,0,0)` / `display block`（截图 `_dbg-add-white-before.png`）
- 修复后本地 computed：`bg rgba(0,0,0,0)` / `border none` / `display flex` / `column`；`.dp-add-ic` 为 `rgba(22,22,28,0.28)` `dashed`；hover 非纯白；桌面分组区除 6×6 分页圆点（设计指示器）外无纯白底元素
- 后端 **26/26**、回归审计 `audit.mjs` **55/55**、前端 `tsc --noEmit` + 构建通过；线上实测 `live165` **10/10**（背景透明 / 无边框 / flex 布局 / 深色虚线磁贴 / 无大块白底 / 网站 Logo 仍渲染 / hover 高亮 / 点击打开编辑器 / 系统接口 200 / 无脚本错误）；截图 `113-add-tile-fixed.png`（本地）、`114-live-v165-add-tile.png`（线上）
- 部署：`.7` 上线 `genisorc-panel:1.6.5`（保留 1.6.4~1.3.0 回滚）；PWA 缓存版本同步 `v1.6.5`；后端 / 前端 / 镜像 / 文档版本号统一

## v1.6.4 — 2026-12-18 — 应用图标自动获取网站名称 / 描述 / Logo，去掉统一白底

### 新增：设置网址后自动获取网站信息
- 后端新增 `GET /api/site-meta?url=`（`services/icon.service.js` → `fetchSiteMeta`）：
  - 拉取目标页 HTML（跟随重定向、4.5s 超时、≤256KB）解析：`og:site_name` / `application-name` / `apple-mobile-web-app-title` / `<title>`（「站点名 - 页面标题」取短段，≤40 字符；无标题回退域名，**IP 主机名不填**）→ `name`；`meta description` / `og:description`（≤200 字符）→ `description`
  - 图标解析：`apple-touch-icon*` / `icon` / `shortcut icon`（解析 `sizes` 从大到小排序，最多尝试 5 个候选）、内联 `data:image/*` 图标（含 URL 编码 SVG）、回退 `/favicon.ico`；仅接受真实图片字节（PNG / JPEG / WebP / GIF / ICO / SVG），单图标 ≤200KB，手动跟随 ≤4 次重定向；返回 `dataUrl / mime / bytes / source`
  - 按 URL 缓存 30 分钟（上限 300）；`GET /api/icon` 二进制接口复用同一抓取逻辑；新增 7 项单元测试（`test/icon.test.js`），后端测试 **19 → 26 项**
- 前端 `AppEditor`：
  - **填写访问地址后失焦即自动获取**：名称（空或此前自动填入时）、描述（空时）、Logo（图标为空 / 首字母 / 旧式 `/favicon.ico` 直链时）自动填入；**不覆盖手动输入的字段**
  - 访问地址旁新增「**获取网站信息**」按钮可重新抓取；图标区「获取」按钮同步改为调用新接口；保存前若名称为空或图标尚未确定会自动再抓取一次（失败不阻断，保留首字母回退）
  - 编辑旧应用时，若图标仍是直接指向 `/favicon.ico` 的链接，打开编辑器会自动升级为内嵌 Logo
- 前端 `Settings → 应用管理`：新增「**自动获取 Logo**」批量按钮（二次确认显示待更新数量，4 并发抓取，逐项写回图标并补全空描述，失败项保留原图标，Toast 汇总成功 / 未获取数量）
- 图标字段：`icon` 上限 2048 → **400000** 字符，支持 `data:image/(png|jpeg|webp|gif|x-icon|vnd.microsoft.icon|svg+xml);base64` 内嵌图标；`apps.service` 校验图片图标只能是 http(s) 链接或受支持的图片 data URL（拒绝 `javascript:` 等）
- 渲染：移除 `.app-icon.url { background: #fff }` 统一白底，网站 Logo 直接铺满圆角图标（不透明 Logo 填满，透明 Logo 透出应用底色渐变）

### 测试
- 后端 **26/26 通过**（api 11 + weather 8 + icon 7）
- 新特性 E2E `logo-test`：**19/19 通过** —— 失焦自动填入名称/描述/内嵌 SVG Logo、保存后桌面图标渲染 `<img>` 且无白底、不覆盖手动名称、无图标站点保留首字母、批量获取（1 成功 + 1 失败保留原图标 + Toast 汇总）、`javascript:` / 超大 data URL 返回 400、`/api/site-meta` 鉴权与返回结构
- 回归审计 `audit.mjs`：**55/55 通过**；前端 `tsc --noEmit` + `vite build` 通过
- 线上（`.7` / `http://192.168.168.7:18083`）部署 `genisorc-panel:1.6.4` 后实测：
  - 前端资源 hash 与本地构建一致；`/api/site-meta` 返回 `name=GenisOrcPanel`、`description`、`icon.dataUrl`（内嵌 PNG）
  - 应用管理「自动获取 Logo」二次确认显示「确认更新 8 个」，批量完成 Toast「成功更新 7 个应用，1 个未获取到图标」；7/8 个应用写入内嵌 Logo（PNG / x-icon / SVG），「证件照工坊」未抓到图标，保留原 emoji（符合失败不覆盖）
  - 桌面图标渲染 `<img>` 内嵌 Logo、无统一白底（`whiteBg: 0`）；编辑器填入网址失焦后提示「已自动填入：Logo / 名称 / 描述」，名称 `GenisOrcPanel`、描述 `GenisOrcPanel — macOS 风格的自托管导航桌面`
  - 全程无页面脚本错误；截图 `107~112`（本地 E2E 3 张 + 线上实测 3 张）

## v1.6.3 — 2026-12-18 — 修复强调色 / 头像颜色无效 + 全模块审查修复

### 修复（用户反馈）
| 问题 | 根因 | 修复 |
|---|---|---|
| 设置外观「强调色」选了没反应 | Webintosh 风格层把交互主色硬编码为 `--mac-blue: #0a82ff`（9 处选中态 / 开关 / 主按钮使用），而前端只更新 `--accent`，两者脱节 | `web/src/styles/webintosh.css` 改为 `--mac-blue: var(--accent)`（`--accent` 默认值对齐 `#0a84ff`）；控制中心 / 设置页的强调色选择器、开关、主按钮、菜单高亮、Spotlight 选中行、进度条全部跟随所选强调色 |
| 账户「头像颜色」选了不生效 | 点击色块只改本地 `color` 状态，必须再点「保存资料」才提交；侧栏头像不会即时预览 | 「账户」页色块改为**点击即保存**：乐观更新全局用户态（设置侧栏头像与账户预览立即变色）→ `PATCH /api/auth/me` 持久化 → 失败回滚并 Toast |

### 全模块审查修复（同批）
| 模块 | 问题 | 修复 |
|---|---|---|
| 应用管理 → 排序 | 在筛选某个分组时点「上移 / 下移」，仍按全局数组交换，会与其它分组应用互换、组内顺序不变 | 改为在筛选结果内交换，再按「筛选集合占据原槽位」回写全局顺序后调用 `POST /api/apps/reorder`；已用 4 应用跨组数据验证 |
| 窗口拖拽 | 拖拽只限制标题栏位置，较高的窗口可被拖到 Dock 区域下方 | `Window.tsx` 拖拽纵坐标上限改为 `视口高 − Dock 让位 − 窗口高 − 6`，窗口底边不越过 Dock 让位线 |
| 启动台 | 应用 tooltip 仍显示已废弃的「内嵌窗口 / 新标签页 / 当前页打开」，与实际统一浮窗打开不一致 | 改为「点击以浮窗打开」 |
| Spotlight | 有输入时键帽提示「Esc 清除」，但 Esc 实际为关闭 | 文案改为「Esc 关闭」 |
| 设置 → 桌面与 Dock | 快捷键表把 `⌘/Ctrl+Shift+L` 标成「切换浅色 / 深色」，实际绑定为锁定屏幕 | 改为「锁定屏幕」 |
| 用户管理 → 删除成员 | 级联删除数据库记录，但该用户上传的自定义壁纸文件仍残留在磁盘 | `users.service.remove` 删除前排序列出壁纸文件，删除账号后 unlink；`app.js` 注入 `config` |
| 外观一致性 | 活动监视器内存条、服务器小组件内存条使用硬编码 `#0a84ff` | 改为 `var(--accent)`，与强调色保持一致 |
| 文档准确性 | README / API 将 `/api/icon` 描述为「SSRF 防护」，实际为支持内网应用图标不限内网地址 | 改为准确表述（仅 http/https、≤4 次重定向、300KB、4.5s 超时） |

### 审查范围与验证
- 自动化审计脚本 `audit.mjs`（真实浏览器 + 新实例）：**55/55 通过** —— 首次初始化 / 默认不全屏 / 应用编辑器新建 / 分组 CRUD 与筛选排序 / 壁纸上传·公开读取·删除回退 / 强调色实时生效与持久化 / 头像颜色即时保存 / 浮窗打开·iframe 加载·最大化边界·还原·Dock 最小化还原·关闭 / 桌面分组翻页与「＋」带入分组 / Spotlight / 启动台 / 活动监视器 / 控制中心 / 锁屏解锁 / 用户管理 / PWA 与系统信息页 / 401·403·404·400 边界 / Refresh 轮换重放拒绝 / 管理员不能删自己
- 后端 `node --test` **19/19 通过**；前端 `tsc --noEmit` + 构建通过
- 审查未发现阻断性问题；已知技术债记录在 `docs/AUDIT-v1.6.3.md`（初始化并发竞态、iframe 内快捷键不冒泡等）

## v1.6.2 — 2026-12-18 — 默认不再自动全屏

### 变更
| 项 | 变更前 | 变更后 |
|---|---|---|
| `settings.autoFullscreen` 默认值 | `true`（打开页面自动请求全屏） | **`false`**（打开页面保持浏览器常规窗口，不主动调用 Fullscreen API） |
| 前端默认设置（`utils.ts` / `App.tsx`） | `autoFullscreen: true` | `autoFullscreen: false`（与服务端一致） |
| 手动全屏 | `F11` / 菜单栏「显示 → 切换全屏」 | 保留不变；随时可按 `F11` 切换无边框全屏与退出 |
| 设置项入口 | 控制中心 / 桌面与 Dock「全屏无边框模式」 | 保留；说明文案更新为「默认关闭……可按 F11 切换」 |
| 文档 | 描述为「打开页面即进入全屏」 | 更新为「默认常规窗口，可选全屏」 |

- 升级到 v1.6.2 后，**已显式开启过**「全屏无边框模式」的账号（`settings.data` 中存有 `autoFullscreen: true`）保持其原选择；未保存该字段的账号（含线上管理员）自动采用新默认值 `false`
- 后端测试断言同步更新（默认值 `false`、PATCH 改为验证切换为 `true` 并可恢复）；19/19 通过
- 镜像 `genisorc-panel:1.6.2`；无数据库结构变更，可直接切回 `1.6.1` 镜像回滚

## v1.6.1 — 2026-12-18 — 修复最大化窗口越过顶部栏 / 被 Dock 遮挡

### 修复（对应截图）
| 问题 | 根因 | 修复 |
|---|---|---|
| 无边框浮窗最大化后，左上角三色把手越过菜单栏（截图中与「桌面 / 显示」重叠） | 最大化几何让窗口 `y = 30` 紧贴菜单栏下沿，但悬浮把手 `.float-pill` 位于窗口上方 `top: -12px`，实际渲染到 `y = 18` | 新增 `.window.frameless.maximized .float-pill { top: 8px; left: 10px; }`，最大化时把手移入窗口内部；窗口本体顶部严格为 30px |
| 最大化窗口底部紧贴 Dock，Dock 悬停放大后图标压住窗口内容 | 原预留为 `dockSize + 36`（仅按 Dock 静止高度估算，未计入高斯放大上浮量 0.7072×size）；且修改 Dock 尺寸 / 视口变化后，已最大化的窗口不会重新约束 | 新增 `measureDockReserve()` 实测 Dock 真实位置与当前 `--dock-size`，让位 = `视口高 - (Dock 顶 - size×0.7072 - 8)`；最大化高度 = `innerHeight - 30 - reserve`（最小 240px）。Dock 尺寸 / 图标数量 / 视口变化时通过 `ResizeObserver` + `resize` 重新测量，并在 `dockReserve` 变化时重新约束所有最大化窗口；窗口拖拽 / 缩放 / 新窗口默认位置统一使用该让位值 |

### 测试
- 本地 `e2e-max`（dockSize=50、1440×900）：最大化窗口 `y=30`（菜单栏底 30）、`pillTop=38`（在菜单栏下方）、`bottom=784`，悬停放大后的 Dock 图标最高点 `793`、Dock 顶 `828` → 顶部 / 底部均满足约束；悬停 Dock 最右图标放大后 `iconTop=800 > winBottom=784` 无遮挡；视口缩到 1280×720 后窗口自动重算为 `y=30 / h=574 / bottom=604 ≤ hoveredIconTop 613`；还原后恢复原位置尺寸（260,92,800×540）
- 线上部署（`<server-ip>:18083`） 已部署 `genisorc-panel:1.6.1`（保留 1.6.0 ~ 1.3.0 回滚）

### 文档与开源准备
- **重写 README** 作为 GitHub 项目主页：版本 / 协议 / 技术栈 / Star 徽章、目录、项目简介与亮点表、**GIF 交互演示**、界面预览（15 张截图）、功能特性、技术栈、系统架构图、目录结构、三种快速开始方式（Compose 构建 / GHCR 预构建镜像 / 本地开发）、环境变量表、部署与运维、API 一览、快捷键、安全设计、测试与验证、文档索引、已知限制、路线图、参与贡献、致谢、License
- **英文 README**（`README.en.md`）：与中文版对应的完整英文说明，两版顶部互相链接
- **交互演示 GIF**（`docs/screenshots/demo.gif`，4.3MB）：真实录屏 —— Dock 高斯放大 → 双击打开无边框浮窗 → 拖动窗口 → 点 Dock 最小化 / 还原 → 聚焦搜索 → 分组翻页 → 启动台；演示实例主机名使用 `MyNAS`
- **脱敏**：`docs/API.md`、`docs/部署与运维.md`、`docs/CHANGELOG.md`、脚本与源码占位符中的真实内网 IP、域名、主机名、个人邮箱全部替换为 `192.168.1.10` / `<server-ip>` / `panel.example.com` / `admin@example.com` / `MyServer`；`scripts/deploy.sh` 与 `scripts/backup.sh` 的主机改为必填参数（不再硬编码默认主机），缺参时打印用法并以 2 退出
- **GitHub 工程化**：新增 `.github/workflows/ci.yml`（后端 19 项测试 + 前端类型检查 / 构建 + Docker 构建与 `/api/health` 冒烟）、`.github/workflows/release.yml`（推 `v*` 标签 → 构建并推送 `ghcr.io/<owner>/genisorc-panel` 镜像 → 自动创建 Release）、Issue 表单（Bug / Feature）与 PR 模板
- 新增根目录 `LICENSE`（MIT）

## v1.6.0 — 2026-12-18 — 移除搜索引擎模块 · 桌面中央聚焦搜索入口 · Webintosh macOS Sequoia 风格重塑

### 变更：移除搜索引擎模块，桌面中央替换为放大镜聚焦搜索入口
- 删除前端 `HomeSearch` / `SearchView` / `EngineBadge` 组件、`WindowKind 'search'`、`SearchEngineId` / `SearchResultItem` / `SearchResponse` 类型、`settings.searchEngine`、`utils.ts` 搜索引擎定义与 URL 构造、`api.ts` `searchBing`
- 删除后端 `/api/search`（`search.controller.js` / `search.service.js` / `searchQuerySchema` / `SEARCH_ENGINES` / `search` 限流器 / `search.test.js`）；后端测试 **25 → 19 项**（api 11 + weather 8）
- `settings.service.get()` 仅保留当前已知设置项，自动丢弃旧库中遗留的 `searchEngine` 字段；`PATCH /api/settings` 再传 `searchEngine` 返回 400
- 新增 `SpotlightEntry` 占据桌面原搜索框位置（居中 `top:36%`、宽 560px）：浅色毛玻璃胶囊 + 放大镜 +「聚焦搜索：搜索应用与快捷操作…」+ `Ctrl K` 提示；点击呼出 Spotlight（打开时入口隐藏）；中央入口 / Dock 固定放大镜 / `Ctrl/⌘ + K` 三处均可呼出
- 设置页移除「默认搜索引擎」一行，分组标题调整为「全屏与显示」

### 变更：整体页面风格参考 Webintosh（macOS Sequoia）
- 参考 [Mengobs/Webintosh](https://github.com/Mengobs/Webintosh) 与 Webintosh-Desktop 的样式实现（finderbar / dock / menu / contextMenu / window / 系统设置 / 启动台），新增独立风格层 `web/src/styles/webintosh.css`（最后导入覆盖原主题）
- **字体**：内置 Inter 可变字体（latin，`web/public/fonts/inter-var.woff2`，SIL OFL 1.1）+ 系统 PingFang / 微软雅黑 / SF Pro 回退；body 13px / `0.009em` 字距
- **壁纸**：新增真实感 Sequoia 红杉森林壁纸 `web/public/wallpapers/sequoia.jpg`（Unsplash 免费图库）替换 `builtin:sequoia`（命名「Sequoia 森林」）；线上壁纸已切换为该壁纸；其余内置壁纸保留
- **菜单栏**：Webintosh finderbar 风格 — `blur(50px) saturate(0.85)`、`rgba(72,72,80,.16)` 低饱和玻璃、白色文字 + `1px 2px 10px rgba(0,0,0,.33)` 阴影、按钮 4px 圆角 hover `rgba(250,250,250,.34)`、13px 字号
- **菜单 / 右键菜单**：Webintosh `.menu / .contextmenu` 材质 — 8px 圆角、浅色 `rgba(246,246,246,.97)`（深色 `.95`）、`#0A82FF` 高亮、13px 菜单项 5px 圆角、0.5px 描边与分层阴影；修复嵌套 `backdrop-filter` 无法模糊外层导致桌面图标透出，改用高不透明度底色
- **Dock**：浅色玻璃 `rgba(246,246,246,.46)` + `blur(50px) saturate(1.8)`、19px 圆角、内阴影 + 顶部投影、浅色分隔线；气泡改为 Webintosh `.tip` 白色半透明 + 底部小三角；运行点改深色；按下图标亮度降低；保留无裁剪高斯放大 / rAF 节流 / 自适应尺寸
- **应用图标**：23% 圆角 + 顶部高光伪元素 + 三层渐变 + 双向内阴影（更接近 macOS Big Sur+ 图标）
- **窗口**：16px 圆角、Webintosh 投影 `0 36px 100px rgba(0,0,0,.4), 0 0 3px rgba(0,0,0,.5)`；标题栏 38px `rgba(246,246,246,.8)` + `blur(50px)`；12px 交通灯 + 0.5px 描边；无边框浮窗圆角 16px；悬浮把手改为浅色毛玻璃胶囊
- **系统设置**：214px 浅灰半透明侧栏（`rgba(246,246,246,.86)` + blur）、`#0A82FF` 蓝色选中项、白色内容区、10px 圆角卡片 / 0.5px 分隔线 / 44px 行高、蓝色开关、白色渐变按钮、`#0A82FF` 焦点环
- **桌面中央入口**：浅色 Spotlight 胶囊（`rgba(246,246,246,.7)` + `blur(44px)` + 0.5px 白边 + 柔和投影）
- **Spotlight 弹层**：`rgba(246,246,246,.78)` 毛玻璃、`#0A82FF` 选中行、21px 输入；启动台 / 控制中心 / 登录页 / Toast / 桌面分组页 / 小组件同步调整为 Webintosh 玻璃语言（登录页为胶囊输入框 + 圆形箭头按钮）
- 修复「添加」磁贴在森林壁纸上发白、加号不可见（选择器由 `.desk-add` 修正为 `.dp-add`）

### 测试
- 后端：`node --test test/api.test.js test/weather.test.js` **19/19 通过**（新增「searchEngine 不再返回 / 写入返回 400」断言）
- E2E `e2e8`：settings 无 `searchEngine`、`/api/search` → 404、中央入口 1 个且旧搜索 UI 0 个、点击打开 Spotlight 并搜到「家庭影院」、Apple 菜单 / 设置 / 启动台 / 控制中心 / Dock 放大截图无报错
- 线上部署（`<server-ip>:18083`）：部署 `genisorc-panel:1.6.0`（保留 1.5.0 / 1.4.0 / 1.3.0 回滚）；实测壁纸 `wp-sequoia`、中央入口 1、旧搜索 UI 0、无 Google/Bing/百度文案、Spotlight 搜到 GenisOrcPanel、设置页无「默认搜索引擎」、0 报错

## v1.5.0 — 2026-12-18 — PWA 支持 · 修复百度搜索被 CSP 拒绝内嵌

### 新增：PWA（渐进式 Web 应用）
- **Manifest**：新增 `web/public/manifest.webmanifest`（`name/short_name: GenisOrcPanel`、`start_url/scope: /`、`display: standalone`、`display_override`、主题色 `#0a84ff`、背景 `#0b1026`、192/512 普通图标 + 512 maskable 图标）；`index.html` 增加 `manifest`、`apple-touch-icon`、`apple-mobile-web-app-*`、`theme-color`、SVG/PNG favicon 等 meta
- **图标**：新增 `web/public/icons/` — `icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`（180）、`favicon-32.png` + `favicon.svg`（渐变蓝紫 + 白色 G 标识）
- **Service Worker**（`web/public/sw.js`，版本 `v1.5.0`）：
  - `install` 预缓存应用外壳（`/`、manifest、favicon、全部图标）并 `skipWaiting`
  - `activate` 清理旧版本缓存并 `clients.claim`
  - 页面导航：网络优先，离线回退缓存的外壳（index.html），无缓存时返回离线提示页
  - 同源静态资源（`/assets/*` 等）：缓存优先 + 回源缓存；`/api/*` 与跨域 iframe 请求不拦截、不缓存
- **前端接入**（`web/src/lib/pwa.ts` + `main.tsx`）：
  - `initPwa()` 捕获 `beforeinstallprompt` / `appinstalled`；`registerServiceWorker()` 仅在生产构建注册，新版本 SW 接管后自动刷新一次
  - `usePwaInstall()` Hook：向界面暴露 `canInstall / standalone / ios / secure`
  - 系统设置新增「安装与离线」标签页（PWA 图标、状态、安装按钮、iOS/HTTP 提示、能力清单：独立窗口 / 图标 / SW 离线外壳 / 自动更新）
  - Apple 菜单在浏览器提供安装入口时显示「安装 GenisOrcPanel 应用…」
- **兼容提示**：Service Worker 与安装提示需要安全上下文（`https://` 或 `localhost`）；通过 `http://<server-ip>:18083` 访问时 manifest 正常、但安装与离线缓存受浏览器限制，设置页会明确提示（建议经 HTTPS 反代域名访问，如 `https://panel.example.com`）

### 修复：搜索切换为百度后浮窗内呈「无法连接」错误页
| 问题 | 根因 | 修复 |
|---|---|---|
| 百度搜索浮窗里显示灰色错误页（截图：broken file 图标） | 百度桌面版搜索页响应头带 `Content-Security-Policy: frame-ancestors 'self' https://chat.baidu.com …`，明确禁止被第三方站点嵌入 iframe | 百度改为内嵌可被嵌入的移动版 `https://m.baidu.com/s?word=…`（实测在浮窗内正常渲染搜索结果）；搜索窗口地址栏同步显示 `m.baidu.com/s?word=…`；9 秒慢加载提示与「用 Bing 内置结果查看」回退仍保留；「在浏览器打开」外链仍可用 |
| 服务端抓取百度结果不可行 | 数据中心出口 IP 访问百度搜索会跳转到「安全验证码」滑块验证页，无法稳定解析 | 不采用服务端抓取百度方案，改为前端 iframe 内嵌移动版，由用户浏览器直接请求（住宅 IP 可正常返回结果） |

### 测试
- 本地 `e2e7`：manifest 返回 `200 application/manifest+json`；SW 激活并接管（`controller=true`）；缓存 `genisorc-shell-v1.5.0`（8 项）与 `genisorc-assets-v1.5.0`（CSS/JS）；CDP 可安装性检查仅剩 `in-incognito`（Playwright 无痕上下文固有提示），无 manifest/图标/SW 错误；断网刷新成功加载离线外壳（登录页 `GenisOrcPanel · Mac Edition v1.5.0`）；设置 → 安装与离线页面正常；百度搜索浮窗 `m.baidu.com/s?word=rust%20编程` 渲染标题「rust 编程 - 百度」与结果内容
- 后端：25/25 通过；前端 `tsc --noEmit` + 构建通过
- 线上部署（`<server-ip>:18083`） 已部署 `genisorc-panel:1.5.0`（保留 `1.4.0` / `1.3.0` 回滚镜像）

## v1.4.0 — 2026-12-18 — 品牌统一为 GenisOrcPanel · Dock 放大不裁剪且更顺滑 · 放大镜搜索固定到 Dock

### 变更：删除全部 SunPanel 标识，统一为 GenisOrcPanel
- 前端：登录 / 初始化 / 锁屏页标题改为「欢迎使用 GenisOrcPanel」「GenisOrcPanel」，页脚 `GenisOrcPanel · Mac Edition v1.4.0`；启动文字、关于本机、系统设置说明、`<title>` 与 meta description、样式文件头注释全部替换
- 后端：JWT issuer `genisorc-panel`、audience `genisorc-panel-web`；数据库默认文件名 `genisorc-panel.db`；迁移 SQL 注释；图标 / 探测 / 天气抓取 User-Agent 改为 `GenisOrcPanel-*`；`server` 包名 `genisorc-panel-server`
- 部署：`docker-compose.yml` 服务名 / 容器名 / 镜像名改为 `genisorc-panel:1.4.0`，hostname 默认 `GenisOrcPanel`；`scripts/deploy.sh`、`scripts/backup.sh` 远端目录 `/opt/genisorc-panel`、备份目录 `/root/backups/genisorc-panel`、数据库 `genisorc-panel.db`
- 文档：README、设计文档、API、部署与运维、CHANGELOG 全部改为 GenisOrcPanel
- 线上迁移（示例服务器）：旧部署数据一致性快照迁移到 `/opt/genisorc-panel/data/genisorc-panel.db`（保留全部应用、分组、设置、壁纸，应用「SunPanel」更名为「GenisOrcPanel」）；默认密码已重置（实际密码不在仓库中记录，管理员登录邮箱保留 `admin@example.com`）；旧容器已停止并释放名称，旧 1.3.0 镜像重打标签为 `genisorc-panel:1.3.0` 用于回滚（旧目录与旧镜像的清理命令见《部署与运维》v1.4.0 迁移说明）

### 修复：Dock 放大后被裁剪、动画跳动（对应截图）
| 问题 | 根因 | 修复 |
|---|---|---|
| 放大后的图标（尤其最右侧「添加应用」）右边缘被切平 | `.dock-scroll` 使用 `overflow-x: auto; overflow-y: hidden`，缩放后超出内容盒的部分被滚动容器裁剪 | 改为 `overflow: visible`（`.dock-scroll` / `.dock-inner` / `.dock`），不再裁剪放大图标；移除顶部 52px padding / 负 margin 兼容 hack |
| 鼠标快速移动时放大比例抖动、卡顿 | 每次 `mousemove` 同步读取所有图标 `getBoundingClientRect()` 强制 layout，并逐事件 setState | 缓存图标基准中心（bottom-center 缩放不改变水平中心），`requestAnimationFrame` 节流并按 0.0005 阈值去抖；`translate3d` + 合成层 |
| 窗口较多 / 窄屏时 Dock 溢出视口 | 固定图标尺寸，无横向滚动时图标会超出屏幕 | `computeFitSize()` 按视口宽度、图标数量、间距与提示占位自适应缩小（桌面取用户设置，移动端 ≤44px，最小 30px） |
| 放大过渡生硬 | 0.16s ease 线性感较强 | 改为 `0.2s cubic-bezier(0.2, 0.82, 0.22, 1.04)`；按下瞬时 0.12s；气泡 `left` 0.14s 跟随，`--dock-tip-offset` 按放大高度动态计算 |

### 变更：右上角放大镜搜索入口固定到 Dock
- 菜单栏右侧移除放大镜按钮（`MenuBar` 删除 `onOpenSpotlight` 与 Search 图标）
- Dock 分隔线右侧新增**固定**「聚焦搜索」图标（靛蓝底 `#5e5ce6` + 白色放大镜，参与高斯放大与气泡提示「聚焦搜索 (Ctrl/⌘ + K)」），点击打开 Spotlight；位于窗口列表分隔线之后、启动台之前
- 即使浮窗 iframe 获得焦点，点击 Dock 搜索图标仍可呼出 Spotlight；`Ctrl/⌘ + K` 快捷键保留

### 测试
- 后端：**25/25 通过**（api 11 + search 6 + weather 8）
- E2E `e2e6`：页面标题与登录页无 SunPanel 且含 GenisOrcPanel；菜单栏搜索按钮 0 个、Dock 搜索图标 1 个且可打开 Spotlight；悬停 Dock 最右图标时 `iconRight=980` 超出 Dock 右缘 `973` 仍完整可见（`overflow: visible`），放大矩阵 `1.52`、过渡 `0.2s cubic-bezier(...)`；快速扫过 Dock 无元素越界；打开系统设置窗口后 Dock 左侧出现窗口项；11 个 Dock 项时宽度 865px 适配 1024 视口
- 线上部署（`<server-ip>:18083`） 实测 v1.4.0（见交付总结）

## v1.3.0 — 2026-12-18 — 分组桌面页 · 无边框悬浮小窗 · 窗口化 Dock

### 新增：桌面图标改为分组分页，可新增 / 删除 / 修改 / 移动
- 新组件 `DeskPages`：桌面左侧由「全部图标网格」改为「分组页」——页头毛玻璃胶囊显示分组色点、分组名、图标数量、上/下一组按钮与可点击翻页圆点；每页只显示该分组中 `showOnDesktop` 的应用；无未分组图标时不生成未分组页
- 「＋ 添加」磁贴：位于每组图标末尾，点击打开应用编辑器并**自动带入当前分组**（未分组页带入 `null`）；分组页空白处右键新增「在『当前分组』中新建应用…」
- 删除 / 修改：图标右键「编辑应用…」「删除应用」（两步确认）；编辑器可改所属分组
- 移动位置：
  - **拖动排序**（页内）：pointer 事件自定义拖拽（6px 阈值、跟随指针的倾斜浮影 `.dp-ghost`、原图标半透明、目标高亮 `.drop-target`、拖拽后抑制误点击）；松开后把新顺序写回全局列表对应槽位并 `POST /api/apps/reorder` 持久化，失败回滚 + Toast
  - **跨页移动**：图标右键「移到上一组 / 移到下一组 / 移到未分组」（未分组图标为「移入分组」）；编辑器中亦可修改分组
  - 页面顺序 = 分组顺序（应用管理 → 分组管理，上移 / 下移）
- 分组页空白右键菜单、翻页循环、翻页清空选中
- 修复编辑器无法「新建到指定分组」的问题（新增 `defaultGroupId` / `editorGroupId`）

### 新增：所有链接以无边框小窗打开并浮于顶部
- 打开策略统一：桌面图标、启动台、聚焦搜索、右键「打开」全部以 `openApp()` → iframe **无边框浮窗**打开（不再跳转新标签页 / 当前页）；同应用已有窗口则置顶恢复
- 浮窗外观：无系统标题栏、14px 圆角、悬浮投影；默认尺寸 800×540（搜索窗口 900×620，最小 340×240）；新建 / 还原窗口获得最大 z（浮于顶部）
- **悬浮控制条 `.float-pill`**：贴于窗口左上角上沿，默认折叠为 64px 宽「三色圆点」把手（关闭 / 最小化 / 最大化），**悬停或聚焦即展开**显示标题与「在浏览器新标签页打开」按钮；按住把手拖动窗口、双击把手最大化；触屏设备默认展开
- 关闭 / 最小化 / 最大化 / 右下角缩放（悬停显示斜纹把手）全部可用；最小化后缩放到 Dock 方向
- 搜索窗口同样为无边框浮窗（内含刷新 / 地址胶囊 / 外部打开）
- 系统设置、应用编辑器、活动监视器、关于本机仍保留 macOS 标题栏窗口
- 保留所有外部打开出口：图标右键「在新标签页打开」、浮窗把手外链按钮、Dock 窗口项右键「在新标签页打开」、慢加载提示条
- 编辑器移除「打开方式」「固定到 Dock」选项并更新说明文案；`openMode` / `pinToDock` 字段保留兼容，不再影响前端行为

### 新增：Dock 仅显示打开的页面，点击切换缩小 / 浮窗
- 重写 `Dock`：左侧仅列出当前打开的窗口（按创建顺序），每项图标按窗口类型渲染（应用图标 / 引擎徽标 / 设置 / 编辑器 / 监视器 / 关于），悬浮气泡显示窗口标题
- **点击切换**：显示中 → 缩小到底部（最小化，图标下变空心点）；已最小化 → 浮窗还原并置顶（实心点 + 光晕）；新打开的窗口项带弹跳动画
- Dock 窗口项右键：还原 / 最小化到 Dock、在新标签页打开（应用地址或搜索地址）、关闭窗口
- 无窗口时显示「暂无打开的窗口」；分隔线右侧保留系统入口（启动台 / 活动监视器 / 系统设置 / 添加应用）
- 保留高斯放大、气泡、自动隐藏、图标尺寸调节等既有交互

### 升级（v1.2.0）— 时钟方块实时天气
- 时钟小组件新增天气行：图标 + 温度 + 中文描述 + 城市，次行「今日 最低° ~ 最高° · 体感」；悬浮显示体感 / 湿度 / 风速 / 城市全称
- 新增 `weather.service.js` / `weather.controller.js` / `GET /api/weather`（Open-Meteo 实时 + 3 天预报，免密钥；城市地理编码；出口 IP 定位 `ipwho.is` → `ip-api.com` 回退；浏览器时区与出口 IP 时区不一致时按「时区 → 代表城市」映射；地理编码 24h / IP 6h / 天气 10min 缓存；60 次/分钟/用户限流）
- 设置新增 `weatherCity`（空 = 自动定位，可手动填城市）；「桌面与 Dock」新增「天气城市」输入 + 保存 / 自动按钮；时钟方块每 10 分钟自动刷新
- 新增 8 项后端测试（`weather.test.js`：WMO 映射、城市 / 自动 / IP 回退 / 坐标 / 错误分支 / 接口限流端到端）

### 测试
- 后端：**25 项全部通过**（api 11 + search 6 + weather 8）
- E2E `e2e5`（v1.3.0）：分组页头与图标、2 页翻页、拖动排序（DOM 与 API 顺序一致）、分组页「＋」添加默认分组、右键移到下一组、双击打开无边框浮窗（无标题栏、800×540）、把手折叠 64px → 悬停展开 174px、Dock 窗口项出现、Dock 点击最小化 / 再点还原、第二浮窗、把手拖动窗口位置（284,122 → 374,166）、系统设置保留标题栏并出现在 Dock、Dock 右键关闭窗口、搜索窗口为无边框浮窗 —— 全部通过
- 线上部署（`<server-ip>:18083`） 实测（v1.3.0）：分组页「常用服务 4」、Dock「暂无打开的窗口」、Bing 搜索浮窗 10 条结果、启动台打开 SRS 浮窗 800×540、把手 64→188、Dock 点击最小化 true / 再点 false、系统信息正常、活动监视器正常
- 回归：后端搜索 / 天气 / 设置默认值断言全部通过；`tsc --noEmit` 无错误

### 修复 / 调整
| 问题 | 根因 | 修复 |
|---|---|---|
| iframe 内容上悬停时 CSS `:hover` 无法触发父窗口控制条 | 指针事件不冒泡到父文档 | 控制条改为常驻折叠把手（三色圆点），`overflow:hidden` 的 max-width 过渡在把手自身 `:hover` 时展开（把手在父文档中，事件可靠） |
| 控制条覆盖页面可点击区域 | 展开时遮挡左上角 | 默认折叠为 64×25 且一半悬于窗口上沿之外，仅悬停 / 聚焦时展开 |
| Dock 旧模型（固定应用）与新需求冲突 | 需求变更为窗口化 Dock | 重写 Dock 为窗口列表；`pinToDock` 仅保留兼容 |

## v1.2.0 — 2026-12-18 — 时钟方块实时天气
（详见 v1.3.0 升级条目「时钟方块实时天气」；v1.2.0 为本轮开发中的天气版本，v1.3.0 在其之上叠加桌面分组页 / 浮窗 / Dock 改造。）

## v1.1.0 — 2026-12-18 — 无边框全屏 · 桌面搜索 · 本机状态小组件

### 新增：优化 1 — 打开页面即无边框全屏
- 页面加载 / 阶段切换时自动调用 Fullscreen API 进入全屏（无地址栏、无标签栏、无边框）；浏览器要求用户手势时，自动在**首次点击或按键**时补全（`pointerdown` / `keydown` 捕获阶段，失败静默重试一次）
- `F11` 切换全屏、`ESC` 退出（原生）；用户手动退出后不会再次强制全屏
- 菜单栏「显示 → 切换全屏（无边框）」；控制中心与「系统设置 → 桌面与 Dock」新增「全屏无边框模式」开关（`settings.autoFullscreen`，默认开启）
- 新增 `web/src/lib/fullscreen.ts`（`enterFullscreen` / `exitFullscreen` / `toggleFullscreen` / `isFullscreen`）

### 新增：优化 2 — 桌面中央搜索框 + 搜索结果窗口
- 桌面正中新增玻璃质感搜索框（`HomeSearch`）：输入关键词 → 下方「搜索引擎下拉框 + 搜索按钮」，回车或点击搜索；默认 **Google**，可选 **Bing 必应** / **百度**，选择写入 `settings.searchEngine` 持久化
- 点击搜索在 **GenisOrcPanel 桌面内打开「搜索窗口」**（可拖拽 / 缩放 / 最小化 / 最大化 / 关闭；标题栏外链按钮 + 窗口内浏览器风格工具栏：刷新、地址胶囊、新标签页打开）
- 相同「引擎 + 关键词」复用并置顶已有窗口，不同搜索各开新窗口（类似浏览器新标签页）
- **Google / 百度**：iframe 内嵌真实搜索页（Google 使用 `igu=1` 参数允许被嵌入；响应头无 `X-Frame-Options` / `frame-ancestors`）；加载动画、9 秒慢加载提示条（重试 / 用 Bing 内置结果查看 / 在浏览器打开）
- **Bing**：新增 `GET /api/search?engine=bing&q=…` 服务端抓取 `cn.bing.com` 官方 RSS（8s 超时、跟随重定向、2 分钟内存缓存、每用户 30 次/分钟限流），解析为 `{ title, url, host, snippet }` 结构化结果，在窗口内原生渲染为 mac 风格结果列表（排名、站点色块、标题、摘要、骨架屏、错误 / 空态与重试、「在 Bing 中查看更多结果」）
- 新增后端 `services/search.service.js`（`decodeEntities` / `stripHtml` / `parseBingRss` / `createSearchService`）、`controllers/search.controller.js`、`schemas.js` 的 `searchQuerySchema`、`app.js` 路由与限流
- 新增前端 `components/HomeSearch.tsx`、`components/SearchView.tsx`、`components/EngineBadge.tsx`；`utils.ts` 搜索引擎定义与 URL 构造；`api.ts` `dataApi.searchBing`
- 搜索相关样式（`.home-search` / `.hs-*` / `.eng-badge` / `.searchview` / `.sv-*` / 骨架屏动画）

### 新增：优化 3 — 服务器状态下方新增「本机」状态小组件
- 位于服务器状态组件正下方（`LocalWidget`），窄屏（≤860px）与全局小组件一同隐藏
- 显示浏览器所在电脑信息：操作系统、浏览器与主版本、屏幕分辨率、逻辑核心数（`hardwareConcurrency`）、实时 FPS（`requestAnimationFrame` 每秒统计）、页面 JS 堆内存 / 上限（`performance.memory`，带占比条）、网络类型 / 下行 / RTT（Network Information API，变化自动更新）、在线 / 离线、电池 / 电源（Battery Status API：充电中 % / 已接通电源 / 电量低提醒）、时区
- 纯浏览器本地采集，不上传任何数据；对不支持的 API 自动降级（如 Firefox 不显示堆内存 / 电池）
- 设置新增 `showLocalWidget`（默认开启），控制中心「Dock 与桌面」与「桌面与 Dock」设置页均可开关；设置页新增「默认搜索引擎」三选与「全屏无边框模式」开关

### 测试
- 后端测试 11 → **17 项**：新增 `test/search.test.js`（实体解码、HTML 清理、RSS 解析与非法条目过滤、limit、仅 bing 支持、缓存命中、上游 500 与抛出异常、`/api/search` 鉴权 / 校验 / 不支持引擎 / 限流端到端）；`api.test.js` 增加新设置字段默认值、部分更新与非法枚举断言
- E2E 新增 `e2e3`：自动全屏（加载 / 首次点击 / 进入桌面）、F11 往返切换、引擎下拉 3 选项、Bing 返回 10 条结果、相同搜索仅复用 1 个窗口、Google iframe `igu=1` 地址校验、新设置项与 CC 开关、本机小组件文本断言
- 线上实测（示例服务器:18083）：登录页加载无手势 `fullscreen=false` → 首次点击输入框 `true` → 桌面 `true`；Bing 搜索 10 条（首条「Rust 程序设计语言」）；本机组件显示 Windows / Chrome 158 / 12 线程 / 60 FPS / 4g 网络；原有系统信息 / 活动监视器 / iframe 测试全部通过
- 回归：旧版 `e2e`、`e2e2` 全部通过（无破坏）

### 修复
| 问题 | 根因 | 修复 |
|---|---|---|
| 控制中心「显示桌面小组件」开关消失 | 新增条目时替换了原行而非追加 | 恢复原开关，并保留「本机状态小组件」「全屏无边框模式」两行 |
| 版本号不一致 | 多处硬编码 v1.0.0 | 新增 `APP_VERSION='1.1.0'` 常量供登录页 / 关于本机使用；`package.json` 与镜像 tag 同步 1.1.0 |

### 已知限制（搜索）
- Google 在部分网络或被判定异常流量时返回人机验证页、百度可能要求安全验证：均在搜索窗口内原样展示，可直接在窗口内完成验证，或点击窗口右上角 / 工具栏在浏览器新标签页打开
- Google / 百度 页面由对方站点渲染，面板无法注入样式；Bing 不支持 iframe 渲染结果，故采用官方 RSS 原生渲染（仅网页结果前 10 条）
- 搜索请求由面板服务器发出（Bing），因此结果反映服务器所在网络的访问情况

## v1.0.0 — 2026-12-18 — 首个正式版本

### 新增：macOS 风格桌面
- 桌面壁纸系统：8 张内置多层渐变壁纸（Sequoia 流光 / Sonoma 晨曦 / Ventura 深海 / Monterey 幻夜 / 午夜星河 / 石墨 / Big Sur 晴空 / 日出霞光）+ 自定义壁纸上传（PNG/JPEG/WebP/GIF ≤ 8MB，magic bytes 校验）
- 自定义壁纸自动亮度采样，动态决定菜单栏 / Dock / 桌面图标文字的深浅色调
- 菜单栏：Apple 菜单（关于本机 / 系统设置 / 锁定屏幕 / 退出登录）、桌面菜单、显示菜单（主题切换 / 网络位置 / 桌面与 Dock 设置）、网络状态胶囊、CPU 占用、聚焦搜索、控制中心、实时日期时间
- Dock：毛玻璃圆角底座；鼠标距离高斯核平滑放大（最大 1.52×）与上浮；悬浮名称气泡（独立浮层不被裁剪）；运行 / 最小化指示点；启动弹跳；自动隐藏（底部热区滑出）；图标尺寸 44–80px 可调
- 窗口系统：iframe 应用窗口 + 内置窗口；拖拽、右下角缩放、双击标题栏 / 绿灯最大化（自动为菜单栏与 Dock 预留空间）、最小化到 Dock、交通灯（窗口非激活时变灰）、点击置顶、层叠打开错位
- 桌面图标网格：单击选中、双击 / Enter 打开、右键菜单、在线状态点
- 桌面小组件：时钟（时间 / 日期 / 星期）+ 主机状态（CPU / 内存 / 磁盘 / 实时上下行速率 / 运行时长，3 秒刷新）
- 启动台 Launchpad：全屏毛玻璃网格 + 搜索 + 「添加应用」卡片
- 聚焦搜索 Spotlight（`Ctrl/⌘+K`）：搜索应用（名称 / 描述 / 地址 / 分组）+ 10 项快捷操作，键盘上下选择、回车执行
- 控制中心：网络位置、浅色 / 深色 / 自动、12 种强调色、壁纸缩略图与上传、Dock 大小、自动隐藏、桌面图标、小组件开关、锁屏、系统设置入口
- 右键菜单：桌面空白处 / 桌面图标 / Dock 图标三套上下文菜单
- 登录 / 初始化 / 锁屏页面：模糊壁纸、时钟、头像、胶囊输入框、错误抖动、错误信息
- 深色 / 浅色 / 自动主题（完整设计令牌体系），「减少动态效果」开关

### 新增：导航与内容管理
- 应用管理：名称 / 描述 / 分组 / 图标（表情 24 选、图片 URL + 自动填入站点 favicon、首字母渐变）/ 底色 12 选 / 访问地址 / 内网地址 / 打开方式（新标签页 · 当前页 · 内嵌窗口）/ 桌面显示 / 固定到 Dock / 可用性检测
- 内嵌窗口（iframe）：加载动画、7 秒慢加载或禁止嵌入提示、标题栏「在浏览器新标签页打开」
- 分组管理：新建 / 重命名 / 改色 / 上移下移 / 删除（应用自动移入未分组）
- 应用排序（上移 / 下移）与分组排序
- 内外网地址自动切换：`自动 / 内网 / 外网`；自动按当前访问主机名判定；「网络位置」页显示解析预览
- 可用性探测：服务端每 30 秒并发探测（6 并发 / 4 秒超时），状态点 + 应用管理状态徽标 + 手动检测
- 系统监控：CPU / 内存 / 磁盘 / 网络 / 负载 / 运行时长；活动监视器窗口（CPU 历史曲线 + 指标卡）；系统信息设置页
- 自定义 CSS（仅本人生效，≤20000 字符）
- 多账号隔离：管理员创建 / 删除成员；每个账号独立的桌面、应用、分组、壁纸、设置与自定义 CSS
- 自定义壁纸删除时若正在使用自动回退默认壁纸

### 新增：后端与安全
- Express 5 三层架构（控制器 / 服务 / 仓储）+ 依赖注入
- 配置集中校验（环境变量，启动快速失败）；`.env.example` 占位
- `node:sqlite` + 版本化 SQL 迁移 + 事务辅助（零原生依赖）
- 认证：scrypt 密码哈希；HS256 访问令牌（默认 15 分钟，仅内存）；HttpOnly 刷新 Cookie（默认 30 天）+ 服务端哈希存储 + 每次刷新轮换 + 重放检测
- 改密 / 删用户时吊销全部刷新令牌
- zod 输入校验、资源归属校验、统一错误体系与全局错误处理、限流（登录 10 次 / 5 分钟 / IP，敏感接口 20 次 / 5 分钟 / IP）
- 结构化 JSON 日志 + 请求 ID + 敏感字段脱敏
- 安全响应头（CSP / X-Frame-Options / nosniff / Referrer-Policy / Permissions-Policy）；API `no-store`
- 壁纸公开读取改为 128 位随机 token（不可枚举）；token 校验失败 404
- favicon 抓取服务（仅 http/https、≤300KB、4.5s 超时、最多 4 跳、文件头校验）
- 优雅停机（停探测 → 关服务 → 关库，10s 强制退出）
- 前端 API 客户端：401 单例刷新并重放、幂等方法 5xx 指数退避重试（最多 3 次）、4xx 不重试、离线提示

### 工程与交付
- 11 组后端集成测试（`node:test`，真实 HTTP + 临时 SQLite）：健康检查 / 安全头、初始化与重复初始化、错误密码与令牌校验、登录与 Refresh 轮换重放、bootstrap、CRUD / 排序 / 探测、设置与壁纸生命周期、多用户隔离与权限边界、系统监控、限流、非法 JSON
- Playwright + Chrome 端到端测试（24+ 张界面截图，覆盖初始化 → 桌面 → Dock 放大 → 启动台 → Spotlight → 控制中心 → 设置 → 应用编辑器 → iframe 窗口 → 右键菜单 → 深浅主题 / 壁纸切换 → 锁屏解锁 → 活动监视器 → 移动端）
- 多阶段 Dockerfile（web 构建 → 后端生产依赖 → `node:24-bookworm-slim` 运行时，非 root，HEALTHCHECK）
- `docker-compose.yml`（18083:8080，数据卷，日志轮转，no-new-privileges）
- `scripts/deploy.sh`（同步 + 生成 .env + 远程构建 + 健康检查）、`scripts/backup.sh`（`VACUUM INTO` 一致性备份）
- 文档：README、设计文档、API 文档、部署与运维手册、本 CHANGELOG

### 修复（开发过程中的问题）
| 问题 | 根因 | 修复 |
|---|---|---|
| 高窗口底部被 Dock 遮挡导致保存按钮不可点 | 窗口几何未考虑 Dock 高度 | 引入 `dockReserve`，打开 / 最大化 / 拖拽 / 缩放 / 窗口尺寸变化均限制在 Dock 之上 |
| Dock 悬浮提示被裁剪且被放大图标遮住 | 气泡位于 `overflow` 滚动容器内且层级低于放大图标 | 气泡提升到 Dock 层独立定位，`z-index: 500`，`bottom: calc(100% + 46px)` |
| 锁屏后无法解锁（提示「请输入邮箱」） | 锁屏模式未登录邮箱，校验先于邮箱回填 | 提交前优先回填当前用户邮箱 |
| 自定义壁纸可按数字 ID 枚举 | 公开读取接口使用自增 ID | 改为 32 位随机 token（`/api/wallpapers/img/:token`） |
| 菜单背景透出桌面图标 | 嵌套 backdrop-filter 的 backdrop root 限制导致模糊未生效 | 菜单底色改为 96% 不透明面板色 |
| 设置页「上传壁纸」磁贴文字溢出 | 提示文本换行撑高 | 移除副文案，改由 `title` 提示限制 |
| 控制中心「Dock 大小」换行 | 标签未禁止换行 | 标签 `nowrap` + 滑块弹性宽度 |
| E2E 首次点击编辑器保存超时 | 同「窗口被 Dock 遮挡」 | 同上 |
| 部署脚本 Windows 路径下私钥读取被拒 | `SSH_KEY` 传 POSIX 路径 | 文档说明使用 `cygpath -w` 或直接配置 `~/.ssh/config` |
| `HEAD /` 等探测请求返回 404 | SPA 回退仅处理 GET | 静态托管回退同时接受 GET / HEAD |
| 容器内主机名显示为容器 ID（如 `8ee4489c2ee7`） | `os.hostname()` 取 UTS 主机名 | compose 新增 `hostname: ${PANEL_HOSTNAME:-GenisOrcPanel}`，`.env` 设 `PANEL_HOSTNAME=<主机名>` |
| 小组件「已运行 2 天 18 小时」折行 | 网络速率 + 时长超出 262px 卡片宽度 | 文案精简为「运行 …」+ `white-space: nowrap` + 间距 10px |
| 备份脚本 `VACUUM INTO` 报 `unable to open database file` | 远程脚本多层引号转义后 SQL 路径变成三重单引号 | 改用 `String.fromCharCode(39)` 拼接 SQL 引号，实测生成 4.2KB 备份包（db + wallpapers + .env + compose） |
| `HEAD /` 等探测请求返回 404 | SPA 回退仅处理 GET | 静态托管回退同时接受 GET / HEAD |
| 容器内主机名显示为容器 ID（如 `8ee4489c2ee7`） | `os.hostname()` 取 UTS 主机名 | compose 新增 `hostname: ${PANEL_HOSTNAME:-GenisOrcPanel}`，`.env` 设 `PANEL_HOSTNAME=<主机名>` |
| 小组件「已运行 2 天 18 小时」折行 | 网络速率 + 时长超出 262px 卡片宽度 | 文案精简为「运行 …」+ `white-space: nowrap` + 间距 10px |
| 备份脚本 `VACUUM INTO` 报 `unable to open database file` | 远程脚本多层引号转义后 SQL 路径变成三重单引号 | 改用 `String.fromCharCode(39)` 拼接 SQL 引号，实测生成 4.2KB 备份包（db + wallpapers + .env + compose） |

### 已知限制
见《设计文档》§7。
