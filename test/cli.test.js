import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { VERSION } from '../src/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'geo-check.js');

function run(args) {
  return spawnSync(process.execPath, [BIN, ...args], { cwd: ROOT, encoding: 'utf8' });
}

test('cli：--version 与 --help', () => {
  const version = run(['--version']);
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), VERSION);

  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /geo-check <url>/);
  assert.match(help.stdout, /--fix/);
  assert.match(help.stdout, /--json/);
  assert.match(help.stdout, /mcp/);
  assert.match(help.stdout, /--lang/);

  const helpZh = run(['--help', '--lang', 'zh']);
  assert.equal(helpZh.status, 0);
  assert.match(helpZh.stdout, /中文 AI 可见性单页体检/);
});

test('cli：--demo 默认英文，--lang zh 输出中文，--json 保持机器可读', () => {
  const demo = run(['--demo']);
  assert.equal(demo.status, 0);
  assert.match(demo.stdout, /Before/);
  assert.match(demo.stdout, /\| Total \| \d+\/100/);
  assert.match(demo.stdout, /https:\/\/lesiai\.cn/);

  const demoZh = run(['--demo', '--lang', 'zh']);
  assert.equal(demoZh.status, 0);
  assert.match(demoZh.stdout, /修复前/);
  assert.match(demoZh.stdout, /\| 总分 \| \d+\/100/);

  const json = run(['--demo', '--json']);
  assert.equal(json.status, 0);
  const payload = JSON.parse(json.stdout);
  assert.ok(payload.before.total < payload.after.total);
  assert.equal(payload.after.total, 100);
  assert.deepEqual(payload.after.dimensions.map((d) => d.label), ['Crawl access', 'Extractability', 'Citation signals']);
});

test('cli：缺少网址或未知选项给出非零退出码', () => {
  const missing = run([]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Missing URL argument/);

  const missingZh = run(['--lang', 'zh']);
  assert.equal(missingZh.status, 1);
  assert.match(missingZh.stderr, /缺少网址参数/);

  const unknown = run(['--nope']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown option/);

  const invalid = run(['ftp://example.com']);
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /只支持/);
});

test('cli：mcp 模式可完成 initialize 握手', () => {
  const input = [
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }),
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
  ].join('\n') + '\n';
  const out = execFileSync(process.execPath, [BIN, 'mcp'], { cwd: ROOT, input, encoding: 'utf8' });
  const lines = out.trim().split(/\r?\n/).map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].result.serverInfo.name, 'geo-check-cn');
  assert.deepEqual(lines[1].result.tools.map((t) => t.name), ['geo_check', 'geo_fix']);
});
