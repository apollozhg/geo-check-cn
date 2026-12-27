// 英文展示层：把 canonical（中文）评分结果翻译成英文，不改 JSON 字段名。
// 中文结果保持原样，避免影响已有测试与下游消费者。

const ENGINE_EN = {
  '豆包': 'Doubao',
  '腾讯元宝': 'Tencent Yuanbao',
  'Kimi': 'Kimi',
  'DeepSeek': 'DeepSeek',
  '百度': 'Baidu',
  '搜狗': 'Sogou',
  '360': '360 Search',
  '华为小艺': 'Huawei Petal',
  'ChatGPT': 'ChatGPT',
  'ChatGPT 搜索': 'ChatGPT Search',
  'Perplexity': 'Perplexity',
  'Claude': 'Claude',
};

const DIM_EN = {
  crawl: { label: 'Crawl access', hint: 'Can AI crawlers get in' },
  extract: { label: 'Extractability', hint: 'Can AI pull out an answer' },
  cite: { label: 'Citation signals', hint: 'Will AI cite and link you' },
};

const GRADE_EN = {
  S: 'Excellent',
  A: 'Good',
  B: 'Pass',
  C: 'Weak',
  D: 'Critical',
};

function pct(value) {
  return `${Math.round(Number(value || 0) * 100)}%`;
}

function botEvidence(result, bot) {
  const robots = result.signals?.robots || {};
  if (robots.error) {
    return `robots.txt fetch failed (${robots.error}); treated as allowed by default`;
  }
  if (robots.status === 404) {
    return 'No robots.txt found; treated as allowed by default';
  }
  if (bot.allowed) {
    if (bot.ruleText) {
      return `Matched ${bot.ruleText} (${bot.matchedBy === 'wildcard' ? 'wildcard rule' : 'bot-specific rule'})`;
    }
    return bot.matchedBy === 'specific'
      ? 'Bot-specific rules did not match this path; allowed'
      : 'No rule matched this path; allowed';
  }
  return `Matched ${bot.ruleText || 'Disallow: /'} (${bot.matchedBy === 'wildcard' ? 'wildcard rule' : 'bot-specific rule'})`;
}

