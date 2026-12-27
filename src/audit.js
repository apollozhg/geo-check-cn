// 体检编排：抓页面 -> 抓 robots/llms/sitemap -> 提取信号 -> 三维度打分。

import { EXTRA_BOTS, RULESET_VERSION, VERSION } from './constants.js';
import { fetchResource, normalizeUrl } from './fetcher.js';
import { extractPage } from './html.js';
import { parseRobots, checkBot } from './robots.js';
import { scoreAudit } from './scoring.js';

export class AuditError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'AuditError';
    this.details = details;
  }
}

function looksLikeHtml(text, contentType) {
  if (/text\/html/i.test(contentType || '')) return true;
  const head = String(text || '').slice(0, 200).trim().toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}

async function fetchRobots(origin, options) {
  const url = `${origin}/robots.txt`;
  const res = await fetchResource(url, options);
  const data = res.ok ? parseRobots(res.text) : parseRobots('');
  return {
    url,
    fetch: { ok: res.ok, status: res.status, error: res.error, elapsedMs: res.elapsedMs },
    data,
    sitemaps: data.sitemaps || [],
    exists: res.ok,
  };
}

async function fetchLlms(origin, options) {
  const url = `${origin}/llms.txt`;
  const res = await fetchResource(url, options);
  if (!res.ok) {
    return { url, ok: false, status: res.status, error: res.error || `HTTP ${res.status}`, text: '', elapsedMs: res.elapsedMs };
  }
  if (looksLikeHtml(res.text, res.contentType)) {
    return { url, ok: false, status: res.status, error: '返回的是 HTML 页面，不是 llms.txt', text: '', elapsedMs: res.elapsedMs };
  }
  const text = res.text.trim();
  if (!text) {
    return { url, ok: false, status: res.status, error: '内容为空', text: '', elapsedMs: res.elapsedMs };
  }
  return { url, ok: true, status: res.status, error: null, text, elapsedMs: res.elapsedMs };
}

async function fetchSitemap(origin, robots, options) {
  const declared = (robots?.sitemaps || []).slice(0, 2);
  const candidates = [...declared];
  const fallback = `${origin}/sitemap.xml`;
  if (!candidates.includes(fallback)) candidates.push(fallback);

  let lastError = '';
  for (const candidate of candidates) {
    const res = await fetchResource(candidate, options);
    if (res.ok) {
      const body = res.text.trim();
      const isXml = /<(?:urlset|sitemapindex)\b/i.test(body);
      if (isXml) {
        return {
          ok: true,
          url: candidate,
          declared: declared.includes(candidate),
          status: res.status,
          error: null,
        };
      }
      lastError = '返回内容不是 sitemap XML';
      continue;
    }
    lastError = res.error || `HTTP ${res.status}`;
  }
  return {
    ok: false,
    url: declared[0] || fallback,
    declared: declared.length > 0,
    status: 0,
    error: lastError || '未找到 sitemap',
  };
}

/**
 * 对单个 URL 做中文 AI 可见性体检。
 * @param {string} input
 * @param {{timeoutMs?: number, fetcher?: Function}} options
 */
export async function auditUrl(input, options = {}) {
  let requested;
  try {
    requested = normalizeUrl(input);
  } catch (err) {
    throw new AuditError(err.message);
  }
  const pageRes = await fetchResource(requested, options);

  if (!pageRes.ok) {
    throw new AuditError(`无法访问 ${requested.toString()}：${pageRes.error || `HTTP ${pageRes.status}`}`, {
      status: pageRes.status,
      url: requested.toString(),
    });
  }

  let pageUrl;
  try {
    pageUrl = normalizeUrl(pageRes.finalUrl);
  } catch {
    pageUrl = requested;
  }
  const origin = pageUrl.origin;

  const [robots, llms] = await Promise.all([
    fetchRobots(origin, options),
    fetchLlms(origin, options),
  ]);
  const sitemap = await fetchSitemap(origin, robots, options);

  const page = extractPage(pageRes.text, {
    url: pageUrl.toString(),
    finalUrl: pageRes.finalUrl,
    headers: pageRes.headers,
  });

  const path = pageUrl.pathname + pageUrl.search;
  const extraBots = EXTRA_BOTS.map((bot) => {
    const result = checkBot(robots.data, path || '/', bot.aliases);
    return {
      ...bot,
      allowed: result.allowed,
      matchedBy: result.matchedBy,
      ruleText: result.rule ? `${result.rule.type === 'allow' ? 'Allow' : 'Disallow'}: ${result.rule.path}` : '',
      note: result.note,
    };
  });

  const score = scoreAudit({
    url: pageUrl,
    page,
    robots,
    llms,
    sitemap,
    lastModifiedHeader: pageRes.headers['last-modified'] || '',
  });

  const signals = {
    title: page.title,
    description: page.description,
    canonical: page.canonical,
    lang: page.lang,
    hasViewport: page.hasViewport,
    noindex: page.noindex,
    textLength: page.textLength,
    h1Count: page.h1Count,
    headingLevels: page.headingLevels,
    headings: page.headings,
    contentParagraphCount: page.contentParagraphCount,
    selfContainedParagraphCount: page.selfContainedParagraphs.length,
    faqQuestionCount: page.faqQuestionCount,
    faqSchema: page.faqSchema,
    tables: page.tables,
    tableRows: page.tableRows,
    priceMatches: page.priceMatches,
    specMatches: page.specMatches,
    imgCount: page.imgCount,
    imgAltCount: page.imgAltCount,
    jsonLdTypes: page.jsonLd.types,
    jsonLdParseErrors: page.jsonLd.parseErrors,
    scriptCount: page.scriptCount,
    ogSiteName: page.ogSiteName,
    ogTitle: page.ogTitle,
    updated: page.updated || pageRes.headers['last-modified'] || '',
    robots: {
      exists: robots.exists,
      status: robots.fetch.status,
      sitemaps: robots.sitemaps,
      error: robots.fetch.error || null,
    },
    llms: {
      ok: llms.ok,
      url: llms.url,
      status: llms.status,
      error: llms.error || null,
      length: llms.ok ? llms.text.length : 0,
    },
    sitemap: {
      ok: sitemap.ok,
      url: sitemap.url,
      declared: sitemap.declared,
      error: sitemap.error || null,
    },
    internalLinks: page.internalLinks,
  };

  return {
    tool: 'geo-check-cn',
    version: VERSION,
    ruleset: RULESET_VERSION,
    url: requested.toString(),
    finalUrl: pageUrl.toString(),
    origin,
    path: path || '/',
    auditedAt: new Date().toISOString(),
    http: {
      status: pageRes.status,
      elapsedMs: pageRes.elapsedMs,
      contentType: pageRes.contentType,
    },
    ...score,
    extraBots,
    signals,
  };
}
