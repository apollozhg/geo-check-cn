import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { extractPage, decodeEntities, stripTags } from '../src/html.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readFixture = (rel) => readFile(path.join(ROOT, 'fixtures', 'demo', rel), 'utf8');

test('html：实体解码与去标签', () => {
  assert.equal(decodeEntities('A &amp; B &nbsp; &#x4e2d;&#25991;'), 'A & B   中文');
  assert.equal(stripTags('<div>你好 <b>世界</b><script>bad()</script></div>'), '你好 世界');
});

test('html：修复后的页面能提取到完整信号', async () => {
  const html = await readFixture('after/index.html');
  const page = extractPage(html, { url: 'https://demo-shop.example/' });

  assert.equal(page.title, '优品优选 - 居家办公好物商城 | 官方商城');
  assert.ok(page.description.length >= 20);
  assert.equal(page.canonical, 'https://demo-shop.example/');
  assert.equal(page.noindex, false);
  assert.equal(page.h1Count, 1);
  assert.deepEqual(page.headingLevels, [1, 2, 3]);
  assert.ok(page.faqQuestionCount >= 3);
  assert.equal(page.faqSchema, true);
  assert.ok(page.jsonLd.types.includes('Organization'));
  assert.ok(page.jsonLd.types.includes('FAQPage'));
  assert.equal(page.tables, 1);
  assert.ok(page.tableRows >= 3);
  assert.ok(page.priceMatches >= 1);
  assert.ok(page.specMatches >= 1);
  assert.equal(page.imgCount, 2);
  assert.equal(page.imgAltCount, 2);
  assert.equal(page.imgAltRatio, 1);
  assert.ok(page.textLength >= 800);
  assert.ok(page.selfContainedParagraphs.length >= 3);
  assert.ok(page.selfContainedRatio >= 0.5);
  assert.ok(page.updated);
  assert.ok(page.internalLinks.some((l) => l.url.endsWith('/pricing')));
  assert.ok(!page.llmsLink, '首页未直接链接 llms.txt 时由审计单独抓取根目录');
});

test('html：修复前的页面信号薄弱', async () => {
  const html = await readFixture('before/index.html');
  const page = extractPage(html, { url: 'https://demo-shop.example/' });

  assert.equal(page.jsonLd.types.length, 0);
  assert.equal(page.faqQuestionCount, 0);
  assert.equal(page.tables, 0);
  assert.equal(page.imgCount, 2);
  assert.equal(page.imgAltCount, 0);
  assert.equal(page.canonical, '');
  assert.ok(page.textLength < 400);
  assert.equal(page.selfContainedParagraphs.length, 0);
});

test('html：识别 noindex 与 X-Robots-Tag', () => {
  const html = '<html><head><meta name="robots" content="noindex,nofollow"><title>测试</title></head><body><h1>测试</h1></body></html>';
  const page1 = extractPage(html, { url: 'https://example.com/' });
  assert.equal(page1.noindex, true);
  const page2 = extractPage('<html><body>ok</body></html>', {
    url: 'https://example.com/',
    headers: { 'x-robots-tag': 'noarchive, noindex' },
  });
  assert.equal(page2.noindex, true);
});
