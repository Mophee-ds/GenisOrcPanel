# GenisOrcPanel · Mac Edition

> 把 NAS 与自托管服务装进一块 **macOS 风格桌面** 的自托管导航面板 —— **GenisOrcPanel**。
> 当前版本 **v1.6.1** · 纯自托管、零外部依赖、单容器部署：React 18 + Vite 6 + Express 5 + Node 内置 SQLite · 支持安装为 **PWA** · 整体界面风格参考 [Webintosh](https://github.com/Mengobs/Webintosh) 的 macOS Sequoia 视觉语言。

![桌面总览](docs/screenshots/99-live-v16-desktop.png)

<p align="center"><img src="docs/screenshots/101-live-v16-settings.png" width="86%" alt="Webintosh 风格系统设置" /></p>
<p align="center"><img src="docs/screenshots/100-live-v16-spotlight.png" width="86%" alt="桌面中央聚焦搜索" /></p>

<p align="center"><img src="docs/screenshots/65-frameless-window.png" width="86%" alt="无边框悬浮小窗" /></p>
<p align="center"><img src="docs/screenshots/67-two-frameless-windows.png" width="86%" alt="多个浮窗与窗口化 Dock" /></p>

## ✨ 功能特性

### 🖥️ macOS 风格桌面体验
| 模块 | 说明 |
|---|---|
| **无边框全屏** | **打开页面即进入浏览器全屏（无地址栏 / 标签栏 / 边框）**；浏览器要求用户手势时在首次点击 / 按键自动补全；`F11` 切换、`ESC` 退出；控制中心与「桌面与 Dock」设置可关闭「全屏无边框模式」 |
| **桌面聚焦搜索** | **屏幕中央放大镜搜索入口**（已删除原搜索引擎模块）：浅色毛玻璃 Spotlight 胶囊 + 放大镜图标 +「聚焦搜索：搜索应用与快捷操作…」+ `Ctrl K` 提示；点击（或 Dock 固定放大镜 / `Ctrl/⌘ + K`）呼出 Spotlight，搜索应用（名称 / 描述 / 地址 / 分组）与快捷操作，方向键选择、回车执行；打开 Spotlight 时中央入口自动隐藏 |
| **桌面壁纸** | 默认 **Sequoia 森林**（真实感红杉森林壁纸 `web/public/wallpapers/sequoia.jpg`）+ 其余 7 张内置渐变壁纸 + 自定义壁纸上传播放；自定义壁纸自动采样平均亮度，决定菜单栏 / Dock 用深色还是浅色配色 |
| **菜单栏** | 毛玻璃菜单栏：Apple 菜单（关于本机 / 系统设置 / 锁定 / 退出登录）、应用菜单、显示菜单（主题、网络位置）、网络状态、CPU 占用、控制中心、日期时间（搜索入口已固定到 Dock） |
| **Dock（窗口化）** | **仅显示当前打开的窗口（页面）**：按打开顺序排列，图标随窗口类型自动匹配（应用图标 / 设置・编辑器・监视器・关于）；**点击在「缩小到底部（最小化）」与「浮窗显示（还原并置顶）」之间切换**；实心点 = 浮窗显示中，空心点 = 已缩小；Dock 右键可最小化 / 还原 / 在新标签页打开 / 关闭窗口；无窗口时显示「暂无打开的窗口」。分隔线右侧**固定**：**聚焦搜索（放大镜，v1.4.0 由菜单栏迁入）** / 启动台 / 活动监视器 / 系统设置 / 添加应用。Webintosh 浅色玻璃底座（`rgba(246,246,246,.46)` + `blur(50px) saturate(1.8)`、19px 圆角、白色气泡 + 小三角）、高斯放大、可选自动隐藏与图标尺寸调节（44–80px）；**放大不裁剪、内容完整显示**，动画用 `requestAnimationFrame` 节流 + 缓动曲线；窗口较多时自动缩小图标以适配视口宽度 |
| **无边框悬浮小窗** | **通过 GenisOrcPanel 打开的所有链接（桌面图标 / 启动台 / 聚焦搜索 / 右键打开）统一以无边框小窗显示并浮于桌面最上层**：默认 800×540、14px 圆角、无系统标题栏；左上角贴边悬浮「三色圆点」折叠把手，**悬停即展开**显示标题与「在浏览器打开」，可按住把手拖动、右下角缩放、双击把手最大化；少量站点禁止 iframe 时提供慢加载提示与「在新标签页打开」 |
| **窗口系统** | 内置窗口（系统设置 / 应用编辑器 / 活动监视器 / 关于本机）保留 macOS 标题栏与红黄绿交通灯；所有窗口可拖拽、右下角缩放、双击标题栏 / 绿灯最大化（自动避让菜单栏与 Dock）、最小化到 Dock 后点击 Dock 图标还原、点击置顶；交通灯仅在激活窗口显示彩色 |
| **桌面分组页** | **桌面图标按分组分页显示**：左上角分组标题条（彩色圆点 + 分组名 + 数量 + 上/下页按钮 + 可点击翻页的圆点），每页只显示该分组中「在桌面显示」的图标，末尾带「＋ 添加」磁贴（直接在当前分组新建应用）；**支持新增（+ / 右键）、删除、修改（右键编辑）、移动位置**：按住图标拖动可调整页内顺序（带拖拽浮影与落点高亮），右键可「移到上一组 / 下一组 / 未分组」或在编辑器中改分组，分组顺序即页面顺序（设置 → 应用管理可调整） |
| **桌面小组件** | 右上角时钟组件 + **服务器状态组件**（CPU / 内存 / 磁盘进度条、实时上下行速率、运行时长，每 3 秒刷新）+ **本机状态组件（位于服务器状态框体下方）**：浏览器所在电脑的操作系统、浏览器版本、屏幕分辨率、逻辑核心数、实时 FPS、页面 JS 堆内存（含占比条）、网络类型 / 下行 / RTT、电池 / 电源状态、时区（浏览器 API 能取到的信息全部展示，纯前端采集、不上传） |
| **启动台 Launchpad** | 全屏毛玻璃应用网格，支持搜索过滤，一键添加应用 |
| **聚焦搜索 Spotlight** | 点击 **桌面中央放大镜入口** / **Dock 固定放大镜图标** / `Ctrl/⌘ + K` 呼出：搜索应用（名称 / 描述 / 地址 / 分组）+ 10 项快捷操作，方向键选择、回车执行 |
| **控制中心** | 菜单栏右侧呼出：网络位置、浅色 / 深色 / 自动、12 种强调色、壁纸缩略图与上传、Dock 大小、自动隐藏、桌面图标、小组件开关、锁屏 / 系统设置入口 |
| **右键菜单** | 桌面空白处（新建应用、启动台、系统设置、更换壁纸、隐藏小组件 / 图标、关闭所有窗口、锁屏）、分组页空白处（「在『当前分组』中新建应用…」+ 上述桌面项）、桌面图标（打开、新标签页打开、编辑、移到上一组 / 下一组 / 未分组、从桌面隐藏、删除）、Dock 窗口项（还原 / 最小化到 Dock、在新标签页打开、关闭窗口） |
| **登录 / 锁屏 / 初始化** | 毛玻璃模糊壁纸 + 时钟 + 头像 + 胶囊密码框；首次启动引导创建管理员；`Ctrl/⌘+Shift+L` 锁屏，输入密码解锁 |
| **深色 / 浅色 / 自动** | 完整两套设计令牌；「自动」跟随系统 `prefers-color-scheme` |
| **PWA（安装与离线）** | 内置 `manifest.webmanifest` + Service Worker：可安装为独立窗口应用（Windows / macOS / Chrome / Edge / Android，iOS 通过分享 → 添加到主屏幕）；离线可打开缓存的应用外壳；192/512/maskable/apple-touch 图标；「系统设置 → 安装与离线」提供安装按钮与状态，Apple 菜单在可安装时显示「安装 GenisOrcPanel 应用…」；新版本 SW 接管后自动刷新。**安装与离线需 HTTPS 或 localhost 访问**（内网 HTTP 地址下浏览器不提供安装与 Service Worker） |

### 📦 导航与内容管理
- **应用管理**：名称、描述、分组、图标（表情 / 图片 URL / 首字母渐变，含 24 个常用表情与「自动填入站点 favicon」）、底色（12 色）、访问地址、**内网地址**、桌面显示、可用性检测开关（打开方式统一为无边框浮窗；外部打开走右键 / 浮窗工具栏）
- **分组管理**：新建 / 重命名 / 改色 / 排序 / 删除（应用自动移入「未分组」）
- **排序**：应用与分组均支持上移 / 下移，顺序实时保存
- **内外网自动切换**：`自动 / 内网 / 外网` 三种网络位置策略；自动模式按访问地址判断（`localhost`、`127.*`、`10.*`、`192.168.*`、`172.16-31.*`、`*.local`、`*.lan` 等），内网优先使用「内网地址」并回退主地址；「网络位置」页可预览每个应用实际解析出的地址
- **可用性探测**：服务端每 30 秒并发探测各应用的 URL（4 秒超时、6 并发），在图标右下角显示 在线 / 离线 / 未检测 状态点，应用管理页显示状态徽标；也可手动触发检测
- **实时天气**：时钟方块内显示所在地实时天气（图标、温度、中文描述、城市、今日高低温与体感），来源 Open-Meteo（免密钥），每 10 分钟刷新；支持手动指定城市（设置 → 桌面与 Dock → 天气城市）或自动定位（IP + 浏览器时区）
- **无边框浮窗（iframe）**：打开应用即弹出浮窗；加载动画 + 7 秒慢加载 / 禁止嵌入提示（提供「在新标签页打开」）；悬浮把手展开后可随时用浏览器打开；右下角可缩放、把手可拖动
- **桌面小组件 / 自定义 CSS**：高级页可注入仅对当前账号生效的自定义 CSS（≤20000 字符）
- **多账号隔离**：每个账号拥有完全独立的桌面、应用、分组、壁纸、设置与自定义 CSS；管理员可创建 / 删除成员；不开放公开注册

### 🔐 安全设计
- 密码使用 **scrypt**（N=16384, r=8, p=1，16 字节随机盐）哈希；邮箱不存在时也执行等长哈希比较，降低时序侧信道
- **短期 JWT 访问令牌（默认 15 分钟，仅保存在页面内存，不写 localStorage）** + **HttpOnly / SameSite=Lax / 服务端可撤销的 Refresh Token（默认 30 天，每次刷新轮换，旧令牌立即失效，重放即 401）**
- 修改密码 / 删除用户时吊销该用户全部 Refresh Token
- 所有 API 输入经 **zod** 边界校验；资源级归属校验（跨用户读取 / 修改均返回 404）
- 登录 / 注册敏感接口内存限流（登录 10 次 / 5 分钟 / IP）；统一 `{ ok, data }` / `{ ok, error }` 响应结构，未知错误不泄露堆栈
- 安全响应头：CSP、X-Content-Type-Options、X-Frame-Options、Referrer-Policy、Permissions-Policy；API 响应 `Cache-Control: no-store`
- 壁纸通过 128 位随机 token 公开读取（不可枚举）；上传校验真实文件头（magic bytes）与 8MB 上限
- 结构化 JSON 日志 + 请求 ID（`X-Request-Id`），敏感字段自动脱敏；容器以非 root（`node`）运行、`no-new-privileges`、Docker HEALTHCHECK

## 🧱 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | React 18 · TypeScript · Vite 6 · lucide-react | 零重型 UI 库，全部 macOS 质感为手写 CSS（`styles/webintosh.css` 风格层：Webintosh 玻璃、高斯放大、交通灯、Sequoia 壁纸、Inter 字体） |
| 后端 | Node.js 24 · Express 5 · zod · jsonwebtoken | 控制器 / 服务 / 仓储三层分离，依赖注入 |
| 数据库 | `node:sqlite`（Node 内置） | 零原生编译、单文件 SQLite（WAL），版本化 SQL 迁移 |
| 部署 | Docker 多阶段构建 · docker compose | 单容器，静态前端由后端同源托管 |

### 架构

```
浏览器（React SPA）
   │  /api/*  （Bearer 访问令牌 + HttpOnly 刷新 Cookie）
   ▼
Express 5 App
   ├─ 中间件：requestContext(请求ID/日志) → securityHeaders → json(12mb) → 限流 → requireAuth
   ├─ controllers/  仅解析请求 → 调用 service → 格式化响应
   ├─ services/     业务规则（认证 / 应用 / 设置 / 壁纸 / 系统监控 / 探测 / 图标抓取 / 搜索 / 用户）
   ├─ repositories/ 纯数据访问（node:sqlite 预编译语句）
   └─ monitor       每 30s 并发探测应用可用性 → app_statuses
数据目录 /app/data（卷）  genisorc-panel.db · wallpapers/*
```

## 📁 目录结构

```
panel/
├── server/                     # 后端
│   ├── src/
│   │   ├── index.js            # 入口：配置 → 启动 → 优雅停机
│   │   ├── app.js              # 依赖装配 / 中间件 / 路由挂载 / SPA 托管
│   │   ├── config.js           # 环境变量集中校验（快速失败）
│   │   ├── db.js               # SQLite + 版本化迁移 + 事务辅助
│   │   ├── migrations/001_init.sql
│   │   ├── controllers/        # auth / apps / settings / system+users / search / weather
│   │   ├── services/           # auth / apps / settings / wallpapers / system / monitor / users / icon / search / weather
│   │   ├── repositories/       # users / tokens / groups / apps / settings / wallpapers
│   │   ├── middleware/         # context(日志+安全头) / auth / rateLimit / error
│   │   └── lib/                # errors / logger / crypto / schemas / validate / cookies
│   └── test/                   # api.test.js（11）+ weather.test.js（8）
├── web/                        # 前端
│   └── src/
│       ├── App.tsx             # 桌面编排：窗口管理 / 快捷动作 / 轮询 / 右键菜单
│       ├── api.ts              # 类型化 fetch 封装（401 刷新重试、5xx 指数退避重试）
│       ├── utils.ts            # 壁纸解析、网络位置判定、格式化工具
│       ├── types.ts
│       ├── lib/fullscreen.ts   # 无边框全屏辅助（自动进入 / F11 切换）
│       ├── lib/pwa.ts          # PWA：安装提示 / Service Worker 注册 / standalone 状态
│       ├── components/         # Dock（窗口化）/ DeskPages（分组分页）/ Window（含无边框浮窗）/ Widgets /
│       │                       # SpotlightEntry（中央放大镜入口）/ WeatherGlyph / Launchpad / Spotlight / ...
│       ├── styles/             # base / desktop / window / overlay / webintosh（Webintosh macOS 风格层）
│       └── public/             # manifest + sw.js + icons/ + fonts/inter-var.woff2 + wallpapers/sequoia.jpg
├── scripts/deploy.sh           # 一键同步 + 远程构建 + 健康检查
├── scripts/backup.sh           # 远端一致性备份（VACUUM INTO + 壁纸 + .env）
├── docs/                       # 设计文档 / API / 部署运维 / CHANGELOG / screenshots
├── Dockerfile                  # 三阶段构建（web → 后端依赖 → node:24-slim 运行时，非 root）
├── docker-compose.yml          # 端口 18083:8080，卷 ./data:/app/data
├── .env.example                # 环境变量占位（JWT_SECRET 等）
└── README.md
```

## 🚀 快速开始

### 方式一：Docker Compose（推荐）

```bash
cd /opt/genisorc-panel          # 或将本仓库放到任意目录
cp .env.example .env
# 生成强随机 JWT_SECRET（至少 32 字符）
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d --build
```

访问 `http://<服务器IP>:18083`，首次打开会进入**创建管理员**引导页。

### 方式二：本地开发

```bash
# 终端 1：后端（http://127.0.0.1:8080）
cd server && npm install && PORT=8080 DATA_DIR=./data npm run dev

# 终端 2：前端（http://127.0.0.1:5173，/api 自动代理到 8080）
cd web && npm install && npm run dev
```

### 测试

```bash
cd server && npm test        # 19 项后端测试（api 11 + weather 8，node:test）
cd web && npm run build      # tsc --noEmit + vite build
```

## 🌐 部署到 .7（NetService，192.168.168.7）

```bash
SSH_KEY=~/.ssh/edu_192_168_168_7 bash scripts/deploy.sh root@192.168.168.7
```

脚本会：`rsync` 式 tar 同步 → 首次生成 `.env`（随机 JWT_SECRET）→ `docker compose up -d --build` → 健康检查。
部署后用 `scripts/backup.sh` 做一致性备份。

| 项目 | 值 |
|---|---|
| 访问地址 | http://192.168.168.7:18083 |
| 部署目录 | `/opt/genisorc-panel` |
| 数据卷 | `/opt/genisorc-panel/data` → `/app/data`（`genisorc-panel.db`、`wallpapers/`） |
| 镜像 | `genisorc-panel:1.6.1`（旧版 `genisorc-panel:1.6.0` ~ `1.3.0` 保留回滚） |
| 容器 | `genisorc-panel`（`restart: unless-stopped`，健康检查 `/api/health`） |

## 🖼️ 界面截图（`docs/screenshots/`）

| 文件 | 内容 |
|---|---|
| `99-live-v16-desktop.png` | 线上桌面（v1.6.0）：Sequoia 森林壁纸 + 中央放大镜入口 + 时钟天气 + 服务器/本机小组件 + 浅色玻璃 Dock |
| `101-live-v16-settings.png` | 线上系统设置（Webintosh 风格：214px 浅灰侧栏 + `#0A82FF` 选中项 + 白色卡片） |
| `100-live-v16-spotlight.png` / `92-ws-spotlight.png` | 中央入口 / Dock 放大镜呼出的 Spotlight 聚焦搜索 |
| `93-ws-apple-menu.png` | Webintosh 风格 Apple 下拉菜单 |
| `95-ws-settings.png` / `96-ws-settings-desktop.png` | 系统设置外观页 / 桌面与 Dock 页 |
| `97-ws-launchpad.png` / `98-ws-control-center.png` | 启动台 / 控制中心 |
| `90-ws-auth.png` / `91-ws-desktop.png` | 登录 / 初始化页（胶囊输入框）/ 桌面总览 |
| `94-ws-dock.png` / `72-dock-magnify-right.png` / `73-dock-magnify-mid.png` | Dock 高斯放大（完整显示、不裁剪）与白色玻璃气泡 |
| `65-frameless-window.png` / `67-two-frameless-windows.png` | 无边框悬浮小窗（展开的悬浮把手）/ 多窗口与 Dock 窗口项 |
| `60-desktop-group-pages.png` / `62-desktop-dragging.png` / `64-icon-context-menu.png` | 桌面分组页 / 拖动排序 / 图标右键菜单 |
| `66-dock-minimized.png` / `37-live-dock-minimized.png` | 点击 Dock 缩小到底部 |
| `35-live-clock-weather.png` / `47b-clock-weather-crop.png` | 时钟方块实时天气 |
| `31-live-system.png` / `32-live-monitor.png` / `63-editor-from-group-add.png` / `68-settings-and-dock-windows.png` | 系统信息 / 活动监视器 / 分组页添加应用 / 设置窗口与 Dock |
| `75-desktop-v14.png` | 桌面总览（打开系统设置窗口时的 Dock 放大） |
| `102-ws-pwa.png` | 系统设置「安装与离线」PWA 页面 |

## ⌨️ 快捷键

| 快捷键 | 功能 |
|---|---|
| `F11` | 切换全屏（无边框） |
| `Ctrl / ⌘ + K` | 聚焦搜索（Spotlight） |
| `F4` | 启动台 |
| `Ctrl / ⌘ + Shift + L` | 锁定屏幕 |
| `Ctrl / ⌘ + N` | 新建应用 |
| `Esc` | 关闭浮层 / 菜单；退出浏览器全屏 |

## 📚 文档

- [设计文档（功能 · 架构 · 数据模型 · 交互）](docs/设计文档.md)
- [API 接口文档](docs/API.md)
- [部署与运维（升级 / 回滚 / 备份 / 排障）](docs/部署与运维.md)
- [变更记录 CHANGELOG](docs/CHANGELOG.md)
- 界面截图：[docs/screenshots](docs/screenshots)

## 📄 License

MIT · 灵感来自 macOS 桌面体验与自托管导航面板生态，代码为本项目独立实现。
