/**
 * API 客户端：访问令牌仅保存在内存（不落 localStorage），
 * 401 自动刷新令牌并重试一次；5xx 对幂等方法自动重试（最多 3 次）；4xx 不重试。
 */
import type {
  AppItem,
  BootstrapData,
  Group,
  Settings,
  SystemInfo,
  WeatherInfo,
  User,
  WallpaperRow,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let onSessionLost: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setSessionLostHandler(fn: (() => void) | null) {
  onSessionLost = fn;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: { ok?: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* 非 JSON 响应 */
  }
  if (res.ok && json?.ok) return json.data as T;
  const code = json?.error?.code || (res.status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED');
  const message = json?.error?.message || (res.status >= 500 ? '服务器开小差了，请稍后再试' : `请求失败（HTTP ${res.status}）`);
  throw new ApiError(res.status, code, message, json?.error?.details);
}

function doRefresh(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json?.ok) return null;
        accessToken = json.data.accessToken as string;
        return accessToken;
      } catch {
        return null;
      } finally {
        setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

export async function restoreSession(): Promise<string | null> {
  return doRefresh();
}

interface RequestOptions {
  body?: unknown;
  auth?: boolean;
  retries?: number;
}

const RETRYABLE_METHODS = new Set(['GET', 'PUT', 'PATCH', 'DELETE']);

export async function apiRequest<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, retries = 3 } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let attempt = 0;
  let refreshed = false;
  for (;;) {
    let res: Response;
    try {
      res = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      // 网络层错误：幂等方法重试，其他直接抛出离线提示
      if (RETRYABLE_METHODS.has(method) && attempt < 2) {
        attempt += 1;
        await sleep(350 * attempt);
        continue;
      }
      throw new ApiError(0, 'NETWORK', '无法连接到服务器，请检查网络后重试');
    }

    if (res.status === 401 && auth && !refreshed && !path.startsWith('/api/auth/')) {
      refreshed = true;
      const token = await doRefresh();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        continue;
      }
      onSessionLost?.();
      throw new ApiError(401, 'UNAUTHORIZED', '登录已过期，请重新登录');
    }

    if (res.status >= 500 && RETRYABLE_METHODS.has(method) && attempt < retries) {
      attempt += 1;
      await sleep(300 * 2 ** (attempt - 1));
      continue;
    }

    return parseResponse<T>(res);
  }
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => apiRequest<T>('GET', path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => apiRequest<T>('POST', path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => apiRequest<T>('PATCH', path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => apiRequest<T>('DELETE', path, opts),
};

// ---------- 业务接口（薄封装，返回类型明确） ----------
export const authApi = {
  status: () => api.get<{ initialized: boolean }>('/api/auth/status', { auth: false }),
  setup: (input: { email: string; name: string; password: string }) => api.post<{ accessToken: string; user: User }>('/api/auth/setup', input, { auth: false }),
  login: (input: { email: string; password: string }) => api.post<{ accessToken: string; user: User }>('/api/auth/login', input, { auth: false }),
  logout: () => api.post<{ loggedOut: boolean }>('/api/auth/logout', undefined, { auth: false }),
  me: () => api.get<{ user: User }>('/api/auth/me'),
  updateMe: (input: { name?: string; avatarColor?: string }) => api.patch<{ user: User }>('/api/auth/me', input),
  changePassword: (input: { currentPassword: string; newPassword: string }) => api.post<{ changed: boolean }>('/api/auth/change-password', input),
};

export const dataApi = {
  bootstrap: () => api.get<BootstrapData>('/api/bootstrap'),
  listApps: () => api.get<{ apps: AppItem[] }>('/api/apps'),
  createApp: (input: Partial<AppItem> & { name: string; url: string }) => api.post<{ app: AppItem }>('/api/apps', input),
  updateApp: (id: number, input: Partial<AppItem>) => api.patch<{ app: AppItem }>(`/api/apps/${id}`, input),
  deleteApp: (id: number) => api.delete<{ deleted: boolean }>(`/api/apps/${id}`),
  reorderApps: (ids: number[]) => api.post<{ apps: AppItem[] }>('/api/apps/reorder', { ids }),
  checkApp: (id: number) => api.post<{ app: AppItem }>(`/api/apps/${id}/check`),
  createGroup: (input: { name: string; icon?: string; color?: string }) => api.post<{ group: Group }>('/api/groups', input),
  updateGroup: (id: number, input: Partial<Group>) => api.patch<{ group: Group }>(`/api/groups/${id}`, input),
  deleteGroup: (id: number) => api.delete<{ deleted: boolean }>(`/api/groups/${id}`),
  reorderGroups: (ids: number[]) => api.post<{ groups: Group[] }>('/api/groups/reorder', { ids }),
  patchSettings: (patch: Partial<Settings>) => api.patch<{ settings: Settings }>('/api/settings', patch),
  uploadWallpaper: (input: { name: string; dataUrl: string }) => api.post<{ wallpaper: WallpaperRow }>('/api/wallpapers', input),
  deleteWallpaper: (id: number) => api.delete<{ deleted: boolean; settings: Settings }>(`/api/wallpapers/${id}`),
  system: () => api.get<{ system: SystemInfo }>('/api/system'),
  fetchSiteMeta: (url: string) => api.get<{ site: SiteMeta }>(`/api/site-meta?url=${encodeURIComponent(url)}`),
  weather: (city: string, tz: string) => {
    const qs = new URLSearchParams();
    if (city) qs.set('city', city);
    if (tz) qs.set('tz', tz);
    const s = qs.toString();
    return api.get<{ weather: WeatherInfo }>(`/api/weather${s ? '?' + s : ''}`);
  },
  checkEmbeddable: (url: string) => api.post<EmbedCheck>('/api/embed-check', { url, origin: window.location.origin }),
  previewSunPanel: (payload: unknown) => api.post<SunPanelPreview>('/api/import/sunpanel/preview', payload),
  applySunPanel: (payload: unknown) => api.post<SunPanelApplyResult>('/api/import/sunpanel', payload),
  listUsers: () => api.get<{ users: User[] }>('/api/users'),
  createUser: (input: { email: string; name: string; password: string; role: 'admin' | 'member' }) => api.post<{ user: User }>('/api/users', input),
  deleteUser: (id: string) => api.delete<{ deleted: boolean }>(`/api/users/${id}`),
};

/** 嵌入可行性探测结果（只读响应头 + meta refresh 跳转链） */
export interface EmbedCheck {
  url: string;
  origin: string;
  finalUrl: string;
  status: number;
  xFrameOptions: string;
  frameAncestors: string;
  allowed: boolean;
  reason: string;
  checked: boolean;
  cached: boolean;
}

/** SunPanel 配置迁移：仅分组与链接 */
export interface SunPanelLinkPreview {
  name: string;
  url: string;
  lanUrl: string;
  description: string;
  duplicate: boolean;
}
export interface SunPanelGroupPreview {
  name: string;
  existing: boolean;
  existingId: number | null;
  reusePlanned: boolean;
  links: SunPanelLinkPreview[];
}
export interface SunPanelPreview {
  source: { appName: string; appVersion: string; exportTime: string };
  groups: SunPanelGroupPreview[];
  skipped: Array<{ group: string; name: string; url: string; reason: string }>;
  summary: {
    groupCount: number;
    existingGroupCount: number;
    newGroupCount: number;
    linkCount: number;
    importableCount: number;
    duplicateCount: number;
    skippedCount: number;
  };
}
export interface SunPanelApplyResult {
  createdGroupIds: number[];
  createdAppIds: number[];
  createdGroups: number;
  createdApps: number;
  summary: SunPanelPreview['summary'];
  skipped: SunPanelPreview['skipped'];
}

/** 站点信息（名称 / 描述 / Logo）：后端解析目标页面 <title> / og:site_name / meta description 与 icon / apple-touch-icon */
export interface SiteMeta {
  url: string;
  name: string;
  description: string;
  icon: { dataUrl: string; mime: string; bytes: number; source: string } | null;
}
