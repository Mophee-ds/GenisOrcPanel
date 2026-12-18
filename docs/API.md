# GenisOrcPanel — API 接口文档

- Base URL：`/api`（与前端同源）
- 认证方式：`Authorization: Bearer <accessToken>`（登录 / 初始化 / 刷新接口返回）
- 内容类型：`application/json; charset=utf-8`
- 响应结构：
  - 成功：`{ "ok": true, "data": { ... } }`
  - 失败：`{ "ok": false, "error": { "code": "ERROR_CODE", "message": "中文提示", "details"?: [...] } }`
- 通用错误码：`VALIDATION_ERROR (400)`、`UNAUTHORIZED (401)`、`INVALID_CREDENTIALS (401)`、`FORBIDDEN (403)`、`NOT_FOUND (404)`、`CONFLICT (409)`、`ALREADY_INITIALIZED (409)`、`EMAIL_TAKEN (409)`、`PAYLOAD_TOO_LARGE (413)`、`TOO_MANY_REQUESTS (429)`、`INTERNAL_ERROR (500)`、`NETWORK (0，仅前端)`

> 所有 `/api/*` 响应带 `Cache-Control: no-store`；每个响应带 `X-Request-Id`。

---

## 1. 健康检查（公开）

### GET /api/health
`200` `{ "ok": true, "data": { "status": "ok", "uptimeSec": 123, "timestamp": 1766... } }`

### GET /api/ready
`200` `{ "ok": true, "data": { "status": "ready" } }`；数据库不可用时 `503`。

---

## 2. 认证 `/api/auth`

| 方法 | 路径 | 鉴权 | 限流 | 说明 |
|---|---|---|---|---|
| GET | `/status` | 否 | — | `{ initialized: boolean }`（是否已有用户） |
| POST | `/setup` | 否 | 20/5min | 首次初始化管理员；已有用户时 `409 ALREADY_INITIALIZED` |
| POST | `/login` | 否 | 10/5min | 登录，返回访问令牌并种下 `sp_rt` Cookie |
| POST | `/refresh` | Cookie | 20/5min | 用 `sp_rt` 换新令牌对（旧刷新令牌立即失效） |
| POST | `/logout` | Cookie | — | 撤销刷新令牌并清除 Cookie |
| GET | `/me` | 是 | — | 当前用户 |
| PATCH | `/me` | 是 | — | 修改 `name` / `avatarColor` |
| POST | `/change-password` | 是 | 20/5min | 修改密码并吊销全部刷新令牌 |

**请求体**
```jsonc
// POST /setup
{ "email": "admin@example.com", "name": "管理员", "password": "ChangeMe12345" }  // password ≥8 位且含字母与数字

// POST /login
{ "email": "admin@example.com", "password": "ChangeMe12345" }

// PATCH /me
{ "name": "松哥", "avatarColor": "#0a84ff" }

// POST /change-password
{ "currentPassword": "ChangeMe12345", "newPassword": "NewPassw0rd678" }
```

**响应（setup / login / refresh）**
```jsonc
{
  "ok": true,
  "data": {
    "accessToken": "<JWT HS256，默认 900s>",
    "expiresIn": 900,
    "user": { "id": "uuid", "email": "admin@example.com", "name": "管理员", "role": "admin", "avatarColor": "#0a84ff", "createdAt": "2026-..." }
  }
}
```
`Set-Cookie: sp_rt=<48B base64url>; HttpOnly; Path=/api/auth; SameSite=Lax; Max-Age=2592000[; Secure]`
（刷新令牌在数据库中仅保存 SHA-256 哈希；HTTPS 或 `X-Forwarded-Proto: https` 时自动带 `Secure`。）

**错误示例**
```jsonc
{ "ok": false, "error": { "code": "INVALID_CREDENTIALS", "message": "邮箱或密码不正确" } }
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "密码至少 8 位", "details": [{ "path": "password", "message": "密码至少 8 位" }] } }
```

---

## 3. 桌面初始化 `/api/bootstrap`

