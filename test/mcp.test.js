import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../src/mcp.js';
import { auditUrl } from '../src/audit.js';
import { createDemoFetcher, DEMO_URL } from '../src/demo.js';

const demoAudit = (url, opts) => auditUrl(url, { ...opts, fetcher: createDemoFetcher('before') });

test('mcp：initialize 与 ping', async () => {
  const init = await handleMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18' },
  });
  assert.equal(init.id, 1);
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'geo-check-cn');
  assert.ok(init.result.capabilities.tools);

  const ping = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.deepEqual(ping.result, {});

  // 通知消息不返回
  const note = await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(note, null);
});

test('mcp：tools/list 暴露 geo_check 与 geo_fix', async () => {
  const res = await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  const names = res.result.tools.map((t) => t.name);
  assert.deepEqual(names, ['geo_check', 'geo_fix']);
  const check = res.result.tools.find((t) => t.name === 'geo_check');
  assert.ok(check.inputSchema.required.includes('url'));
});

test('mcp：tools/call geo_check 返回报告', async () => {
  const res = await handleMessage({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'geo_check', arguments: { url: DEMO_URL, format: 'json' } },
  }, demoAudit);
  assert.equal(res.result.isError, false);
  const payload = JSON.parse(res.result.content[0].text);
  assert.equal(payload.tool, 'geo-check-cn');
  assert.ok(payload.total < 45);
  assert.deepEqual(payload.summary.blockedEngines, ['Doubao', 'Kimi']);
});

test('mcp：tools/call geo_fix 返回修复包文本', async () => {
  const res = await handleMessage({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'geo_fix', arguments: { url: DEMO_URL } },
  }, demoAudit);
  assert.equal(res.result.isError, false);
  const text = res.result.content[0].text;
  assert.match(text, /robots-snippet\.txt/);
  assert.match(text, /User-agent: Bytespider/);
  assert.match(text, /llms\.txt/);
  assert.match(text, /jsonld-faq\.json/);
});

test('mcp：缺少 url 或未知工具返回 isError', async () => {
  const missing = await handleMessage({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: { name: 'geo_check', arguments: {} },
  });
  assert.equal(missing.result.isError, true);

  const unknown = await handleMessage({
    jsonrpc: '2.0',
    id: 7,
    method: 'tools/call',
    params: { name: 'nope', arguments: {} },
  });
  assert.equal(unknown.result.isError, true);

  const badMethod = await handleMessage({ jsonrpc: '2.0', id: 8, method: 'unknown/method' });
  assert.equal(badMethod.error.code, -32601);
});

test('mcp：抓取异常变成 isError 结果而不是崩溃', async () => {
  const failingAudit = async () => {
    throw new Error('network down');
  };
  const res = await handleMessage({
    jsonrpc: '2.0',
    id: 9,
    method: 'tools/call',
    params: { name: 'geo_check', arguments: { url: 'https://example.com/' } },
  }, failingAudit);
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /Audit failed/);
});
