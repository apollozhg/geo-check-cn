// 报告渲染：Markdown（默认）与紧凑对比输出。

import { DIMENSIONS } from './constants.js';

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

function statusMark(status) {
  return status === 'pass' ? '✅ 通过' : status === 'warn' ? '⚠️ 部分' : '❌ 未通过';
}

function dimensionOf(result, id) {
  return result.dimensions.find((d) => d.id === id);
}

function conclusionLine(result) {
  const parts = [];
  const blocked = result.summary?.blockedEngines || [];
  if (blocked.length) parts.push(`${blocked.join('、')} 当前被 robots.txt 拦截`);
  const weakest = dimensionOf(result, result.summary?.weakestDimension);
  if (weakest) parts.push(`最弱维度是「${weakest.label}」${weakest.score}/${weakest.max}`);
  if (!parts.length) parts.push('三维度暂无明显短板，继续按清单补强引用信号');
  const top = result.topFixes?.[0];
  const next = top ? `先修第 1 项「${top.title}」` : '保持现状并定期复检';
  return `${parts.join('；')}。${next}。`;
}

/**
 * 渲染 Markdown 体检报告。
 * @param {object} result auditUrl 的返回值
 * @param {{footer?: boolean}} options
 */
export function renderMarkdown(result, options = {}) {
  const lines = [];
  lines.push('# 中文 AI 可见性体检报告');
  lines.push('');
  lines.push(`- 体检网址：${result.url}`);
  if (result.finalUrl && result.finalUrl !== result.url) {
    lines.push(`- 最终地址：${result.finalUrl}`);
  }
  lines.push(`- 体检时间：${fmtTime(result.auditedAt)}`);
  lines.push(`- 规则版本：geo-check-cn ${result.version} · ${result.ruleset}`);
  lines.push('');
  lines.push(`## 总分：${result.total} / ${result.totalMax} · ${result.grade} 级（${result.gradeLabel}）`);
  lines.push('');
  for (const d of result.dimensions) {
    lines.push(`- ${d.label}（${d.hint}）：\`${bar(d.percent)}\` ${d.score}/${d.max}`);
  }
  lines.push('');
  lines.push(`**一句话结论：** ${conclusionLine(result)}`);
  lines.push('');

  lines.push('## 三维度明细');
  lines.push('');
  lines.push('| 维度 | 得分 | 占该维度 | 说明 |');
  lines.push('| --- | --- | --- | --- |');
  for (const d of result.dimensions) {
    lines.push(`| ${d.label} | ${d.score}/${d.max} | ${d.percent}% | ${d.hint} |`);
  }
  lines.push('');

  lines.push('## 中文 AI 爬虫准入');
  lines.push('');
  lines.push('| 引擎 | 爬虫 UA | 结果 | 依据 |');
  lines.push('| --- | --- | --- | --- |');
  for (const bot of result.bots) {
    const mark = bot.allowed ? '✅ 放行' : '❌ 拦截';
    const note = bot.ruleText ? `${bot.ruleText}（${bot.matchedBy === 'wildcard' ? '通配规则' : '专属规则'}）` : bot.note;
    lines.push(`| ${bot.engine} | \`${bot.ua}\` | ${mark} | ${note} |`);
  }
  lines.push('');
  if (result.extraBots?.length) {
    const allowed = result.extraBots.filter((b) => b.allowed).map((b) => b.engine);
    const blocked = result.extraBots.filter((b) => !b.allowed).map((b) => b.engine);
    lines.push(`扩展平台（不计分）：放行 ${allowed.join('、') || '无'}；拦截 ${blocked.join('、') || '无'}。`);
    lines.push('');
  }

  lines.push('## 优先修复清单');
  lines.push('');
  if (!result.fixes?.length) {
    lines.push('没有需要修复的项目。');
    lines.push('');
  } else {
    const top = result.topFixes || [];
    lines.push(`先做这 ${top.length} 件事，收益最高：`);
    lines.push('');
    top.forEach((fix, index) => {
      lines.push(`### ${index + 1}. ${fix.title}（+${fix.loss} 分 · ${fix.dimensionLabel}）`);
      lines.push('');
      lines.push(`- 现状：${fix.evidence}`);
      lines.push(`- 动作：${fix.action}`);
      lines.push('');
    });
    const rest = result.fixes.slice(top.length);
    if (rest.length) {
      lines.push('其余待修项：');
      lines.push('');
      rest.forEach((fix) => {
        lines.push(`- ${fix.rank}. ${fix.title}（+${fix.loss} 分）：${fix.action}`);
      });
      lines.push('');
    }
  }

  lines.push('## 全部检查项');
  lines.push('');
  for (const dim of DIMENSIONS) {
    const own = result.checks.filter((c) => c.dimension === dim.id);
    if (!own.length) continue;
    lines.push(`### ${dim.label}（${dimensionOf(result, dim.id)?.score ?? 0}/${dim.max}）`);
    lines.push('');
    lines.push('| 检查项 | 得分 | 状态 | 证据 |');
    lines.push('| --- | --- | --- | --- |');
    for (const c of own) {
      lines.push(`| ${c.title} | ${c.score}/${c.weight} | ${statusMark(c.status)} | ${c.evidence} |`);
    }
    lines.push('');
  }

  lines.push('## 下一步');
  lines.push('');
  if (result.fixes?.length) {
    lines.push(`- 生成修复文件：\`geo-check ${result.url} --fix\``);
  }
  lines.push(`- 改完后复检：\`geo-check ${result.url}\``);
  lines.push('- 单次体检只回答「此刻能不能被找到」，不保证 AI 一定推荐。');
  lines.push('');

  if (options.footer !== false) {
    lines.push('---');
    lines.push('免费工具完整可用，不锁结果。想持续追踪豆包/元宝/Kimi/DeepSeek 的提及率、引用率与竞品变化？→ https://lesiai.cn');
  }
  return lines.join('\n') + '\n';
}

