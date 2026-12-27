// MCP stdio 服务：让 Claude Code / Cursor 等 Agent 直接调用中文 AI 可见性体检。
// 协议：换行分隔的 JSON-RPC 2.0，stdout 只输出协议消息，日志走 stderr。

import readline from 'node:readline';
import { VERSION } from './constants.js';
import { auditUrl } from './audit.js';
import { renderMarkdown } from './report.js';
import { buildFixFiles, buildFixReadme } from './fixes.js';

const TOOLS = [
  {
    name: 'geo_check',
    description:
      '对单个公开网址做中文 AI 可见性体检（豆包 Bytespider、腾讯元宝 YuanbaoBot、Kimi KimiBot、DeepSeek DeepSeekBot）。'
      + '检查：robots.txt 抓取准入、正文/标题/FAQ/表格的可提取性、llms.txt 与 JSON-LD/canonical/更新时间等引用信号，'
      + '输出百分制评分、证据和按影响排序的修复清单。免费、无需 API Key、不登录、不修改任何网站。',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '要体检的网址，例如 https://example.com' },
        format: {
          type: 'string',
          enum: ['markdown', 'json'],
          description: '输出格式，默认 markdown',
        },
        fix: {
          type: 'boolean',
          description: '为 true 时在结果后附带 robots.txt 片段、llms.txt 脚手架和 JSON-LD 模板',
        },
        timeoutMs: { type: 'number', description: '抓取超时毫秒数，默认 15000' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
  {
    name: 'geo_fix',
    description:
      '基于网址当前状态生成中文 AI 可见性修复包文本：robots.txt 放行片段、llms.txt 脚手架、'
      + 'Organization 与 FAQPage JSON-LD 模板。只返回文本，不写磁盘。',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '要生成修复材料的网址' },
        timeoutMs: { type: 'number', description: '抓取超时毫秒数，默认 15000' },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
];

function textResult(text, isError = false) {
  return {
    content: [{ type: 'text', text }],
    isError,
  };
}

function fixBundleText(result) {
  const { files } = buildFixFiles(result);
  const parts = [buildFixReadme(result, [])];
  for (const file of files) {
    parts.push(`\n## 文件：${file.name}\n`);
    parts.push(`说明：${file.description}\n`);
    parts.push('```\n' + file.content.trimEnd() + '\n```\n');
  }
  return parts.join('\n');
}

async function callTool(name, args = {}, audit = auditUrl) {
  const url = args.url;
  if (!url || typeof url !== 'string') {
    return textResult('缺少必填参数 url，例如 {"url": "https://example.com"}', true);
  }
  const timeoutMs = Number(args.timeoutMs) > 0 ? Number(args.timeoutMs) : undefined;

  if (name === 'geo_check') {
    const result = await audit(url, { timeoutMs });
    let text;
    if (args.format === 'json') {
      text = JSON.stringify(args.fix ? { ...result, fixText: fixBundleText(result) } : result, null, 2);
    } else {
      text = renderMarkdown(result);
      if (args.fix) {
        text += '\n' + fixBundleText(result);
      }
    }
    return textResult(text);
  }

  if (name === 'geo_fix') {
    const result = await audit(url, { timeoutMs });
    return textResult(fixBundleText(result));
  }

  return textResult(`未知工具：${name}。可用工具：${TOOLS.map((t) => t.name).join('、')}`, true);
}

function makeResponse(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function makeError(id, code, message) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

export async function handleMessage(message, audit = auditUrl) {
  if (!message || typeof message !== 'object') {
    return makeError(null, -32700, 'Parse error');
  }
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (isNotification) {
    // notifications/initialized、notifications/cancelled 等无需响应
    return null;
  }

  try {
    if (method === 'initialize') {
      const protocolVersion = params?.protocolVersion || '2025-06-18';
      return makeResponse(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'geo-check-cn', version: VERSION },
        instructions:
          '中文 AI 可见性单页体检工具。调用 geo_check(url) 获取三维度评分和修复清单；'
          + '调用 geo_fix(url) 获取 robots.txt、llms.txt 和 JSON-LD 模板。'
          + '免费结果完整可用。',
      });
    }
    if (method === 'ping') {
      return makeResponse(id, {});
    }
    if (method === 'tools/list') {
      return makeResponse(id, { tools: TOOLS });
    }
    if (method === 'tools/call') {
      const name = params?.name;
      const args = params?.arguments || {};
      if (!TOOLS.some((t) => t.name === name)) {
        return makeResponse(id, textResult(`未知工具：${name}`, true));
      }
      const result = await callTool(name, args, audit);
      return makeResponse(id, result);
    }
    return makeError(id, -32601, `Method not found: ${method}`);
  } catch (err) {
    if (method === 'tools/call') {
      return makeResponse(id, textResult(`体检失败：${err?.message || String(err)}`, true));
    }
    return makeError(id, -32603, err?.message || 'Internal error');
  }
}

export function startMcpServer({ input = process.stdin, output = process.stdout, audit = auditUrl } = {}) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const send = (obj) => {
    if (!obj) return;
    output.write(JSON.stringify(obj) + '\n');
  };

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      send(makeError(null, -32700, 'Parse error'));
      return;
    }
    if (Array.isArray(message)) {
      const responses = [];
      for (const item of message) {
        const res = await handleMessage(item, audit);
        if (res) responses.push(res);
      }
      if (responses.length) output.write(JSON.stringify(responses) + '\n');
      return;
    }
    const response = await handleMessage(message, audit);
    send(response);
  });

  rl.on('close', () => {
    process.exitCode = 0;
  });

  // 保持进程存活直到 stdin 关闭
  return new Promise((resolve) => {
    rl.on('close', resolve);
  });
}
