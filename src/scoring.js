// 三维度打分：抓取准入 40 + 可提取性 35 + 引用信号 25 = 100。
// 每个 check 都带证据与修复动作；不打分猜测，拿不到的信号按 0 分并写明“未发现”。

import { CORE_BOTS, DIMENSIONS, gradeOf, RULESET_VERSION } from './constants.js';
import { checkBot, formatRulePath } from './robots.js';

function makeCheck({ id, dimension, title, weight, score, evidence, fix, status }) {
  const s = Math.max(0, Math.min(weight, Math.round(score)));
  return {
    id,
    dimension,
    title,
    weight,
    score: s,
    status: status || (s === weight ? 'pass' : s > 0 ? 'warn' : 'fail'),
    evidence: evidence || '',
    fix: fix || '',
  };
}

function pct(value) {
  return `${Math.round(value * 100)}%`;
}

const RELEVANT_SCHEMA = [
  'Organization',
  'LocalBusiness',
  'Product',
  'Service',
  'FAQPage',
  'Article',
  'NewsArticle',
  'BlogPosting',
  'HowTo',
];
const WEAK_SCHEMA = ['WebSite', 'BreadcrumbList', 'WebPage', 'SiteNavigationElement'];

function scoreCrawl({ robots, page, sitemap, url }) {
  const checks = [];
  const robotsData = robots?.data || { groups: [] };
  const path = url.pathname + url.search;

  const botResults = [];
  for (const bot of CORE_BOTS) {
    const result = checkBot(robotsData, path || '/', bot.aliases);
    botResults.push({
      ...bot,
      allowed: result.allowed,
      matchedBy: result.matchedBy,
      rule: result.rule,
      ruleText: formatRulePath(result.rule),
      note: result.note,
    });

    let evidence = result.note;
    if (robots?.fetch?.error) {
      evidence = `robots.txt 获取失败（${robots.fetch.error}），按默认放行计`;
    } else if (robots?.fetch?.status === 404) {
      evidence = '未发现 robots.txt，按默认放行计';
    }
    if (result.matchedBy === 'wildcard' && result.rule) {
      evidence += '（通配规则）';
    }

    checks.push(makeCheck({
      id: `crawl.bot.${bot.id}`,
      dimension: 'crawl',
      title: `${bot.engine} 爬虫（${bot.ua}）可抓取`,
      weight: 8,
      score: result.allowed ? 8 : 0,
      evidence,
      fix: result.allowed
        ? ''
        : `在 robots.txt 为 ${bot.ua} 单独放行：新增 User-agent: ${bot.ua} 与 Allow: /，并确认没有更长的 Disallow 命中当前路径。--fix 可生成现成片段。`,
    }));
  }

  // Sitemap 4 分
  let sitemapScore = 0;
  let sitemapEvidence = '未发现 sitemap（robots.txt 未声明，/sitemap.xml 不可用）';
  let sitemapStatus = 'fail';
  if (sitemap?.ok) {
    sitemapScore = 4;
    sitemapStatus = 'pass';
    sitemapEvidence = `已发现 sitemap：${sitemap.url}`;
  } else if (sitemap?.declared) {
    sitemapScore = 2;
    sitemapStatus = 'warn';
    sitemapEvidence = `robots.txt 声明了 sitemap，但抓取失败（${sitemap.error || '不可用'}）`;
  } else if (sitemap?.error) {
    sitemapEvidence = `未发现可用 sitemap（${sitemap.error}）`;
  }
  checks.push(makeCheck({
    id: 'crawl.sitemap',
    dimension: 'crawl',
    title: 'sitemap 可被发现',
    weight: 4,
    score: sitemapScore,
    status: sitemapStatus,
    evidence: sitemapEvidence,
    fix: sitemapScore < 4
      ? '在 robots.txt 末尾加 Sitemap: https://你的域名/sitemap.xml，并保证该地址返回 200 且包含核心页面。'
      : '',
  }));

  // 页面级 noindex 4 分
  const noindex = page?.noindex === true;
  checks.push(makeCheck({
    id: 'crawl.indexable',
    dimension: 'crawl',
    title: '页面未被 noindex 拦截',
    weight: 4,
    score: noindex ? 0 : 4,
    evidence: noindex
      ? `命中 noindex：${[page.robotsMeta, page.xRobotsTag].filter(Boolean).join(' / ')}`
      : '未发现 meta robots / X-Robots-Tag noindex',
    fix: noindex ? '移除页面 meta robots 中的 noindex/none，并检查响应头 X-Robots-Tag。' : '',
  }));

  return { checks, bots: botResults };
}

