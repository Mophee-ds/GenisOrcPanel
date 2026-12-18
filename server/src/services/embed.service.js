/**
 * 嵌入可行性探测：只读响应头，跟随重定向，判定 X-Frame-Options / CSP frame-ancestors。
 *
 * 目的：站点主动禁止被 iframe 嵌入时（路由器 / NAS / 下载器后台很常见），
 * 前端可提前降级为「新标签页打开」，避免出现白屏 + 碎图标却无任何提示。
 *
 * 安全约束：仅 http(s)、跟随重定向 ≤4、单次 4.5s 超时、不消费响应体、
 * 需鉴权且限流；探测失败/超时一律「保守允许」（不误降级正常站点）。
 */
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 4500;
const HTML_PREFIX_BYTES = 64 * 1024;
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 300;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

function originOf(u) {
  try {
    return new URL(u).origin;
  } catch {
    return '';
  }
}

/** 只读 HTML 前缀（≤64KB），用于识别 <meta http-equiv="refresh"> 式跳转（LuCI 等后台常见） */
async function readHtmlPrefix(res) {
  const reader = res.body?.getReader?.();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let out = '';
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      out += decoder.decode(value, { stream: true });
      if (total >= HTML_PREFIX_BYTES) break;
    }
    out += decoder.decode();
  } catch {
    /* 读失败按无跳转处理 */
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* ignore */
    }
  }
  return out;
}

/** 从 meta refresh 中解析跳转地址 */
function metaRefreshTarget(html, baseUrl) {
  const tag = html.match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/i);
  if (!tag) return null;
  const content = tag[0].match(/content\s*=\s*["']([^"']*)["']/i)?.[1] ?? tag[0].match(/content\s*=\s*([^\s>]+)/i)?.[1] ?? '';
  const target = content.match(/(?:^|;)\s*url\s*=\s*([^;\s"']+)/i)?.[1];
  if (!target) return null;
  try {
    const u = new URL(target, baseUrl).href;
    return /^https?:/i.test(u) ? u : null;
  } catch {
    return null;
  }
}

/** 依据响应头判定是否允许父页面 origin 嵌入 finalUrl */
export function decideEmbeddable(xfo, frameAncestors, finalUrl, origin) {
  const sameOrigin = !!origin && originOf(finalUrl) === origin;
  if (/deny/i.test(xfo)) return { allowed: false, reason: 'X-Frame-Options: DENY' };
  if (/sameorigin/i.test(xfo)) {
    return sameOrigin ? { allowed: true, reason: '' } : { allowed: false, reason: 'X-Frame-Options: SAMEORIGIN' };
  }
  if (frameAncestors) {
    const tokens = frameAncestors.trim().split(/\s+/).filter(Boolean);
    const allows = tokens.some((t) => {
      if (t === '*') return true;
      if (t === "'self'") return sameOrigin;
      return t.replace(/^['"]|['"]$/g, '') === origin;
    });
    if (!allows) return { allowed: false, reason: `CSP frame-ancestors: ${frameAncestors.slice(0, 80)}` };
  }
  return { allowed: true, reason: '' };
}

export function createEmbedService({ fetchImpl = fetch } = {}) {
  const cache = new Map();

  function fromCache(key) {
    const hit = cache.get(key);
    if (!hit) return null;
    if (hit.at + CACHE_TTL_MS < Date.now()) {
      cache.delete(key);
      return null;
    }
    return { ...hit.value, cached: true };
  }

  function putCache(key, value) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { value, at: Date.now() });
  }

  async function check(url, origin = '') {
    const key = `${url}|${origin}`;
    const hit = fromCache(key);
    if (hit) return hit;

    let current = url;
    let status = 0;
    let xFrameOptions = '';
    let frameAncestors = '';
    try {
      for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
        const res = await fetchImpl(current, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { accept: '*/*', 'user-agent': 'GenisOrcPanel-EmbedCheck/1.0' },
        });
        status = res.status;
        xFrameOptions = res.headers.get('x-frame-options') || '';
        const csp = res.headers.get('content-security-policy') || '';
        frameAncestors = (csp.match(/frame-ancestors\s+([^;]*)/i)?.[1] || '').trim();
        let next = null;
        let bodyHandled = false;
        if (REDIRECT_CODES.has(status)) {
          const loc = res.headers.get('location');
          if (loc) {
            try {
              next = new URL(loc, current).href;
            } catch {
              next = null;
            }
          }
        } else if (/text\/html/i.test(res.headers.get('content-type') || '')) {
          // 入口页用 meta refresh 跳转（ImmortalWrt / LuCI 等），需跟到真正带防嵌头的页面
          const html = await readHtmlPrefix(res);
          bodyHandled = true;
          next = metaRefreshTarget(html, current);
        }
        if (!next && !bodyHandled) {
          // 只读头，取消响应体（必须 await，否则流仍被占用 / 产生未处理的拒绝）
          try {
            await res.body?.cancel?.();
          } catch {
            /* ignore */
          }
        }
        if (next && /^https?:/i.test(next)) {
          current = next;
          continue;
        }
        break;
      }
    } catch {
      // 超时 / 网络错误 / 证书问题：保守允许，交给 iframe 与页面提示兜底
      return { url, origin, finalUrl: current, status, allowed: true, reason: '', checked: false, cached: false };
    }

    const verdict = decideEmbeddable(xFrameOptions, frameAncestors, current, origin);
    const value = {
      url,
      origin,
      finalUrl: current,
      status,
      xFrameOptions,
      frameAncestors,
      allowed: verdict.allowed,
      reason: verdict.reason,
      checked: true,
      cached: false,
    };
    putCache(key, value);
    return value;
  }

  return { check, clearCache: () => cache.clear() };
}
