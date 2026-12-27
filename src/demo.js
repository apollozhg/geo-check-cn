// 离线演示夹具：用同一网址分别挂载 fixtures/demo/before 与 after，
// 展示同一套规则下修复前后的分数变化。不访问网络。

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_ROOT = path.resolve(HERE, '..', 'fixtures', 'demo');

export const DEMO_URL = 'https://demo-shop.example/';

export function makeResponse(body, { status = 200, contentType = 'text/html; charset=utf-8', url = '' } = {}) {
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ''), 'utf8');
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: {
      get(name) {
        const key = String(name || '').toLowerCase();
        if (key === 'content-type') return contentType;
        if (key === 'content-length') return String(buffer.byteLength);
        return '';
      },
    },
    arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    text: async () => buffer.toString('utf8'),
  };
}

async function loadFixture(relative) {
  try {
    const buffer = await readFile(path.join(FIXTURE_ROOT, relative));
    return { found: true, buffer };
  } catch {
    return { found: false, buffer: Buffer.from('') };
  }
}

/**
 * 返回一个可用于 auditUrl 的离线 fetcher。
 * @param {'before'|'after'} variant
 */
export function createDemoFetcher(variant = 'before') {
  const root = variant === 'after' ? 'after' : 'before';

  return async function demoFetch(input) {
    const url = new URL(input);
    const p = url.pathname;
    const resourceName = (() => {
      if (p === '/' || p === '/index.html') return `${root}/index.html`;
      if (p === '/robots.txt') return `${root}/robots.txt`;
      if (p === '/llms.txt') return `${root}/llms.txt`;
      if (p === '/sitemap.xml') return `${root}/sitemap.xml`;
      if (p === '/pricing') return `${root}/pricing.html`;
      if (p === '/faq') return `${root}/faq.html`;
      return '';
    })();

    if (!resourceName) {
      return makeResponse('Not Found', { status: 404, contentType: 'text/plain', url: url.toString() });
    }
    const file = await loadFixture(resourceName);
    if (!file.found) {
      return makeResponse('Not Found', { status: 404, contentType: 'text/plain', url: url.toString() });
    }
    const isText = /\.(txt|xml)$/.test(resourceName);
    return makeResponse(file.buffer, {
      contentType: isText ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8',
      url: url.toString(),
    });
  };
}
