// 规则与平台清单。爬虫 UA 会随平台调整，规则集变更时同步更新 RULESET_VERSION。

export const VERSION = '0.1.0';
export const RULESET_VERSION = '2026-12-cn.1';
export const RULESET_LABEL = '2026-12 中文 AI 引擎规则集';

// 四个核心中文 AI 引擎，每个对应一个抓取准入项（各 8 分）。
export const CORE_BOTS = [
  {
    id: 'bytespider',
    engine: '豆包',
    label: '字节 / 豆包',
    ua: 'Bytespider',
    aliases: ['Bytespider'],
  },
  {
    id: 'yuanbao',
    engine: '腾讯元宝',
    label: '腾讯 / 元宝',
    ua: 'YuanbaoBot',
    aliases: ['YuanbaoBot', 'TencentYuanbaoBot', 'YuanbaoSearchBot'],
  },
  {
    id: 'kimi',
    engine: 'Kimi',
    label: '月之暗面 / Kimi',
    ua: 'KimiBot',
    aliases: ['KimiBot', 'MoonshotBot'],
  },
  {
    id: 'deepseek',
    engine: 'DeepSeek',
    label: '深度求索 / DeepSeek',
    ua: 'DeepSeekBot',
    aliases: ['DeepSeekBot', 'DeepSeek'],
  },
];

// 扩展平台只展示状态，不影响核心中文引擎得分。
export const EXTRA_BOTS = [
  { id: 'baidu', engine: '百度', label: '百度', ua: 'Baiduspider', aliases: ['Baiduspider', 'BaiduSpider'] },
  { id: 'sogou', engine: '搜狗', label: '搜狗', ua: 'Sogou web spider', aliases: ['Sogou web spider', 'Sogou'] },
  { id: '360', engine: '360', label: '360 搜索', ua: '360Spider', aliases: ['360Spider'] },
  { id: 'petal', engine: '华为小艺', label: '华为 / PetalBot', ua: 'PetalBot', aliases: ['PetalBot'] },
  { id: 'gptbot', engine: 'ChatGPT', label: 'OpenAI / GPTBot', ua: 'GPTBot', aliases: ['GPTBot'] },
  { id: 'oai-search', engine: 'ChatGPT 搜索', label: 'OpenAI / OAI-SearchBot', ua: 'OAI-SearchBot', aliases: ['OAI-SearchBot'] },
  { id: 'perplexity', engine: 'Perplexity', label: 'Perplexity', ua: 'PerplexityBot', aliases: ['PerplexityBot'] },
  { id: 'claude', engine: 'Claude', label: 'Anthropic / ClaudeBot', ua: 'ClaudeBot', aliases: ['ClaudeBot', 'Claude-User'] },
];

export const DIMENSIONS = [
  { id: 'crawl', label: '抓取准入', max: 40, hint: 'AI 爬虫能不能进来' },
  { id: 'extract', label: '可提取性', max: 35, hint: '进来后能不能摘出答案' },
  { id: 'cite', label: '引用信号', max: 25, hint: '愿不愿意引用并标注来源' },
];

export const GRADE_TIERS = [
  { min: 90, grade: 'S', label: '优秀' },
  { min: 75, grade: 'A', label: '良好' },
  { min: 60, grade: 'B', label: '及格' },
  { min: 40, grade: 'C', label: '偏弱' },
  { min: 0, grade: 'D', label: '危险' },
];

export function gradeOf(total) {
  const tier = GRADE_TIERS.find((t) => total >= t.min) || GRADE_TIERS[GRADE_TIERS.length - 1];
  return { grade: tier.grade, label: tier.label };
}
