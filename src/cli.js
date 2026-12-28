// 命令行入口逻辑：参数解析、体检、报告输出、修复包写入、演示与 MCP 启动。

import { auditUrl, AuditError } from './audit.js';
import { VERSION, RULESET_LABEL } from './constants.js';
import { createDemoFetcher, DEMO_URL } from './demo.js';
import { writeFixBundle } from './fixWriter.js';
import { resolveLang } from './i18n.js';
import { localizeResult } from './localize.js';
import { startMcpServer } from './mcp.js';
import { renderComparison, renderJson, renderMarkdown } from './report.js';

const HELP_ZH = `geo-check-cn ${VERSION} · 中文 AI 可见性单页体检

用法：
  geo-check <url> [选项]          体检单个公开网址
  geo-check --demo               离线演示：修复前 vs 修复后
  geo-check mcp                  启动 MCP stdio 服务（供 Agent 调用）

选项：
  --lang <zh|en>         输出语言（也可用 GEO_CHECK_LANG / LANG，默认英文）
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
  npx geo-check-cn https://example.com --lang zh
  npx geo-check-cn example.com --fix
  npx geo-check-cn https://example.com --json > report.json

说明：
  - 只抓取公开页面，不登录、不绕验证码、不执行 JS。
  - 免费版结果完整可用，不锁任何结果，不需要 API Key。
  - ${RULESET_LABEL}（规则随 AI 爬虫变化更新）。
`;

const HELP_EN = `geo-check-cn ${VERSION} · Chinese AI visibility single-page audit

Usage:
  geo-check <url> [options]      Audit one public URL
  geo-check --demo               Offline demo: before vs after
  geo-check mcp                  Start MCP stdio server for agents

Options:
  --lang <zh|en>         Output language (also GEO_CHECK_LANG / LANG; default English)
  --json                 Output JSON (Markdown report by default)
  --fix                  Generate fix files (robots snippet / llms.txt / JSON-LD templates)
  --fix-dir <dir>        Output directory for fix files, default ./geo-check-fix
  --force                Overwrite an existing fix directory
  --timeout <ms>         Fetch timeout, default 15000
  --no-footer            Hide the continuous-tracking note at the end of the report
  -h, --help             Show help
  -v, --version          Show version

Examples:
  npx geo-check-cn https://example.com
  npx geo-check-cn https://example.com --lang zh
  npx geo-check-cn example.com --fix
  npx geo-check-cn https://example.com --json > report.json

Notes:
  - Only public pages are fetched. No login, no CAPTCHA bypass, no JS execution.
  - The free report is complete; nothing is locked and no API key is required.
  - Checks target Doubao (Bytespider), Tencent Yuanbao (YuanbaoBot), Kimi (KimiBot) and DeepSeek (DeepSeekBot).
`;

function preLang(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--lang' && argv[i + 1]) return resolveLang(argv[i + 1]);
    if (argv[i].startsWith('--lang=')) return resolveLang(argv[i].slice('--lang='.length));
  }
  return resolveLang(null);
}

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
    lang: null,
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
    else if (arg === '--lang') {
      opts.lang = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--lang=')) {
      opts.lang = arg.slice('--lang='.length);
    } else if (arg === '--fix-dir') {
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
      throw new Error(`未知选项 / Unknown option: ${arg}`);
    } else {
      opts.positionals.push(arg);
    }
  }
  return opts;
}

async function runDemo(opts, lang) {
  const before = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('before') });
  const after = await auditUrl(DEMO_URL, { fetcher: createDemoFetcher('after') });
  if (opts.json) {
    const b = localizeResult(before, lang);
    const a = localizeResult(after, lang);
    const payload = {
      before: { total: b.total, grade: b.grade, dimensions: b.dimensions, blocked: b.summary.blockedEngines },
      after: { total: a.total, grade: a.grade, dimensions: a.dimensions, blocked: a.summary.blockedEngines },
    };
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  } else {
    process.stdout.write(renderComparison(before, after, { lang }));
  }
  return 0;
}

async function runAudit(url, opts, lang) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : undefined;
  let result;
  try {
    result = await auditUrl(url, { timeoutMs });
  } catch (err) {
    if (err instanceof AuditError) {
      if (lang === 'zh') {
        process.stderr.write(`体检失败：${err.message}\n`);
        process.stderr.write('请检查网址是否正确、站点能否公开访问，或加 --timeout 30000 重试。\n');
      } else {
        process.stderr.write(`Audit failed: ${err.message}\n`);
        process.stderr.write('Check the URL, confirm the site is public, or retry with --timeout 30000.\n');
      }
      return 2;
    }
    throw err;
  }

  let fixInfo = null;
  if (opts.fix) {
    fixInfo = await writeFixBundle(result, {
      dir: opts.fixDir || undefined,
      force: opts.force,
      lang,
    });
  }

  const display = localizeResult(result, lang);
  if (opts.json) {
    const payload = fixInfo ? { ...display, fixOutput: fixInfo } : display;
    process.stdout.write(renderJson(payload));
    if (fixInfo) {
      process.stderr.write(lang === 'zh'
        ? `修复文件已写入：${fixInfo.dir}\n`
        : `Fix files written to: ${fixInfo.dir}\n`);
    }
  } else {
    let text = renderMarkdown(display, { footer: opts.footer, lang });
    if (fixInfo) {
      if (lang === 'zh') {
        text += `\n## 已生成修复文件\n\n目录：\`${fixInfo.dir}\`\n\n`;
        for (const name of fixInfo.files) text += `- ${name}\n`;
        text += '\n按 README-FIX.md 合并 robots.txt 并上线 llms.txt / JSON-LD 后，再跑\n'
          + `\`node bin/geo-check.js ${result.url}\` 复检。\n`;
      } else {
        text += `\n## Fix files generated\n\nDirectory: \`${fixInfo.dir}\`\n\n`;
        for (const name of fixInfo.files) text += `- ${name}\n`;
        text += '\nMerge the robots.txt snippet and publish llms.txt / JSON-LD as described in README-FIX.md, then re-run\n'
          + `\`node bin/geo-check.js ${result.url}\`.\n`;
      }
    }
    process.stdout.write(text);
  }
  return 0;
}

export async function runCli(argv = process.argv.slice(2)) {
  const fallbackLang = preLang(argv);
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 1;
  }
  const lang = resolveLang(opts.lang);

  if (opts.help) {
    process.stdout.write(lang === 'zh' ? HELP_ZH : HELP_EN);
    return 0;
  }
  if (opts.version) {
    process.stdout.write(VERSION + '\n');
    return 0;
  }
  if (opts.positionals[0] === 'mcp') {
    await startMcpServer({ lang });
    return 0;
  }
  if (opts.demo) {
    return runDemo(opts, lang);
  }
  if (!opts.positionals.length) {
    process.stderr.write(fallbackLang === 'zh' ? '缺少网址参数。\n\n' + HELP_ZH : 'Missing URL argument.\n\n' + HELP_EN);
    return 1;
  }
  if (opts.positionals.length > 1) {
    process.stderr.write(lang === 'zh'
      ? `一次只体检一个网址（收到 ${opts.positionals.length} 个）。\n`
      : `Audit one URL at a time (received ${opts.positionals.length}).\n`);
    return 1;
  }
  return runAudit(opts.positionals[0], opts, lang);
}
