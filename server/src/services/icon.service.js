/** 站点图标抓取：解析页面声明的图标（apple-touch-icon / icon / shortcut icon / data: 图标），失败时回退 /favicon.ico */
import { badRequest } from '../lib/errors.js';

const MAX_ICON_BYTES = 200 * 1024;
const MAX_PAGE_BYTES = 256 * 1024;
const PAGE_TIMEOUT_MS = 4500;
const ICON_TIMEOUT_MS = 4000;
const MAX_REDIRECTS = 4;
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 300;

const cache = new Map();

function sniff(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon';
  // SVG：去掉 BOM / 空白 / XML 声明后判断是否包含 <svg
  const head = buf.subarray(0, 1024).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  if (/^<svg[\s>]/i.test(head) || (/^<\?xml/i.test(head) && /<svg[\s>]/i.test(head))) return 'image/svg+xml';
  return null;
}

function decodeHtmlEntities(s) {
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/** 解析单个 <link> 标签属性 */
function parseAttrs(tag) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function sizeScore(sizes) {
  if (!sizes) return 0;
  const list = String(sizes)
    .toLowerCase()
    .split(/\s+/)
    .map((s) => {
      const m = /^(\d+)x(\d+)$/.exec(s);
      return m ? Math.min(Number(m[1]), Number(m[2])) : s === 'any' ? 512 : 0;
    });
  return Math.max(0, ...list);
}

/** 从 HTML 中提取候选图标（data: 图标直接解码，其余为绝对 URL） */
function extractCandidates(html, baseUrl) {
  const dataIcons = [];
  const urlIcons = [];
  const linkRe = /<link\b[^>]*>/gi;
  let m;
  let order = 0;
  while ((m = linkRe.exec(html))) {
    const attrs = parseAttrs(m[0]);
    const rel = (attrs.rel || '').toLowerCase();
    if (!/\bicon\b|apple-touch-icon|apple-touch-icon-precomposed|shortcut/.test(rel)) continue;
    if (/mask-icon/.test(rel)) continue; // 单色遮罩图标，不适合作为应用图标
    const href = (attrs.href || '').trim();
    if (!href) continue;
    if (/^data:image\//i.test(href)) {
      dataIcons.push({ href, score: 9999, order: order++ });
      continue;
    }
    try {
      const u = new URL(href, baseUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      let baseScore = sizeScore(attrs.sizes);
      if (/apple-touch-icon/.test(rel)) baseScore = Math.max(baseScore, 180);
      else if (/icon/.test(rel)) baseScore = Math.max(baseScore, baseScore || 32);
      urlIcons.push({ url: u.toString(), score: baseScore, order: order++ });
    } catch {
      /* 非法 href 忽略 */
    }
  }
  urlIcons.sort((a, b) => b.score - a.score || a.order - b.order);
  return { dataIcons, urlIcons };
}

/** 解码 data:image 图标 */
function decodeDataIcon(href) {
  const m = /^data:(image\/[a-z0-9.+-]+)(;base64)?,(.*)$/is.exec(href);
  if (!m) return null;
  const declaredMime = m[1].toLowerCase();
  let buf;
  try {
    buf = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]), 'utf8');
  } catch {
    return null;
  }
  if (!buf.length || buf.length > MAX_ICON_BYTES) return null;
  const mime = sniff(buf);
  if (!mime) return null;
  return { buffer: buf, mime: mime || declaredMime };
}

async function readLimited(body, maxBytes) {
  const reader = body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/** 拉取页面 HTML（失败不抛错，由调用方回退 favicon.ico） */
async function fetchPage(url) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; GenisOrcPanel-IconFetcher/1.0)',
        accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.6',
      },
    });
    const finalUrl = res.url || url;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !/html|xml/.test(ct)) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      return { html: '', finalUrl };
    }
    const buf = await readLimited(res.body, MAX_PAGE_BYTES);
    return { html: buf ? buf.toString('utf8') : '', finalUrl };
  } catch {
    return { html: '', finalUrl: url };
  }
}

/** 拉取单个候选图标（手动跟随重定向，校验 magic bytes） */
async function fetchIconUrl(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res;
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(ICON_TIMEOUT_MS),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; GenisOrcPanel-IconFetcher/1.0)', accept: 'image/*,*/*;q=0.8' },
      });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      if (!loc) return null;
      try {
        const next = new URL(loc, current);
        if (next.protocol !== 'http:' && next.protocol !== 'https:') return null;
        current = next.toString();
      } catch {
        return null;
      }
      continue;
    }
    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      return null;
    }
    let buf;
    try {
      buf = await readLimited(res.body, MAX_ICON_BYTES);
    } catch {
      buf = null;
    }
    if (!buf || !buf.length) return null;
    const mime = sniff(buf);
    if (!mime) return null; // 例如 SPA 回退返回的 HTML
    return { buffer: buf, mime, source: current };
  }
  return null;
}

