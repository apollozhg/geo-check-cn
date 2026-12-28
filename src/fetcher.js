// 抓取层：只抓公开页面，不登录、不绕验证码、不执行 JS。
// 返回结构统一，便于离线夹具与线上请求共用同一套审计逻辑。

import { VERSION } from './constants.js';

export const USER_AGENT = `geo-check-cn/${VERSION} (+https://lesiai.cn)`;
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_BYTES = 3 * 1024 * 1024;

export function normalizeUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('请提供要体检的网址，例如：node bin/geo-check.js https://example.com');
  if (!/^https?:\/\//i.test(raw)) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
      throw new Error('只支持 http:// 或 https:// 网址');
    }
    raw = 'https://' + raw;
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`网址格式不正确：${input}`);
  }
  if (!/^https?:$/.test(url.protocol)) {
    throw new Error('只支持 http:// 或 https:// 网址');
  }
  url.hash = '';
  return url;
}

function decodeBody(buffer, contentType) {
  const head = new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 4096)));
  let charset = (String(contentType || '').match(/charset=["']?([\w-]+)/i) || [])[1]
    || (head.match(/<meta[^>]+charset=["']?\s*([\w-]+)/i) || [])[1]
    || 'utf-8';
  charset = charset.toLowerCase();
  if (charset === 'gb2312' || charset === 'gbk') charset = 'gb18030';
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

/**
 * 抓取一个 URL。
 * @param {string|URL} input
 * @param {{timeoutMs?: number, fetcher?: Function}} options
 */
export async function fetchResource(input, options = {}) {
  const url = input instanceof URL ? input : normalizeUrl(input);
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
  const started = Date.now();

  const init = {
    redirect: 'follow',
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/xhtml+xml,text/plain,application/json,application/xml,*/*;q=0.8',
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.6',
    },
  };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(timeoutMs);
  }

  try {
    const res = await (options.fetcher || fetch)(url.toString(), init);
    const contentLength = Number(res.headers?.get?.('content-length') || 0);
    if (contentLength && contentLength > MAX_BYTES) {
      return {
        ok: false,
        status: res.status,
        url: url.toString(),
        finalUrl: res.url || url.toString(),
        contentType: res.headers?.get?.('content-type') || '',
        text: '',
        headers: {},
        elapsedMs: Date.now() - started,
        error: `响应超过 ${Math.round(MAX_BYTES / 1024 / 1024)}MB，已跳过`,
      };
    }
    const buffer = await res.arrayBuffer();
    const sliced = buffer.byteLength > MAX_BYTES ? buffer.slice(0, MAX_BYTES) : buffer;
    const contentType = res.headers?.get?.('content-type') || '';
    const text = decodeBody(sliced, contentType);
    return {
      ok: Boolean(res.ok),
      status: res.status,
      url: url.toString(),
      finalUrl: res.url || url.toString(),
      contentType,
      text: text.slice(0, 2 * 1024 * 1024),
      headers: {
        'content-type': contentType,
        'last-modified': res.headers?.get?.('last-modified') || '',
        'x-robots-tag': res.headers?.get?.('x-robots-tag') || '',
      },
      elapsedMs: Date.now() - started,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    const isTimeout = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: 0,
      url: url.toString(),
      finalUrl: url.toString(),
      contentType: '',
      text: '',
      headers: {},
      elapsedMs: Date.now() - started,
      error: isTimeout ? `请求超时（${timeoutMs}ms）` : (err?.cause?.code || err?.message || '请求失败'),
    };
  }
}
