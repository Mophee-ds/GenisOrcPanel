/** 所有输入在 HTTP 边界用 zod 校验，绝不信任客户端数据 */
import { z } from 'zod';

const password = z
  .string()
  .min(8, '密码至少 8 位')
  .max(128, '密码最多 128 位')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), '密码需同时包含字母和数字');

const email = z.string().trim().toLowerCase().email('邮箱格式不正确').max(120);

const name = z.string().trim().min(1, '名称不能为空').max(40, '名称最多 40 个字符');

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, '颜色需为 #RRGGBB 格式');

const httpUrl = z
  .string()
  .trim()
  .min(1, '地址不能为空')
  .max(2048, '地址过长')
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }, '地址需为 http:// 或 https:// 开头的合法 URL');

export const setupSchema = z.object({
  email,
  name: name.default('管理员'),
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, '请输入密码').max(128),
});

export const updateMeSchema = z.object({
  name: name.optional(),
  avatarColor: hexColor.optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码').max(128),
  newPassword: password,
});

export const groupCreateSchema = z.object({
  name,
  icon: z.string().trim().max(40).default('folder'),
  color: hexColor.default('#0a84ff'),
});

export const groupUpdateSchema = groupCreateSchema.partial();

export const appCreateSchema = z.object({
  name,
  groupId: z.number().int().positive().nullable().optional().default(null),
  description: z.string().trim().max(200, '描述最多 200 个字符').default(''),
  url: httpUrl,
  lanUrl: z.union([z.literal(''), httpUrl]).default(''),
  openMode: z.enum(['new', 'self', 'iframe']).default('iframe'),
  iconType: z.enum(['emoji', 'url', 'letter']).default('letter'),
  // 图片图标可为 http(s) 地址或 data:image/...;base64（网站 Logo 抓取结果，典型 1~40KB；上限约 300KB）
  icon: z.string().trim().max(400000, '图标数据过大').default(''),
  color: hexColor.default('#0a84ff'),
  showOnDesktop: z.boolean().default(true),
  pinToDock: z.boolean().default(false),
  monitor: z.boolean().default(true),
});

export const appUpdateSchema = appCreateSchema.partial();

export const reorderSchema = z.object({
  ids: z.array(z.number().int().positive()).max(500),
});

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'auto',
  wallpaper: 'builtin:sequoia',
  networkMode: 'auto',
  dockSize: 56,
  dockAutoHide: false,
  desktopIcons: true,
  showWidgets: true,
  showClockWidget: true,
  showSystemWidget: true,
  showLocalWidget: true,
  autoFullscreen: false,
  weatherCity: '',
  accent: '#0a84ff',
  glass: 0.6,
  reduceMotion: false,
  customCss: '',
});

export const settingsPatchSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'auto']),
    wallpaper: z.string().trim().min(1).max(300),
    networkMode: z.enum(['auto', 'lan', 'wan']),
    dockSize: z.number().int().min(44).max(80),
    dockAutoHide: z.boolean(),
    desktopIcons: z.boolean(),
    showWidgets: z.boolean(),
    showClockWidget: z.boolean(),
    showSystemWidget: z.boolean(),
    showLocalWidget: z.boolean(),
    autoFullscreen: z.boolean(),
    weatherCity: z.string().trim().max(40, '天气城市最多 40 个字符'),
    accent: hexColor,
    glass: z.number().min(0.35).max(0.95),
    reduceMotion: z.boolean(),
    customCss: z.string().max(20000),
  })
  .partial()
  .strict();

export const wallpaperCreateSchema = z.object({
  name: z.string().trim().min(1).max(60).default('我的壁纸'),
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,/, '仅支持 PNG / JPEG / WebP / GIF 图片')
    .max(12 * 1024 * 1024, '图片过大（上限约 8MB）'),
});

export const userCreateSchema = z.object({
  email,
  name,
  password,
  role: z.enum(['admin', 'member']).default('member'),
});

export const iconProxyQuerySchema = z.object({
  url: httpUrl,
});

/** 嵌入可行性探测：origin 为父页面 origin，用于判定 SAMEORIGIN / 'self' */
export const embedCheckSchema = z.object({
  url: httpUrl,
  origin: z.string().trim().max(200).optional().default(''),
});

export const weatherQuerySchema = z
  .object({
    city: z.string().trim().max(40, '天气城市最多 40 个字符').optional().default(''),
    tz: z.string().trim().max(64).optional().default(''),
    lat: z.coerce.number().min(-90, '纬度超出范围').max(90, '纬度超出范围').optional(),
    lon: z.coerce.number().min(-180, '经度超出范围').max(180, '经度超出范围').optional(),
    name: z.string().trim().max(40).optional().default(''),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), { message: 'lat 与 lon 需同时提供', path: ['lat'] });

/** 将 zod 错误转为字段级错误数组 */
export function formatZodIssues(error) {
  return error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}
