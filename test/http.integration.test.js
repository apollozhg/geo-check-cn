import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { auditUrl } from '../src/audit.js';

// 真实 HTTP 抓取集成测试：起本机静态服务，用默认 fetch（不注入 fetcher）跑完整体检。
// 本机若装有网银/管家类安全控件拦截 loopback（127.0.0.1 不通），自动跳过；
// 在 GitHub Actions 的干净 Linux runner 上 loopback 正常，由 CI 持续覆盖 HTTP 层。

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AFTER_ROOT = path.resolve(HERE, '..', 'fixtures', 'demo', 'after');

const ROUTE_MAP = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/robots.txt': 'robots.txt',
  '/llms.txt': 'llms.txt',
  '/sitemap.xml': 'sitemap.xml',
};

function contentTypeFor(name) {
  if (/\.txt$/.test(name)) return 'text/plain; charset=utf-8';
  if (/\.xml$/.test(name)) return 'application/xml; charset=utf-8';
  return 'text/html; charset=utf-8';
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const name = ROUTE_MAP[req.url ? new URL(req.url, 'http://x').pathname : '/'];
      if (!name) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      try {
        const raw = await readFile(path.join(AFTER_ROOT, name));
        const port = server.address().port;
        const base = `http://127.0.0.1:${port}`;
        // 夹具里的域名改写为本地 origin，使 canonical/sitemap/JSON-LD 与被体检页面同域，
        // 同时避免真实抓取时去外网访问 demo-shop.example。
        const text = raw.toString('utf8').replaceAll('https://demo-shop.example', base);
        res.writeHead(200, { 'content-type': contentTypeFor(name) });
        res.end(Buffer.from(text, 'utf8'));
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('HTTP 集成：真实本地服务抓取 after 夹具得满分（loopback 不可用时跳过）', async (t) => {
  const server = await startServer();
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  try {
    let reachable = false;
    try {
      await fetch(url, { signal: AbortSignal.timeout(3000) });
      reachable = true;
    } catch {
      reachable = false;
    }
    if (!reachable) {
      t.skip('loopback unavailable in this environment; covered on CI runner');
      return;
    }

    const result = await auditUrl(url, { timeoutMs: 8000 });

    assert.equal(result.total, 100);
    assert.equal(result.grade, 'S');
    assert.deepEqual(result.summary.blockedEngines, []);
    assert.equal(result.signals.llms.ok, true);
    assert.equal(result.signals.sitemap.ok, true);
    assert.equal(result.http.status, 200);
  } finally {
    server.close();
  }
});
