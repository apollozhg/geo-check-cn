import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, checkBot } from '../src/robots.js';

test('robots：专属分组阻止 Bytespider，其余走通配规则', () => {
  const data = parseRobots(`
User-agent: Bytespider
Disallow: /

User-agent: *
Allow: /
`);
  assert.equal(checkBot(data, '/', ['Bytespider']).allowed, false);
  assert.equal(checkBot(data, '/', ['YuanbaoBot']).allowed, true);
  assert.equal(checkBot(data, '/', ['YuanbaoBot']).matchedBy, 'wildcard');
});

test('robots：多个 User-agent 共享一组规则，最长匹配优先且 Allow 胜出', () => {
  const data = parseRobots(`
User-agent: YuanbaoBot
User-agent: KimiBot
Disallow: /private
Allow: /private/public

User-agent: *
Disallow: /admin
Allow: /
`);
  assert.equal(checkBot(data, '/private/x', ['YuanbaoBot']).allowed, false);
  assert.equal(checkBot(data, '/private/public/page', ['KimiBot']).allowed, true);
  assert.equal(checkBot(data, '/about', ['KimiBot']).allowed, true);
  assert.equal(checkBot(data, '/admin/login', ['DeepSeekBot']).allowed, false);
});

test('robots：支持 * 通配符和 $ 结尾锚点', () => {
  const data = parseRobots(`
User-agent: *
Disallow: /*.pdf$
Disallow: /search*
`);
  assert.equal(checkBot(data, '/docs/report.pdf', ['DeepSeekBot']).allowed, false);
  assert.equal(checkBot(data, '/docs/report.pdf?download=1', ['DeepSeekBot']).allowed, true);
  assert.equal(checkBot(data, '/search?q=abc', ['DeepSeekBot']).allowed, false);
  assert.equal(checkBot(data, '/about', ['DeepSeekBot']).allowed, true);
});

test('robots：空 Disallow 表示不限制，空 robots 默认放行', () => {
  const emptyDisallow = parseRobots('User-agent: *\nDisallow:\n');
  assert.equal(checkBot(emptyDisallow, '/anything', ['Bytespider']).allowed, true);

  const empty = parseRobots('');
  const result = checkBot(empty, '/', ['Bytespider']);
  assert.equal(result.allowed, true);
  assert.equal(result.matchedBy, 'none');
});

test('robots：解析 Sitemap 并忽略注释与 BOM', () => {
  const data = parseRobots('\uFEFF# comment\nUser-agent: * # all\nDisallow: /tmp # temp\nSitemap: https://example.com/sitemap.xml\nSitemap: https://example.com/news.xml\n');
  assert.deepEqual(data.sitemaps, [
    'https://example.com/sitemap.xml',
    'https://example.com/news.xml',
  ]);
  assert.equal(checkBot(data, '/tmp/a', ['Bytespider']).allowed, false);
});