function localizedCheck(result, check) {
  const s = result.signals || {};
  const id = check.id;
  let title = check.title;
  let evidence = check.evidence;
  let fix = check.fix;

  if (id.startsWith('crawl.bot.')) {
    const bot = (result.bots || []).find((b) => `crawl.bot.${b.id}` === id);
    if (bot) {
      title = `${ENGINE_EN[bot.engine] || bot.engine} crawler (${bot.ua}) is allowed`;
      evidence = botEvidence(result, bot);
      fix = bot.allowed
        ? ''
        : `Add a dedicated "User-agent: ${bot.ua}" group with "Allow: /" in robots.txt and make sure no longer Disallow rule matches this path. --fix can generate a ready-to-merge snippet.`;
    }
    return { ...check, title, evidence, fix };
  }

  switch (id) {
    case 'crawl.sitemap': {
      title = 'Sitemap is discoverable';
      const sm = s.sitemap || {};
      if (sm.ok) evidence = `Sitemap found: ${sm.url}`;
      else if (sm.declared) evidence = `Sitemap is declared in robots.txt but fetch failed (${sm.error || 'unavailable'})`;
      else evidence = `No usable sitemap found${sm.error ? ` (${sm.error})` : ''}`;
      fix = check.score < check.weight
        ? 'Add "Sitemap: https://your-domain/sitemap.xml" to robots.txt and make sure it returns 200 with your key pages.'
        : '';
      break;
    }
    case 'crawl.indexable': {
      title = 'Page is not blocked by noindex';
      evidence = s.noindex
        ? 'Found noindex in meta robots / X-Robots-Tag'
        : 'No meta robots / X-Robots-Tag noindex found';
      fix = s.noindex ? 'Remove noindex/none from meta robots and check the X-Robots-Tag response header.' : '';
      break;
    }
    case 'extract.text': {
      title = 'Main content is directly extractable';
      const jsHint = Number(s.textLength || 0) < 120 && Number(s.scriptCount || 0) >= 3
        ? '; very little text with many scripts, suspected CSR shell (verify manually)'
        : '';
      evidence = `Visible text: about ${s.textLength || 0} chars${jsHint}`;
      fix = check.score < check.weight
        ? 'Put the core description, pricing and service details into server-rendered text (at least 400-800 chars), not only images or client-side JS.'
        : '';
      break;
    }
    case 'extract.headings': {
      title = 'Clear heading hierarchy';
      const levels = (s.headingLevels || []).map((l) => `H${l}`).join('/') || 'none';
      evidence = `H1 count ${s.h1Count ?? 0}; levels found: ${levels}`;
      fix = check.score < check.weight
        ? 'Keep one H1 per page saying what you offer and for whom; use H2/H3 to split services, pricing and FAQ.'
        : '';
      break;
    }
    case 'extract.self-contained': {
      title = 'Paragraphs are self-contained answer capsules';
      const total = Number(s.contentParagraphCount || 0);
      const self = Number(s.selfContainedParagraphCount || 0);
      evidence = `Self-contained paragraphs ${self}/${total} (${pct(total ? self / total : 0)})`;
      fix = check.score < check.weight
        ? 'Start each H2 section with a 40-200 char conclusion: what it is, how much it costs, who it is for. Avoid opening with "Additionally / Meanwhile / Because".'
        : '';
      break;
    }
    case 'extract.faq': {
      title = 'Extractable FAQ structure';
      evidence = `Question headings: ${s.faqQuestionCount || 0}; FAQPage schema: ${s.faqSchema ? 'yes' : 'no'}`;
      fix = check.score < check.weight
        ? 'Turn 3-5 real user questions into H3 questions each followed by a direct answer, and add FAQPage JSON-LD (--fix can generate a template).'
        : '';
      break;
    }
    case 'extract.facts': {
      title = 'Pricing and specs live in tables or lists';
      evidence = `Tables: ${s.tables || 0} (${s.tableRows || 0} rows); price matches: ${s.priceMatches || 0}; spec matches: ${s.specMatches || 0}`;
      fix = check.score < check.weight
        ? 'Put plans, prices and specs into tables or lists with headers so AI can pick out price and inclusions row by row.'
        : '';
      break;
    }
    case 'extract.numbers': {
      title = 'Key facts have concrete numbers';
      evidence = `Price numbers: ${s.priceMatches || 0}; spec/duration numbers: ${s.specMatches || 0}`;
      fix = check.score < check.weight
        ? 'Replace vague phrases like "price on request / industry leading" with concrete numbers, e.g. "Starter 299 CNY/year, delivery in 3 days".'
        : '';
      break;
    }
    case 'extract.alt': {
      title = 'Images have alt text';
      if (!s.imgCount) evidence = 'No images on the page; no penalty';
      else evidence = `Images: ${s.imgCount}; with alt: ${s.imgAltCount || 0} (${pct(s.imgCount ? (s.imgAltCount || 0) / s.imgCount : 0)})`;
      fix = Number(s.imgCount || 0) > 0 && check.score < check.weight
        ? 'Add descriptive alt text to product, team and certificate images; do not hide key facts only inside images.'
        : '';
      break;
    }
    case 'cite.llms': {
      title = 'Provides /llms.txt';
      const llms = s.llms || {};
      evidence = llms.ok
        ? `Found ${llms.url} (${llms.length || 0} chars)`
        : `No usable /llms.txt found${llms.error ? ` (${llms.error})` : ''}`;
      fix = check.score < check.weight
        ? 'Place /llms.txt at the site root listing your positioning, key pages, pricing and contact info. --fix can generate a scaffold.'
        : '';
      break;
    }
    case 'cite.schema': {
      title = 'Structured data explains who you are';
      const types = s.jsonLdTypes || [];
      evidence = types.length
        ? `JSON-LD types: ${types.join(', ')}${s.jsonLdParseErrors ? ` (${s.jsonLdParseErrors} block(s) failed to parse)` : ''}`
        : 'No JSON-LD structured data found';
      fix = check.score < check.weight
        ? 'Add at least Organization (name, site, contact, sameAs) and FAQPage (or Product/Article) JSON-LD. --fix can generate templates.'
        : '';
      break;
    }
    case 'cite.canonical': {
      title = 'Declares a canonical URL';
      evidence = s.canonical ? `canonical = ${s.canonical}` : 'No canonical link found';
      fix = check.score < check.weight
        ? 'Add <link rel="canonical" href="main URL of this page"> in <head> so duplicate URLs do not split citation signals.'
        : '';
      break;
    }
    case 'cite.updated': {
      title = 'Shows a clear updated date';
      evidence = s.updated ? `Update signal: ${s.updated}` : 'No update-time signal found';
      fix = check.score < check.weight
        ? 'Show "Last updated: YYYY-MM-DD" prominently and add dateModified to Article/WebPage JSON-LD.'
        : '';
      break;
    }
    case 'cite.meta': {
      title = 'Complete title and description';
      evidence = `title ${String(s.title || '').length} chars, description ${String(s.description || '').length} chars`;
      fix = check.score < check.weight
        ? 'Complete <title> (brand + core service + region) and a 60-120 char meta description stating the problem you solve.'
        : '';
      break;
    }
    case 'cite.brand': {
      title = 'Verifiable brand entity information';
      const types = s.jsonLdTypes || [];
      const hasOrg = types.some((t) => /Organization|LocalBusiness|Corporation|Store/.test(t));
      const hasOg = Boolean(s.ogSiteName || s.ogTitle);
      evidence = hasOrg
        ? `Organization entity present${hasOg ? ' and Open Graph metadata present' : ' but Open Graph metadata missing'}`
        : `No Organization entity; Open Graph ${hasOg ? 'present' : 'missing'}`;
      fix = check.score < check.weight
        ? 'Describe your brand with Organization JSON-LD: name, site, logo, contact and sameAs (social/wiki profiles), and add og:site_name.'
        : '';
      break;
    }
    default:
      break;
  }
  return { ...check, title, evidence, fix };
}

