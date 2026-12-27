// 无依赖 HTML 信号提取。
// 只做体检需要的轻量抽取：标题层级、正文、段落、问答、表格、JSON-LD、meta、图片 alt 等。

const ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  copy: '©',
  reg: '®',
  times: '×',
};

export function decodeEntities(input) {
  return String(input || '').replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (match, code) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const n = parseInt(code.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    if (code.startsWith('#')) {
      const n = parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    const value = ENTITY_MAP[code.toLowerCase()];
    return value === undefined ? match : value;
  });
}

export function stripTags(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

function visibleHtml(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[\s\S]*?<\/template>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');
}

function firstMatch(html, regex) {
  const m = regex.exec(html);
  return m ? m[1] : '';
}

function attr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(tag || '');
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function metaTags(html) {
  const result = [];
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    result.push({
      name: (attr(tag, 'name') || attr(tag, 'property') || attr(tag, 'itemprop')).toLowerCase(),
      content: attr(tag, 'content'),
      httpEquiv: attr(tag, 'http-equiv').toLowerCase(),
    });
  }
  return result;
}

function collectJsonLd(html) {
  const blocks = [];
  const objects = [];
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1].trim();
    if (!raw) continue;
    blocks.push(raw);
    try {
      objects.push(JSON.parse(raw));
    } catch {
      // 记录解析失败，不猜测内容
      objects.push({ __parseError: true });
    }
  }

  const types = new Set();
  const entities = [];
  const parseErrors = [];

  function walk(node) {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== 'object') return;
    if (node.__parseError) {
      parseErrors.push(true);
      return;
    }
    if (node['@type']) {
      const list = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
      list.forEach((t) => types.add(String(t)));
      if (node.name || node.legalName || node.url) {
        entities.push({
          type: list.map(String).join(','),
          name: String(node.name || node.legalName || ''),
          url: String(node.url || ''),
          sameAs: Array.isArray(node.sameAs) ? node.sameAs.map(String) : (node.sameAs ? [String(node.sameAs)] : []),
          hasContact: Boolean(node.contactPoint || node.telephone || node.email),
        });
      }
    }
    if (node['@graph']) walk(node['@graph']);
    for (const key of Object.keys(node)) {
      if (key === '@graph') continue;
      const value = node[key];
      if (value && typeof value === 'object') walk(value);
    }
  }

  objects.forEach(walk);
  return { blocks: blocks.length, types: [...types], entities, parseErrors: parseErrors.length };
}

function extractHeadings(visible) {
  const headings = [];
  const re = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = re.exec(visible))) {
    const text = stripTags(m[2]);
    if (text) headings.push({ level: Number(m[1]), text });
  }
  return headings;
}

function extractBlocks(visible, tagName) {
  const blocks = [];
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  let m;
  while ((m = re.exec(visible))) {
    const text = stripTags(m[1]);
    if (text) blocks.push(text);
  }
  return blocks;
}

function countTag(visible, tagName) {
  const re = new RegExp(`<${tagName}\\b`, 'gi');
  return (visible.match(re) || []).length;
}

const DEPENDENT_START = /^(?:因为|所以|此外|另外|同时|然而|但是|不过|而且|并且|因此|于是|而|其|这|那|它)/;
const FACT_CUE = /(?:是|为|提供|支持|包括|包含|价格|费用|报价|多少钱|电话|地址|位于|成立于|专注|面向|适用于|可以|可|免费|收费|\d)/;

function looksSelfContained(text) {
  if (text.length < 30 || text.length > 420) return false;
  if (DEPENDENT_START.test(text)) return false;
  if (!FACT_CUE.test(text)) return false;
  return /[。.!！?？]/.test(text) || text.length >= 80;
}

function extractUpdated(html, jsonLd) {
  const patterns = [
    /"dateModified"\s*:\s*"([^"]+)"/i,
    /"datePublished"\s*:\s*"([^"]+)"/i,
    /<meta[^>]+property=["']article:modified_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:updated_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']last-modified["'][^>]+content=["']([^"']+)["']/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
    /(?:发布时间|更新时间|发布日期|更新日期|日期)[：:\s]*((?:19|20)\d{2}[-/年.]\d{1,2}[-/月.]\d{1,2})/i,
    /((?:19|20)\d{2}[-/年.]\d{1,2}[-/月.]\d{1,2})/,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m && m[1]) return String(m[1]).trim().slice(0, 40);
  }
  if (jsonLd.entities.some((e) => /Article|NewsArticle|BlogPosting|FAQPage/.test(e.type))) {
    return '';
  }
  return '';
}

function extractLinks(visible, baseUrl) {
  const links = [];
  let base;
  try {
    base = new URL(baseUrl);
  } catch {
    return links;
  }
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(visible))) {
    const href = attr(m[1], 'href');
    const text = stripTags(m[2]);
    if (!href || !text || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (u.origin !== base.origin) continue;
      links.push({ url: u.toString(), text: text.slice(0, 80) });
    } catch {
      // 忽略无效链接
    }
  }
  return links;
}

function uniqueLinks(links) {
  const seen = new Set();
  const out = [];
  for (const link of links) {
    if (seen.has(link.url)) continue;
    seen.add(link.url);
    out.push(link);
  }
  return out;
}

