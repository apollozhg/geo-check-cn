// 零依赖 robots.txt 解析与匹配。
// 支持 User-agent 分组、Allow / Disallow、* 通配符、$ 结尾锚点，以及最长匹配优先。

function cleanLine(line) {
  // 去掉 BOM、注释与首尾空白
  return String(line || '')
    .replace(/^\uFEFF/, '')
    .replace(/#.*$/, '')
    .trim();
}

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (field === 'user-agent') {
      const ua = value.toLowerCase();
      if (!ua) continue;
      if (!current || !lastWasAgent) {
        current = { userAgents: [], rules: [] };
        groups.push(current);
      }
      current.userAgents.push(ua);
      lastWasAgent = true;
      continue;
    }

    if (field === 'sitemap') {
      if (value) sitemaps.push(value);
      lastWasAgent = false;
      continue;
    }

    lastWasAgent = false;
    if (!current) continue;
    if (field === 'allow' || field === 'disallow') {
      // 空 Disallow 表示不限制
      current.rules.push({ type: field, path: value });
    } else if (field === 'crawl-delay') {
      current.crawlDelay = Number(value) || null;
    }
  }

  return { groups, sitemaps, empty: !groups.length };
}

function normalizePath(path) {
  let p = String(path || '/');
  if (!p.startsWith('/')) p = '/' + p;
  return p;
}

function ruleRegex(rulePath) {
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const escaped = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp('^' + escaped + (anchored ? '$' : ''));
}

function ruleMatches(rule, path) {
  if (rule.path === '') {
    // 空 Disallow 不产生规则；空 Allow 同样忽略
    return false;
  }
  return ruleRegex(rule.path).test(path);
}

function selectGroups(robotsData, userAgents) {
  const aliases = userAgents.map((ua) => String(ua).toLowerCase());
  const specific = robotsData.groups.filter((g) =>
    g.userAgents.some((ua) => aliases.includes(ua)),
  );
  if (specific.length) return { groups: specific, matchedBy: 'specific' };
  const wildcard = robotsData.groups.filter((g) => g.userAgents.includes('*'));
  if (wildcard.length) return { groups: wildcard, matchedBy: 'wildcard' };
  return { groups: [], matchedBy: 'none' };
}

/**
 * 判断某个 UA 能否访问给定路径。
 * @returns {{allowed: boolean, matchedBy: string, rule: object|null, note: string}}
 */
export function checkBot(robotsData, path, userAgents) {
  if (!robotsData || !robotsData.groups || !robotsData.groups.length) {
    return { allowed: true, matchedBy: 'none', rule: null, note: '未发现 robots.txt 规则，默认放行' };
  }
  const targetPath = normalizePath(path);
  const { groups, matchedBy } = selectGroups(robotsData, userAgents);
  if (!groups.length) {
    return { allowed: true, matchedBy: 'none', rule: null, note: 'robots.txt 未对该爬虫设限，默认放行' };
  }

  let best = null;
  for (const group of groups) {
    for (const rule of group.rules) {
      if (rule.type === 'disallow' && rule.path === '') continue;
      if (!ruleMatches(rule, targetPath)) continue;
      const length = rule.path.length;
      // 最长匹配优先；长度相同时 Allow 优先
      if (
        !best
        || length > best.length
        || (length === best.length && rule.type === 'allow' && best.rule.type !== 'allow')
      ) {
        best = { rule, length };
      }
    }
  }

  if (!best) {
    return {
      allowed: true,
      matchedBy,
      rule: null,
      note: matchedBy === 'specific' ? '有专属规则，但没有命中当前路径，放行' : '通配规则未命中当前路径，放行',
    };
  }

  const allowed = best.rule.type === 'allow';
  return {
    allowed,
    matchedBy,
    rule: best.rule,
    note: allowed
      ? `命中 Allow: ${best.rule.path}`
      : `命中 Disallow: ${best.rule.path}`,
  };
}

export function formatRulePath(rule) {
  if (!rule) return '';
  return `${rule.type === 'allow' ? 'Allow' : 'Disallow'}: ${rule.path || '/'}`;
}