function scoreExtract(page) {
  const checks = [];
  const textLength = Number(page?.textLength || 0);

  // 1. 正文文字量 5
  let textScore = 0;
  if (textLength >= 800) textScore = 5;
  else if (textLength >= 400) textScore = 3;
  else if (textLength > 0) textScore = 1;
  const jsHint = textLength < 120 && Number(page?.scriptCount || 0) >= 3
    ? '，正文很少且脚本较多，疑似 CSR 空壳（需人工确认），AI 爬虫常拿不到内容'
    : '';
  checks.push(makeCheck({
    id: 'extract.text',
    dimension: 'extract',
    title: '正文可直接抽取',
    weight: 5,
    score: textScore,
    evidence: `可见正文约 ${textLength} 字${jsHint}`,
    fix: textScore < 5
      ? '把核心介绍、价格、服务说明写成服务端直出的正文文字（至少 400 到 800 字），不要只靠图片或前端 JS 渲染。'
      : '',
  }));

  // 2. 标题结构 5
  const h1 = Number(page?.h1Count || 0);
  const levels = page?.headingLevels || [];
  let headingScore = 0;
  if (h1 === 1 && levels.includes(2) && (page?.headings?.length || 0) >= 3) headingScore = 5;
  else if (h1 === 1) headingScore = 3;
  else if ((page?.headings?.length || 0) > 0) headingScore = 1;
  checks.push(makeCheck({
    id: 'extract.headings',
    dimension: 'extract',
    title: '标题层级清晰',
    weight: 5,
    score: headingScore,
    evidence: `H1 数量 ${h1}，出现层级 ${levels.length ? levels.map((l) => `H${l}`).join('/') : '无'}`,
    fix: headingScore < 5
      ? '每页只保留一个 H1 写清“是什么 + 给谁 + 在哪”，用 H2/H3 把服务、价格、FAQ 分块。'
      : '',
  }));

  // 3. 段落自包含 / 答案胶囊 8
  const ratio = Number(page?.selfContainedRatio || 0);
  const selfCount = (page?.selfContainedParagraphs || []).length;
  const totalPara = Number(page?.contentParagraphCount || 0);
  let paraScore = 0;
  if (selfCount >= 3 && ratio >= 0.5) paraScore = 8;
  else if (selfCount >= 2 && ratio >= 0.3) paraScore = 6;
  else if (selfCount >= 1) paraScore = 3;
  checks.push(makeCheck({
    id: 'extract.self-contained',
    dimension: 'extract',
    title: '段落自包含，能单独当答案',
    weight: 8,
    score: paraScore,
    evidence: `自包含段落 ${selfCount}/${totalPara}（${pct(ratio)}）`,
    fix: paraScore < 8
      ? '每个 H2 下第一段就用 40 到 200 字直接给结论（是什么、多少钱、适合谁），不要用“此外/同时/因为”开头，也不要把答案藏进长图文。'
      : '',
  }));

  // 4. FAQ 6
  const qCount = Number(page?.faqQuestionCount || 0);
  const faqSchema = Boolean(page?.faqSchema);
  let faqScore = 0;
  if (qCount >= 3 && faqSchema) faqScore = 6;
  else if (qCount >= 3 || faqSchema) faqScore = 4;
  else if (qCount >= 1) faqScore = 2;
  checks.push(makeCheck({
    id: 'extract.faq',
    dimension: 'extract',
    title: '有可抽取的问答结构',
    weight: 6,
    score: faqScore,
    evidence: `问句标题 ${qCount} 个，FAQPage Schema ${faqSchema ? '有' : '无'}`,
    fix: faqScore < 6
      ? '把用户真实会问的 3 到 5 个问题写成 H3 问句 + 紧接着一段回答，并补 FAQPage JSON-LD（--fix 可生成模板）。'
      : '',
  }));

  // 5. 表格/清单承载事实 4
  const tables = Number(page?.tables || 0);
  const rows = Number(page?.tableRows || 0);
  const priceCount = Number(page?.priceMatches || 0);
  const specCount = Number(page?.specMatches || 0);
  let tableScore = 0;
  if (tables >= 1 && rows >= 3) tableScore = 4;
  else if (tables >= 1) tableScore = 3;
  else if (priceCount + specCount >= 2) tableScore = 2;
  checks.push(makeCheck({
    id: 'extract.facts',
    dimension: 'extract',
    title: '价格与参数用表格或清单承载',
    weight: 4,
    score: tableScore,
    evidence: `表格 ${tables} 个（${rows} 行），价格命中 ${priceCount}，参数命中 ${specCount}`,
    fix: tableScore < 4
      ? '把套餐、价格、规格整理成带表头的表格或清单，让 AI 能按行列直接摘出“多少钱、包含什么”。'
      : '',
  }));

  // 6. 关键数字密度 4
  let numScore = 0;
  if (priceCount >= 1 && specCount >= 1) numScore = 4;
  else if (priceCount + specCount >= 2) numScore = 3;
  else if (priceCount + specCount === 1) numScore = 2;
  checks.push(makeCheck({
    id: 'extract.numbers',
    dimension: 'extract',
    title: '关键事实有具体数字',
    weight: 4,
    score: numScore,
    evidence: `正文出现价格数字 ${priceCount} 处、规格/时长数字 ${specCount} 处`,
    fix: numScore < 4
      ? '用具体数字替代“价格面议/行业领先”这类空话，例如“标准版 299 元/年，交付周期 3 天”。'
      : '',
  }));

  // 7. 图片 alt 3
  const imgCount = Number(page?.imgCount || 0);
  const altRatio = Number(page?.imgAltRatio ?? 1);
  let altScore = 0;
  let altEvidence = '页面无图片，不扣分';
  if (imgCount === 0) altScore = 3;
  else {
    if (altRatio >= 0.8) altScore = 3;
    else if (altRatio >= 0.5) altScore = 2;
    else if (altRatio > 0) altScore = 1;
    altEvidence = `图片 ${imgCount} 张，有 alt ${Number(page?.imgAltCount || 0)} 张（${pct(altRatio)}）`;
  }
  checks.push(makeCheck({
    id: 'extract.alt',
    dimension: 'extract',
    title: '图片有替代文字',
    weight: 3,
    score: altScore,
    evidence: altEvidence,
    fix: imgCount > 0 && altScore < 3
      ? '给产品图、团队图、证书图补上描述性 alt，不要把价格或关键信息只写在图片里。'
      : '',
  }));

  return checks;
}