### GET /api/bootstrap（需鉴权）
一次返回桌面所需全部数据：
```jsonc
{
  "user": { ... },
  "groups": [ { "id": 1, "name": "常用服务", "icon": "star", "color": "#0a84ff", "sortOrder": 0, "createdAt": "..." } ],
  "apps": [ {
    "id": 1, "groupId": 1, "name": "家庭影院", "description": "LibreTV 影视聚合",
    "url": "http://192.168.1.10:8899", "lanUrl": "", "openMode": "new",
    "iconType": "emoji", "icon": "🎬", "color": "#0a84ff",
    "showOnDesktop": true, "pinToDock": true, "monitor": true, "sortOrder": 0,
    "createdAt": "...", "updatedAt": "...",
    "status": { "state": "up", "statusCode": 200, "latencyMs": 23, "checkedAt": 1766... }
  } ],
  "settings": { /* 见 §5 */ },
  "wallpapers": [ { "id": 1, "name": "我的壁纸", "mime": "image/png", "token": "<32hex>", "createdAt": "..." } ]
}
```

---

## 4. 分组与应用

### 分组
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/groups` | `{ groups: [...] }` |
| POST | `/api/groups` | 创建：`{ name(≤40), icon?="folder", color?="#0a84ff" }` → `201 { group }` |
| PATCH | `/api/groups/:id` | 部分更新 `name` / `icon` / `color` → `{ group }` |
| DELETE | `/api/groups/:id` | 删除分组，组内应用 `groupId` 置空 → `{ deleted: true }` |
| POST | `/api/groups/reorder` | `{ ids: [3,1,2] }` → `{ groups }`（仅接受本人分组） |

### 应用
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/apps` | `{ apps: [...] }`（含 `status`） |
| POST | `/api/apps` | 创建（字段见下）→ `201 { app }` |
| PATCH | `/api/apps/:id` | 部分更新 → `{ app }` |
| DELETE | `/api/apps/:id` | 删除 → `{ deleted: true }` |
| POST | `/api/apps/reorder` | `{ ids: [...] }` → `{ apps }` |
| POST | `/api/apps/:id/check` | 立即探测一次 → `{ app }`（含最新 status） |

**创建 / 更新字段**
```jsonc
{
  "name": "家庭影院",              // 必填，≤40
  "description": "LibreTV",      // 可选，≤200
  "groupId": 1,                   // 可选，null 或本人分组 ID，否则 404
  "url": "http://192.168.1.10:8899",   // 必填，http/https，≤2048
  "lanUrl": "http://192.168.1.10:8899", // 可选，空串或 http/https
  "openMode": "new",              // new | self | iframe（v1.3.0 起前端统一以无边框浮窗打开，字段仅保留兼容）
  "iconType": "emoji",            // emoji | url | letter
  "icon": "🎬",                   // 表情字符 / 图片地址（http(s) 或 data:image/…;base64 内嵌 Logo，≤400000 字符）/ 空串（letter 首字母）
  "color": "#0a84ff",             // #RRGGBB
  "showOnDesktop": true,
  "pinToDock": true,              // v1.3.0 起保留兼容：Dock 仅显示打开的窗口，不再使用该字段
  "monitor": true
}
```
`PATCH` 接受以上任意子集。

**状态对象**
```jsonc
{ "state": "up", "statusCode": 200, "latencyMs": 23, "checkedAt": 1766030000000 }
// state: up | down | unknown；checkedAt 为毫秒时间戳
```

---

## 5. 设置

### GET /api/settings → `{ settings }`
### PATCH /api/settings（部分更新，未知字段返回 400）→ `{ settings }`

| 字段 | 默认 | 约束 |
|---|---|---|
| `theme` | `"auto"` | `light` \| `dark` \| `auto` |
| `wallpaper` | `"builtin:sequoia"` | `builtin:<id>` \| `custom:<id>`（必须是本人壁纸） \| `url:<http(s)>` |
| `networkMode` | `"auto"` | `auto` \| `lan` \| `wan` |
| `dockSize` | `56` | 整数 44–80 |
| `dockAutoHide` | `false` | boolean |
| `desktopIcons` | `true` | boolean |
| `showWidgets` | `true` | boolean |
| `showClockWidget` | `true` | boolean |
| `showSystemWidget` | `true` | boolean |
| `showLocalWidget` | `true` | boolean（浏览器所在本机状态小组件） |
| `autoFullscreen` | `true` | boolean（打开页面自动无边框全屏） |
| `weatherCity` | `""` | string ≤40（空 = 自动定位：服务器出口 IP + 浏览器时区；可填城市名如 `深圳`） |
| `accent` | `"#0a84ff"` | `#RRGGBB` |
| `glass` | `0.6` | 0.35–0.95 |
| `reduceMotion` | `false` | boolean |
| `customCss` | `""` | ≤20000 字符 |