/**
 * 返回英文展示副本；lang 为 zh 时原样返回。
 */
export function localizeResult(result, lang = 'en') {
  if (lang === 'zh') return result;
  if (!result || result.__lang === lang) return result;

  const dimensions = (result.dimensions || []).map((d) => ({
    ...d,
    label: DIM_EN[d.id]?.label || d.label,
    hint: DIM_EN[d.id]?.hint || d.hint,
  }));
  const checks = (result.checks || []).map((c) => localizedCheck(result, c));
  const checkById = new Map(checks.map((c) => [c.id, c]));

  const fixes = (result.fixes || []).map((f) => {
    const c = checkById.get(f.id);
    return {
      ...f,
      dimensionLabel: DIM_EN[f.dimension]?.label || f.dimensionLabel,
      title: c?.title || f.title,
      evidence: c?.evidence || f.evidence,
      action: c?.fix || f.action,
    };
  });
  const topFixes = fixes.slice(0, 3);

  const bots = (result.bots || []).map((b) => ({
    ...b,
    engine: ENGINE_EN[b.engine] || b.engine,
  }));
  const extraBots = (result.extraBots || []).map((b) => ({
    ...b,
    engine: ENGINE_EN[b.engine] || b.engine,
  }));

  const blocked = (result.summary?.blockedEngines || []).map((e) => ENGINE_EN[e] || e);
  const weakestId = result.summary?.weakestDimension;

  return {
    ...result,
    __lang: lang,
    gradeLabel: GRADE_EN[result.grade] || result.gradeLabel,
    dimensions,
    checks,
    fixes,
    topFixes,
    bots,
    extraBots,
    summary: {
      ...result.summary,
      blockedEngines: blocked,
      weakestDimensionLabel: DIM_EN[weakestId]?.label || result.summary?.weakestDimensionLabel,
    },
  };
}
