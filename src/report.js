// 报告渲染：Markdown（默认）与紧凑对比输出。
// 默认中文以保持库调用兼容；CLI 会显式传入 --lang / 环境变量解析后的语言。

import { DIMENSIONS } from './constants.js';
import { localizeResult } from './localize.js';

function bar(percent, width = 10) {
  const filled = Math.round((Math.max(0, Math.min(100, percent)) / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dimensionOf(result, id) {
  return result.dimensions.find((d) => d.id === id);
}

const UI = {
  zh: {
    reportTitle: '# 中文 AI 可见性体检报告',
    url: '体检网址',
    finalUrl: '最终地址',
    time: '体检时间',
    ruleset: '规则版本',
    scoreHeading: (r) => `## 总分：${r.total} / ${r.totalMax} · ${r.grade} 级（${r.gradeLabel}）`,
    conclusion: '**一句话结论：**',
    noBlocked: '三维度暂无明显短板，继续按清单补强引用信号',
    blockedSuffix: ' 当前被 robots.txt 拦截',
    weakestSuffix: ' 最弱维度是',
    nextPrefix: '先修第 1 项',
    nextNone: '保持现状并定期复检',
    dimsHeading: '## 三维度明细',
    dimCols: ['维度', '得分', '占该维度', '说明'],
    botsHeading: '## 中文 AI 爬虫准入',
    botCols: ['引擎', '爬虫 UA', '结果', '依据'],
    allowed: '✅ 放行',
    blocked: '❌ 拦截',
    wildcard: '通配规则',
    specific: '专属规则',
    extraPrefix: '扩展平台（不计分）：放行 ',
    extraMid: '；拦截 ',
    none: '无',
    fixesHeading: '## 优先修复清单',
    noFixes: '没有需要修复的项目。',
    topIntro: (n) => `先做这 ${n} 件事，收益最高：`,
    current: '现状',
    action: '动作',
    restTitle: '其余待修项：',
    allHeading: '## 全部检查项',
    checkCols: ['检查项', '得分', '状态', '证据'],
    status: { pass: '✅ 通过', warn: '⚠️ 部分', fail: '❌ 未通过' },
    nextHeading: '## 下一步',
    fixCmd: (url) => `- 生成修复文件：\`node bin/geo-check.js ${url} --fix\``,
    recheckCmd: (url) => `- 改完后复检：\`node bin/geo-check.js ${url}\``,
    disclaimer: '- 单次体检只回答「此刻能不能被找到」，不保证 AI 一定推荐。',
    footer: '免费工具完整可用，不锁结果。想持续追踪豆包/元宝/Kimi/DeepSeek 的提及率、引用率与竞品变化？→ https://lesiai.cn',
    cmpTitle: '# geo-check-cn 演示：修复前 vs 修复后',
    cmpCols: ['指标', '修复前', '修复后', '变化'],
    total: '总分',
    blockedBefore: '- 修复前被拦截的中文引擎：',
    blockedAfter: '- 修复后被拦截的中文引擎：',
    llmsLine: '- 修复前 llms.txt：',
    jsonLdLine: '- 修复前 JSON-LD：',
    toAfter: ' → 修复后：',
    yes: '有',
    no: '无',
    demoNote: '这是一个离线演示夹具，展示同一套规则下「只改站内文件」能带来的分数变化。',
    demoRun: '对你自己的网站运行：`node bin/geo-check.js https://你的域名`',
    demoFooter: '单次体检只回答「此刻能不能被找到」。持续周更、跨平台对比、竞品份额与证据库 → https://lesiai.cn',
  },
  en: {
    reportTitle: '# Chinese AI Visibility Audit Report',
    url: 'URL',
    finalUrl: 'Final URL',
    time: 'Audited at',
    ruleset: 'Ruleset',
    scoreHeading: (r) => `## Score: ${r.total} / ${r.totalMax} · Grade ${r.grade} (${r.gradeLabel})`,
    conclusion: '**TL;DR:**',
    noBlocked: 'No obvious weak spot across the three dimensions; keep strengthening citation signals',
    blockedSuffix: ' currently blocked by robots.txt',
    weakestSuffix: ' weakest dimension: ',
    nextPrefix: 'Start with fix #1:',
    nextNone: 'Keep the current setup and re-audit regularly',
    dimsHeading: '## Dimension breakdown',
    dimCols: ['Dimension', 'Score', 'Share', 'What it checks'],
    botsHeading: '## Chinese AI crawler access',
    botCols: ['Engine', 'Crawler UA', 'Result', 'Evidence'],
    allowed: '✅ Allowed',
    blocked: '❌ Blocked',
    wildcard: 'wildcard rule',
    specific: 'bot-specific rule',
    extraPrefix: 'Extra platforms (not scored): allowed ',
    extraMid: '; blocked ',
    none: 'none',
    fixesHeading: '## Priority fixes',
    noFixes: 'Nothing to fix.',
    topIntro: (n) => `Do these ${n} things first for the highest gain:`,
    current: 'Current',
    action: 'Action',
    restTitle: 'Other fixes:',
    allHeading: '## All checks',
    checkCols: ['Check', 'Score', 'Status', 'Evidence'],
    status: { pass: '✅ Pass', warn: '⚠️ Partial', fail: '❌ Fail' },
    nextHeading: '## Next steps',
    fixCmd: (url) => `- Generate fix files: \`node bin/geo-check.js ${url} --fix\``,
    recheckCmd: (url) => `- Re-audit after deploying: \`node bin/geo-check.js ${url}\``,
    disclaimer: '- A single audit only answers "can I be found right now"; it does not guarantee an AI recommendation.',
    footer: 'The free tool is complete and nothing is locked. Want continuous tracking of mentions, citations and competitors across Doubao / Yuanbao / Kimi / DeepSeek? → https://lesiai.cn',
    cmpTitle: '# geo-check-cn demo: before vs after',
    cmpCols: ['Metric', 'Before', 'After', 'Change'],
    total: 'Total',
    blockedBefore: '- Chinese engines blocked before: ',
    blockedAfter: '- Chinese engines blocked after: ',
    llmsLine: '- llms.txt before: ',
    jsonLdLine: '- JSON-LD before: ',
    toAfter: ' → after: ',
    yes: 'yes',
    no: 'no',
    demoNote: 'This is an offline fixture showing how far on-site file changes alone can move the score under the same ruleset.',
    demoRun: 'Run it on your own site: `node bin/geo-check.js https://your-domain.com`',
    demoFooter: 'A single audit only answers "can I be found right now". Continuous weekly tracking, cross-platform comparison, competitor share and an evidence library → https://lesiai.cn',
  },
};

function conclusionLine(result, t) {
  const parts = [];
  const blocked = result.summary?.blockedEngines || [];
  if (blocked.length) {
    parts.push(`${blocked.join(', ')}${t.blockedSuffix}`);
  }
  const weakest = dimensionOf(result, result.summary?.weakestDimension);
  if (weakest) {
    parts.push(`${t.weakestSuffix}${weakest.label} ${weakest.score}/${weakest.max}`);
  }
  if (!parts.length) parts.push(t.noBlocked);
  const top = result.topFixes?.[0];
  const next = top ? `${t.nextPrefix} ${top.title}` : t.nextNone;
  return `${parts.join('; ')}. ${next}.`;
}

/**
 * 渲染 Markdown 体检报告。
 * @param {object} result auditUrl 的返回值
 * @param {{footer?: boolean, lang?: 'zh'|'en'}} options
 */
export function renderMarkdown(result, options = {}) {
  const lang = options.lang === 'en' ? 'en' : 'zh';
  const t = UI[lang];
  const r = lang === 'en' ? localizeResult(result, 'en') : result;
  const lines = [];
  lines.push(t.reportTitle);
  lines.push('');
  lines.push(`- ${t.url}: ${r.url}`);
  if (r.finalUrl && r.finalUrl !== r.url) {
    lines.push(`- ${t.finalUrl}: ${r.finalUrl}`);
  }
  lines.push(`- ${t.time}: ${fmtTime(r.auditedAt)}`);
  lines.push(`- ${t.ruleset}: geo-check-cn ${r.version} · ${r.ruleset}`);
  lines.push('');
  lines.push(t.scoreHeading(r));
  lines.push('');
  for (const d of r.dimensions) {
    lines.push(`- ${d.label} (${d.hint}): \`${bar(d.percent)}\` ${d.score}/${d.max}`);
  }
  lines.push('');
  lines.push(`${t.conclusion} ${conclusionLine(r, t)}`);
  lines.push('');

  lines.push(t.dimsHeading);
  lines.push('');
  lines.push(`| ${t.dimCols.join(' | ')} |`);
  lines.push('| --- | --- | --- | --- |');
  for (const d of r.dimensions) {
    lines.push(`| ${d.label} | ${d.score}/${d.max} | ${d.percent}% | ${d.hint} |`);
  }
  lines.push('');

  lines.push(t.botsHeading);
  lines.push('');
  lines.push(`| ${t.botCols.join(' | ')} |`);
  lines.push('| --- | --- | --- | --- |');
  for (const bot of r.bots) {
    const mark = bot.allowed ? t.allowed : t.blocked;
    const note = bot.ruleText
      ? `${bot.ruleText} (${bot.matchedBy === 'wildcard' ? t.wildcard : t.specific})`
      : bot.note;
    lines.push(`| ${bot.engine} | \`${bot.ua}\` | ${mark} | ${note} |`);
  }
  lines.push('');
  if (r.extraBots?.length) {
    const allowed = r.extraBots.filter((b) => b.allowed).map((b) => b.engine);
    const blocked = r.extraBots.filter((b) => !b.allowed).map((b) => b.engine);
    lines.push(`${t.extraPrefix}${allowed.join(', ') || t.none}${t.extraMid}${blocked.join(', ') || t.none}.`);
    lines.push('');
  }

  lines.push(t.fixesHeading);
  lines.push('');
  if (!r.fixes?.length) {
    lines.push(t.noFixes);
    lines.push('');
  } else {
    const top = r.topFixes || [];
    lines.push(t.topIntro(top.length));
    lines.push('');
    top.forEach((fix, index) => {
      lines.push(`### ${index + 1}. ${fix.title} (+${fix.loss} pts · ${fix.dimensionLabel})`);
      lines.push('');
      lines.push(`- ${t.current}: ${fix.evidence}`);
      lines.push(`- ${t.action}: ${fix.action}`);
      lines.push('');
    });
    const rest = r.fixes.slice(top.length);
    if (rest.length) {
      lines.push(t.restTitle);
      lines.push('');
      rest.forEach((fix) => {
        lines.push(`- ${fix.rank}. ${fix.title} (+${fix.loss} pts): ${fix.action}`);
      });
      lines.push('');
    }
  }

  lines.push(t.allHeading);
  lines.push('');
  for (const dim of DIMENSIONS) {
    const own = r.checks.filter((c) => c.dimension === dim.id);
    if (!own.length) continue;
    const label = r.dimensions.find((d) => d.id === dim.id)?.label || dim.label;
    lines.push(`### ${label} (${dimensionOf(r, dim.id)?.score ?? 0}/${dim.max})`);
    lines.push('');
    lines.push(`| ${t.checkCols.join(' | ')} |`);
    lines.push('| --- | --- | --- | --- |');
    for (const c of own) {
      lines.push(`| ${c.title} | ${c.score}/${c.weight} | ${t.status[c.status] || c.status} | ${c.evidence} |`);
    }
    lines.push('');
  }

  lines.push(t.nextHeading);
  lines.push('');
  if (r.fixes?.length) {
    lines.push(t.fixCmd(r.url));
  }
  lines.push(t.recheckCmd(r.url));
  lines.push(t.disclaimer);
  lines.push('');

  if (options.footer !== false) {
    lines.push('---');
    lines.push(t.footer);
  }
  return lines.join('\n') + '\n';
}

export function renderJson(result) {
  return JSON.stringify(result, null, 2) + '\n';
}

export function renderComparison(beforeCanonical, afterCanonical, options = {}) {
  const lang = options.lang === 'en' ? 'en' : 'zh';
  const t = UI[lang];
  const before = lang === 'en' ? localizeResult(beforeCanonical, 'en') : beforeCanonical;
  const after = lang === 'en' ? localizeResult(afterCanonical, 'en') : afterCanonical;
  const lines = [];
  lines.push(t.cmpTitle);
  lines.push('');
  lines.push(`| ${t.cmpCols.join(' | ')} |`);
  lines.push('| --- | --- | --- | --- |');
  lines.push(`| ${t.total} | ${before.total}/100 (${before.grade}) | ${after.total}/100 (${after.grade}) | +${after.total - before.total} |`);
  for (const dim of DIMENSIONS) {
    const a = dimensionOf(before, dim.id) || { score: 0, max: dim.max };
    const b = dimensionOf(after, dim.id) || { score: 0, max: dim.max };
    const label = before.dimensions.find((d) => d.id === dim.id)?.label || dim.label;
    lines.push(`| ${label} | ${a.score}/${a.max} | ${b.score}/${b.max} | +${b.score - a.score} |`);
  }
  lines.push('');
  const beforeBlocked = (before.bots || []).filter((b) => !b.allowed).map((b) => b.engine);
  const afterBlocked = (after.bots || []).filter((b) => !b.allowed).map((b) => b.engine);
  lines.push(`${t.blockedBefore}${beforeBlocked.join(', ') || t.none}`);
  lines.push(`${t.blockedAfter}${afterBlocked.join(', ') || t.none}`);
  lines.push(`${t.llmsLine}${before.signals?.llms?.ok ? t.yes : t.no}${t.toAfter}${after.signals?.llms?.ok ? t.yes : t.no}`);
  lines.push(`${t.jsonLdLine}${(before.signals?.jsonLdTypes || []).join(', ') || t.no}${t.toAfter}${(after.signals?.jsonLdTypes || []).join(', ') || t.no}`);
  lines.push('');
  lines.push(t.demoNote);
  lines.push(t.demoRun);
  lines.push('');
  lines.push('---');
  lines.push(t.demoFooter);
  return lines.join('\n') + '\n';
}