function scoreCite({ page, llms, url, lastModifiedHeader }) {
  const checks = [];

  // 1. llms.txt 6
  const llmsOk = llms?.ok === true;
  checks.push(makeCheck({
    id: 'cite.llms',
    dimension: 'cite',
    title: '提供 llms.txt',
    weight: 6,
    score: llmsOk ? 6 : 0,
    evidence: llmsOk
      ? `已发现 ${llms.url}（${llms.text ? llms.text.length + ' 字符' : '内容为空'}）`
      : `未发现可用的 /llms.txt${llms?.error ? `（${llms.error}）` : ''}`,
    fix: llmsOk
      ? ''
      : '在网站根目录放一份 /llms.txt，用 Markdown 列出站点定位、核心页面、价格页和联系信息。--fix 可生成脚手架。',
  }));

  // 2. JSON-LD 8
  const types = page?.jsonLd?.types || [];
  const relevant = RELEVANT_SCHEMA.filter((t) => types.includes(t));
  const weak = WEAK_SCHEMA.filter((t) => types.includes(t));
  let schemaScore = 0;
  if (relevant.length >= 2) schemaScore = 8;
  else if (relevant.length === 1) schemaScore = 5;
  else if (weak.length) schemaScore = 2;
  let schemaEvidence = '未发现 JSON-LD 结构化数据';
  if (types.length) {
    const parseHint = page?.jsonLd?.parseErrors ? `（${page.jsonLd.parseErrors} 段解析失败）` : '';
    schemaEvidence = `JSON-LD 类型：${types.join('、')}${parseHint}`;
  }
  checks.push(makeCheck({
    id: 'cite.schema',
    dimension: 'cite',
    title: '结构化数据说明你是谁',
    weight: 8,
    score: schemaScore,
    evidence: schemaEvidence,
    fix: schemaScore < 8
      ? '至少补 Organization（品牌名、官网、联系方式、sameAs）和 FAQPage（或 Product/Article）两类 JSON-LD。--fix 可生成模板。'
      : '',
  }));

  // 3. canonical 3
  let canonicalScore = 0;
  let canonicalEvidence = '未发现 canonical 链接';
  if (page?.canonical) {
    let sameOrigin = false;
    try {
      sameOrigin = new URL(page.canonical, url).origin === url.origin;
    } catch {
      sameOrigin = false;
    }
    canonicalScore = sameOrigin ? 3 : 2;
    canonicalEvidence = `canonical = ${page.canonical}`;
  }
  checks.push(makeCheck({
    id: 'cite.canonical',
    dimension: 'cite',
    title: '声明 canonical 主链接',
    weight: 3,
    score: canonicalScore,
    evidence: canonicalEvidence,
    fix: canonicalScore < 3
      ? '在 <head> 加 <link rel="canonical" href="当前页面主地址">，避免多个 URL 分散引用信号。'
      : '',
  }));

  // 4. 更新时间 3
  let updatedScore = 0;
  let updatedEvidence = '未发现更新时间信号';
  const updated = page?.updated || lastModifiedHeader || '';
  if (updated) {
    updatedScore = 3;
    updatedEvidence = `更新时间信号：${updated}`;
  } else if (page?.hasDateInBody) {
    updatedScore = 2;
    updatedEvidence = '正文出现日期，但没有结构化更新时间';
  }
  checks.push(makeCheck({
    id: 'cite.updated',
    dimension: 'cite',
    title: '有明确更新时间',
    weight: 3,
    score: updatedScore,
    evidence: updatedEvidence,
    fix: updatedScore < 3
      ? '在页面显眼处写明“最后更新：YYYY-MM-DD”，并在 Article/WebPage JSON-LD 里加 dateModified。'
      : '',
  }));

  // 5. title + description 2
  const titleLen = String(page?.title || '').length;
  const descLen = String(page?.description || '').length;
  let metaScore = 0;
  if (titleLen >= 4 && descLen >= 20) metaScore = 2;
  else if (titleLen > 0 || descLen > 0) metaScore = 1;
  checks.push(makeCheck({
    id: 'cite.meta',
    dimension: 'cite',
    title: '标题与描述完整',
    weight: 2,
    score: metaScore,
    evidence: `title ${titleLen} 字符，description ${descLen} 字符`,
    fix: metaScore < 2
      ? '补全 <title>（品牌 + 核心服务 + 地域）和 60 到 120 字的 meta description，用一句话说清你解决什么问题。'
      : '',
  }));

  // 6. 品牌实体信号 3
  const entities = page?.jsonLd?.entities || [];
  const orgEntity = entities.find((e) => /Organization|LocalBusiness|Corporation|Store/.test(e.type) && e.name);
  const hasRichOrg = Boolean(orgEntity && (orgEntity.sameAs?.length || orgEntity.hasContact));
  const hasOg = Boolean(page?.ogSiteName || page?.ogTitle);
  let brandScore = 0;
  if (orgEntity && hasRichOrg && hasOg) brandScore = 3;
  else if (orgEntity) brandScore = 2;
  else if (hasOg) brandScore = 1;
  checks.push(makeCheck({
    id: 'cite.brand',
    dimension: 'cite',
    title: '品牌实体信息可核验',
    weight: 3,
    score: brandScore,
    evidence: orgEntity
      ? `Organization 实体：${orgEntity.name}${hasRichOrg ? '（含 sameAs/联系方式）' : '（缺 sameAs/联系方式）'}；Open Graph ${hasOg ? '有' : '无'}`
      : `未发现 Organization 实体；Open Graph ${hasOg ? '有' : '无'}`,
    fix: brandScore < 3
      ? '用 Organization JSON-LD 写清品牌名、官网、logo、联系方式和 sameAs（公众号/知乎/百科等），并补 og:site_name。'
      : '',
  }));

  return checks;
}