/** 从 HTML 中提取站点名称与描述 */
function extractMeta(html) {
  const out = { name: '', description: '' };
  if (!html) return out;
  const metaRe = /<meta\b[^>]*>/gi;
  let m;
  while ((m = metaRe.exec(html))) {
    const a = parseAttrs(m[0]);
    const key = (a.property || a.name || '').toLowerCase();
    const content = (a.content || '').trim();
    if (!content) continue;
    if ((key === 'og:site_name' || key === 'application-name' || key === 'apple-mobile-web-app-title') && !out.name) {
      out.name = content;
    } else if ((key === 'description' || key === 'og:description') && !out.description) {
      out.description = content;
    }
  }
  if (!out.name) {
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (t) {
      let title = decodeHtmlEntities(t[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      // 「站点名 - 页面标题」类标题取较有辨识度的部分
      const parts = title.split(/\s[|\-–—·:]\s/).map((x) => x.trim()).filter(Boolean);
      if (parts.length > 1) {
        const short = parts.find((x) => x.length >= 2 && x.length <= 20);
        if (short) title = short;
      }
      out.name = title;
    }
  }
  out.name = out.name.replace(/\s+/g, ' ').trim().slice(0, 40);
  out.description = out.description.replace(/\s+/g, ' ').trim().slice(0, 200);
  return out;
}

/** 解析页面图标：data: 内联图标 → 声明的 URL（尺寸从大到小）→ /favicon.ico；失败返回 null */
async function resolveIcon(html, finalUrl, parsed) {
  const { dataIcons, urlIcons } = html ? extractCandidates(html, finalUrl) : { dataIcons: [], urlIcons: [] };

  for (const d of dataIcons) {
    const icon = decodeDataIcon(d.href);
    if (icon) return { ...icon, source: 'data' };
  }

  const seen = new Set();
  const candidates = [];
  for (const c of urlIcons) {
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    candidates.push(c.url);
    if (candidates.length >= 5) break;
  }
  let finalOrigin;
  try {
    finalOrigin = new URL(finalUrl).origin;
  } catch {
    finalOrigin = parsed.origin;
  }
  const fallback = `${finalOrigin}/favicon.ico`;
  if (!seen.has(fallback)) candidates.push(fallback);

  for (const c of candidates) {
    const icon = await fetchIconUrl(c);
    if (icon) return icon;
  }
  return null;
}

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
}

/**
 * 获取站点信息（页面名称 / 描述 / 图标）：
 * 1. 拉取页面 HTML（跟随重定向，≤4.5s / 256KB）；
 * 2. 解析 og:site_name / application-name / <title> 得到名称，meta description / og:description 得到描述；
 * 3. 解析 <link rel="icon|apple-touch-icon">（含 data: 内联图标），按尺寸排序依次尝试，最后回退 /favicon.ico；
 * 4. 图标拿不到不影响名称返回（icon 为 null）。结果按 URL 缓存 30 分钟。
 */
export async function fetchSiteMeta(pageUrl) {
  let parsed;
  try {
    parsed = new URL(pageUrl);
  } catch {
    throw badRequest('网址格式不正确');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw badRequest('仅支持 http / https 地址');

  const key = parsed.origin + parsed.pathname + parsed.search;
  const cached = cacheGet(key);
  if (cached) return cached;

  const { html, finalUrl } = await fetchPage(parsed.toString());
  const meta = extractMeta(html);
  let name = meta.name;
  if (!name) {
    // 页面没有标题时回退为域名（IPv4 / 纯 IP 主机名不填，避免把 IP 当作应用名称）
    try {
      const host = (new URL(finalUrl).hostname || '').replace(/^www\./i, '');
      const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
      name = !isIp && host.includes('.') ? host.slice(0, 40) : '';
    } catch {
      name = '';
    }
  }
  const icon = await resolveIcon(html, finalUrl, parsed);
  const value = { url: finalUrl, name, description: meta.description, icon };
  cacheSet(key, value);
  return value;
}

/** 获取站点图标（名称获取失败不影响）；失败抛 badRequest */
export async function fetchSiteIcon(pageUrl) {
  const meta = await fetchSiteMeta(pageUrl);
  if (!meta.icon) throw badRequest('未能获取该站点的图标');
  return meta.icon;
}

/** 兼容旧调用：返回 { buffer, mime } */
export async function fetchFavicon(url) {
  return fetchSiteIcon(url);
}

export function toDataUrl({ buffer, mime }) {
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

/** 仅供测试使用：清空缓存 */
export function _clearIconCache() {
  cache.clear();
}
