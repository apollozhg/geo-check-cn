// 修复产物生成：robots.txt 片段、llms.txt 脚手架、JSON-LD 模板。
// 只生成可复制的内容，不自动修改用户网站。

import { CORE_BOTS } from './constants.js';

export function brandFromResult(result) {
  const title = String(result?.signals?.title || '').trim();
  const siteName = String(result?.signals?.ogSiteName || '').trim();
  const first = title.split(/[-_|｜—–:：]/)[0].trim();
  const host = (() => {
    try {
      return new URL(result.finalUrl || result.url).hostname.replace(/^www\./, '');
    } catch {
      return 'example.com';
    }
  })();
  const name = siteName || first || host;
  const description = String(result?.signals?.description || '').trim()
    || `${name} 官方网站，提供核心产品、价格与服务说明。`;
  return { name, host, description, title };
}

export function buildRobotsSnippet(result) {
  const blocked = (result.bots || []).filter((b) => !b.allowed);
  const sitemapOk = result.signals?.sitemap?.ok === true;
  const lines = [
    '# geo-check-cn 生成：放行中文 AI 爬虫',
    '# 用法：合并进现有 robots.txt，不要覆盖已有规则；合并后运行 geo-check 复检。',
    '',
  ];

  const targets = blocked.length ? blocked : CORE_BOTS.map((b) => ({ ua: b.ua, engine: b.engine }));
  if (blocked.length) {
    lines.push('# 以下爬虫当前被现有规则拦截：');
    for (const bot of blocked) {
      lines.push(`# ${bot.engine}（${bot.ua}）：${bot.note}`);
    }
    lines.push('');
  }
  for (const bot of targets) {
    lines.push(`User-agent: ${bot.ua}`);
    lines.push('Allow: /');
    lines.push('');
  }
  if (!sitemapOk) {
    lines.push(`Sitemap: https://${brandFromResult(result).host}/sitemap.xml`);
    lines.push('');
  }
  return lines.join('\n');
}

export function buildLlmsTxt(result) {
  const brand = brandFromResult(result);
  const base = (result.origin || `https://${brand.host}`).replace(/\/$/, '');
  const links = (result.signals?.internalLinks || [])
    .filter((l) => l.text && l.url)
    .slice(0, 8);

  const lines = [
    `# ${brand.name}`,
    '',
    `> ${brand.description}`,
    '',
    '## 核心页面',
    '',
  ];
  const seen = new Set();
  for (const link of links) {
    if (seen.has(link.url)) continue;
    seen.add(link.url);
    const path = (() => {
      try {
        return new URL(link.url).pathname;
      } catch {
        return link.url;
      }
    })();
    lines.push(`- [${link.text}](${base}${path}): ${link.text}`);
  }
  if (!links.length) {
    lines.push(`- [首页](${base}/): 站点首页与核心介绍`);
    lines.push(`- [产品与价格](${base}/pricing): 套餐、价格与交付说明`);
    lines.push(`- [常见问题](${base}/faq): 常见问题与联系方式`);
  }
  lines.push('');
  lines.push('## 关键事实');
  lines.push('');
  lines.push('- 品牌 / 主体：（请填写公司或品牌全称）');
  lines.push('- 所在地：（请填写城市 / 服务区域）');
  lines.push('- 价格：（请填写起售价与计费方式，例如 299 元/年起）');
  lines.push('- 联系方式：（请填写电话 / 邮箱 / 微信）');
  lines.push('- 最后更新：（YYYY-MM-DD）');
  lines.push('');
  lines.push('## 说明');
  lines.push('');
  lines.push('- 本文件用于帮助 AI 助手快速理解站点，不替代 robots.txt。');
  lines.push('- 更多信息请访问官网或联系上面的联系方式。');
  lines.push('');
  return lines.join('\n');
}

export function buildOrganizationJsonLd(result) {
  const brand = brandFromResult(result);
  const base = (result.origin || `https://${brand.host}`).replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: brand.name,
    url: base,
    description: brand.description,
    sameAs: [
      'https://weibo.com/你的账号',
      'https://www.zhihu.com/org/你的账号',
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: '+86-000-0000-0000',
      email: 'contact@example.com',
    },
  };
}

export function buildFaqJsonLd(result) {
  const questions = [];
  for (const h of result.signals?.headings || []) {
    if (questions.length >= 3) break;
    if (h.text && (h.text.includes('？') || h.text.includes('?') || /(怎么|如何|多少|多久|为什么|是否|能不能|哪些)/.test(h.text))) {
      questions.push(h.text);
    }
  }
  const qa = (questions.length ? questions : ['你们提供什么服务？', '价格是多少？', '如何联系你们？']).map((q, idx) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: {
      '@type': 'Answer',
      text: idx === 0
        ? '（请用 40 到 200 字直接回答这个问题，第一句给结论。）'
        : '（请填写基于事实的答案，不要只写广告语。）',
    },
  }));
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: qa,
  };
}

export function buildFixFiles(result) {
  const brand = brandFromResult(result);
  const files = [
    {
      name: 'robots-snippet.txt',
      description: '合并进 robots.txt 的放行片段',
      content: buildRobotsSnippet(result),
    },
    {
      name: 'llms.txt',
      description: '放到网站根目录的 llms.txt 脚手架',
      content: buildLlmsTxt(result),
    },
    {
      name: 'jsonld-organization.json',
      description: '放进 <script type="application/ld+json"> 的 Organization 模板',
      content: JSON.stringify(buildOrganizationJsonLd(result), null, 2) + '\n',
    },
    {
      name: 'jsonld-faq.json',
      description: '放进 <script type="application/ld+json"> 的 FAQPage 模板',
      content: JSON.stringify(buildFaqJsonLd(result), null, 2) + '\n',
    },
  ];
  return { brand, files };
}

export function buildFixReadme(result, writtenNames = []) {
  const brand = brandFromResult(result);
  const top = (result.topFixes || []).slice(0, 5);
  const lines = [
    `# geo-check-cn 修复包 · ${brand.name}`,
    '',
    `- 体检地址：${result.finalUrl || result.url}`,
    `- 当前得分：${result.total}/${result.totalMax}（${result.grade} 级 · ${result.gradeLabel}）`,
    `- 规则集：${result.ruleset}`,
    `- 生成时间：${result.auditedAt}`,
    '',
    '## 文件说明',
    '',
    '- `robots-snippet.txt`：合并进现有 robots.txt 的片段，不要覆盖已有规则。',
    '- `llms.txt`：放到网站根目录，按实际信息替换占位内容。',
    '- `jsonld-organization.json`：把 `@context` 结构放进页面 `<head>` 的 `application/ld+json` 脚本。',
    '- `jsonld-faq.json`：根据页面问句生成的 FAQPage 模板，补全回答后再上线。',
    '',
    '## 优先修复清单',
    '',
  ];
  for (const fix of top) {
    lines.push(`${fix.rank}. **${fix.title}**（+${fix.loss} 分）`);
    lines.push(`   - 现状：${fix.evidence}`);
    lines.push(`   - 动作：${fix.action}`);
  }
  lines.push('');
  if (writtenNames.length) {
    lines.push(`已写入 ${writtenNames.length} 个文件：${writtenNames.join('、')}`);
    lines.push('');
  }
  lines.push('改完重新部署后，再跑一次 `geo-check <你的网址>` 复检。');
  lines.push('');
  return lines.join('\n');
}
