-- 001_init: GenisOrcPanel 初始结构

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  avatar_color TEXT NOT NULL DEFAULT '#0a84ff',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE refresh_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL,
  user_agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'folder',
  color TEXT NOT NULL DEFAULT '#0a84ff',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_groups_user ON groups(user_id, sort_order);

CREATE TABLE apps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  lan_url TEXT NOT NULL DEFAULT '',
  open_mode TEXT NOT NULL DEFAULT 'new' CHECK (open_mode IN ('new', 'self', 'iframe')),
  icon_type TEXT NOT NULL DEFAULT 'letter' CHECK (icon_type IN ('emoji', 'url', 'letter')),
  icon TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#0a84ff',
  show_on_desktop INTEGER NOT NULL DEFAULT 1 CHECK (show_on_desktop IN (0, 1)),
  pin_to_dock INTEGER NOT NULL DEFAULT 0 CHECK (pin_to_dock IN (0, 1)),
  monitor INTEGER NOT NULL DEFAULT 1 CHECK (monitor IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_apps_user ON apps(user_id, sort_order);
CREATE INDEX idx_apps_group ON apps(group_id);

CREATE TABLE app_statuses (
  app_id INTEGER PRIMARY KEY REFERENCES apps(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'unknown' CHECK (state IN ('up', 'down', 'unknown')),
  status_code INTEGER,
  latency_ms INTEGER,
  checked_at INTEGER
);

CREATE TABLE settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE wallpapers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  file TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_wallpapers_user ON wallpapers(user_id);
