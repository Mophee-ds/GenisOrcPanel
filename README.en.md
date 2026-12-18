<div align="center">

# GenisOrcPanel · Mac Edition

**A macOS-style, self-hosted navigation dashboard for your NAS & homelab services.**

[![Version](https://img.shields.io/badge/version-v1.9.0-0A82FF?style=flat-square)](docs/CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-34C759?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker-single%20container-2496ED?style=flat-square&logo=docker&logoColor=white)](Dockerfile)
[![PWA](https://img.shields.io/badge/PWA-installable-5E5CE6?style=flat-square)](web/public/manifest.webmanifest)
[![Stars](https://img.shields.io/github/stars/Mophee-ds/GenisOrcPanel?style=flat-square&logo=github)](https://github.com/Mophee-ds/GenisOrcPanel/stargazers)
[![Issues](https://img.shields.io/github/issues/Mophee-ds/GenisOrcPanel?style=flat-square)](https://github.com/Mophee-ds/GenisOrcPanel/issues)

Self-hosted · Zero external dependencies · Single container · Per-user isolation · Installable as a PWA

Visual language inspired by [Webintosh](https://github.com/Mengobs/Webintosh) (macOS Sequoia)

[简体中文](README.md) · **English**

<img src="docs/screenshots/demo.gif" alt="GenisOrcPanel demo: Dock magnification, frameless floating window, window-based Dock, Spotlight, group browsing, Launchpad" width="100%" />

<img src="docs/screenshots/99-live-v16-desktop.png" alt="GenisOrcPanel desktop" width="100%" />

</div>

> 🎬 Live capture (GIF): Dock magnification → open a frameless window → drag it → click Dock to minimize / restore → Spotlight → group browsing → Launchpad.
> If this project helps you, please consider giving it a ⭐ **Star**!

---

## Table of contents

- [What is it?](#-what-is-it)
- [Screenshots](#-screenshots)
- [Features](#-features)
- [Tech stack](#-tech-stack)
- [Architecture](#-architecture)
- [Quick start](#-quick-start)
- [Environment variables](#-environment-variables)
- [Operations](#-operations)
- [API overview](#-api-overview)
- [Keyboard shortcuts](#-keyboard-shortcuts)
- [Security](#-security)
- [Testing](#-testing)
- [Documentation](#-documentation)
- [Known limitations](#-known-limitations)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [Acknowledgements](#-acknowledgements)
- [License](#-license)

---

## 💡 What is it?

**GenisOrcPanel** is a navigation panel for home servers and self-hosted stacks. Instead of a plain bookmark list, it turns your services into a **macOS-style desktop you can actually operate**:

- The page opens in a **normal browser window by default** (no forced fullscreen; press `F11` or enable "Fullscreen" in settings anytime) — a menu bar on top, widgets on the top-right, grouped desktop icons on the left, a centered Spotlight entry, and a Dock at the bottom.
- Clicking a service opens it in a **frameless floating window** inside the desktop (draggable, resizable, maximizable, minimizable to the Dock).
- Desktop icons are **paginated by group** — add, delete, edit, drag to reorder, or move between groups.
- Built-in **Spotlight, Launchpad, Control Center, context menus and lock screen**.
- The server probes every app every 30 seconds and shows live **online / offline** dots on icons.
- Every account has a **completely isolated** desktop, apps, groups, wallpaper and settings.
- Single-container deployment: all data lives in one SQLite file plus a wallpapers folder.

**Who is it for?** People running a NAS or home server with a dozen Docker services who want a beautiful "open and go" portal — self-hosted, private, with no third-party dependency.

### Highlights

| Highlight | Details |
|---|---|
| 🖥️ **Real macOS desktop feel** | Glass menu bar & Dock, squircle icons, traffic lights, distance-based Dock magnification, Sequoia forest wallpaper, Inter font |
| 🪟 **Frameless floating windows** | Every link opened via the panel runs in an iframe window pinned on top; drag, resize, maximize, minimize to Dock |
| 📂 **Two-column group navigation** | All groups stay in a vertical left sidebar (click to switch, drag to reorder, right-click to manage, create at the bottom); the right pane lists that group's apps top-down in compact rows (28px icon + name + description), double-click to open, drag to reorder, "+" entry at the end |
| 📥 **SunPanel config migration** | Upload a SunPanel `*.sun-panel.json` export, preview then import; **groups and links only** (name / URL / LAN URL / description / grouping / order), existing groups reused, duplicate URLs skipped, icons and styles never imported |
| 🛡️ **Smart opening & embed fallback** | Checks `X-Frame-Options` / CSP `frame-ancestors` (incl. meta-refresh redirects) before opening; sites that refuse embedding open in a new tab with a clear reason instead of a blank window; per-app open mode: floating window / new tab / current page |
| 🔍 **Spotlight search** | Open from the centered magnifier entry, the pinned Dock magnifier, or `Ctrl/⌘+K`; search apps and quick actions |
| 🪟 **Window-based Dock** | The Dock only lists currently open windows; click to toggle between "minimized to bottom" and "restored & focused" |
| 📊 **Live widgets** | Clock with real-time weather; server CPU / RAM / disk / network; local machine status (FPS / JS heap / network / battery) |
| 🧭 **LAN / WAN auto-switch** | Detects internal vs. external access from the URL; prefers the LAN address and falls back to the main one |
| 🔔 **Availability probes** | Server-side health probes every 30s, reflected on icon status dots |
| 📱 **PWA** | Installable standalone app, offline shell, desktop / home-screen icons, auto-update |
| 🔐 **Secure by default** | scrypt passwords, short-lived JWT + rotating refresh cookie, zod validation, ownership checks, rate limits, CSP, non-root container |
| 🎨 **Deeply customizable** | 8 built-in gradient wallpapers + custom upload, 12 accent colors, light/dark/auto themes, Dock size & auto-hide, custom CSS |

---

## 🖼️ Screenshots

| Settings (Webintosh style) | Spotlight |
|---|---|
| <img src="docs/screenshots/101-live-v16-settings.png" width="100%" /> | <img src="docs/screenshots/100-live-v16-spotlight.png" width="100%" /> |

| Frameless floating window | Multiple windows & window-based Dock |
|---|---|
| <img src="docs/screenshots/65-frameless-window.png" width="100%" /> | <img src="docs/screenshots/67-two-frameless-windows.png" width="100%" /> |

| Two-column group navigation | Icon context menu |
|---|---|
| <img src="docs/screenshots/115-group-nav-dual-column.png" width="100%" /> | <img src="docs/screenshots/64-icon-context-menu.png" width="100%" /> |

| Migration preview | Desktop after import |
|---|---|
| <img src="docs/screenshots/121-migration-preview.png" width="100%" /> | <img src="docs/screenshots/123-migration-desktop.png" width="100%" /> |

| Embed fallback toast | Open mode editor |
|---|---|
| <img src="docs/screenshots/127-embed-immortalwrt-downgrade.png" width="100%" /> | <img src="docs/screenshots/129-embed-openmode-editor.png" width="100%" /> |

| Dock magnification | Clock widget with live weather |
|---|---|
| <img src="docs/screenshots/72-dock-magnify-right.png" width="100%" /> | <img src="docs/screenshots/35-live-clock-weather.png" width="100%" /> |

| Launchpad | Control Center |
|---|---|
| <img src="docs/screenshots/97-ws-launchpad.png" width="100%" /> | <img src="docs/screenshots/98-ws-control-center.png" width="100%" /> |

| Login / setup | Apple menu |
|---|---|
| <img src="docs/screenshots/90-ws-auth.png" width="100%" /> | <img src="docs/screenshots/93-ws-apple-menu.png" width="100%" /> |

| Maximized window (respects menu bar & Dock) | PWA settings |
|---|---|
| <img src="docs/screenshots/104-live-v161-max.png" width="100%" /> | <img src="docs/screenshots/102-ws-pwa.png" width="100%" /> |

| Desktop icons with auto-fetched site logos | Editor auto-filled site info |
|---|---|
| <img src="docs/screenshots/111-live-v164-desktop-logos.png" width="100%" /> | <img src="docs/screenshots/112-live-v164-editor-autofill.png" width="100%" /> |

> All screenshots live in [`docs/screenshots/`](docs/screenshots). UI labels are in Simplified Chinese; the English README maps every concept.

---

## ✨ Features

### 🖥️ Desktop & windows

| Module | Details |
|---|---|
| **Frameless fullscreen (optional)** | **Off by default** — the page opens in a normal browser window and never forces fullscreen on load (changed in v1.6.2); press `F11` anytime to toggle frameless fullscreen; you may also enable "auto fullscreen on load" in Control Center or Settings → Desktop & Dock (if the browser requires a user gesture, it retries on the first click/keypress) |
| **Wallpapers** | Default **Sequoia forest** photo + 7 built-in gradient wallpapers + custom uploads; custom wallpapers are sampled for brightness to auto-pick light/dark menu bar & Dock text |
| **Menu bar** | Glass bar: Apple menu (About, Install app, Settings, Lock, Sign out), App menu, View menu (theme, network location, fullscreen), network status, CPU usage, Control Center, clock |
| **Centered Spotlight entry** | A glass Spotlight capsule in the middle of the desktop (magnifier + hint + `Ctrl K` keycap); opens Spotlight and hides itself while open; shares one Spotlight panel with the Dock magnifier and `Ctrl/⌘+K` |
| **Window-based Dock** | **Lists only open windows** in creation order, with icons matched by window type; **click toggles minimize ↔ restore & focus** (solid dot = visible, hollow dot = minimized); right-click to minimize/restore/open in new tab/close; right of the divider: **Search / Launchpad / Activity Monitor / Settings / Add app**; distance-based Gaussian magnification, glass tooltips, bounce on open, optional auto-hide, 44–80px size with automatic downscaling for narrow viewports, **magnification never clipped** |
| **Frameless floating windows** | Every link opened from the panel (desktop icon, Launchpad, Spotlight, context menu) opens as a frameless floating window pinned on top: 800×540 default, 16px radius, no native title bar; a three-dot pill at the top-left expands on hover to show the title and "Open in browser", drag to move, double-click to maximize; bottom-right resize grip; if a site refuses embedding, a hint bar with "Open in new tab" appears after 7 seconds |
| **Standard windows** | Settings / App editor / Activity Monitor / About keep a macOS title bar with traffic lights; all windows support drag, resize, double-click maximize/restore, minimize to Dock, click-to-focus; **maximized windows are strictly constrained between the menu bar and the Dock** (including Dock hover growth) and re-flow when the viewport or Dock size changes |
| **Smart opening & embed fallback (v1.9.0)** | Before opening a floating window, a read-only probe inspects anti-embedding headers (HTTP redirects + `<meta refresh>`, same-origin checks, caching, conservative fallback on timeout); `X-Frame-Options` / `frame-ancestors` blockers auto-open in a new tab with a toast explaining why. Each app can pin `openMode`: `iframe` (default), `new`, or `self`; every floating window has a persistent "open in new tab" entry |
| **SunPanel migration** | Settings → Data migration: pick a `*.sun-panel.json` file → preview (source + 6 metrics + group/link details + skipped items) → import (transactional); only groups and links are recognized and written to the existing `groups` / `apps` tables with this project's default fields; same-name groups reused, duplicate URLs skipped, icons / colors / card styles / open modes / users / settings never imported |
| **Two-column group navigation** | A left sidebar lists all groups top-down (color dot + name + count, active group highlighted); clicking switches the right pane, which lists that group's "show on desktop" apps top-down in compact rows (28px icon + name + description, 44px row, scrolls inside the pane). Double-click / Enter opens a floating window; drag to reorder (ghost + drop highlight); right-click app menu; "+" entry at the end carries the current group. The sidebar supports drag reordering, a right-click menu (create / rename / recolor / move up-down / delete) and a bottom "+ New group" form |
| **Widgets** | Top-right: **Clock + live weather**, **Server status** (CPU / RAM / disk bars, live up/down rates, uptime, refreshed every 3s), **Local machine status** (OS, browser version, resolution, logical cores, live FPS, page JS heap, network type / downlink / RTT, battery / power, timezone — collected purely client-side, never uploaded) |
| **Launchpad** | Fullscreen glass app grid with search filter and quick add |
| **Spotlight** | Search apps (name / description / URL / group) + 10 quick actions; `↑↓` to select, `Enter` to run, `Esc` or click-outside to close |
| **Control Center** | Network location, light/dark/auto theme, 12 accent colors, wallpaper thumbnails & upload, Dock size, auto-hide, desktop icons & widget toggles, lock screen / settings |
| **Context menus** | Desktop blank area (new app, Launchpad, Settings, cycle wallpaper, hide widgets/icons, close all windows, lock), group navigation blank area ("New app in 'Group'…" + desktop items), desktop icon (open, open in new tab, edit, move across groups, hide from desktop, delete), Dock window item (restore/minimize, open in new tab, close) |
| **Login / lock / setup** | Blurred wallpaper + clock + avatar + capsule password field; first-run wizard creates the admin; `Ctrl/⌘+Shift+L` locks, enter password to unlock |
| **Themes** | Full dark & light token sets; "auto" follows `prefers-color-scheme`; reduced-motion option |
| **PWA** | `manifest.webmanifest` + Service Worker: installable standalone app (Windows / macOS / Chrome / Edge / Android; iOS via Share → Add to Home Screen), cached offline shell, 192/512/maskable/apple-touch icons, install button & status in Settings → Install & Offline, auto-reload on SW update |

### 📦 Navigation & content management

- **Smart opening (v1.9.0)**: `POST /api/embed-check` read-only anti-embedding probe → auto-fallback to a new tab; editor "Open mode" pins floating window / new tab / current page; legacy `openMode=new` rows were corrected to `iframe` without changing behavior
- **SunPanel config migration (v1.8.0)**: imports only groups and links (name, URL, LAN URL, description, grouping and order); SunPanel `sort` order (9999 = last), existing groups reused, duplicates skipped, transactional; after import use "Auto fetch logos" to fill icons
- **App management**: name, description, group, icon (emoji / image URL / letter gradient, 24 common emojis), color (12), URL, **LAN URL**, show-on-desktop, availability probe toggle
- **Automatic site name & logo (v1.6.4)**: after entering a URL, the panel parses the target site — `<title>` / `og:site_name` → **app name**, `meta description` → **description**, and `apple-touch-icon` / `icon` / inline `data:` icon / `/favicon.ico` → **site logo** (stored inline as a data URL, so it renders even when the site is offline); blank fields only, never overwrites manual input; logo tiles are **no longer forced onto a white background** — the logo fills the rounded squircle over the app accent gradient; editors can click "获取网站信息" to refetch; App management has a **one-click batch fetch logos** action (apps without an icon keep their old icon)
- **Group management**: create / rename / recolor / reorder / delete (apps move to "Ungrouped")
- **Ordering**: move up/down or drag to reorder; persisted immediately
- **LAN / WAN switching**: `auto / lan / wan` network location; auto mode inspects the access URL (`localhost`, `127.*`, `10.*`, `192.168.*`, `172.16–31.*`, `*.local`, `*.lan`…) and prefers the LAN URL with fallback; a "Network location" page previews each app's resolved URL
- **Availability probes**: server-side concurrent probes every 30s (4s timeout, 6 concurrent), shown as online/offline/unknown dots on icons and badges in app management; manual probe supported
- **Live weather**: clock widget shows current weather (icon, temperature, Chinese description, city, today's high/low and feels-like) from [Open-Meteo](https://open-meteo.com/) (no API key), refreshed every 10 minutes; auto-locate (egress IP + browser timezone) or set a city manually
- **Custom CSS**: per-account CSS injection (≤ 20,000 chars)
- **Per-user isolation**: each account has its own desktop, apps, groups, wallpapers, settings and custom CSS; admins create/remove members; no public sign-up

---

## 🧱 Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React 18 · TypeScript · Vite 6 · lucide-react | No heavy UI framework; all macOS styling is hand-written CSS on top of a dedicated `styles/webintosh.css` layer |
| Backend | Node.js 24 · Express 5 · zod · jsonwebtoken | Controller / service / repository layering with dependency injection; zod boundary validation |
| Database | `node:sqlite` (built into Node) | No native build step; single SQLite file (WAL), versioned SQL migrations, `VACUUM INTO` consistent backups |
| Deployment | Docker multi-stage build · Docker Compose | Single container; frontend served same-origin by the backend; non-root + HEALTHCHECK |
| Testing | `node:test` + Playwright E2E scripts | 19 backend integration tests (real HTTP + temp SQLite); `tsc --noEmit` + Vite build |

---

## 🏗️ Architecture

```
Browser (React SPA desktop)
   │  /api/*  (Bearer access token + HttpOnly refresh cookie)
   ▼
Express 5 App (serves web/dist same-origin)
   ├─ Middleware: requestContext (request id / logs) → securityHeaders → json(12MB) → rateLimit → requireAuth
   ├─ controllers/   parse request → call service → format response
   ├─ services/      auth / apps / settings / wallpapers / system / monitor / icon proxy / weather / users
   ├─ repositories/  data access (prepared node:sqlite statements)
   └─ monitor        probes app URLs every 30s → app_statuses
        │
        ▼
Data volume /app/data
   ├─ genisorc-panel.db      SQLite (users / refresh_tokens / groups / apps / settings / wallpapers / app_statuses)
   └─ wallpapers/            custom wallpaper files (public read via 128-bit random token)
```

**Auth model**: short-lived access token (15 min, kept only in page memory) + rotating refresh token in an `HttpOnly` cookie (30 days; old token is revoked on every refresh, replay → 401).

---

## 🚀 Quick start

### Option A — Docker Compose (build locally)

```bash
git clone https://github.com/Mophee-ds/GenisOrcPanel.git
cd GenisOrcPanel

cp .env.example .env
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env

mkdir -p data && sudo chown 1000:1000 data
docker compose up -d --build
```

Open `http://<server-ip>:18083` and follow the first-run wizard to create the admin account.

### Option B — Prebuilt image (GHCR)

```bash
docker run -d --name genisorc-panel --restart unless-stopped \
  -p 18083:8080 \
  -e JWT_SECRET="$(openssl rand -hex 32)" \
  -v /opt/genisorc-panel/data:/app/data \
  ghcr.io/mophee-ds/genisorc-panel:1.9.0
```

### Option C — Local development

```bash
# Terminal 1: backend (http://127.0.0.1:8080)
cd server && npm install && PORT=8080 DATA_DIR=./data WEB_DIST=../web/dist JWT_SECRET=dev-only-secret-dev-only-secret-1234 npm run dev

# Terminal 2: frontend (http://127.0.0.1:5173, /api proxied to 8080)
cd web && npm install && npm run dev
```

> **PWA note**: Service Workers and install prompts require a secure context (`https://` or `localhost`). Over plain `http://LAN-IP:port` the manifest still loads, but installation and offline caching are disabled by the browser. Put an HTTPS reverse proxy in front (and forward `X-Forwarded-Proto`; the panel then marks the refresh cookie `Secure` automatically).

---

## ⚙️ Environment variables

| Variable | Default | Required | Description |
|---|---|---|---|
| `JWT_SECRET` | — | **yes in production** | Random string ≥ 32 chars (`openssl rand -hex 32`); the server refuses to start in production when missing |
| `PORT` | `8080` | no | Listen port (container 8080; compose maps to host `18083`) |
| `HOST` | `0.0.0.0` | no | Bind address |
| `DATA_DIR` | `./data` | no | Data directory (SQLite DB + `wallpapers/`) |
| `WEB_DIST` | auto | no | Frontend build output; when set to `web/dist` the backend serves it with SPA fallback |
| `NODE_ENV` | `development` | no | `production` enables stricter config checks and log level |
| `ACCESS_TOKEN_TTL_SEC` | `900` | no | Access token lifetime in seconds (60–86400) |
| `REFRESH_TOKEN_TTL_SEC` | `2592000` | no | Refresh token lifetime in seconds (30 days) |
| `MONITOR_INTERVAL_SEC` | `30` | no | Availability probe interval in seconds (5–3600) |
| `PANEL_HOSTNAME` | `GenisOrcPanel` | no | Container hostname; shown in System info / server widget |

Template: [`.env.example`](.env.example).

---

## 🌐 Operations

- **Deploy script**: `SSH_KEY=~/.ssh/your_key bash scripts/deploy.sh root@<server-ip>` — syncs code via `tar` (never overwrites remote `data/` or `.env`), then runs `docker compose up -d --build` and polls `/api/health`.
- **Backup**: `bash scripts/backup.sh root@<server-ip>` — remote `VACUUM INTO` consistent snapshot + `wallpapers/` + `.env`, archived to `/root/backups/genisorc-panel/`.
- **Upgrade / rollback**: bump the image tag in `docker-compose.yml`, rebuild; to roll back, set `image: genisorc-panel:<old>` and `docker compose up -d --no-build` (old images are kept).
- Full guide (reverse proxy, HTTPS, logs, troubleshooting): [`docs/部署与运维.md`](docs/部署与运维.md) (Chinese).

---

## 🔌 API overview

Unified envelope `{ "ok": true, "data": ... }` / `{ "ok": false, "error": { "code", "message" } }`. Everything except auth status, health checks and wallpaper images requires `Authorization: Bearer <accessToken>`.

| Group | Endpoints | Notes |
|---|---|---|
| Auth | `GET /api/auth/status`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET|PATCH /api/auth/me`, `POST /api/auth/change-password` | Login limited to 10 tries / 5 min / IP; refresh tokens rotate |
| Apps | `GET /api/apps`, `POST /api/apps`, `PATCH /api/apps/:id`, `DELETE /api/apps/:id`, `POST /api/apps/reorder`, `POST /api/apps/:id/check` | Per-user ownership enforced |
| Groups | `GET /api/groups`, `POST /api/groups`, `PATCH /api/groups/:id`, `DELETE /api/groups/:id`, `POST /api/groups/reorder` | Deleting a group moves apps to "Ungrouped" |
| Settings | `GET /api/bootstrap`, `GET /api/settings`, `PATCH /api/settings` | Strict allow-list |
| Wallpapers | `GET /api/wallpapers`, `POST /api/wallpapers`, `DELETE /api/wallpapers/:id`, `GET /api/wallpapers/img/:token` | Upload ≤ 8MB (PNG/JPG/WebP, magic-byte checked); public read via random token |
| System | `GET /api/health`, `GET /api/ready`, `GET /api/system`, `GET /api/icon?url=` | favicon proxy: http/https only, ≤4 redirects, 300KB cap, 4.5s timeout |
| Weather | `GET /api/weather?city=&tz=` | Open-Meteo; 60 req / min / user |
| Embed check | `POST /api/embed-check` | Read-only check whether a site may be embedded in an iframe (120 / 5min) |
| Migration | `POST /api/import/sunpanel/preview` | Parse a SunPanel export and return a read-only preview |
| | `POST /api/import/sunpanel` | Import groups and links in one transaction; returns created ids and stats (20 / 5min) |
| Users | `GET /api/users`, `POST /api/users`, `DELETE /api/users/:id` | Admin only |

Full request/response schemas and error codes: [`docs/API.md`](docs/API.md) (Chinese).

---

## ⌨️ Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `F11` | Toggle frameless fullscreen (auto-fullscreen is off by default) |
| `Ctrl / ⌘ + K` | Spotlight |
| `F4` | Launchpad |
| `Ctrl / ⌘ + Shift + L` | Lock screen |
| `Ctrl / ⌘ + N` | New app |
| `Esc` | Close overlays / menus; exit browser fullscreen |

---

## 🔐 Security

- **Passwords**: `scrypt` (N=16384, r=8, p=1, 16-byte random salt); constant-length hash comparison even when the email does not exist
- **Sessions**: short-lived JWT access token (in memory only, never `localStorage`) + `HttpOnly / SameSite=Lax` refresh token that **rotates on every refresh** (replay → 401); changing password / deleting a user revokes all refresh tokens
- **Validation**: strict zod schemas reject unknown fields; ownership checks return 404 for cross-user access
- **Rate limits**: login 10 / 5 min / IP, sensitive actions 20 / 5 min, weather 60 / min / user
- **Headers**: CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; API responses `Cache-Control: no-store`
- **Uploads & public assets**: wallpaper public read uses a non-enumerable 128-bit token; uploads are magic-byte checked; favicon proxy limits scheme/size/time
- **Runtime**: structured JSON logs with request IDs and redaction; container runs as non-root `node` with `no-new-privileges` and a Docker `HEALTHCHECK`

---

## 🧪 Testing

```bash
# Backend integration tests (node:test, real HTTP + temporary SQLite)
cd server && npm test          # 34 tests

# Frontend typecheck & production build
cd web && npx tsc --noEmit && npm run build
```

GitHub Actions runs these on every push / PR, plus a Docker build + `/api/health` smoke test (see `.github/workflows/ci.yml`).

---

## 📚 Documentation

| Document | Contents |
|---|---|
| [README.md](README.md) | Full project documentation in Chinese (most detailed) |
| [docs/设计文档.md](docs/设计文档.md) | Design doc: requirements, desktop / windows / Dock / search / two-column group navigation / weather / PWA / Webintosh styling, backend architecture, data model |
| [docs/API.md](docs/API.md) | Endpoint reference: parameters, response fields, error codes, rate limits |
| [docs/部署与运维.md](docs/部署与运维.md) | Deployment, reverse proxy / HTTPS, upgrade & rollback, backup & restore, troubleshooting |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Version history (v1.0.0 → v1.9.0) |

---

## ⚠️ Known limitations

| Limitation | Workaround |
|---|---|
| Some sites refuse iframe embedding | Sites sending `X-Frame-Options: DENY/SAMEORIGIN` or CSP `frame-ancestors` render blank / error inside the floating window; after 7s a hint bar offers "Open in new tab" (also available from the icon / window context menu) |
| Clicking inside a floating window doesn't focus it | Cross-origin iframe clicks don't bubble to the parent; click the three-dot pill or the Dock item |
| Auto-fullscreen needs a user gesture | Browser policy: when resuming a session, fullscreen is entered on the first click or keypress; clicking the login / setup button enters immediately |
| PWA install & offline need HTTPS | Service Workers only run in secure contexts; plain HTTP LAN access shows a hint in Settings — use an HTTPS reverse proxy |
| Weather location depends on egress IP | Auto-locate cross-checks browser timezone with the IP's timezone and maps timezone → representative city when they differ; set a city manually for precision |
| Local widget precision | Browser sandbox limits: no CPU/disk/exact RAM; JS heap is Chromium-only; FPS depends on refresh rate and background throttling |
| No web search engine | The panel does not scrape search engine results; external content is loaded directly by your browser |

---

## 🗺️ Roadmap

- [ ] Built-in SVG icon library (no external favicon dependency)
- [ ] Backup / restore wizard in the panel
- [ ] Group collapse / hiding & multi-column right pane
- [ ] Service status history (availability / response time)
- [ ] Two-factor authentication (TOTP)
- [ ] Video wallpapers & multi-display layout
- [ ] Pluggable app cards (e.g. Docker container status)
- [ ] Full i18n (English / 日本語)

> The roadmap is a direction, not a commitment — discuss and vote in Issues.

---

## 🤝 Contributing

1. Fork and create a branch: `git checkout -b feat/your-feature`
2. Follow the existing style (layered backend, component-based frontend with hand-written CSS tokens; no heavy UI libraries)
3. Make sure `cd server && npm test` and `cd web && npx tsc --noEmit && npm run build` pass
4. Never commit `.env`, `data/`, `node_modules/`, `web/dist/` (already in `.gitignore`)
5. Open a Pull Request describing motivation, implementation notes and how you tested it

Found a bug or have an idea? Open an [Issue](https://github.com/Mophee-ds/GenisOrcPanel/issues) with version, steps to reproduce and screenshots if possible.

---

## 🙏 Acknowledgements

- Visual language inspired by [Mengobs/Webintosh](https://github.com/Mengobs/Webintosh) and [Webintosh-Desktop](https://github.com/Mengobs/Webintosh-Desktop) (independent implementation)
- Weather data: [Open-Meteo](https://open-meteo.com/) (free, no API key)
- Font: [Inter](https://rsms.me/inter/) (SIL Open Font License 1.1)
- Wallpaper photo: Unsplash (Unsplash License)
- Icons: [lucide](https://lucide.dev/) (ISC License)

---

## 📄 License

[MIT](LICENSE) © GenisOrcPanel Contributors

Third-party names and trademarks appearing in docs or screenshots belong to their respective owners.
