// 命令行入口逻辑：参数解析、体检、报告输出、修复包写入、演示与 MCP 启动。

import { auditUrl, AuditError } from './audit.js';
import { VERSION, RULESET_LABEL } from './constants.js';
import { createDemoFetcher, DEMO_URL } from './demo.js';
import { writeFixBundle } from './fixWriter.js';
import { startMcpServer } from './mcp.js';
import { renderComparison, renderJson, renderMarkdown } from './report.js';

const HELP = `geo-check-cn ${VERSION} · 中文 AI 可见性单页体检

用法：
  geo-check <url> [选项]          体检单个公开网址
  geo-check --demo               离线演示：修复前 vs 修复后
  geo-check mcp                  启动 MCP stdio 服务（供 Agent 调用）

选项：
  --json                 输出 JSON（默认 Markdown 报告）
  --fix                  生成修复文件（robots 片段 / llms.txt / JSON-LD 模板）
  --fix-dir <dir>        修复文件输出目录，默认 ./geo-check-fix
  --force                覆盖已有修复目录
  --timeout <ms>         抓取超时，默认 15000
  --no-footer            报告末尾不显示持续追踪提示
  -h, --help             显示帮助
  -v, --version          显示版本

示例：
  npx geo-check-cn https://example.com
  npx geo-check-cn example.com --fix
  npx geo-check-cn https://example.com --json > report.json

说明：
  - 只抓取公开页面，不登录、不绕验证码、不执行 JS。
  - 免费版结果完整可用，不锁任何结果，不需要 API Key。
  - ${RULESET_LABEL}（规则随 AI 爬虫变化更新）。
`;

function parseArgs(argv) {
  const opts = {
    json: false,
    fix: false,
    fixDir: null,
    force: false,
    timeoutMs: null,
    footer: true,
    demo: false,
    help: false,
    version: false,
    positionals: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--fix') opts.fix = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--demo') opts.demo = true;
    else if (arg === '--no-footer') opts.footer = false;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '-v' || arg === '--version') opts.version = true;
    else if (arg === '--fix-dir') {
      opts.fixDir = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--fix-dir=')) {
      opts.fixDir = arg.slice('--fix-dir='.length);
    } else if (arg === '--timeout') {
      opts.timeoutMs = Number(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--timeout=')) {
      opts.timeoutMs = Number(arg.slice('--timeout='.length));
    } else if (arg === '--') {
      opts.positionals.push(...argv.slice(i + 1));
      break;
    } else if (arg.startsWith('-') && arg !== '-') {
      throw new Error(`未知选项：${arg}（运行 geo-check --help 查看用法）`);
    } else {
      opts.positionals.push(arg);
    }
  }
  return opts;
}

async function runDemo(opts) {
  const before = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
  const after = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('after') });
  if (opts.json) {
    const payload = {
      before: { total: before.total, grade: before.grade, dimensions: before.dimensions, blocked: before.summary.blockedEngines },
      after: { total: after.total, grade: after.grade, dimensions: after.dimensions, blocked: after.summary.blockedEngines },
    };
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  } else {
    process.stdout.write(renderComparison(before, after));
  }
  return 0;
}

async function runAudit(url, opts) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : undefined;
  let result;
  try {
    result = await auditUrl(url, { timeoutMs });
  } catch (err) {
    if (err instanceof AuditError) {
      process.stderr.write(`体检失败：${err.message}\n`);
      process.stderr.write('请检查网址是否正确、站点能否公开访问，或加 --timeout 30000 重试。\n');
      return 2;
    }
    throw err;
  }

  let fixInfo = null;
  if (opts.fix) {
    fixInfo = await writeFixBundle(result, {
      dir: opts.fixDir || undefined,
      force: opts.force,
    });
  }

  if (opts.json) {
    const payload = fixInfo ? { ...result, fixOutput: fixInfo } : result;
    process.stdout.write(renderJson(payload));
    if (fixInfo) {
      process.stderr.write(`修复文件已写入：${fixInfo.dir}\n`);
    }
  } else {
    let text = renderMarkdown(result, { footer: opts.footer });
    if (fixInfo) {
      text += `\n## 已生成修复文件\n\n目录：\`${fixInfo.dir}\`\n\n`;
      for (const name of fixInfo.files) {
        text += `- ${name}\n`;
      }
      text += '\n按 README-FIX.md 合并 robots.txt 并上线 llms.txt / JSON-LD 后，再跑\n'
        + `\`geo-check ${result.url}\` 复检。\n`;
    }
    process.stdout.write(text);
  }
  return 0;
}

export async function runCli(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 1;
  }

  if (opts.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (opts.version) {
    process.stdout.write(VERSION + '\n');
    return 0;
  }
  if (opts.positionals[0] === 'mcp') {
    await startMcpServer();
    return 0;
  }
  if (opts.demo) {
    return runDemo(opts);
  }
  if (!opts.positionals.length) {
    process.stderr.write('缺少网址参数。\n\n' + HELP);
    return 1;
  }
  if (opts.positionals.length > 1) {
    process.stderr.write(`一次只体检一个网址（收到 ${opts.positionals.length} 个）。\n`);
    return 1;
  }
  return runAudit(opts.positionals[0], opts);
}