内置壁纸 id：`sequoia` `sonoma` `ventura` `monterey` `midnight` `graphite` `bigsur` `sunrise`。

---

## 6. 壁纸

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/api/wallpapers` | 是 | `{ wallpapers: [{ id, name, mime, token, createdAt }] }` |
| POST | `/api/wallpapers` | 是 | `{ name(≤60), dataUrl: "data:image/(png\|jpeg\|webp\|gif);base64,..." }` → `201 { wallpaper }`；文件内容校验 magic bytes，解码后 ≤ 8MB |
| DELETE | `/api/wallpapers/:id` | 是 | 删除本人壁纸 → `{ deleted: true, settings }`；若当前壁纸正是它，设置自动回退 `builtin:sequoia` |
| GET | `/api/wallpapers/img/:token` | 否 | 返回图片二进制（`Content-Type` + `Cache-Control: public, max-age=31536000, immutable`）；token 为 32 位十六进制随机串，非法或不存在 → 404 |

---

## 7. 系统与图标

### GET /api/system（需鉴权）
```jsonc
{
  "hostname": "MyServer",
  "platform": "linux", "kernel": "7.0.14-23-pve",
  "uptimeSec": 86400, "load": [0.12, 0.08, 0.05],
  "cpu": { "usagePercent": 3.2, "cores": 4, "model": "..." },
  "memory": { "totalBytes": 8388608000, "usedBytes": 1234567890, "percent": 14.7 },
  "disk": { "totalBytes": 74000000000, "usedBytes": 31000000000, "percent": 41.9 },
  "network": { "rxPerSec": 1200.5, "txPerSec": 340.2, "rxTotalBytes": 123, "txTotalBytes": 456 },
  "process": { "pid": 1, "rssBytes": 70000000, "nodeVersion": "v24.x" },
  "timestamp": 1766030000000
}
```
CPU 使用率为相邻两次调用的差值；首次调用或间隔过短时可能为 0。网络速率为相邻两次调用之间的平均速率。

### GET /api/weather?city=&tz=（需鉴权，限流 60 次/分钟/用户）

返回所在地实时天气与未来 2 天预报（数据源 Open-Meteo，免密钥）。

- 查询参数（均可选）：
  - `city`：城市名（≤40，中文或英文，如 `深圳` / `Beijing`）→ 地理编码后查询
  - `tz`：浏览器时区（如 `Asia/Shanghai`）→ 自动定位时与出口 IP 时区比对，不一致则用「时区 → 代表城市」映射（如 `Asia/Shanghai → 上海`）
  - `lat` + `lon`（需同时提供，±90 / ±180）+ `name`：直接按经纬度查询（为浏览器定位预留）
  - 三者都不传：自动定位（`ipwho.is`，失败回退 `ip-api.com`）
- 成功 `200`：
```jsonc
{
  "ok": true,
  "data": {
    "weather": {
      "location": { "name": "深圳", "region": "广东省", "country": "中国", "latitude": 22.54, "longitude": 114.05, "timezone": "Asia/Shanghai", "source": "city" },
      "current": { "temperature": 24.5, "apparentTemperature": 25.1, "humidity": 60, "weatherCode": 1, "description": "晴间多云", "windSpeed": 8.2, "isDay": true, "observedAt": "2026-12-18T13:45" },
      "today": { "code": 1, "description": "晴间多云", "max": 26, "min": 18 },
      "daily": [
        { "date": "2026-12-18", "code": 1, "description": "晴间多云", "max": 26, "min": 18 },
        { "date": "2026-12-19", "code": 3, "description": "阴", "max": 24, "min": 17 },
        { "date": "2026-12-20", "code": 61, "description": "小雨", "max": 21, "min": 15 }
      ],
      "updatedAt": 1766030000000
    }
  }
}
```
- `location.source`：`city`（指定城市）\| `ip`（出口 IP）\| `tz`（浏览器时区映射）\| `coords`（经纬度）
- `weatherCode` 为 WMO 代码（0 晴、1 晴间多云、2 多云、3 阴、45/48 雾、51–57 毛毛雨、61–67 雨、71–77 雪、80–82 阵雨、85/86 阵雪、95–99 雷暴）；`description` 为对应中文
- 错误：`401` 未登录；`400 VALIDATION_ERROR`（城市过长 / 经纬度越界 / 只给 lat 不给 lon）；`400 WEATHER_CITY_NOT_FOUND` 未找到城市；`429 TOO_MANY_REQUESTS`；`502 WEATHER_UPSTREAM_FAILED` 上游超时 / 非 2xx / 数据不完整 / 自动定位失败
- 缓存：地理编码 24h、IP 定位 6h、天气预报 10min（按经纬度）

### GET /api/site-meta?url=<http(s) URL>（需鉴权）

解析目标站点页面的站点信息，供应用编辑器自动填入名称、描述与 Logo。

- 查询参数：`url`（必填，http/https 地址）
- 成功 `200`：
```jsonc
{
  "ok": true,
  "data": {
    "site": {
      "url": "https://example.com/",
      "name": "Example",                  // og:site_name / application-name / <title>（去后缀，≤40 字符）；无标题时用域名，IP 主机名返回空串
      "description": "示例站点描述",        // meta description / og:description（≤200 字符），无则为空串
      "icon": {                            // 找不到时 icon 为 null（名称仍返回）
        "dataUrl": "data:image/png;base64,iVBORw0KGgo...",
        "mime": "image/png",
        "bytes": 16103,
        "source": "https://example.com/icons/apple-touch-icon.png"   // data: 内联图标时为 "data"
      }
    }
  }
}
```
- 图标解析顺序：`<link rel="apple-touch-icon">` / `icon` / `shortcut icon`（按 `sizes` 从大到小，最多 5 个候选）→ 内联 `data:image/*` 图标优先 → 全部失败回退 `https://<最终域名>/favicon.ico`；仅接受真实图片字节（PNG/JPEG/WebP/GIF/ICO/SVG），单个图标 ≤ 200KB
- 页面拉取：跟随重定向，4.5s 超时，最多读取 256KB HTML；图标拉取手动跟随 ≤4 次重定向，4s 超时；结果按 URL 在服务端缓存 30 分钟
- 错误：`401` 未登录；`400 VALIDATION_ERROR`（URL 非法）；`400 VALIDATION_ERROR`（`未能获取该站点的图标` 仅 `/api/icon` 二进制接口在无图标时抛出，`/api/site-meta` 返回 `icon: null`）

### GET /api/icon?url=<http(s) URL>（需鉴权）
从目标站点抓取 `/favicon.ico`（跟随最多 3 次重定向、4.5s 超时、≤300KB），校验文件头为图片后直接返回图片二进制。
错误：`400 BAD_REQUEST`（无法连接 / 未提供图标 / 不是图片 / 过大）。

---

## 8. 用户管理（仅管理员）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/users` | `{ users: [{ id, email, name, role, avatarColor, createdAt }] }` |
| POST | `/api/users` | `{ email, name(≤40), password, role?="member" }` → `201 { user }`；重复邮箱 `409 EMAIL_TAKEN` |
| DELETE | `/api/users/:id` | 删除成员（同时吊销令牌并级联删除其数据）；删除自己 → `400` |

非管理员访问以上接口 → `403 FORBIDDEN`。

---

## 9. SunPanel 配置迁移（v1.8.0）

### POST /api/import/sunpanel/preview（需鉴权，限流 20 次 / 5 分钟）
请求体为 SunPanel 导出的完整 JSON 对象（必须 `appName === "Sun-Panel-Config"` 且含 `icons` 数组）。**只读解析，不写库**。

```json
{ "ok": true, "data": {
  "source": { "appName": "Sun-Panel-Config", "appVersion": "1.8.1", "exportTime": "..." },
  "groups": [{ "name": "AI", "existing": false, "existingId": null, "reusePlanned": false,
    "links": [{ "name": "gemini", "url": "https://...", "lanUrl": "...", "description": "Google AI", "duplicate": false }] }],
  "skipped": [{ "group": "AI", "name": "X", "url": "...", "reason": "地址非法（需 http(s) 合法 URL）" }],
  "summary": { "groupCount": 6, "existingGroupCount": 0, "newGroupCount": 6,
    "linkCount": 66, "importableCount": 66, "duplicateCount": 0, "skippedCount": 0 }
} }
```

### POST /api/import/sunpanel（需鉴权，限流 20 次 / 5 分钟）
请求体同上，在单个事务内写入；返回 `201`：

```json
{ "ok": true, "data": {
  "createdGroupIds": [3,4], "createdAppIds": [1,2,3],
  "createdGroups": 2, "createdApps": 3,
  "summary": { "...": "与 preview 一致" }, "skipped": []
} }
```

规则：仅 `icons[].title`（分组名）与 `children[]` 的 `title / url / lanUrl / description` 会被识别；按 `sort` 升序排序（`9999` / 非法值视为末尾）；同名分组复用、相同 `url` 跳过、空分组不新建；图标 / 背景色 / 卡片样式 / 打开方式 / 用户与设置等一律忽略，字段使用 `appCreateSchema` 默认值。分组 ≤200、链接 ≤2000；`javascript:` / `ftp:` 等非 http(s) 地址列入 `skipped`；任一步失败事务整体回滚。全程不发起外部请求。

## 10. 限流与通用行为

- 限流为进程内固定窗口（按 IP），窗口 5 分钟；超限返回 `429 TOO_MANY_REQUESTS`。
- 非法 JSON 请求体 → `400 INVALID_JSON`；超过 12MB → `413 PAYLOAD_TOO_LARGE`。
- 不存在的 API 路径 → `404 { ok:false, error:{ code:"NOT_FOUND", ... } }`。
- 访问令牌过期 → `401 UNAUTHORIZED`；前端会自动调用 `/api/auth/refresh` 并重放一次请求。

## 11. 嵌入可行性探测（v1.9.0）

### POST /api/embed-check（需鉴权，限流 120 次 / 5 分钟 / 用户）
请求体：`{ "url": "http(s) URL", "origin": "父页面 origin（可选，缺省取请求 Origin 头）" }`。只读探测，不写库、不消费非 HTML 响应体。

```json
{ "ok": true, "data": {
  "url": "http://192.168.168.4/", "origin": "http://192.168.168.7:18083",
  "finalUrl": "http://192.168.168.4/cgi-bin/luci/", "status": 403,
  "xFrameOptions": "SAMEORIGIN", "frameAncestors": "",
  "allowed": false, "reason": "X-Frame-Options: SAMEORIGIN", "checked": true, "cached": false
} }
```

跟随 HTTP 3xx 与 HTML `<meta http-equiv="refresh">` 跳转 ≤4 次，逐跳读取 `X-Frame-Options` 与 CSP `frame-ancestors`；`SAMEORIGIN` / `'self'` 会与 `origin` 做同源比较。结果缓存 30 分钟；超时 4.5s、网络异常或重定向非法时返回 `checked=false, allowed=true`（保守放行，不缓存）。前端在 `openMode=iframe` 时调用本接口，命中 `allowed=false` 自动改为新标签页打开并 Toast 说明原因。

`openMode` 三态（v1.9.0 起生效）：`iframe` 无边框浮窗（默认，带自动降级）/ `new` 新标签页 / `self` 当前页跳转。`002_openmode.sql` 已把历史 `'new'` 占位值订正为 `'iframe'`。

## 12. curl 示例

```bash
BASE=http://192.168.1.10:18083
# 登录（保存 Cookie）
curl -s -c cj.txt -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"你的密码"}' $BASE/api/auth/login | tee login.json
TOKEN=$(node -e "console.log(require('./login.json').data.accessToken)")

# 列出应用
curl -s -H "Authorization: Bearer $TOKEN" $BASE/api/apps

# 新建应用
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"name":"测试","url":"http://192.168.1.10:18080","iconType":"emoji","icon":"📡","pinToDock":true}' \
  $BASE/api/apps

# 用刷新 Cookie 换新令牌
curl -s -b cj.txt -c cj.txt -X POST $BASE/api/auth/refresh
```