/**
 * 从 HTML 中提取体检信号。
 * @param {string} html
 * @param {{url?: string, headers?: object}} options
 */
export function extractPage(html, options = {}) {
  const raw = String(html || '');
  const url = options.url || '';
  const visible = visibleHtml(raw);

  const title = stripTags(firstMatch(visible, /<title\b[^>]*>([\s\S]*?)<\/title>/i));
  const metas = metaTags(visible);
  const metaByName = (name) => (metas.find((m) => m.name === name) || {}).content || '';

  const description = metaByName('description');
  const robotsMeta = [metaByName('robots'), metaByName('googlebot'), metaByName('baiduspider'), metaByName('bingbot')]
    .filter(Boolean)
    .join(' ');
  const xRobotsTag = String(options.headers?.['x-robots-tag'] || '');
  const noindex = /noindex|\bnone\b/i.test(`${robotsMeta} ${xRobotsTag}`);

  const canonical = (() => {
    const re = /<link\b[^>]*>/gi;
    let m;
    while ((m = re.exec(visible))) {
      const tag = m[0];
      if ((attr(tag, 'rel') || '').toLowerCase().split(/\s+/).includes('canonical')) {
        return attr(tag, 'href');
      }
    }
    return '';
  })();

  const htmlTag = firstMatch(raw, /<html\b([^>]*)>/i);
  const lang = attr(htmlTag, 'lang');
  const hasViewport = metas.some((m) => m.name === 'viewport');
  const ogTitle = metaByName('og:title');
  const ogDescription = metaByName('og:description');
  const ogSiteName = metaByName('og:site_name');
  const ogImage = metaByName('og:image');

  const jsonLd = collectJsonLd(raw);
  const headings = extractHeadings(visible);
  const paragraphs = extractBlocks(visible, 'p');
  const listItems = extractBlocks(visible, 'li');
  const contentParagraphs = [...paragraphs, ...listItems].filter((t) => t.length >= 20);
  const selfContained = contentParagraphs.filter(looksSelfContained);

  const headingQuestions = headings.filter((h) => /[？?]/.test(h.text) || /(怎么|如何|多少|多久|为什么|是否|能不能|哪些|哪个|哪家)/.test(h.text));
  const hasDetails = /<details\b/i.test(raw);
  const summaryQuestions = [];
  {
    const re = /<summary\b[^>]*>([\s\S]*?)<\/summary>/gi;
    let m;
    while ((m = re.exec(visible))) {
      const text = stripTags(m[1]);
      if (text && (/[？?]/.test(text) || /(怎么|如何|多少|多久|为什么|是否|能不能|哪些)/.test(text))) {
        summaryQuestions.push(text);
      }
    }
  }
  const faqSchema = jsonLd.types.includes('FAQPage') || jsonLd.types.includes('Question');

  const text = stripTags(visible);
  const nonSpace = text.replace(/\s/g, '');
  const tables = countTag(visible, 'table');
  const tableRows = countTag(visible, 'tr');

  const priceMatches = text.match(/\d+(?:\.\d+)?\s*(?:万元|元|万|块|¥|￥)/g) || [];
  const specMatches = text.match(/\d+(?:\.\d+)?\s*(?:mm|cm|km|kg|g|m²|㎡|平方米|米|年|小时|天|个月|GB|TB|MB|%|折)/gi) || [];

  let imgCount = 0;
  let imgAlt = 0;
  {
    const re = /<img\b[^>]*>/gi;
    let m;
    while ((m = re.exec(visible))) {
      imgCount += 1;
      if (attr(m[0], 'alt').trim()) imgAlt += 1;
    }
  }

  const links = uniqueLinks(extractLinks(visible, url || options.finalUrl || 'https://example.invalid'));
  const internalLinks = links.filter((l) => {
    try {
      return new URL(l.url).pathname !== '/';
    } catch {
      return false;
    }
  });

  const updated = extractUpdated(raw, jsonLd);
  const hasDateInBody = /(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}\s*[-/月.]\s*\d{1,2}/.test(text);
  const scriptCount = countTag(raw, 'script');

  return {
    title,
    description,
    lang,
    canonical,
    hasViewport,
    noindex,
    robotsMeta,
    xRobotsTag,
    ogTitle,
    ogDescription,
    ogSiteName,
    ogImage,
    headings,
    h1Count: headings.filter((h) => h.level === 1).length,
    headingLevels: [...new Set(headings.map((h) => h.level))].sort(),
    paragraphs,
    contentParagraphCount: contentParagraphs.length,
    selfContainedParagraphs: selfContained,
    selfContainedRatio: contentParagraphs.length ? selfContained.length / contentParagraphs.length : 0,
    headingQuestions,
    summaryQuestions,
    faqSchema,
    faqQuestionCount: headingQuestions.length + summaryQuestions.length,
    hasDetails,
    tables,
    tableRows,
    priceMatches: priceMatches.length,
    specMatches: specMatches.length,
    imgCount,
    imgAltCount: imgAlt,
    imgAltRatio: imgCount ? imgAlt / imgCount : 1,
    textLength: nonSpace.length,
    hasDateInBody,
    updated,
    jsonLd,
    scriptCount,
    internalLinks: internalLinks.slice(0, 30),
    llmsLink: links.some((l) => /\/llms\.txt$/i.test(l.url)),
  };
}
