import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { auditUrl } from '../src/audit.js';
import { createDemoFetcher, DEMO_URL } from '../src/demo.js';
import { buildFixFiles, buildRobotsSnippet, buildLlmsTxt } from '../src/fixes.js';
import { writeFixBundle } from '../src/fixWriter.js';

test('fixes：为被拦截的爬虫生成放行片段与 sitemap 行', async () => {
  const result = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
  const robots = buildRobotsSnippet(result);
  assert.match(robots, /User-agent: Bytespider\nAllow: \//);
  assert.match(robots, /User-agent: KimiBot\nAllow: \//);
  assert.match(robots, /Sitemap: https:\/\/demo-shop\.example\/sitemap\.xml/);
  // 已经放行的元宝不应出现在“需要修复”的放行片段里
  assert.ok(!robots.includes('User-agent: YuanbaoBot'));

  const llms = buildLlmsTxt(result);
  assert.match(llms, /^# 优品优选/m);
  assert.match(llms, /## 核心页面/);
  assert.match(llms, /## 关键事实/);

  const { files } = buildFixFiles(result);
  const names = files.map((f) => f.name);
  assert.deepEqual(names, ['robots-snippet.txt', 'llms.txt', 'jsonld-organization.json', 'jsonld-faq.json']);
  const org = JSON.parse(files.find((f) => f.name === 'jsonld-organization.json').content);
  assert.equal(org['@type'], 'Organization');
  assert.equal(org.url, 'https://demo-shop.example');
  const faq = JSON.parse(files.find((f) => f.name === 'jsonld-faq.json').content);
  assert.equal(faq['@type'], 'FAQPage');
  assert.ok(faq.mainEntity.length >= 1);
});

test('fixes：满分站点也能生成 sitemap 之外的最小修复包', async () => {
  const result = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('after') });
  const { files } = buildFixFiles(result);
  assert.equal(files.length, 4);
  const robots = buildRobotsSnippet(result);
  assert.ok(!robots.includes('Sitemap:'), 'sitemap 已可用时不再提示补 Sitemap');
});

test('fixes：writeFixBundle 写入文件且不覆盖已有目录', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'geo-check-test-'));
  try {
    const result = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
    const target = path.join(tmp, 'geo-check-fix');
    const first = await writeFixBundle(result, { dir: target });
    assert.equal(first.dir, target);
    const entries = await readdir(first.dir);
    assert.deepEqual(entries.sort(), [
      'README-FIX.md',
      'jsonld-faq.json',
      'jsonld-organization.json',
      'llms.txt',
      'robots-snippet.txt',
    ]);
    const readme = await readFile(path.join(first.dir, 'README-FIX.md'), 'utf8');
    assert.match(readme, /优先修复清单/);

    const second = await writeFixBundle(result, { dir: target });
    assert.notEqual(second.dir, target);
    assert.ok(second.dir.startsWith(target + '-'));

    const third = await writeFixBundle(result, { dir: target, force: true });
    assert.equal(third.dir, target);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
