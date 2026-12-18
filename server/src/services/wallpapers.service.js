/** 壁纸服务：Base64 图片落盘、大小与类型校验、删除清理 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { badRequest, notFound, payloadTooLarge } from '../lib/errors.js';

const EXT_BY_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_BYTES = 8 * 1024 * 1024;

function sniffImage(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  return null;
}

export function createWallpapersService({ repos, config }) {
  const { wallpapers } = repos;
  const dir = config.wallpapersDir;

  return {
    list(userId) {
      return wallpapers.listByUser(userId);
    },

    create(userId, { name, dataUrl }) {
      const idx = dataUrl.indexOf(',');
      const meta = dataUrl.slice(0, idx);
      const b64 = dataUrl.slice(idx + 1);
      if (!/^data:image\/(png|jpeg|webp|gif);base64$/.test(meta)) throw badRequest('仅支持 PNG / JPEG / WebP / GIF 图片');
      const buf = Buffer.from(b64, 'base64');
      if (buf.length === 0) throw badRequest('图片内容为空');
      if (buf.length > MAX_BYTES) throw payloadTooLarge('图片过大（上限 8MB）');
      const mime = sniffImage(buf);
      if (!mime) throw badRequest('文件内容不是受支持的图片格式');
      const file = `${crypto.randomUUID()}.${EXT_BY_MIME[mime]}`;
      const token = crypto.randomBytes(16).toString('hex');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, file), buf);
      const row = wallpapers.create(userId, { name, mime, file, token });
      return { id: row.id, name: row.name, mime: row.mime, token: row.token, createdAt: row.created_at };
    },

    remove(userId, id) {
      const row = wallpapers.remove(id, userId);
      if (!row) throw notFound('壁纸不存在');
      try {
        fs.unlinkSync(path.join(dir, row.file));
      } catch {
        /* 文件已不存在时忽略 */
      }
    },

    /** 公开读取：凭不可枚举的随机 token 访问（<img>/CSS 背景可直接引用） */
    resolveFile(token) {
      if (!/^[a-f0-9]{32}$/.test(token)) throw notFound('壁纸不存在');
      const row = wallpapers.findByToken(token);
      if (!row) throw notFound('壁纸不存在');
      const filePath = path.join(dir, row.file);
      if (!fs.existsSync(filePath)) throw notFound('壁纸文件不存在');
      return { filePath, mime: row.mime };
    },
  };
}
