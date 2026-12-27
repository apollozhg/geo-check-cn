import test from 'node:test';
import assert from 'node:assert/strict';
import { auditUrl } from '../src/audit.js';
import { createDemoFetcher, DEMO_URL } from '../src/demo.js';
import { renderMarkdown, renderJson, renderComparison } from '../src/report.js';

test('audit：修复前夹具得分偏低，豆包与 Kimi 被拦截', async () => {
  const result = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });

  assert.ok(result.total < 45, `expected low score, got ${result.total}`);
  assert.equal(result.grade, 'D');
  assert.deepEqual(result.summary.blockedEngines, ['豆包', 'Kimi']);
  assert.equal(result.bots.find((b) => b.engine === '豆包').allowed, false);
  assert.equal(result.bots.find((b) => b.engine === 'Kimi').allowed, false);
  assert.equal(result.bots.find((b) => b.engine === '腾讯元宝').allowed, true);
  assert.equal(result.signals.llms.ok, false);
  assert.equal(result.signals.sitemap.ok, false);
  assert.equal(result.fixes.length > 0, true);
  assert.equal(result.topFixes.length, 3);
  assert.equal(result.fixes[0].rank, 1);
  // 维度满分固定为 40/35/25
  assert.deepEqual(result.dimensions.map((d) => d.max), [40, 35, 25]);
  assert.equal(result.total, result.dimensions.reduce((sum, d) => sum + d.score, 0));
});

test('audit：修复后夹具满分，三维度全部通过', async () => {
  const result = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('after') });

  assert.equal(result.total, 100);
  assert.equal(result.grade, 'S');
  assert.deepEqual(result.summary.blockedEngines, []);
  assert.equal(result.signals.llms.ok, true);
  assert.equal(result.signals.sitemap.ok, true);
  assert.deepEqual(result.dimensions.map((d) => d.score), [40, 35, 25]);
  assert.equal(result.fixes.length, 0);
  assert.equal(result.topFixes.length, 0);
});

test('audit：报告与 JSON 输出结构稳定', async () => {
  const before = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
  const after = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('after') });

  const md = renderMarkdown(before);
  assert.match(md, /# 中文 AI 可见性体检报告/);
  assert.match(md, /## 总分：\d+ \/ 100/);
  assert.match(md, /Bytespider/);
  assert.match(md, /优先修复清单/);
  assert.match(md, /https:\/\/lesiai\.cn/);

  const noFooter = renderMarkdown(before, { footer: false });
  assert.ok(!noFooter.includes('https://lesiai.cn'));

  const json = JSON.parse(renderJson(before));
  assert.equal(json.tool, 'geo-check-cn');
  assert.equal(json.total, before.total);
  assert.ok(Array.isArray(json.checks));

  const comparison = renderComparison(before, after);
  assert.match(comparison, /修复前/);
  assert.match(comparison, /100\/100/);
});

test('audit：英文报告与 JSON 保持字段名不变', async () => {
  const before = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
  const en = renderMarkdown(before, { lang: 'en' });
  assert.match(en, /# Chinese AI Visibility Audit Report/);
  assert.match(en, /## Score: 27 \/ 100 · Grade D \(Critical\)/);
  assert.match(en, /Doubao crawler \(Bytespider\) is allowed/);
  assert.match(en, /## Priority fixes/);
  assert.match(en, /https:\/\/lesiai\.cn/);
  assert.ok(!/体检网址|优先修复清单/.test(en));

  const comparisonEn = renderComparison(before, await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') }), { lang: 'en' });
  assert.match(comparisonEn, /before vs after/);
  assert.match(comparisonEn, /\| Total \| 27\/100/);
});

test('audit：访问失败时抛出 AuditError', async () => {
  const notFound = async () => ({
    ok: false,
    status: 404,
    url: 'https://missing.example/',
    headers: { get: () => '' },
    arrayBuffer: async () => new ArrayBuffer(0),
  });
  await assert.rejects(
    () => auditUrl('https://missing.example/', { fetcher: notFound }),
    /无法访问/,
  );
});

test('audit：非法网址被拒绝', async () => {
  await assert.rejects(() => auditUrl('ftp://example.com'), /只支持/);
});
