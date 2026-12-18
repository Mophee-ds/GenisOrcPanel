/** 站点图标抓取：从目标站点 /favicon.ico 拉取（限制大小、超时、仅 http/https） */
import { badRequest } from '../lib/errors.js';

const MAX_BYTES = 300 * 1024;

function sniff(buf) {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.length >= 4 && (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00)) return 'image/x-icon';
  if (buf.length >= 4 && buf.toString('ascii', 0, 4).toLowerCase() === '<svg') return 'image/svg+xml';
  return null;
}

export async function fetchFavicon(url) {
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    throw badRequest('网址格式不正确');
  }
  let current = `${origin}/favicon.ico`;
  for (let hop = 0; hop < 4; hop++) {
    let res;
    try {
      res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(4500), headers: { 'user-agent': 'Mozilla/5.0 GenisOrcPanel-IconFetcher' } });
    } catch {
      throw badRequest('无法连接到目标站点');
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const next = new URL(loc, current);
      if (next.protocol !== 'http:' && next.protocol !== 'https:') break;
      current = next.toString();
      continue;
    }
    if (!res.ok) throw badRequest(`目标站点未提供图标（HTTP ${res.status}）`);
    const reader = res.body?.getReader();
    if (!reader) throw badRequest('目标站点未提供图标');
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        throw badRequest('图标文件过大（上限 300KB）');
      }
      chunks.push(Buffer.from(value));
    }
    const buf = Buffer.concat(chunks);
    const mime = sniff(buf);
    if (!mime) throw badRequest('目标返回的内容不是图片');
    return { buffer: buf, mime };
  }
  throw badRequest('无法获取站点图标');
}