export function scoreAudit(input) {
  const url = input.url;
  const crawl = scoreCrawl({
    robots: input.robots,
    page: input.page,
    sitemap: input.sitemap,
    url,
  });
  const extract = scoreExtract(input.page);
  const cite = scoreCite({
    page: input.page,
    llms: input.llms,
    url,
    lastModifiedHeader: input.lastModifiedHeader,
  });

  const checks = [...crawl.checks, ...extract, ...cite];

  const dimensions = DIMENSIONS.map((d) => {
    const own = checks.filter((c) => c.dimension === d.id);
    const score = own.reduce((sum, c) => sum + c.score, 0);
    const max = own.reduce((sum, c) => sum + c.weight, 0);
    return { ...d, score, max, percent: max ? Math.round((score / max) * 100) : 0 };
  });

  const total = dimensions.reduce((sum, d) => sum + d.score, 0);
  const totalMax = dimensions.reduce((sum, d) => sum + d.max, 0);
  const grade = gradeOf(total);

  const fixes = checks
    .filter((c) => c.score < c.weight)
    .map((c) => ({
      id: c.id,
      dimension: c.dimension,
      dimensionLabel: DIMENSIONS.find((d) => d.id === c.dimension)?.label || '',
      title: c.title,
      loss: c.weight - c.score,
      weight: c.weight,
      current: c.score,
      evidence: c.evidence,
      action: c.fix,
    }))
    .sort((a, b) => (b.loss - a.loss) || (b.weight - a.weight));

  fixes.forEach((f, index) => {
    f.rank = index + 1;
    f.priority = f.loss >= 5 ? 'high' : f.loss >= 3 ? 'medium' : 'low';
  });

  const weakest = [...dimensions].sort((a, b) => a.percent - b.percent)[0];
  const blockedBots = crawl.bots.filter((b) => !b.allowed).map((b) => b.engine);

  return {
    ruleset: RULESET_VERSION,
    total,
    totalMax,
    grade: grade.grade,
    gradeLabel: grade.label,
    dimensions,
    checks,
    bots: crawl.bots,
    fixes,
    topFixes: fixes.slice(0, 3),
    summary: {
      weakestDimension: weakest?.id || 'crawl',
      weakestDimensionLabel: weakest?.label || '',
      blockedEngines: blockedBots,
    },
  };
}
