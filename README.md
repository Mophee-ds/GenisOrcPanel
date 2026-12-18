<div align="center">

# GenisOrcPanel · Mac Edition

**把 NAS 与自托管服务装进一块 macOS 风格桌面的自托管导航面板**

[![Version](https://img.shields.io/badge/version-v1.9.0-0A82FF?style=flat-square)](docs/CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-34C759?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Docker](https://img.shields.io/badge/Docker-single%20container-2496ED?style=flat-square&logo=docker&logoColor=white)](Dockerfile)
[![PWA](https://img.shields.io/badge/PWA-installable-5E5CE6?style=flat-square)](web/public/manifest.webmanifest)
[![Stars](https://img.shields.io/github/stars/Mophee-ds/GenisOrcPanel?style=flat-square&logo=github)](https://github.com/Mophee-ds/GenisOrcPanel/stargazers)
[![Issues](https://img.shields.io/github/issues/Mophee-ds/GenisOrcPanel?style=flat-square)](https://github.com/Mophee-ds/GenisOrcPanel/issues)

纯自托管 · 零外部依赖 · 单容器部署 · 多账号完全隔离 · 支持安装为 PWA

界面风格参考 [Webintosh](https://github.com/Mengobs/Webintosh) 的 macOS Sequoia 视觉语言

**简体中文** · [English](README.en.md)

<img src="docs/screenshots/demo.gif" alt="GenisOrcPanel 交互演示：Dock 放大、无边框浮窗、窗口化 Dock、Spotlight、分组浏览、启动台" width="100%" />

<img src="docs/screenshots/99-live-v16-desktop.png" alt="GenisOrcPanel 桌面总览" width="100%" />

</div>

> 🎬 上方为真实录屏（GIF）：Dock 高斯放大 → 双击打开无边框浮窗 → 拖动窗口 → 点击 Dock 最小化 / 还原 → 聚焦搜索 → 分组浏览 → 启动台。
> 如果这个项目对你有帮助，欢迎点一个 ⭐ **Star**，也欢迎提 Issue 交流。

---

## 目录

- [项目简介](#-项目简介)
- [界面预览](#-界面预览)
- [功能特性](#-功能特性)
- [技术栈](#-技术栈)
- [系统架构](#-系统架构)
- [目录结构](#-目录结构)
- [快速开始](#-快速开始)
- [环境变量](#-环境变量)
- [部署与运维](#-部署与运维)
- [API 一览](#-api-一览)
- [快捷键](#-快捷键)
- [安全设计](#-安全设计)
- [测试与验证](#-测试与验证)
- [文档](#-文档)
- [已知限制](#-已知限制)
- [路线图](#-路线图)
- [参与贡献](#-参与贡献)
- [致谢](#-致谢)
- [License](#-license)

---

## 💡 项目简介

**GenisOrcPanel** 是一个面向家庭 NAS / 自托管服务器的导航面板。它没有采用传统的「书签列表」形态，而是把常用服务组织成一块**可以操作、可以开窗、可以拖拽的 macOS 风格桌面**：

- 打开页面默认以**浏览器常规窗口**显示（不强制全屏；可随时按 `F11` 或开启「全屏无边框模式」进入全屏），看到的是顶部菜单栏、右上角小组件、左侧双栏分组导航、中央聚焦搜索入口和底部 Dock；
- 点击任意服务图标，以**无边框悬浮小窗**在桌面内打开该服务（可拖动、缩放、最大化、最小化到底部 Dock）；
- 桌面左侧常驻**所有分组**，点击后右侧从顶部向下列表显示该分组应用；支持新增、删除、修改、两侧拖动排序与跨组移动；
- 内置 **Spotlight 聚焦搜索、启动台、控制中心、右键菜单、锁屏** 等 macOS 原生交互；
- 服务端每 30 秒探测一次各应用的在线状态，图标右下角实时显示在线 / 离线提示；
- 每个账号拥有**完全独立**的桌面、应用、分组、壁纸与设置，多成员共用一台面板也互不可见；
- 单容器部署，数据落在单个 SQLite 文件 + 一个壁纸目录里，备份只需要拷一个目录。

**它适合谁？** 家里有 NAS / All-in-One、跑了十几个 Docker 服务，希望有一块「打开就能用」的漂亮入口，同时在意隐私、不愿把数据交给第三方导航站的用户。

### 亮点一览

| 亮点 | 说明 |
|---|---|
| 🖥️ **真 macOS 桌面体验** | 毛玻璃菜单栏 / Dock、连续圆角图标、交通灯窗口、高斯放大、Sequoia 森林壁纸、Inter 字体 |
| 🪟 **无边框悬浮小窗** | 所有通过面板打开的服务统一以 iframe 浮窗显示，浮于桌面最上层，支持拖拽 / 缩放 / 最大化 / 最小化 |
| 📂 **双栏分组导航** | 左侧纵向常驻所有分组（点击切换、拖动排序、右键管理、底部新建），右侧从顶部向下紧凑列表显示该分组应用（28px 图标 + 名称 + 描述），双击打开、拖动排序、末尾「＋ 添加到当前分组」 |
| 📥 **SunPanel 配置迁移** | 上传 SunPanel 导出的 `*.sun-panel.json`，先预览后导入；**只导入分组与链接**（名称 / 地址 / 内网地址 / 描述 / 归属 / 顺序），同名分组复用、重复地址跳过，图标与样式等其它内容一律不导入 |
| 🛡️ **智能打开与嵌入降级** | 打开前检测站点是否允许被嵌入（`X-Frame-Options` / CSP `frame-ancestors`，含 meta refresh 跳转）；禁止嵌入的站点自动改为新标签页打开并说明原因，不再白屏；每个应用还可固定「浮窗 / 新标签页 / 当前页」打开方式 |
| 🔍 **聚焦搜索 Spotlight** | 桌面中央放大镜入口 / Dock 固定放大镜 / `Ctrl/⌘+K` 三处呼出，搜索应用与快捷操作 |
| 🪟 **窗口化 Dock** | Dock 只显示当前打开的窗口，点击在「最小化到底部」与「浮窗还原」之间切换 |
| 🧩 **分组导航与管理** | 左栏每行彩色圆点 + 名称 + 数量；右键可重命名 / 改色（8 个色号）/ 上移下移 / 删除，也可直接拖动排序，顺序全局持久化 |
| 📊 **实时状态小组件** | 时钟方块内置实时天气；服务器 CPU / 内存 / 磁盘 / 网络；浏览器所在本机状态（FPS / 内存 / 网络 / 电池） |
| 🧭 **内外网自动切换** | 按访问地址自动判定内网 / 外网，内网优先使用「内网地址」并回退主地址 |
| 🔔 **可用性探测** | 服务端定时探测全部应用 URL，图标实时显示在线状态 |
| 📱 **PWA** | 可安装为独立窗口应用，支持离线外壳、桌面 / 主屏幕图标、自动更新 |
| 🔐 **安全默认** | scrypt 密码、短时 JWT + 轮换 Refresh Cookie、zod 校验、资源级越权防护、限流、CSP、非 root 容器 |
| 🎨 **深度可定制** | 8 张内置渐变壁纸 + 自定义壁纸、12 种强调色、深浅 / 自动主题、Dock 尺寸与自动隐藏、自定义 CSS |

---

## 🖼️ 界面预览

| 系统设置（Webintosh 风格） | 聚焦搜索 Spotlight |
|---|---|
| <img src="docs/screenshots/101-live-v16-settings.png" width="100%" /> | <img src="docs/screenshots/100-live-v16-spotlight.png" width="100%" /> |

| 无边框悬浮小窗 | 多浮窗与窗口化 Dock |
|---|---|
| <img src="docs/screenshots/65-frameless-window.png" width="100%" /> | <img src="docs/screenshots/67-two-frameless-windows.png" width="100%" /> |

| 双栏分组导航 | 图标右键菜单 |
|---|---|
| <img src="docs/screenshots/115-group-nav-dual-column.png" width="100%" /> | <img src="docs/screenshots/64-icon-context-menu.png" width="100%" /> |

| 数据迁移预览 | 导入后的桌面 |
|---|---|
| <img src="docs/screenshots/121-migration-preview.png" width="100%" /> | <img src="docs/screenshots/123-migration-desktop.png" width="100%" /> |

| 嵌入自动降级提示 | 打开方式编辑器 |
|---|---|
| <img src="docs/screenshots/127-embed-immortalwrt-downgrade.png" width="100%" /> | <img src="docs/screenshots/129-embed-openmode-editor.png" width="100%" /> |

| Dock 高斯放大 | 时钟方块实时天气 |
|---|---|
| <img src="docs/screenshots/72-dock-magnify-right.png" width="100%" /> | <img src="docs/screenshots/35-live-clock-weather.png" width="100%" /> |

| 启动台 Launchpad | 控制中心 |
|---|---|
| <img src="docs/screenshots/97-ws-launchpad.png" width="100%" /> | <img src="docs/screenshots/98-ws-control-center.png" width="100%" /> |

| 登录 / 初始化页 | Apple 菜单 |
|---|---|
| <img src="docs/screenshots/90-ws-auth.png" width="100%" /> | <img src="docs/screenshots/93-ws-apple-menu.png" width="100%" /> |

| 最大化窗口（严格避让菜单栏与 Dock） | PWA 安装与离线 |
|---|---|
| <img src="docs/screenshots/104-live-v161-max.png" width="100%" /> | <img src="docs/screenshots/102-ws-pwa.png" width="100%" /> |

| 网站 Logo 自动获取后的桌面图标 | 编辑器自动填入网站信息 |
|---|---|
| <img src="docs/screenshots/111-live-v164-desktop-logos.png" width="100%" /> | <img src="docs/screenshots/112-live-v164-editor-autofill.png" width="100%" /> |

> 全部界面截图位于 [`docs/screenshots/`](docs/screenshots)。

---

## ✨ 功能特性

### 🖥️ 桌面与窗口

| 模块 | 说明 |
|---|---|
| **无边框全屏（可选）** | **默认关闭**：打开页面保持浏览器常规窗口，不会自动进入全屏（v1.6.2 调整）；需要时按 `F11` 随时切换无边框全屏 / 退出；也可在控制中心或「桌面与 Dock → 全屏无边框模式」开启「打开页面自动全屏」（开启后浏览器要求手势时会在首次点击 / 按键自动补全） |
| **桌面壁纸** | 默认 **Sequoia 森林**（真实感红杉森林壁纸 `web/public/wallpapers/sequoia.jpg`）+ 7 张内置渐变壁纸 + 自定义上传；自定义壁纸自动采样平均亮度，决定菜单栏 / Dock 使用深色还是浅色配色 |
| **菜单栏** | 毛玻璃菜单栏：Apple 菜单（关于本机 / 安装应用 / 系统设置 / 锁定 / 退出登录）、应用菜单、显示菜单（主题、网络位置、全屏）、网络状态、CPU 占用、控制中心、日期时间 |
| **桌面聚焦搜索** | 屏幕中央浅色毛玻璃 Spotlight 胶囊入口（放大镜 + 提示 + `Ctrl K` 键帽）；点击呼出 Spotlight（打开时中央入口自动隐藏）；与 Dock 放大镜、`Ctrl/⌘+K` 共用同一搜索面板 |
| **Dock（窗口化）** | **仅显示当前打开的窗口**：按打开顺序排列，图标随窗口类型匹配（应用图标 / 设置 / 编辑器 / 监视器 / 关于）；**点击在「最小化到底部」与「浮窗还原并置顶」之间切换**（实心点 = 显示中，空心点 = 已最小化）；右键可最小化 / 还原 / 新标签页打开 / 关闭；分隔线右侧固定：**聚焦搜索 / 启动台 / 活动监视器 / 系统设置 / 添加应用**；支持鼠标距离高斯放大、白色玻璃气泡、弹跳动画、自动隐藏、图标尺寸 44–80px 与按视口宽度自适应缩小；放大不裁剪 |
| **无边框悬浮小窗** | 通过面板打开的所有链接（桌面图标 / 启动台 / 聚焦搜索 / 右键打开）统一以无边框浮窗显示并置顶：默认 800×540、16px 圆角、无系统标题栏；左上角悬浮「三色圆点」把手，悬停展开显示标题与「在浏览器打开」，可拖动 / 双击最大化；右下角缩放手柄；被站点拒绝嵌入时 7 秒后出现提示条并提供「在新标签页打开」 |
| **标准窗口** | 系统设置 / 应用编辑器 / 活动监视器 / 关于本机保留 macOS 标题栏与红黄绿交通灯；所有窗口支持拖拽、缩放、双击标题栏最大化 / 还原、最小化到 Dock、点击置顶；最大化窗口严格限制在**菜单栏下沿与 Dock 上方（含 Dock 悬停放大空间）**之间，视口或 Dock 尺寸变化时自动重算 |
| **双栏分组导航** | 左栏 `.dp-sidebar` 从上到下常驻所有分组（色点 + 名称 + 数量，当前分组高亮），点击即切换；右栏 `.dp-list` 从最顶部向下逐行显示该分组中「在桌面显示」的应用（28px 图标 + 名称 + 描述，行高 44px，超出在栏内滚动），双击 / Enter 打开浮窗、拖动排序（浮影 + 落点高亮）、右键应用菜单；末尾「＋ 添加到当前分组」带入当前分组。左栏支持拖动排序、右键菜单（新建 / 重命名 / 改色 / 上下移 / 删除）与底部「＋ 新建分组」 |
| **智能打开与嵌入降级（v1.9.0）** | 浮窗模式打开前只读探测目标站点的防嵌响应头（跟随 HTTP 重定向与 `<meta refresh>`，同源判定、缓存、超时保守放行）；命中 `X-Frame-Options: DENY/SAMEORIGIN` 或 CSP `frame-ancestors` 时自动 `window.open` 新标签页 + Toast 说明原因。应用可固定 `openMode` 三态：`iframe` 无边框浮窗（默认）/ `new` 新标签页 / `self` 当前页；浮窗右上角常驻「在新标签页打开」入口 |
| **数据迁移（SunPanel）** | 设置 → 数据迁移：选择 `*.sun-panel.json` → 预览（来源信息 + 6 项统计 + 分组链接明细 + 跳过项）→ 确认导入（事务写入）；只识别分组与链接，落到本项目现有 `groups` / `apps` 表与默认字段，同名分组复用、重复 URL 跳过，图标 / 背景色 / 卡片样式 / 打开方式 / 用户与设置均不导入 |
| **桌面小组件** | 右上角：**时钟 + 实时天气**、**服务器状态**（CPU / 内存 / 磁盘进度条、实时上下行速率、运行时长，每 3 秒刷新）、**本机状态**（浏览器所在电脑：操作系统、浏览器版本、分辨率、逻辑核心数、实时 FPS、页面 JS 堆内存、网络类型 / 下行 / RTT、电池 / 电源、时区；纯前端采集不上传） |
| **启动台 Launchpad** | 全屏毛玻璃应用网格，支持搜索过滤与快捷新建 |
| **聚焦搜索 Spotlight** | 搜索应用（名称 / 描述 / 地址 / 分组）+ 10 项快捷操作；`↑↓` 选择、`Enter` 执行、`Esc` / 点击外部关闭 |
| **控制中心** | 网络位置、浅色 / 深色 / 自动、12 种强调色、壁纸缩略图与上传、Dock 尺寸、自动隐藏、桌面图标与小组件开关、锁屏 / 系统设置入口 |
| **右键菜单** | 桌面空白处（新建应用、启动台、系统设置、更换壁纸、隐藏小组件 / 图标、关闭所有窗口、锁屏）、分组导航空白处（「在『当前分组』中新建应用…」+ 桌面项）、桌面图标（打开、新标签页打开、编辑、移到上一组 / 下一组 / 未分组、从桌面隐藏、删除）、Dock 窗口项（还原 / 最小化到 Dock、新标签页打开、关闭窗口） |
| **登录 / 锁屏 / 初始化** | 毛玻璃模糊壁纸 + 时钟 + 头像 + 胶囊密码框；首次启动引导创建管理员；`Ctrl/⌘+Shift+L` 锁屏，输入密码解锁 |
| **主题** | 完整深色 / 浅色两套设计令牌；「自动」跟随系统 `prefers-color-scheme`；「减少动态效果」开关 |
| **PWA** | `manifest.webmanifest` + Service Worker：可安装为独立窗口应用（Windows / macOS / Chrome / Edge / Android，iOS 通过「分享 → 添加到主屏幕」）；离线可打开缓存的应用外壳；192 / 512 / maskable / apple-touch 图标；「系统设置 → 安装与离线」提供安装按钮与状态；新版本 SW 接管后自动刷新 |

### 📦 导航与内容管理

- **智能打开（v1.9.0）**：`POST /api/embed-check` 只读探测防嵌头 → 禁止嵌入自动降级新标签页；编辑器「打开方式」可固定浮窗 / 新标签页 / 当前页；历史 `openMode=new` 已订正为 `iframe`，既有行为不变
- **SunPanel 配置迁移（v1.8.0）**：仅导入分组与链接（名称、地址、内网地址、描述、分组归属与顺序）；按 SunPanel `sort` 排序（9999 视为末尾），同名分组复用、重复地址跳过，事务保证原子性；导入后可用「自动获取 Logo」补齐图标
- **应用管理**：名称、描述、分组、图标（表情 / 图片 URL / 首字母渐变，24 个常用表情）、底色（12 色）、访问地址、**内网地址**、桌面显示、可用性检测开关
- **网站名称与 Logo 自动获取（v1.6.4）**：填写访问地址后自动解析目标站点 → `<title>` / `og:site_name` 填入**名称**、`meta description` 填入**描述**、`apple-touch-icon` / `icon` / 内联 `data:` 图标 / `/favicon.ico` 作为**网站 Logo**；只填空白字段、不覆盖手动内容；Logo 内嵌保存（脱离目标站点也能显示），图标区域**不再套统一白底**，Logo 铺满圆角方块；编辑器可点「获取网站信息」重新抓取；「应用管理」提供**一键批量获取 Logo**（抓取失败的应用保留原图标）
- **分组管理**：新建 / 重命名 / 改色 / 排序 / 删除（删除分组后应用自动移入「未分组」）
- **排序**：应用与分组均支持上移 / 下移 / 拖动重排，顺序实时持久化
- **内外网自动切换**：`自动 / 内网 / 外网` 三种网络位置策略；自动模式按访问地址判断（`localhost`、`127.*`、`10.*`、`192.168.*`、`172.16–31.*`、`*.local`、`*.lan` 等），内网优先使用「内网地址」并回退主地址；「网络位置」页可预览每个应用实际解析出的地址
- **可用性探测**：服务端每 30 秒并发探测各应用 URL（4 秒超时、6 并发），在图标右下角显示 在线 / 离线 / 未检测 状态点；应用管理页显示状态徽标，支持手动触发检测
- **实时天气**：时钟方块显示所在城市实时天气（图标、温度、中文描述、城市、今日高低温与体感），来源 [Open-Meteo](https://open-meteo.com/)（免密钥、免注册），每 10 分钟刷新；支持手动指定城市或自动定位（出口 IP + 浏览器时区）
- **自定义 CSS**：高级页可注入仅对当前账号生效的自定义样式（≤ 20000 字符）
- **多账号隔离**：每个账号拥有独立的桌面、应用、分组、壁纸、设置与自定义 CSS；管理员可创建 / 删除成员；不开放公开注册

---

## 🧱 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | React 18 · TypeScript · Vite 6 · lucide-react | 零重型 UI 库，全部 macOS 质感（玻璃、放大、交通灯、壁纸、字体）为手写 CSS；独立风格层 `styles/webintosh.css` |
| 后端 | Node.js 24 · Express 5 · zod · jsonwebtoken | 控制器 / 服务 / 仓储三层分离 + 依赖注入；参数校验用 zod |
| 数据库 | `node:sqlite`（Node 内置） | 零原生编译、单文件 SQLite（WAL 模式）、版本化 SQL 迁移、`VACUUM INTO` 一致性备份 |
| 部署 | Docker 多阶段构建 · Docker Compose | 单容器；静态前端由后端同源托管；非 root 运行 + HEALTHCHECK |
| 测试 | `node:test` + Playwright（E2E 脚本） | 后端 19 项集成测试（真实 HTTP + 临时 SQLite）；前端 `tsc --noEmit` + Vite 构建 |

---

## 🏗️ 系统架构

```
浏览器（React SPA · 桌面环境）
   │  /api/*  （Bearer 访问令牌 + HttpOnly 刷新 Cookie）
   ▼
Express 5 App（同源托管 web/dist）
   ├─ 中间件：requestContext（请求 ID / 日志）→ securityHeaders → json(12MB) → 限流 → requireAuth
   ├─ controllers/   仅解析请求 → 调用 service → 格式化响应
   ├─ services/      业务规则：认证 / 应用 / 设置 / 壁纸 / 系统监控 / 探测 / 图标抓取 / 天气 / 用户
   ├─ repositories/  纯数据访问（node:sqlite 预编译语句）
   └─ monitor        每 30s 并发探测应用可用性 → app_statuses
        │
        ▼
数据目录 /app/data（Docker 卷）
   ├─ genisorc-panel.db      SQLite（users / refresh_tokens / groups / apps / settings / wallpapers / app_statuses）
   └─ wallpapers/            自定义壁纸文件（公开读取走 128 位随机 token）
```

**请求生命周期**：`浏览器 → requestContext → securityHeaders → rateLimit → requireAuth → controller → service → repository → SQLite`。认证采用「短时访问令牌 + Refresh Token 轮换」：访问令牌默认 15 分钟且仅存于页面内存，刷新令牌存于 `HttpOnly` Cookie 并每次刷新轮换，旧令牌立即失效。

---

## 📁 目录结构

```
panel/
├── server/                     # 后端（Node.js 24 / Express 5）
│   ├── src/
│   │   ├── index.js            # 入口：配置 → 启动 → 优雅停机
│   │   ├── app.js              # 依赖装配 / 中间件 / 路由挂载 / SPA 托管
│   │   ├── config.js           # 环境变量集中校验（快速失败）
│   │   ├── db.js               # SQLite + 版本化迁移 + 事务辅助
│   │   ├── migrations/001_init.sql
│   │   ├── controllers/        # auth / apps / settings / system+users / weather
│   │   ├── services/           # auth / apps / settings / wallpapers / system / monitor / users / icon / weather
│   │   ├── repositories/       # users / tokens / groups / apps / settings / wallpapers
│   │   ├── middleware/         # context（日志 + 安全头）/ auth / rateLimit / error
│   │   └── lib/                # errors / logger / crypto / schemas / validate / cookies
│   └── test/                   # api.test.js（11）+ weather.test.js（8）
├── web/                        # 前端（React 18 / TypeScript / Vite 6）
│   ├── src/
│   │   ├── App.tsx             # 桌面编排：窗口管理 / 快捷动作 / 轮询 / 右键菜单
│   │   ├── api.ts              # 类型化 fetch 封装（401 刷新重试、5xx 指数退避重试）
│   │   ├── utils.ts            # 壁纸解析、网络位置判定、格式化工具
│   │   ├── types.ts
│   │   ├── lib/fullscreen.ts   # 无边框全屏（自动进入 / F11 切换）
│   │   ├── lib/pwa.ts          # PWA：安装提示 / Service Worker 注册 / standalone 状态
│   │   ├── components/         # Dock / DeskPages / Window / Widgets / SpotlightEntry / Spotlight /
│   │   │                       # Launchpad / ControlCenter / Settings / AppEditor / MonitorView / ...
│   │   └── styles/             # base / desktop / window / overlay / webintosh（Webintosh 风格层）
│   └── public/                 # manifest.webmanifest · sw.js · icons/ · fonts/ · wallpapers/
├── scripts/
│   ├── deploy.sh               # 一键同步 + 远程构建 + 健康检查
│   └── backup.sh               # 远端一致性备份（VACUUM INTO + 壁纸 + .env）
├── docs/                       # 设计文档 / API / 部署与运维 / CHANGELOG / screenshots
├── Dockerfile                  # 三阶段构建（web 构建 → 后端依赖 → node:24-slim 运行时，非 root）
├── docker-compose.yml          # 端口 18083:8080，卷 ./data:/app/data
├── .env.example                # 环境变量模板
└── README.md
```

---

## 🚀 快速开始

### 方式一：Docker Compose（本地构建）

```bash
git clone https://github.com/Mophee-ds/GenisOrcPanel.git
cd GenisOrcPanel

cp .env.example .env
# 生成强随机 JWT_SECRET（至少 32 字符）
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env

mkdir -p data && sudo chown 1000:1000 data
docker compose up -d --build
```

访问 `http://<服务器IP>:18083`，首次打开会进入**创建管理员**引导页（创建完成后建议立即在「系统设置 → 账户」修改为强密码）。

### 方式二：拉取预构建镜像（GHCR，免构建）

```bash
docker run -d --name genisorc-panel --restart unless-stopped \
  -p 18083:8080 \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -v /opt/genisorc-panel/data:/app/data \
  ghcr.io/mophee-ds/genisorc-panel:1.9.0
```

> 也可以把 `docker-compose.yml` 中的 `build: .` 去掉、`image:` 改为 `ghcr.io/mophee-ds/genisorc-panel:1.9.0`，直接 `docker compose pull && docker compose up -d`。

### 方式三：本地开发

```bash
# 终端 1：后端（http://127.0.0.1:8080）
cd server && npm install && PORT=8080 DATA_DIR=./data WEB_DIST=../web/dist JWT_SECRET=dev-only-secret-dev-only-secret-1234 npm run dev

# 终端 2：前端（http://127.0.0.1:5173，/api 自动代理到 8080）
cd web && npm install && npm run dev
```

### 方式四：直接运行（无 Docker）

```bash
cd web && npm install && npm run build      # 产出 web/dist
cd ../server && npm install
NODE_ENV=production PORT=8080 DATA_DIR=./data WEB_DIST=../web/dist JWT_SECRET=<32+位随机串> node src/index.js
```

> **关于 PWA**：浏览器要求 Service Worker 与安装提示运行在**安全上下文**（`https://` 或 `localhost`）。通过局域网 `http://IP:端口` 访问时，manifest 仍可读取、但无法安装与离线缓存；如需完整体验 PWA，请在面板前加一层 HTTPS 反代（并转发 `X-Forwarded-Proto`，面板会自动给刷新 Cookie 加上 `Secure`）。

---

## ⚙️ 环境变量

| 变量 | 默认值 | 必填 | 说明 |
|---|---|---|---|
| `JWT_SECRET` | — | **生产必填** | 至少 32 字符的随机串（`openssl rand -hex 32`）；缺失时服务拒绝启动（开发模式下会给出警告） |
| `PORT` | `8080` | 否 | 后端监听端口（容器内 8080，compose 映射到宿主机 `18083`） |
| `HOST` | `0.0.0.0` | 否 | 监听地址 |
| `DATA_DIR` | `./data` | 否 | 数据目录（SQLite 数据库 + `wallpapers/`） |
| `WEB_DIST` | 自动探测 | 否 | 前端构建产物目录；指向 `web/dist` 后由后端同源托管并启用 SPA 回退 |
| `NODE_ENV` | `development` | 否 | `production` 时启用更严格的配置检查与日志级别 |
| `ACCESS_TOKEN_TTL_SEC` | `900` | 否 | 访问令牌有效期（秒，60–86400） |
| `REFRESH_TOKEN_TTL_SEC` | `2592000` | 否 | 刷新令牌有效期（秒，30 天） |
| `MONITOR_INTERVAL_SEC` | `30` | 否 | 应用可用性探测周期（秒，5–3600） |
| `PANEL_HOSTNAME` | `GenisOrcPanel` | 否 | 写入容器 hostname；面板「系统信息」/ 服务器小组件展示的主机名 |

完整模板见 [`.env.example`](.env.example)。

---

## 🌐 部署与运维

### 脚本化部署（推荐）

`scripts/deploy.sh` 会以 `tar` 流同步代码到目标主机（不覆盖远端 `data/` 与 `.env`），然后远程执行 `docker compose up -d --build` 与健康检查：

```bash
# SSH_KEY 可选：指定私钥（Windows 下建议用 ~/.ssh/config 配置好目标主机）
SSH_KEY=~/.ssh/your_key bash scripts/deploy.sh root@<服务器IP>
```

### 一致性备份

```bash
bash scripts/backup.sh root@<服务器IP>
# 远端使用 SQLite VACUUM INTO 生成一致性快照，连同 wallpapers/ 与 .env 打包为
# /root/backups/genisorc-panel/genisorc-panel-<时间戳>.tar.gz
```

### 升级与回滚

- **升级**：更新代码 → 同步递增 `docker-compose.yml` 的镜像 tag（`genisorc-panel:<version>`）→ 重新构建部署；数据库结构在 v1.x 期间未变化，无需数据迁移。
- **回滚**：修改 `docker-compose.yml` 中 `image: genisorc-panel:<旧版本>`，执行 `docker compose up -d --no-build` 即可（旧镜像默认保留）。
- **同步注意**：从旧版本同步到已有远端目录时，远端已删除的源码文件不会被 `tar` 覆盖删除；升级前建议先清理远端旧的废弃源文件，避免 Docker 构建阶段 `tsc` 因残留文件报错（详见 [`docs/部署与运维.md`](docs/部署与运维.md)）。

> 更详细的反向代理、HTTPS、日志、排障与升级注意事项，见 [**docs/部署与运维.md**](docs/部署与运维.md)。

---

## 🔌 API 一览

所有接口返回统一结构 `{ "ok": true, "data": ... }` / `{ "ok": false, "error": { "code", "message" } }`；除认证状态 / 健康检查 / 壁纸图片外均需 `Authorization: Bearer <accessToken>`。

| 分组 | 方法与路径 | 说明 |
|---|---|---|
| 认证 | `GET /api/auth/status` | 是否需要初始化、是否已登录（辅助） |
| | `POST /api/auth/setup` | 首次初始化管理员 |
| | `POST /api/auth/login` | 邮箱 + 密码登录（限流 10 次 / 5 分钟 / IP） |
| | `POST /api/auth/refresh` | 刷新访问令牌（Refresh Token 轮换，重放即失效） |
| | `POST /api/auth/logout` | 注销并吊销当前 Refresh Token |
| | `GET /api/auth/me` · `PATCH /api/auth/me` | 当前用户信息 / 修改显示名称 |
| | `POST /api/auth/change-password` | 修改密码（吊销该用户全部会话） |
| 应用 | `GET /api/apps` | 应用列表 + 分组 + 在线状态 |
| | `POST /api/apps` · `PATCH /api/apps/:id` · `DELETE /api/apps/:id` | 新增 / 修改 / 删除 |
| | `POST /api/apps/reorder` | 应用排序 |
| | `POST /api/apps/:id/check` | 手动探测单个应用可用性 |
| 分组 | `GET /api/groups` · `POST /api/groups` · `PATCH /api/groups/:id` · `DELETE /api/groups/:id` · `POST /api/groups/reorder` | 分组 CRUD 与排序 |
| 设置 | `GET /api/bootstrap` | 首次进入桌面的一次性拉取（设置 / 应用 / 分组 / 壁纸 / 系统信息） |
| | `GET /api/settings` · `PATCH /api/settings` | 读取 / 部分更新设置（严格白名单） |
| 壁纸 | `GET /api/wallpapers` · `POST /api/wallpapers` · `DELETE /api/wallpapers/:id` | 列表 / 上传（PNG/JPG/WebP ≤ 8MB，校验 magic bytes）/ 删除 |
| | `GET /api/wallpapers/img/:token` | 公开读取壁纸图片（128 位随机 token，不可枚举） |
| 系统 | `GET /api/health` · `GET /api/ready` | 健康检查 / 就绪检查 |
| | `GET /api/system` | 服务器 CPU / 内存 / 磁盘 / 网络速率 / 运行时长 |
| | `GET /api/icon?url=` | 抓取站点 favicon（仅 http/https、重定向 ≤4 次、上限 300KB、4.5s 超时） |
| 天气 | `GET /api/weather?city=&tz=` | 实时天气 + 3 天预报（Open-Meteo；限流 60 次 / 分钟 / 用户） |
| 嵌入检测 | `POST /api/embed-check` | 只读探测站点是否允许被 iframe 嵌入（限流 120 次 / 5 分钟） |
| 迁移 | `POST /api/import/sunpanel/preview` | 解析 SunPanel 导出配置并返回预览（只读，不写库） |
| | `POST /api/import/sunpanel` | 事务内导入分组与链接，返回新建 id 与统计（限流 20 次 / 5 分钟） |
| 用户 | `GET /api/users` · `POST /api/users` · `DELETE /api/users/:id` | 管理员管理成员 |

完整请求 / 响应字段与错误码见 [**docs/API.md**](docs/API.md)。

---

## ⌨️ 快捷键

| 快捷键 | 功能 |
|---|---|
| `F11` | 切换无边框全屏（默认不自动全屏） |
| `Ctrl / ⌘ + K` | 聚焦搜索（Spotlight） |
| `F4` | 启动台 |
| `Ctrl / ⌘ + Shift + L` | 锁定屏幕 |
| `Ctrl / ⌘ + N` | 新建应用 |
| `Esc` | 关闭浮层 / 菜单；退出浏览器全屏 |

---

## 🔐 安全设计

- **密码存储**：`scrypt`（N=16384, r=8, p=1，16 字节随机盐）；邮箱不存在时也执行等长哈希比较，降低时序侧信道
- **会话**：短期 JWT 访问令牌（默认 15 分钟，**仅保存在页面内存**，不写 `localStorage`）+ `HttpOnly / SameSite=Lax` Refresh Token（默认 30 天，**每次刷新轮换**，旧令牌立即失效，重放返回 401）；修改密码 / 删除用户时吊销该用户全部 Refresh Token
- **输入校验**：所有 API 入参经 **zod** 边界校验（严格对象，拒绝未知字段）；资源级归属校验（跨用户读取 / 修改统一返回 404，不暴露资源是否存在）
- **限流**：登录 10 次 / 5 分钟 / IP、敏感操作 20 次 / 5 分钟、天气查询 60 次 / 分钟 / 用户
- **响应与错误**：统一 `{ ok, data }` / `{ ok, error }` 结构；未知错误不泄露堆栈
- **安全响应头**：CSP、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`；API 响应 `Cache-Control: no-store`
- **上传与公开资源**：壁纸通过 128 位随机 token 公开读取（不可枚举）；上传校验真实文件头（magic bytes）与 8MB 上限；favicon 抓取限制协议 / 大小 / 超时（为支持内网应用图标，不限制内网地址）
- **运行时**：结构化 JSON 日志 + 请求 ID（`X-Request-Id`），敏感字段自动脱敏；容器以非 root（`node`）运行、`no-new-privileges`、Docker `HEALTHCHECK`

---

## 🧪 测试与验证

```bash
# 后端集成测试：node:test + 真实 HTTP + 临时 SQLite
cd server && npm test          # 19 项全部通过（api 11 + weather 8）

# 前端类型检查与生产构建
cd web && npx tsc --noEmit && npm run build
```

- **后端测试覆盖**：嵌入探测（XFO / CSP / 重定向 / meta refresh / 缓存 / 异常降级 / 002 迁移）、SunPanel 迁移（非法配置 / 只读预览 / 字段映射 / 冲突与幂等 / 截断与跳过 / 用户隔离）、初始化 / 登录 / 刷新轮换与重放拒绝 / 登出 / 修改密码 / 多账号隔离 / 越权 404 / 校验 400 / 限流 429 / 应用与分组 CRUD 与排序 / 壁纸 token 与删除 / 监控与健康检查 / 天气接口与上游错误分支
- **端到端验证**：使用 Playwright（Chrome）完成多轮 E2E —— 自动全屏、桌面搜索入口与 Spotlight、双栏分组导航 / 两侧拖动排序 / 右键分组管理 / 添加入口、SunPanel 配置迁移全流程预览与导入、嵌入自动降级与打开方式三态、无边框浮窗、Dock 最小化 ↔ 还原、Dock 放大不裁剪与自适应、最大化窗口避让菜单栏与 Dock、天气显示、PWA 可安装性与离线外壳

---

## 📚 文档

| 文档 | 内容 |
|---|---|
| [docs/设计文档.md](docs/设计文档.md) | 需求与定位、桌面 / 窗口 / Dock / 搜索 / 双栏分组导航 / 天气 / PWA / Webintosh 风格体系、后端架构、数据模型、交互细节 |
| [docs/API.md](docs/API.md) | 全部接口的请求参数、响应字段、错误码与限流说明 |
| [docs/部署与运维.md](docs/部署与运维.md) | 部署步骤、环境变量、反向代理 / HTTPS、升级与回滚、备份恢复、日志与排障 |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 版本历史（v1.0.0 → v1.9.0）：新增、修复根因表、测试与迁移记录 |
| [docs/screenshots/](docs/screenshots) | 各版本界面截图 |

---

## ⚠️ 已知限制

| 限制 | 说明 / 规避方式 |
|---|---|
| 部分站点禁止 iframe 嵌入 | 目标站点返回 `X-Frame-Options: DENY/SAMEORIGIN` 或 CSP `frame-ancestors` 时，浮窗内会呈现空白 / 错误页；7 秒后浮窗出现提示条，可点击「在新标签页打开」（图标 / 窗口右键同样提供外部打开） |
| 浮窗内点击不会置顶窗口 | 跨域 iframe 内的点击不冒泡到父页面；点击左上角三色圆点把手或 Dock 窗口项即可置顶 / 切换 |
| 全屏自动进入需要用户手势 | 浏览器策略限制；已登录自动进入桌面时，首次点击或按键才真正进入全屏；点击登录 / 初始化按钮时可直接进入 |
| PWA 安装与离线需要 HTTPS | Service Worker 仅在安全上下文启用；纯 HTTP 内网地址下设置页会给出提示，建议通过 HTTPS 反代访问 |
| 天气定位受网络出口影响 | 自动定位优先比对浏览器时区与出口 IP；不一致时按「时区 → 代表城市」映射（如 `Asia/Shanghai → 上海`）；可在「桌面与 Dock → 天气城市」手动填写城市名精确指定 |
| 本机状态小组件精度 | 浏览器安全限制：无法读取本机 CPU 使用率 / 磁盘 / 精确内存；页面内存仅 Chromium 提供；FPS 受刷新率与后台节流影响；非 Chromium 浏览器仅显示基础项 |
| Google 等站点的人机验证 | 面板不提供网页搜索引擎，不抓取搜索引擎结果；所有外部内容均由用户浏览器直接加载目标站点 |

---

## 🗺️ 路线图

- [ ] 应用图标内置 SVG 图标库（不依赖外站 favicon）
- [ ] 面板备份 / 恢复向导（上传备份包一键还原）
- [ ] 分组折叠 / 隐藏与右栏多列布局
- [ ] 服务状态历史曲线（可用性 / 响应时间）
- [ ] 双因素认证（TOTP）
- [ ] 视频壁纸与多显示器布局
- [ ] 插件化应用卡片（Docker 容器状态等）
- [ ] 完整 i18n（English / 日本語）

> 路线图为规划方向，不代表承诺；欢迎在 Issues 中讨论与投票。

---

## 🤝 参与贡献

1. Fork 本仓库并创建特性分支：`git checkout -b feat/your-feature`
2. 遵循现有代码风格（后端三层分离、前端组件化 + 手写 CSS 令牌；不引入重型 UI 库）
3. 确保 `cd server && npm test` 与 `cd web && npm run build` 通过
4. 提交前请确认未提交 `.env`、`data/`、`node_modules/` 等本地文件（已在 `.gitignore` 中忽略）
5. 提交 Pull Request，并在描述中说明动机、实现要点与验证方式

发现 Bug 或有新想法？欢迎提 [Issue](https://github.com/Mophee-ds/GenisOrcPanel/issues)，附上版本号、复现步骤与截图（如有）。

---

## 🙏 致谢

- 界面风格参考：[Mengobs/Webintosh](https://github.com/Mengobs/Webintosh) 与 [Webintosh-Desktop](https://github.com/Mengobs/Webintosh-Desktop) 的 macOS Sequoia 视觉实现（本项目独立实现代码，仅借鉴设计语言）
- 天气数据：[Open-Meteo](https://open-meteo.com/)（免费、免密钥）
- 字体：[Inter](https://rsms.me/inter/)（SIL Open Font License 1.1）
- 壁纸：Unsplash（Unsplash License）
- 图标：[lucide](https://lucide.dev/)（ISC License）
- 以及所有自托管社区的开源项目与贡献者

---

## ⭐ Star 趋势

如果 GenisOrcPanel 对你的 NAS 有帮助，点个 Star 就是最大的支持；也欢迎在 [Discussions](https://github.com/Mophee-ds/GenisOrcPanel/discussions) 展示你的桌面。

<a href="https://www.star-history.com/#Mophee-ds/GenisOrcPanel&type=Date">
  <img src="https://api.star-history.com/svg?repos=Mophee-ds/GenisOrcPanel&type=Date" alt="Star History Chart" width="70%" />
</a>

## 📄 License

[MIT](LICENSE) © GenisOrcPanel Contributors

代码为本项目独立实现；文档与截图中出现的第三方名称 / 商标归各自所有者所有。