export function renderJson(result) {
  return JSON.stringify(result, null, 2) + '\n';
}

export function renderComparison(before, after) {
  const lines = [];
  lines.push('# geo-check-cn 演示：修复前 vs 修复后');
  lines.push('');
  lines.push('| 指标 | 修复前 | 修复后 | 变化 |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(`| 总分 | ${before.total}/100（${before.grade}） | ${after.total}/100（${after.grade}） | +${after.total - before.total} |`);
  for (const dim of DIMENSIONS) {
    const a = dimensionOf(before, dim.id) || { score: 0, max: dim.max };
    const b = dimensionOf(after, dim.id) || { score: 0, max: dim.max };
    lines.push(`| ${dim.label} | ${a.score}/${a.max} | ${b.score}/${b.max} | +${b.score - a.score} |`);
  }
  lines.push('');
  const beforeBlocked = (before.bots || []).filter((b) => !b.allowed).map((b) => b.engine);
  const afterBlocked = (after.bots || []).filter((b) => !b.allowed).map((b) => b.engine);
  lines.push(`- 修复前被拦截的中文引擎：${beforeBlocked.join('、') || '无'}`);
  lines.push(`- 修复后被拦截的中文引擎：${afterBlocked.join('、') || '无'}`);
  lines.push(`- 修复前 llms.txt：${before.signals?.llms?.ok ? '有' : '无'} → 修复后：${after.signals?.llms?.ok ? '有' : '无'}`);
  lines.push(`- 修复前 JSON-LD：${(before.signals?.jsonLdTypes || []).join('、') || '无'} → 修复后：${(after.signals?.jsonLdTypes || []).join('、') || '无'}`);
  lines.push('');
  lines.push('这是一个离线演示夹具，展示同一套规则下「只改站内文件」能带来的分数变化。');
  lines.push('对你自己的网站运行：`geo-check https://你的域名`');
  lines.push('');
  lines.push('---');
  lines.push('单次体检只回答「此刻能不能被找到」。持续周更、跨平台对比、竞品份额与证据库 → https://lesiai.cn');
  return lines.join('\n') + '\n';
}
